// HARON NET SUBSCRIBER WEB — Closed-Tab Web Push Client
(function () {
  if (window.__haronSubWebPushInit) return;
  window.__haronSubWebPushInit = true;

  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  const CFG_KEY = "haron_sub_web_cfg_v1";
  const DISMISS_KEY = "haron_sub_push_dismissed_v1";

  function b64ToUint8(b64) {
    const pad = "=".repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function readSubIdentity() {
    try {
      const cfg = JSON.parse(localStorage.getItem(CFG_KEY) || "null");
      if (cfg && cfg.agentCode && cfg.pppUser) {
        return { agentCode: String(cfg.agentCode).trim().toUpperCase(), username: String(cfg.pppUser).trim() };
      }
    } catch (_) {}
    return null;
  }

  async function subscribeSub(interactive = false) {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      if (interactive) alert("متصفحك لا يدعم الإشعارات الفورية (على الآيفون: اضغط مشاركة ثم إضافة إلى الشاشة الرئيسية أولاً).");
      return false;
    }
    let perm = Notification.permission;
    if (perm === "default" && interactive) {
      perm = await Notification.requestPermission();
    }
    if (perm !== "granted") return false;

    const id = readSubIdentity();
    if (!id) return false;
    try {
      const reg = await navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" });
      await navigator.serviceWorker.ready;
      const vr = await fetch(WORKER + "/api/push/vapid-key", { cache: "no-store" });
      const vj = await vr.json().catch(() => null);
      if (!vj || !vj.ok || !vj.publicKey) return false;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: b64ToUint8(vj.publicKey),
        });
      }
      const res = await fetch(WORKER + "/api/push/sub/register", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          agentCode: id.agentCode,
          username: id.username,
          subscription: sub.toJSON(),
        }),
      });
      const out = await res.json().catch(() => null);
      if (out && out.ok) {
        hideBanner();
        if (interactive && typeof showToast === "function") showToast("✓ تم تفعيل الإشعارات الفورية بنجاح");
        return true;
      }
    } catch (_) {}
    return false;
  }

  function hideBanner() {
    const el = document.getElementById("haronSubPushBanner");
    if (el) el.remove();
  }

  function maybeShowBanner() {
    if (!("Notification" in window) || !("PushManager" in window)) return;
    if (Notification.permission !== "default") return;
    if (sessionStorage.getItem(DISMISS_KEY) === "1") return;
    if (!readSubIdentity()) return;
    if (document.getElementById("haronSubPushBanner")) return;
    const bar = document.createElement("div");
    bar.id = "haronSubPushBanner";
    bar.style.cssText = "position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:9999;width:min(94vw,440px);background:#0F172A;color:#F8FAFC;border:1px solid rgba(56,189,248,.55);border-radius:16px;padding:11px 13px;box-shadow:0 14px 36px rgba(0,0,0,.55);display:flex;align-items:center;gap:10px;direction:rtl;font-size:12.5px;";
    bar.innerHTML = `
      <div style="flex:1;line-height:1.5">
        <b style="color:#38BDF8">🔔 إشعارات الشبكة الفورية</b>
        <div style="color:#CBD5E1;font-size:11.5px">فعّلها لتصلك تنبيهات الوكيل والرد على طلباتك حتى لو أغلقت المتصفح.</div>
      </div>
      <button type="button" id="haronSubPushEnableBtn" style="background:#10B981;color:#041A12;border:none;border-radius:11px;padding:8px 12px;font-weight:800;font-size:12px;cursor:pointer;white-space:nowrap">تفعيل</button>
      <button type="button" id="haronSubPushCloseBtn" style="background:transparent;border:none;color:#94A3B8;font-size:16px;cursor:pointer;padding:2px 4px">✕</button>
    `;
    document.body.appendChild(bar);
    document.getElementById("haronSubPushEnableBtn").onclick = () => subscribeSub(true);
    document.getElementById("haronSubPushCloseBtn").onclick = () => {
      sessionStorage.setItem(DISMISS_KEY, "1");
      hideBanner();
    };
  }

  window.HaronSubWebPush = { enable: () => subscribeSub(true), sync: () => subscribeSub(false) };

  function tick() {
    if (!readSubIdentity()) return;
    if (window.Notification && Notification.permission === "granted") subscribeSub(false);
    else maybeShowBanner();
  }
  setTimeout(tick, 1800);
  setInterval(tick, 12000);
})();
