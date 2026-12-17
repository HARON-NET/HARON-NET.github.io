// HARON NET SUBSCRIBER WEB — Full Visual & Layout Parity with HARON NET Android App
(function () {
  if (window.__haronSubAppParityV1) return;
  window.__haronSubAppParityV1 = true;

  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  let autoState = { enabled: false, kind: "renew_cash" };
  let autoLoadedKey = "";
  let pingHistory = [];
  let pingBusy = false;
  let isApplying = false;
  let rafQueued = false;

  function injectStyles() {
    if (document.getElementById("haronSubAppParityCss")) return;
    const st = document.createElement("style");
    st.id = "haronSubAppParityCss";
    st.textContent = `
      .h-hero-legacy-hide { display: none !important; }
      .h-strip-hide { display: none !important; }

      /* منتصف البطاقة الرئيسية مطابق لتطبيق الأندرويد: الاسم والتاريخ يميناً + الحلقة الدائرية يساراً */
      .h-hero-app-mid {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        margin: 14px 0 18px 0;
        direction: rtl;
      }
      .h-hero-app-info {
        flex: 1;
        min-width: 0;
        text-align: right;
      }
      .h-hero-app-name {
        font-size: 23px;
        font-weight: 900;
        color: #0B192C;
        line-height: 1.25;
        margin: 0 0 4px 0;
        word-break: break-word;
      }
      .h-hero-app-user {
        display: inline-block;
        font-size: 14px;
        font-weight: 800;
        color: rgba(11, 25, 44, 0.72);
        direction: ltr;
        margin-bottom: 12px;
        cursor: pointer;
      }
      .h-hero-app-exp-lbl {
        font-size: 12px;
        font-weight: 700;
        color: rgba(11, 25, 44, 0.62);
        margin-bottom: 2px;
      }
      .h-hero-app-exp-val {
        font-size: 17px;
        font-weight: 900;
        color: #0B192C;
        direction: ltr;
        display: inline-block;
        letter-spacing: 0.3px;
      }

      /* الحلقة الدائرية لعدد الأيام المتبقية */
      .h-hero-ring-box {
        position: relative;
        width: 118px;
        height: 118px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .h-hero-ring-svg {
        width: 118px;
        height: 118px;
        transform: rotate(-90deg);
      }
      .h-hero-ring-center {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
      }
      .h-hero-ring-num {
        font-size: 28px;
        font-weight: 900;
        color: #0B192C;
        line-height: 1.05;
        font-variant-numeric: tabular-nums;
      }
      .h-hero-ring-sub {
        font-size: 11.5px;
        font-weight: 800;
        color: rgba(11, 25, 44, 0.7);
        margin-top: 2px;
      }

      /* بطاقة تجديد الاشتراك تلقائياً (iOS Switch + كاش / بالدين) */
      .hs-auto-card {
        width: 100%;
        box-sizing: border-box;
        margin: 12px 0;
        background: rgba(20, 30, 44, 0.92);
        color: #F8FAFC;
        border: 1px solid rgba(56, 189, 248, 0.28);
        border-radius: 22px;
        padding: 14px;
        direction: rtl;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
      }
      .hs-ios-sw {
        position: relative;
        display: inline-block;
        width: 52px;
        height: 31px;
        flex-shrink: 0;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
        direction: ltr;
      }
      .hs-ios-sw input { opacity: 0; width: 0; height: 0; position: absolute; }
      .hs-ios-track {
        position: absolute;
        inset: 0;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.38);
        transition: background .28s cubic-bezier(.4, 0, .2, 1);
      }
      .hs-ios-knob {
        position: absolute;
        top: 2px;
        left: 2px;
        width: 27px;
        height: 27px;
        border-radius: 50%;
        background: #fff;
        box-shadow: 0 2px 6px rgba(0, 0, 0, .32);
        transition: transform .3s cubic-bezier(.34, 1.56, .64, 1);
      }
      .hs-ios-sw input:checked + .hs-ios-track { background: #34C759; }
      .hs-ios-sw input:checked + .hs-ios-track .hs-ios-knob { transform: translateX(21px); }
      .hs-seg {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
        background: rgba(10, 17, 27, 0.72);
        padding: 4px;
        border-radius: 14px;
        margin-top: 12px;
        border: 1px solid rgba(148, 163, 184, 0.14);
      }
      .hs-seg button {
        border: none;
        border-radius: 11px;
        padding: 9px 10px;
        font-weight: 800;
        font-size: 13px;
        cursor: pointer;
        color: #94A3B8;
        background: transparent;
        transition: all .24s cubic-bezier(.4, 0, .2, 1);
      }
      .hs-seg button.active {
        background: #34C759;
        color: #041A12;
        box-shadow: 0 3px 10px rgba(52, 199, 89, 0.32);
      }

      /* تنسيق بطاقة التواصل مع الإدارة بزرّين عريضين مثل التطبيق */
      .h-contact-2col {
        display: grid !important;
        grid-template-columns: 1fr 1fr !important;
        gap: 10px !important;
        width: 100% !important;
      }
      .h-contact-2col > button,
      .h-contact-2col > a {
        width: 100% !important;
        justify-content: center !important;
        padding: 11px 10px !important;
        border-radius: 999px !important;
      }

      /* بطاقة استجابة الشبكة والبنك (Live Ping) */
      .hs-ping-card {
        width: 100%;
        box-sizing: border-box;
        margin: 12px 0;
        background: rgba(20, 30, 44, 0.92);
        color: #F8FAFC;
        border: 1px solid rgba(148, 163, 184, 0.16);
        border-radius: 22px;
        padding: 15px 14px;
        direction: rtl;
      }
      .hs-ping-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 10px;
      }
      .hs-ping-badge {
        padding: 4px 11px;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 800;
      }
      .hs-ping-refresh {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(30, 41, 59, 0.85);
        color: #7DD3FC;
        font-size: 16px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .hs-ping-chart {
        width: 100%;
        height: 76px;
        border-radius: 14px;
        background: rgba(10, 17, 27, 0.65);
        border: 1px solid rgba(148, 163, 184, 0.12);
        overflow: hidden;
        margin-top: 8px;
      }

      /* دعم الوضع الفاتح إن فعّله المشترك */
      html[data-theme="light"] .hs-auto-card,
      body.light .hs-auto-card,
      html[data-theme="light"] .hs-ping-card,
      body.light .hs-ping-card {
        background: #FFFFFF;
        color: #0F172A;
        border-color: rgba(15, 23, 42, 0.12);
      }
      html[data-theme="light"] .hs-seg,
      body.light .hs-seg,
      html[data-theme="light"] .hs-ping-chart,
      body.light .hs-ping-chart {
        background: #F1F5F9;
      }
    `;
    document.head.appendChild(st);
  }

  function notify(msg) {
    if (typeof window.showToast === "function") window.showToast(msg);
    else if (typeof window.toast === "function") window.toast(msg);
  }

  function copyText(txt, label) {
    if (!txt) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => notify(label || ("تم النسخ: " + txt))).catch(() => {});
    }
  }

  function findSubIdentity(heroCard) {
    // 1) البحث في localStorage عن أي إعداد يحتوي كود الشبكة واسم المستخدم
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        const v = localStorage.getItem(k);
        if (!v || v[0] !== "{") continue;
        try {
          const o = JSON.parse(v);
          const code = String(o.agentCode || o.code || "").trim().toUpperCase();
          const user = String(o.pppUser || o.username || o.user || "").trim();
          if (code && user) return { agentCode: code, username: user };
        } catch (_) {}
      }
    } catch (_) {}

    // 2) القراءة الاحتياطية مباشرةً من واجهة الصفحة
    const allTxt = (heroCard ? heroCard.innerText : document.body.innerText) || "";
    const um = allTxt.match(/@([A-Za-z0-9._-]+)/);
    const cm = allTxt.match(/\b([A-Z0-9]{5,10})\b/);
    if (um && cm) return { agentCode: cm[1].toUpperCase(), username: um[1] };
    return null;
  }

  function findHomeStructure() {
    const btns = Array.from(document.querySelectorAll("button, a"));
    const renewBtn = btns.find((b) => (b.textContent || "").includes("طلب تجديد مباشر") && b.offsetParent !== null);
    if (!renewBtn) return null;

    let heroCard = renewBtn.parentElement;
    while (heroCard && heroCard !== document.body) {
      const txt = heroCard.textContent || "";
      if (txt.includes("تاريخ الانتهاء") && txt.includes("طلب تجديد مباشر")) {
        const parent = heroCard.parentElement;
        if (parent && parent.children.length >= 3) {
          break;
        }
      }
      heroCard = heroCard.parentElement;
    }
    if (!heroCard || !heroCard.parentElement) return null;

    const homePane = heroCard.parentElement;
    const kids = Array.from(homePane.children);
    const statusStrip = kids.find((el) => el !== heroCard && /الجلسة نشطة|آخر تحديث/.test(el.textContent || "") && (el.textContent || "").length < 120);
    const reqsCard = kids.find((el) => el !== heroCard && (el.textContent || "").includes("آخر طلباتك المرسلة للوكيل"));
    const statsGrid = kids.find((el) => el !== heroCard && (el.textContent || "").includes("الباقة الحالية") && (el.textContent || "").includes("مدة الجلسة"));
    const contactCard = kids.find((el) => el !== heroCard && ((el.textContent || "").includes("تواصل سريع مع الإدارة") || (el.textContent || "").includes("التواصل مع الإدارة") || (el.textContent || "").includes("واتساب الوكيل")));

    return { homePane, heroCard, statusStrip, reqsCard, statsGrid, contactCard };
  }

  function extractHeroData(heroCard) {
    const raw = (heroCard.innerText || "").replace(/\r/g, "");
    const lines = raw.split("\n").map((s) => s.trim()).filter(Boolean);

    const expM = raw.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const expDate = expM ? expM[1] : "—";

    const userM = raw.match(/@([A-Za-z0-9._-]+)/);
    const username = userM ? "@" + userM[1] : "";

    let daysNum = 0;
    let daysSub = "يوم متبقٍ";
    const dm = raw.match(/(-?\d+)\s*يوم/);
    if (dm) {
      daysNum = parseInt(dm[1], 10);
      if (daysNum < 0) daysSub = "منتهي";
      else if (daysNum === 0) daysSub = "ينتهي اليوم";
    } else if (raw.includes("منتهي")) {
      daysNum = 0;
      daysSub = "منتهي";
    }

    let name = "";
    if (username) {
      const idx = lines.findIndex((l) => l.includes(username));
      if (idx > 0) {
        for (let k = idx - 1; k >= 0; k--) {
          if (lines[k].length > 1 && !/متصل|غير متصل|منتهي|^[A-Z0-9]{4,10}$/.test(lines[k])) {
            name = lines[k];
            break;
          }
        }
      }
    }
    if (!name) name = "المشترك";
    return { name, username, expDate, daysNum, daysSub };
  }

  function upgradeHeroCard(heroCard) {
    const kids = Array.from(heroCard.children).filter((el) => !el.classList.contains("h-hero-app-mid"));
    if (kids.length < 3) return;

    const data = extractHeroData(heroCard);
    // أول عنصر = شارات الحالة والكود، آخر عنصر = أزرار طلب التجديد وبلاغ الانقطاع
    const topBar = kids[0];
    const bottomBtns = kids[kids.length - 1];
    for (let i = 1; i < kids.length - 1; i++) {
      kids[i].classList.add("h-hero-legacy-hide");
    }

    let mid = heroCard.querySelector(":scope > .h-hero-app-mid");
    if (!mid) {
      mid = document.createElement("div");
      mid.className = "h-hero-app-mid";
      heroCard.insertBefore(mid, bottomBtns);
    }

    const stamp = `${data.name}|${data.username}|${data.expDate}|${data.daysNum}|${data.daysSub}`;
    if (mid.dataset.stamp === stamp) return;
    mid.dataset.stamp = stamp;

    const r = 49;
    const circ = 2 * Math.PI * r;
    const pct = Math.max(0, Math.min(1, data.daysNum / 30));
    const offset = circ * (1 - pct);
    const ringCol = data.daysNum <= 2 ? "#DC2626" : "#0D2238";

    mid.innerHTML = `
      <div class="h-hero-app-info">
        <div class="h-hero-app-name"></div>
        <div class="h-hero-app-user" title="اضغط لنسخ اليوزر"></div>
        <div class="h-hero-app-exp-lbl">تاريخ الانتهاء</div>
        <div class="h-hero-app-exp-val"></div>
      </div>
      <div class="h-hero-ring-box">
        <svg class="h-hero-ring-svg" viewBox="0 0 118 118">
          <circle cx="59" cy="59" r="${r}" fill="none" stroke="rgba(13,34,56,0.14)" stroke-width="9"></circle>
          <circle cx="59" cy="59" r="${r}" fill="none" stroke="${ringCol}" stroke-width="9"
            stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"></circle>
        </svg>
        <div class="h-hero-ring-center">
          <span class="h-hero-ring-num">${data.daysNum}</span>
          <span class="h-hero-ring-sub">${data.daysSub}</span>
        </div>
      </div>
    `;
    mid.querySelector(".h-hero-app-name").textContent = data.name;
    const uEl = mid.querySelector(".h-hero-app-user");
    uEl.textContent = data.username;
    uEl.onclick = () => copyText(data.username.replace(/^@/, ""), "تم نسخ اسم المستخدم ✓");
    mid.querySelector(".h-hero-app-exp-val").textContent = data.expDate;
  }

  function polishStatsGrid(statsGrid) {
    if (!statsGrid || statsGrid.dataset.haronPolished === "1") return;
    statsGrid.dataset.haronPolished = "1";
    const tiles = Array.from(statsGrid.children);
    tiles.forEach((tile) => {
      const txt = tile.textContent || "";
      if (txt.includes("الدين المسجّل")) {
        tile.querySelectorAll("*").forEach((n) => {
          if (n.children.length === 0 && n.textContent.trim() === "الدين المسجّل") {
            n.textContent = "الدين (غير واصل)";
          }
        });
      }
      if (txt.includes("عنوان الآيبي")) {
        tile.style.cursor = "pointer";
        tile.querySelectorAll("*").forEach((n) => {
          if (n.children.length === 0 && n.textContent.includes("عنوان الآيبي")) {
            n.textContent = "عنوان الآيبي (اضغط للنسخ)";
          }
        });
        tile.addEventListener("click", () => {
          const m = (tile.textContent || "").match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/);
          if (m) copyText(m[0], "تم نسخ عنوان الآيبي: " + m[0]);
        });
      }
    });
  }

  function polishContactCard(contactCard) {
    if (!contactCard || contactCard.dataset.haronPolished === "1") return;
    contactCard.dataset.haronPolished = "1";
    contactCard.querySelectorAll("*").forEach((n) => {
      if (n.children.length === 0) {
        const t = n.textContent.trim();
        if (t === "تواصل سريع مع الإدارة") n.textContent = "التواصل مع الإدارة";
        else if (t === "دعم فني وتجديد فوري") n.textContent = "محدّث لحظياً";
        else if (t === "اتصال هاتفي") n.textContent = "اتصال مباشر";
      }
    });
    const btns = Array.from(contactCard.querySelectorAll("button, a"));
    const copyBtn = btns.find((b) => (b.textContent || "").includes("نسخ اليوزر"));
    if (copyBtn) copyBtn.style.display = "none";
    const waBtn = btns.find((b) => (b.textContent || "").includes("واتساب"));
    if (waBtn && waBtn.parentElement) {
      waBtn.parentElement.classList.add("h-contact-2col");
    }
  }

  async function syncAutoRenew(heroCard, action = "get", patch = null) {
    const id = findSubIdentity(heroCard);
    if (!id) return;
    const key = id.agentCode + ":" + id.username;
    const body = Object.assign({ agentCode: id.agentCode, username: id.username, action }, patch || {});
    try {
      const r = await fetch(WORKER + "/api/sub/auto-renew", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => null);
      if (j && j.ok && j.autoRenew) {
        autoState = {
          enabled: !!j.autoRenew.enabled,
          kind: j.autoRenew.kind === "renew_debt" ? "renew_debt" : "renew_cash",
        };
        autoLoadedKey = key;
        renderAutoRenewCard(heroCard);
        if (action === "set") {
          notify(autoState.enabled
            ? `✓ تم تفعيل التجديد التلقائي (${autoState.kind === "renew_debt" ? "بالدين" : "كاش"})`
            : "تم إيقاف التجديد التلقائي");
        }
      }
    } catch (_) {}
  }

  function ensureAutoRenewCard(heroCard) {
    let card = document.getElementById("haronSubAutoRenewCard");
    if (!card) {
      card = document.createElement("div");
      card.id = "haronSubAutoRenewCard";
      card.className = "hs-auto-card";
    }
    renderAutoRenewCard(heroCard, card);
    const id = findSubIdentity(heroCard);
    if (id && autoLoadedKey !== id.agentCode + ":" + id.username) {
      autoLoadedKey = id.agentCode + ":" + id.username;
      syncAutoRenew(heroCard, "get");
    }
    return card;
  }

  function renderAutoRenewCard(heroCard, cardEl) {
    const card = cardEl || document.getElementById("haronSubAutoRenewCard");
    if (!card) return;
    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
        <div style="flex:1;min-width:0">
          <b style="font-size:14.5px;display:block">🔄 تجديد الاشتراك تلقائياً</b>
          <small style="color:#94A3B8;font-size:11.5px;display:block;margin-top:2px">إرسال طلب تجديد تلقائي للوكيل فور انتهاء الاشتراك</small>
        </div>
        <label class="hs-ios-sw">
          <input type="checkbox" id="hsAutoSw" ${autoState.enabled ? "checked" : ""}>
          <span class="hs-ios-track"><span class="hs-ios-knob"></span></span>
        </label>
      </div>
      <div class="hs-seg" style="opacity:${autoState.enabled ? "1" : ".48"};pointer-events:${autoState.enabled ? "auto" : "none"}">
        <button type="button" id="hsKindCash" class="${autoState.kind !== "renew_debt" ? "active" : ""}">💵 كاش (نقدي)</button>
        <button type="button" id="hsKindDebt" class="${autoState.kind === "renew_debt" ? "active" : ""}">💳 بالدين (آجل)</button>
      </div>
    `;
    const sw = card.querySelector("#hsAutoSw");
    const bc = card.querySelector("#hsKindCash");
    const bd = card.querySelector("#hsKindDebt");
    if (sw) sw.onchange = (e) => { autoState.enabled = e.target.checked; renderAutoRenewCard(heroCard, card); syncAutoRenew(heroCard, "set", { enabled: autoState.enabled, kind: autoState.kind }); };
    if (bc) bc.onclick = () => { autoState.kind = "renew_cash"; renderAutoRenewCard(heroCard, card); syncAutoRenew(heroCard, "set", { enabled: true, kind: "renew_cash" }); };
    if (bd) bd.onclick = () => { autoState.kind = "renew_debt"; renderAutoRenewCard(heroCard, card); syncAutoRenew(heroCard, "set", { enabled: true, kind: "renew_debt" }); };
  }

  function drawPingChart(card) {
    const svg = card.querySelector("#hsPingSvg");
    const avgEl = card.querySelector("#hsPingAvg");
    const badge = card.querySelector("#hsPingBadge");
    if (!svg || !avgEl || !badge) return;

    const valid = pingHistory.filter((v) => v > 0);
    if (!valid.length) {
      avgEl.textContent = "المعدل: —";
      badge.textContent = "جاري الفحص";
      badge.style.background = "rgba(148,163,184,0.2)";
      badge.style.color = "#CBD5E1";
      return;
    }
    const avg = Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);
    const last = valid[valid.length - 1];
    avgEl.textContent = `المعدل: ${avg} ms`;

    const col = last < 120 ? "#10B981" : (last < 260 ? "#F59E0B" : "#EF4444");
    badge.textContent = last < 120 ? `${last} ms · مستقر` : (last < 260 ? `${last} ms · متوسط` : `${last} ms · مرتفع`);
    badge.style.background = last < 120 ? "rgba(16,185,129,0.18)" : (last < 260 ? "rgba(245,158,11,0.18)" : "rgba(239,68,68,0.18)");
    badge.style.color = col;

    const maxV = Math.max(120, ...valid) * 1.15;
    const pts = valid.map((v, i) => {
      const x = valid.length === 1 ? 150 : (i / (valid.length - 1)) * 300;
      const y = 70 - Math.min(60, (v / maxV) * 58);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const linePts = valid.length === 1 ? `0,${pts[0].split(",")[1]} 300,${pts[0].split(",")[1]}` : pts.join(" ");
    const areaPts = `0,76 ${linePts} 300,76`;
    svg.innerHTML = `
      <defs>
        <linearGradient id="hsPingGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${col}" stop-opacity="0.38"></stop>
          <stop offset="100%" stop-color="${col}" stop-opacity="0.02"></stop>
        </linearGradient>
      </defs>
      <polygon points="${areaPts}" fill="url(#hsPingGrad)"></polygon>
      <polyline points="${linePts}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></polyline>
    `;
  }

  async function measurePing(card) {
    if (pingBusy || !card) return;
    pingBusy = true;
    try {
      for (let i = 0; i < (pingHistory.length === 0 ? 4 : 1); i++) {
        const t0 = performance.now();
        await fetch(WORKER + "/api/push/vapid-key?t=" + Date.now(), { cache: "no-store" });
        const ms = Math.max(5, Math.round(performance.now() - t0));
        pingHistory.push(ms);
        if (pingHistory.length > 14) pingHistory.shift();
        drawPingChart(card);
        if (i < 3) await new Promise((r) => setTimeout(r, 260));
      }
    } catch (_) {
      const badge = card.querySelector("#hsPingBadge");
      if (badge) {
        badge.textContent = "منقطع";
        badge.style.background = "rgba(239,68,68,0.2)";
        badge.style.color = "#F87171";
      }
    } finally {
      pingBusy = false;
    }
  }

  function ensurePingCard() {
    let card = document.getElementById("haronSubLivePingCard");
    if (!card) {
      card = document.createElement("div");
      card.id = "haronSubLivePingCard";
      card.className = "hs-ping-card";
      card.innerHTML = `
        <div class="hs-ping-head">
          <div>
            <b style="font-size:14.5px;display:block">استجابة الشبكة والبنك</b>
            <small style="color:#94A3B8;font-size:11.5px" dir="ltr">HARON Cloud · Live RTT</small>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <span id="hsPingBadge" class="hs-ping-badge">جاري الفحص</span>
            <button type="button" id="hsPingRefreshBtn" class="hs-ping-refresh" title="فحص الاستجابة">↻</button>
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;color:#CBD5E1">
          <span id="hsPingAvg">المعدل: —</span>
          <span style="color:#94A3B8;font-size:11px">ms</span>
        </div>
        <div class="hs-ping-chart">
          <svg id="hsPingSvg" viewBox="0 0 300 76" preserveAspectRatio="none" style="width:100%;height:100%;display:block"></svg>
        </div>
      `;
      card.querySelector("#hsPingRefreshBtn").onclick = () => measurePing(card);
      setTimeout(() => measurePing(card), 500);
    }
    return card;
  }

  function applyParity() {
    if (isApplying) return;
    const s = findHomeStructure();
    if (!s) return;

    isApplying = true;
    try {
      injectStyles();
      upgradeHeroCard(s.heroCard);
      if (s.statusStrip) s.statusStrip.classList.add("h-strip-hide");
      if (s.statsGrid) polishStatsGrid(s.statsGrid);
      if (s.contactCard) polishContactCard(s.contactCard);

      const autoCard = ensureAutoRenewCard(s.heroCard);
      const pingCard = ensurePingCard();

      // ترتيب مطابق تماماً لتطبيق HARON NET:
      // 1) البطاقة الرئيسية -> 2) التجديد التلقائي -> 3) بطاقات 2x2 -> 4) التواصل -> 5) استجابة الشبكة -> 6) آخر الطلبات
      const ordered = [s.heroCard, autoCard, s.statsGrid, s.contactCard, pingCard, s.reqsCard].filter(Boolean);
      for (let i = 1; i < ordered.length; i++) {
        const prev = ordered[i - 1];
        const curr = ordered[i];
        if (prev.nextElementSibling !== curr) {
          prev.insertAdjacentElement("afterend", curr);
        }
      }
    } finally {
      isApplying = false;
    }
  }

  function schedule() {
    if (rafQueued || isApplying) return;
    rafQueued = true;
    requestAnimationFrame(() => {
      rafQueued = false;
      applyParity();
    });
  }

  const obs = new MutationObserver(schedule);
  if (document.body) obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  setTimeout(applyParity, 400);
  setTimeout(applyParity, 1500);
  setInterval(applyParity, 4000);
})();
