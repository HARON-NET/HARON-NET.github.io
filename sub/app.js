const WORKER_BASE = "https://haron-sas4-lic.haronmardin.workers.dev";
const STORE_CFG = "haron_sub_web_cfg_v1";
const STORE_NOTICES = "haron_sub_web_notices_v1";
const STORE_READ = "haron_sub_web_read_v1";
const STORE_THEME = "haron_sub_web_theme_v1";
const STORE_PHONE = "haron_sub_web_phone_v1";
const STORE_REQS = "haron_sub_web_reqs_v1";

let subCfg = null;
let noticesList = [];
let sentReqs = [];
let selectedReqKind = "renew_cash";
let pingTimer = null;
let pingRunning = false;
let pingSamples = [];
let autoRefreshTimer = null;

function esc(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function showToast(msg) {
  const el = document.getElementById("toastEl");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 2400);
}

function normalizeIsoDate(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const iso = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];
  const dmy = s.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return s.slice(0, 10);
}

function calcDaysLeft(expIso, apiDays) {
  if (apiDays !== null && apiDays !== undefined && Number.isFinite(Number(apiDays))) return Number(apiDays);
  if (!expIso) return null;
  const m = expIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

function normalizeWaPhone(raw) {
  const d = String(raw || "").replace(/\D/g, "");
  if (d.length < 7) return "";
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0")) return "964" + d.slice(1);
  if (d.length === 10 && d.startsWith("7")) return "964" + d;
  return d;
}

function kindLabel(k) {
  switch (k) {
    case "renew_debt": return "طلب تجديد (دين / آجل)";
    case "outage": return "بلاغ انقطاع خدمة";
    case "support": return "طلب دعم فني";
    default: return "طلب تجديد (واصل / كاش)";
  }
}

function applyTheme(mode) {
  const m = mode === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", m);
  localStorage.setItem(STORE_THEME, m);
  const meta = document.getElementById("metaThemeColor");
  if (meta) meta.setAttribute("content", m === "light" ? "#F3F6FA" : "#090D16");
  const sym = m === "light" ? "☾" : "☀";
  const b1 = document.getElementById("btnThemeToggle");
  const b2 = document.getElementById("authThemeBtn");
  if (b1) b1.textContent = sym;
  if (b2) b2.textContent = sym;
  const lbl = document.getElementById("accThemeLbl");
  if (lbl) lbl.textContent = m === "light" ? "الوضع الفاتح" : "الوضع الداكن";
  drawPingChart();
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(cur === "dark" ? "light" : "dark");
}

function loadLocalState() {
  try { subCfg = JSON.parse(localStorage.getItem(STORE_CFG) || "null"); } catch (_) { subCfg = null; }
  try { noticesList = JSON.parse(localStorage.getItem(STORE_NOTICES) || "[]") || []; } catch (_) { noticesList = []; }
  try { sentReqs = JSON.parse(localStorage.getItem(STORE_REQS) || "[]") || []; } catch (_) { sentReqs = []; }
}

function saveLocalState() {
  try {
    if (subCfg) localStorage.setItem(STORE_CFG, JSON.stringify(subCfg));
    localStorage.setItem(STORE_NOTICES, JSON.stringify(noticesList.slice(0, 40)));
    localStorage.setItem(STORE_REQS, JSON.stringify(sentReqs.slice(0, 10)));
  } catch (_) {}
}

function getReadSet() {
  try { return new Set(JSON.parse(localStorage.getItem(STORE_READ) || "[]")); } catch (_) { return new Set(); }
}

function saveReadSet(setObj) {
  try { localStorage.setItem(STORE_READ, JSON.stringify(Array.from(setObj).slice(-120))); } catch (_) {}
}

function isIosSafariNotStandalone() {
  const ua = navigator.userAgent || "";
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  return isIos && !isStandalone;
}

function dismissIosBanner() {
  sessionStorage.setItem("haron_ios_banner_closed", "1");
  const b = document.getElementById("iosBanner");
  if (b) b.style.display = "none";
}

function getSavedSubToken(agentCode, username) {
  try {
    const k = `haron_sub_tok_${String(agentCode || "").trim().toUpperCase()}_${String(username || "").trim().toLowerCase()}`;
    return String(localStorage.getItem(k) || localStorage.getItem("haron_sub_tok_last") || "").trim();
  } catch (_) { return ""; }
}

function saveSubToken(agentCode, username, tok) {
  const clean = String(tok || "").trim();
  if (!clean.startsWith("sub1.")) return;
  try {
    const k = `haron_sub_tok_${String(agentCode || "").trim().toUpperCase()}_${String(username || "").trim().toLowerCase()}`;
    localStorage.setItem(k, clean);
    localStorage.setItem("haron_sub_tok_last", clean);
  } catch (_) {}
}

async function fetchSubscriberStatus(agentCode, username, phoneLast4 = "") {
  const cleanCode = String(agentCode || "").trim().toUpperCase();
  const cleanUser = String(username || "").trim();
  const savedTok = getSavedSubToken(cleanCode, cleanUser);
  const reqBody = { agentCode: cleanCode, username: cleanUser };
  if (savedTok) reqBody.subToken = savedTok;
  const p4 = String(phoneLast4 || "").replace(/\D/g, "").slice(-4);
  if (p4.length === 4) reqBody.phoneLast4 = p4;
  const hdrs = { "Content-Type": "application/json" };
  if (savedTok) hdrs["Authorization"] = "Bearer " + savedTok;

  const res = await fetch(`${WORKER_BASE}/api/sub/status`, {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify(reqBody)
  });
  let j = {};
  try { j = await res.json(); } catch (_) {}
  if (res.status === 403 && j.code === "PHONE_VERIFY_REQUIRED" && !p4) {
    const entered = window.prompt("لحماية حسابك، أدخل آخر 4 أرقام من رقم هاتفك المسجّل لدى الوكيل:");
    const enteredP4 = String(entered || "").replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, "").slice(-4);
    if (enteredP4.length === 4) {
      return await fetchSubscriberStatus(cleanCode, cleanUser, enteredP4);
    }
  }
  if (!res.ok || !j.ok) throw new Error(j.error || `تعذر الاتصال بالسيرفر (HTTP ${res.status})`);
  if (j.subToken) saveSubToken(j.agentCode || cleanCode, (j.subscriber && j.subscriber.u) || cleanUser, j.subToken);
  const sub = j.subscriber;
  if (!sub) throw new Error("بيانات المشترك غير متوفرة حالياً");

  const expIso = normalizeIsoDate(sub.exp || "");
  const debtVal = Number(sub.debt || 0);
  const priceStr = debtVal > 0
    ? `${Math.round(debtVal).toLocaleString("en-US")} د.ع`
    : (sub.price ? String(sub.price) : "واصل ✓");
  const apiDays = (sub.d === null || sub.d === undefined) ? null : Number(sub.d);
  const daysLeft = calcDaysLeft(expIso, apiDays);
  const isAct = sub.act !== false;

  const updated = {
    agentCode: String(j.agentCode || agentCode).trim().toUpperCase(),
    networkName: String(j.networkName || "HARON NET").trim() || "HARON NET",
    whatsappPhone: String(j.whatsappPhone || "").trim(),
    callPhone: String(j.callPhone || "").trim(),
    pppUser: String(sub.u || username).trim(),
    subName: String(sub.n || "").trim(),
    profile: String(sub.p || "").trim(),
    expDate: expIso,
    debt: debtVal,
    price: priceStr,
    paid: debtVal <= 0,
    online: !!sub.on,
    ip: String(sub.ip || "").trim(),
    uptime: String(sub.up || "").trim(),
    disabled: !isAct,
    daysLeft,
    expired: (daysLeft !== null && daysLeft < 0) || !isAct,
    syncedAt: Date.now()
  };

  const prevExpKey = `haron_known_exp_${updated.agentCode}_${updated.pppUser}`;
  const prevExp = localStorage.getItem(prevExpKey) || "";
  const incoming = Array.isArray(j.notices) ? j.notices.filter((n) => {
    const t = String(n.target || "all").toLowerCase();
    return t === "all" || t === updated.pppUser.toLowerCase();
  }) : [];

  const mergedMap = new Map();
  if (prevExp && updated.expDate && updated.expDate > prevExp) {
    const rid = `renew_${updated.pppUser}_${updated.expDate}`;
    mergedMap.set(rid, {
      id: rid, type: "renew", title: "تم تجديد اشتراكك بنجاح",
      body: `تم تجديد باقة (${updated.profile || "الإنترنت"}) حتى تاريخ ${updated.expDate}.`,
      date: new Date().toISOString().slice(0, 10), ts: Date.now()
    });
  }
  if (updated.expDate) localStorage.setItem(prevExpKey, updated.expDate);

  incoming.concat(noticesList).forEach((n, idx) => {
    const id = String(n.id || `n_${idx}`);
    if (!mergedMap.has(id)) {
      mergedMap.set(id, {
        id, type: String(n.type || "info"), title: String(n.title || "تبليغ من الإدارة"),
        body: String(n.body || ""), date: String(n.date || ""), ts: Number(n.ts || Date.now())
      });
    }
  });

  subCfg = updated;
  noticesList = Array.from(mergedMap.values()).sort((a, b) => b.ts - a.ts).slice(0, 40);
  saveLocalState();
  return updated;
}

async function handleLoginSubmit(ev) {
  ev.preventDefault();
  const code = (document.getElementById("inpAgentCode")?.value || "").trim().toUpperCase();
  const user = (document.getElementById("inpUsername")?.value || "").trim();
  const errBox = document.getElementById("loginErrorBox");
  const btn = document.getElementById("btnLoginSubmit");
  errBox.style.display = "none";
  if (!code || !user) {
    errBox.textContent = "يرجى إدخال كود الشبكة واسم المستخدم.";
    errBox.style.display = "block";
    return;
  }
  btn.disabled = true;
  btn.textContent = "جاري التحقق وجلب بيانات اشتراكك...";
  try {
    await fetchSubscriberStatus(code, user);
    openMainApp();
    showToast("تم تسجيل الدخول بنجاح");
  } catch (e) {
    errBox.textContent = e.message || "فشل تسجيل الدخول — تحقق من الكود واسم المستخدم.";
    errBox.style.display = "block";
  } finally {
    btn.disabled = false;
    btn.textContent = "تسجيل الدخول ومتابعة الاشتراك";
  }
}

async function syncNow(silent = false) {
  if (!subCfg || !subCfg.agentCode || !subCfg.pppUser) return;
  const btn = document.getElementById("btnRefreshNow");
  const stEl = document.getElementById("syncStatusTxt");
  if (btn) btn.classList.add("spinning");
  if (!silent && stEl) stEl.textContent = "جاري التحديث من السيرفر...";
  try {
    await fetchSubscriberStatus(subCfg.agentCode, subCfg.pppUser);
    renderDashboard();
    if (!silent) showToast("تم تحديث بيانات الاشتراك");
  } catch (e) {
    if (stEl) stEl.textContent = e.message || "تعذر التحديث الآن";
    if (!silent) showToast(e.message || "تعذر الاتصال بالسيرفر");
  } finally {
    if (btn) btn.classList.remove("spinning");
  }
}

/* ==================== الطلبات المباشرة للوكيل (POST /api/sub/request) ==================== */
function selectReqKind(k) {
  selectedReqKind = k;
  document.querySelectorAll(".req-kind-chip").forEach((b) => {
    b.classList.toggle("on", b.getAttribute("data-kind") === k);
  });
}

function openRequestModal(defaultKind = "renew_cash") {
  selectReqKind(defaultKind);
  const phInp = document.getElementById("reqPhoneInp");
  const noteInp = document.getElementById("reqNoteInp");
  const fb = document.getElementById("reqFeedbackBox");
  if (phInp) phInp.value = localStorage.getItem(STORE_PHONE) || "";
  if (noteInp) noteInp.value = "";
  if (fb) fb.style.display = "none";
  const m = document.getElementById("reqModal");
  if (m) m.style.display = "flex";
}

function closeRequestModal() {
  const m = document.getElementById("reqModal");
  if (m) m.style.display = "none";
}

async function submitDirectRequest() {
  if (!subCfg) return;
  const btn = document.getElementById("btnSendDirectReq");
  const fb = document.getElementById("reqFeedbackBox");
  const phone = String(document.getElementById("reqPhoneInp")?.value || "").trim();
  const note = String(document.getElementById("reqNoteInp")?.value || "").trim();
  if (phone) localStorage.setItem(STORE_PHONE, phone);

  btn.disabled = true;
  btn.textContent = "جاري إرسال الطلب إلى الوكيل...";
  fb.style.display = "none";
  try {
    const _reqTok = getSavedSubToken(subCfg.agentCode, subCfg.pppUser);
    const _reqHdrs = { "Content-Type": "application/json" };
    if (_reqTok) _reqHdrs["Authorization"] = "Bearer " + _reqTok;
    const _reqPayload = {
      agentCode: subCfg.agentCode,
      username: subCfg.pppUser,
      fullName: subCfg.subName || subCfg.pppUser,
      phone,
      kind: selectedReqKind,
      plan: subCfg.profile || "",
      note
    };
    if (_reqTok) _reqPayload.subToken = _reqTok;
    const res = await fetch(`${WORKER_BASE}/api/sub/request`, {
      method: "POST",
      headers: _reqHdrs,
      body: JSON.stringify(_reqPayload)
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.ok) throw new Error(j.error || `تعذر إرسال الطلب (HTTP ${res.status})`);

    sentReqs.unshift({
      id: j.id || ("rq_" + Date.now().toString(36)),
      kind: selectedReqKind,
      note,
      createdAt: Date.now()
    });
    sentReqs = sentReqs.slice(0, 10);
    saveLocalState();
    renderSentRequests();

    fb.className = "status-box ok";
    fb.textContent = "✓ تم إرسال طلبك مباشرةً إلى تطبيق الوكيل بنجاح! سيقوم بمراجعته وتنفيذه قريباً.";
    fb.style.display = "block";
    showToast("تم إرسال الطلب إلى الوكيل ✓");
    setTimeout(() => closeRequestModal(), 1500);
  } catch (e) {
    fb.className = "status-box err";
    fb.textContent = e.message || "تعذر إرسال الطلب — يمكنك الإرسال عبر واتساب.";
    fb.style.display = "block";
  } finally {
    btn.disabled = false;
    btn.textContent = "إرسال الطلب مباشرة للوكيل";
  }
}

function renderSentRequests() {
  const card = document.getElementById("sentReqsCard");
  const list = document.getElementById("sentReqsList");
  if (!card || !list) return;
  if (!sentReqs.length) {
    card.style.display = "none";
    return;
  }
  card.style.display = "block";
  list.innerHTML = sentReqs.slice(0, 4).map((r) => {
    const dt = new Date(r.createdAt || Date.now()).toLocaleString("ar-IQ", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    return `<div class="req-hist-item">
      <div class="notice-head">
        <b>${esc(kindLabel(r.kind))}</b>
        <small class="tnum">${esc(dt)}</small>
      </div>
      ${r.note ? `<p class="notice-body">${esc(r.note)}</p>` : `<p class="notice-body" style="color:var(--accent)">تم الاستلام في صندوق الوكيل ✓</p>`}
    </div>`;
  }).join("");
}

function renderDashboard() {
  if (!subCfg) return;
  const c = subCfg;
  const days = calcDaysLeft(c.expDate, c.daysLeft);
  const isExpired = c.expired || (days !== null && days < 0);
  const isSoon = !isExpired && days !== null && days <= 2;

  document.title = `${c.networkName} — اشتراكي`;
  document.getElementById("hdrNetName").textContent = c.networkName;
  document.getElementById("hdrSubLine").textContent = `${c.pppUser} · ${c.agentCode}`;

  const alertMount = document.getElementById("expiryAlertMount");
  if (isExpired) {
    alertMount.innerHTML = `<div class="alert-banner danger">
      <div><b>انتهى اشتراكك الحالي</b><small>أرسل طلب تجديد مباشر إلى ${esc(c.networkName)} الآن لإعادة التفعيل.</small></div>
      <button type="button" class="pill-mini" onclick="openRequestModal('renew_cash')">تجديد الآن</button>
    </div>`;
  } else if (isSoon) {
    alertMount.innerHTML = `<div class="alert-banner warn">
      <div><b>اشتراكك قريب من الانتهاء (${days === 0 ? "ينتهي اليوم" : `متبقي ${days} يوم`})</b><small>أرسل طلب التجديد مسبقاً لضمان استمرار الخدمة.</small></div>
      <button type="button" class="pill-mini" onclick="openRequestModal('renew_cash')">طلب تجديد</button>
    </div>`;
  } else {
    alertMount.innerHTML = "";
  }

  const hero = document.getElementById("subHeroCard");
  hero.className = "hero-card" + (isExpired ? " state-expired" : "");
  document.getElementById("heroOnlineChip").textContent = c.online
    ? "● متصل الآن"
    : (isExpired ? "● اشتراك منتهي" : "● غير متصل");
  document.getElementById("heroAgentChip").textContent = c.agentCode;
  const dispName = c.subName || c.pppUser || "مشترك";
  document.getElementById("heroAvatar").textContent = dispName.trim().charAt(0).toUpperCase() || "م";
  document.getElementById("heroFullName").textContent = dispName;
  document.getElementById("heroUserTag").textContent = `@${c.pppUser}`;

  const daysBig = document.getElementById("heroDaysBig");
  const daysUnit = document.getElementById("heroDaysUnit");
  if (isExpired) {
    daysBig.textContent = days !== null && days < 0 ? String(Math.abs(days)) : "0";
    daysUnit.textContent = days !== null && days < 0 ? "يوم منذ الانتهاء" : "منتهي";
  } else if (days !== null) {
    daysBig.textContent = String(days);
    daysUnit.textContent = days === 0 ? "ينتهي اليوم" : "يوم متبقي";
  } else {
    daysBig.textContent = "—";
    daysUnit.textContent = "";
  }
  document.getElementById("heroExpDate").textContent = c.expDate || "—";

  const pct = isExpired ? 0 : (days !== null ? Math.max(6, Math.min(100, Math.round((days / 30) * 100))) : 50);
  document.getElementById("heroCycleFill").style.width = `${pct}%`;

  const hasPhone = !!(c.callPhone || c.whatsappPhone);
  const callBtn = document.getElementById("btnQuickCall");
  if (callBtn) callBtn.style.display = hasPhone ? "inline-block" : "none";

  const tStr = c.syncedAt ? new Date(c.syncedAt).toLocaleTimeString("ar-IQ", { hour: "2-digit", minute: "2-digit" }) : "—";
  document.getElementById("syncStatusTxt").textContent = c.online ? "الجلسة نشطة ومحدّثة" : "تمت المزامنة مع السيرفر";
  document.getElementById("syncTimeTxt").textContent = `آخر تحديث: ${tStr}`;

  document.getElementById("kpiProfile").textContent = c.profile || "—";
  const finTile = document.getElementById("kpiFinanceTile");
  const finLbl = document.getElementById("kpiFinanceLbl");
  const finVal = document.getElementById("kpiFinanceVal");
  if (Number(c.debt || 0) > 0) {
    finTile.className = "kpi-tile amber";
    finLbl.textContent = "الدين المسجّل";
    finVal.textContent = c.price;
  } else {
    finTile.className = "kpi-tile teal";
    finLbl.textContent = "الحالة المالية";
    finVal.textContent = c.price || "واصل ✓";
  }
  document.getElementById("kpiUptime").textContent = c.uptime || "—";
  document.getElementById("kpiIp").textContent = c.ip || "—";

  document.getElementById("accNetName").textContent = c.networkName;
  document.getElementById("accAgentCode").textContent = c.agentCode;
  document.getElementById("accSubName").textContent = dispName;
  document.getElementById("accUsername").textContent = c.pppUser;
  const shareEl = document.getElementById("shareAgentUrlBox");
  if (shareEl) shareEl.textContent = `${location.origin}${location.pathname}?code=${encodeURIComponent(c.agentCode)}`;

  renderSentRequests();
  renderNotices();
}

function renderNotices() {
  const listEl = document.getElementById("noticesList");
  const subEl = document.getElementById("noticesCountSub");
  const badgeEl = document.getElementById("navUnreadDot");
  const readSet = getReadSet();

  const unreadCount = noticesList.filter((n) => !readSet.has(n.id)).length;
  if (badgeEl) {
    badgeEl.style.display = unreadCount > 0 ? "inline-flex" : "none";
    badgeEl.textContent = unreadCount > 9 ? "9+" : String(unreadCount);
  }
  if (subEl) subEl.textContent = `${noticesList.length} إشعار · ${unreadCount} غير مقروء`;
  if (!noticesList.length) {
    listEl.innerHTML = `<div class="empty-card">لا توجد تبليغات جديدة من الإدارة حالياً.</div>`;
    return;
  }
  listEl.innerHTML = noticesList.map((n) => {
    const isUnread = !readSet.has(n.id);
    return `<article class="notice-item${isUnread ? " unread" : ""}">
      <div class="notice-head"><b>${esc(n.title)}</b><small class="tnum">${esc(n.date || "")}</small></div>
      <p class="notice-body">${esc(n.body)}</p>
    </article>`;
  }).join("");
}

function markAllNoticesRead() {
  const s = getReadSet();
  noticesList.forEach((n) => s.add(n.id));
  saveReadSet(s);
  renderNotices();
  showToast("تم تحديد جميع التبليغات كمقروءة");
}

function openRenewWhatsApp() {
  if (!subCfg) return;
  const wa = normalizeWaPhone(subCfg.whatsappPhone || subCfg.callPhone);
  if (!wa) { showToast("لم يقم الوكيل بإضافة رقم واتساب بعد"); return; }
  const msg = `مرحباً ${subCfg.networkName}، أرغب بـ (${kindLabel(selectedReqKind)}):\nالاسم: ${subCfg.subName || subCfg.pppUser}\nاليوزر: ${subCfg.pppUser}\nالباقة: ${subCfg.profile || "—"}\nتاريخ الانتهاء: ${subCfg.expDate || "—"}`;
  window.open(`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
}

function callAgentNow() {
  if (!subCfg) return;
  const ph = String(subCfg.callPhone || subCfg.whatsappPhone || "").replace(/[^0-9+]/g, "");
  if (ph.length < 7) { showToast("رقم هاتف الوكيل غير متوفر"); return; }
  window.location.href = `tel:${ph}`;
}

function copyTextValue(val, label) {
  const s = String(val || "").trim();
  if (!s || s === "—") return;
  navigator.clipboard?.writeText(s).then(() => showToast(`تم نسخ ${label}`)).catch(() => showToast("تعذر النسخ"));
}

function copyUserCredentials() {
  if (subCfg) copyTextValue(subCfg.pppUser, "اسم المستخدم");
}

function copySharePortalLink() {
  copyTextValue(document.getElementById("shareAgentUrlBox")?.textContent || "", "رابط البوابة");
}

function sharePortalLinkNative() {
  const url = document.getElementById("shareAgentUrlBox")?.textContent || location.href;
  const title = subCfg ? `بوابة مشتركي ${subCfg.networkName}` : "بوابة مشتركي HARON NET";
  if (navigator.share) navigator.share({ title, text: "تابع اشتراك الإنترنت للآيفون والحاسبة عبر الرابط:", url }).catch(() => {});
  else copySharePortalLink();
}

function logoutSubscriber() {
  if (!confirm("هل تريد تسجيل الخروج وتبديل حساب المشترك؟")) return;
  stopLivePing();
  clearInterval(autoRefreshTimer);
  const lastCode = subCfg?.agentCode || "";
  localStorage.removeItem(STORE_CFG);
  localStorage.removeItem(STORE_NOTICES);
  subCfg = null;
  noticesList = [];
  document.getElementById("appView").style.display = "none";
  document.getElementById("loginView").style.display = "flex";
  if (lastCode) document.getElementById("inpAgentCode").value = lastCode;
  document.getElementById("inpUsername").value = "";
}

function switchTab(idx) {
  const panes = ["paneSub", "paneNet", "paneNotices", "paneAccount"];
  panes.forEach((id, i) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle("active", i === idx);
  });
  document.querySelectorAll(".dock-btn").forEach((b) => {
    b.classList.toggle("active", Number(b.getAttribute("data-tab")) === idx);
  });
  if (idx === 1) startLivePing();
  else stopLivePing();
  if (idx === 2) markAllNoticesRead();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function measureHttpPingOnce() {
  const t0 = performance.now();
  try {
    await fetch(`${WORKER_BASE}/health?t=${Date.now()}`, { mode: "cors", cache: "no-store" });
    return Math.max(1, Math.round(performance.now() - t0));
  } catch (_) {
    try {
      const t1 = performance.now();
      await fetch(`https://1.1.1.1/cdn-cgi/trace?t=${Date.now()}`, { mode: "no-cors", cache: "no-store" });
      return Math.max(1, Math.round(performance.now() - t1));
    } catch (__) { return null; }
  }
}

function drawPingChart() {
  const cvs = document.getElementById("pingCanvas");
  if (!cvs) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = cvs.getBoundingClientRect();
  const w = Math.max(240, rect.width || 320);
  const h = 110;
  cvs.width = Math.round(w * dpr);
  cvs.height = Math.round(h * dpr);
  const ctx = cvs.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  if (!pingSamples.length) return;
  const isLight = document.documentElement.getAttribute("data-theme") === "light";
  const strokeCol = isLight ? "#0284C7" : "#38BDF8";
  const fillCol = isLight ? "rgba(2, 132, 199, 0.14)" : "rgba(56, 189, 248, 0.16)";
  const gridCol = isLight ? "rgba(15, 23, 42, 0.08)" : "rgba(148, 163, 184, 0.12)";
  ctx.strokeStyle = gridCol;
  ctx.lineWidth = 1;
  [28, 56, 84].forEach((y) => { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); });
  const maxV = Math.max(80, ...pingSamples) * 1.15;
  const padX = 10, padY = 14;
  const stepX = (w - padX * 2) / Math.max(1, pingSamples.length - 1);
  ctx.beginPath();
  pingSamples.forEach((v, i) => {
    const x = padX + i * stepX;
    const y = h - padY - ((v / maxV) * (h - padY * 2));
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = strokeCol; ctx.lineWidth = 2.6; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke();
  ctx.lineTo(padX + (pingSamples.length - 1) * stepX, h - padY);
  ctx.lineTo(padX, h - padY);
  ctx.closePath();
  ctx.fillStyle = fillCol;
  ctx.fill();
}

async function pingTick() {
  if (!pingRunning) return;
  const ms = await measureHttpPingOnce();
  if (!pingRunning) return;
  const nowEl = document.getElementById("pingNowVal");
  const qualEl = document.getElementById("pingQualBadge");
  if (ms !== null) {
    pingSamples.push(ms);
    if (pingSamples.length > 26) pingSamples.shift();
    nowEl.textContent = String(ms);
    const minV = Math.min(...pingSamples);
    const avgV = Math.round(pingSamples.reduce((a, b) => a + b, 0) / pingSamples.length);
    let jitSum = 0;
    for (let i = 1; i < pingSamples.length; i++) jitSum += Math.abs(pingSamples[i] - pingSamples[i - 1]);
    const jitter = pingSamples.length > 1 ? Math.round(jitSum / (pingSamples.length - 1)) : 0;
    document.getElementById("pingMinVal").textContent = `${minV} ms`;
    document.getElementById("pingAvgVal").textContent = `${avgV} ms`;
    document.getElementById("pingJitterVal").textContent = `${jitter} ms`;
    if (ms <= 55) { qualEl.className = "pill-badge good"; qualEl.textContent = "ممتاز للألعاب"; }
    else if (ms <= 115) { qualEl.className = "pill-badge warn"; qualEl.textContent = "جيد ومستقر"; }
    else { qualEl.className = "pill-badge bad"; qualEl.textContent = "بنك مرتفع"; }
    drawPingChart();
  } else {
    nowEl.textContent = "—";
    qualEl.className = "pill-badge bad";
    qualEl.textContent = "انقطاع مؤقت";
  }
  pingTimer = setTimeout(pingTick, 1200);
}

function startLivePing() {
  if (pingRunning) return;
  pingRunning = true;
  const b = document.getElementById("btnTogglePing");
  if (b) b.textContent = "إيقاف";
  pingTick();
}

function stopLivePing() {
  pingRunning = false;
  clearTimeout(pingTimer);
  const b = document.getElementById("btnTogglePing");
  if (b) b.textContent = "تشغيل";
}

function toggleLivePing() { if (pingRunning) stopLivePing(); else startLivePing(); }

async function runSpeedTest() {
  const btn = document.getElementById("btnStartSpeed");
  const pill = document.getElementById("spdStatePill");
  const valEl = document.getElementById("spdMbpsVal");
  const fillEl = document.getElementById("spdProgFill");
  btn.disabled = true; btn.textContent = "جاري قياس السرعة...";
  pill.className = "pill-badge warn"; pill.textContent = "جاري الفحص"; fillEl.style.width = "15%";
  try {
    const chunks = [2000000, 6000000];
    let bestMbps = 0;
    for (let i = 0; i < chunks.length; i++) {
      const t0 = performance.now();
      const resp = await fetch(`https://speed.cloudflare.com/__down?bytes=${chunks[i]}&r=${Date.now()}`, { cache: "no-store" });
      if (!resp.ok) throw new Error("تعذر الوصول لسيرفر القياس");
      const buf = await resp.arrayBuffer();
      const dtSec = Math.max(0.05, (performance.now() - t0) / 1000);
      const mbps = (buf.byteLength * 8) / (dtSec * 1000000);
      bestMbps = i === 0 ? mbps : (bestMbps * 0.35 + mbps * 0.65);
      valEl.textContent = bestMbps.toFixed(1);
      fillEl.style.width = i === 0 ? "55%" : "100%";
    }
    pill.className = "pill-badge good"; pill.textContent = "اكتمل الفحص ✓";
  } catch (_) {
    pill.className = "pill-badge bad"; pill.textContent = "تعذر القياس";
    showToast("تحقق من اتصال الإنترنت ثم أعد المحاولة");
  } finally {
    btn.disabled = false; btn.textContent = "إعادة فحص السرعة";
  }
}

function openMainApp() {
  document.getElementById("loginView").style.display = "none";
  document.getElementById("appView").style.display = "block";
  if (isIosSafariNotStandalone() && !sessionStorage.getItem("haron_ios_banner_closed")) {
    document.getElementById("iosBanner").style.display = "block";
  }
  renderDashboard();
  clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(() => { if (document.visibilityState === "visible") syncNow(true); }, 90000);
}

(async function boot() {
  applyTheme(localStorage.getItem(STORE_THEME) || "dark");
  loadLocalState();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});

  const params = new URLSearchParams(location.search);
  const urlCode = (params.get("code") || params.get("agent") || "").trim().toUpperCase();
  const urlUser = (params.get("user") || params.get("u") || "").trim();
  if (isIosSafariNotStandalone()) {
    const h = document.getElementById("iosInstallHintLogin");
    if (h) h.style.display = "block";
  }
  if (urlCode && urlUser) {
    document.getElementById("loginView").style.display = "flex";
    document.getElementById("inpAgentCode").value = urlCode;
    document.getElementById("inpUsername").value = urlUser;
    try { await fetchSubscriberStatus(urlCode, urlUser); openMainApp(); return; }
    catch (e) {
      const errBox = document.getElementById("loginErrorBox");
      errBox.textContent = e.message || "تعذر الدخول التلقائي";
      errBox.style.display = "block";
      return;
    }
  }
  if (subCfg && subCfg.agentCode && subCfg.pppUser) {
    openMainApp();
    syncNow(true);
  } else {
    document.getElementById("loginView").style.display = "flex";
    if (urlCode) document.getElementById("inpAgentCode").value = urlCode;
  }
})();
