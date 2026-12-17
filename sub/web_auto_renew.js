// HARON NET SUBSCRIBER WEB — Smooth iOS Switch for Auto-Renew (Cash / Debt)
(function () {
  if (window.__haronSubAutoRenewInit) return;
  window.__haronSubAutoRenewInit = true;
  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  const CFG_KEY = "haron_sub_web_cfg_v1";
  let state = { enabled: false, kind: "renew_cash" };

  function injectCss() {
    if (document.getElementById("haronSubIosCss")) return;
    const st = document.createElement("style");
    st.id = "haronSubIosCss";
    st.textContent = `
      .hs-ios-sw{position:relative;display:inline-block;width:52px;height:31px;flex-shrink:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
      .hs-ios-sw input{opacity:0;width:0;height:0;position:absolute}
      .hs-ios-track{position:absolute;inset:0;border-radius:999px;background:rgba(148,163,184,.36);transition:background .28s cubic-bezier(.4,0,.2,1)}
      .hs-ios-knob{position:absolute;top:2px;left:2px;width:27px;height:27px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.32);transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
      .hs-ios-sw input:checked + .hs-ios-track{background:#34C759}
      .hs-ios-sw input:checked + .hs-ios-track .hs-ios-knob{transform:translateX(21px)}
      .hs-seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;background:rgba(15,23,42,.55);padding:4px;border-radius:13px;margin-top:10px;border:1px solid rgba(148,163,184,.16)}
      .hs-seg button{border:none;border-radius:10px;padding:8px 10px;font-weight:800;font-size:12.5px;cursor:pointer;color:#94A3B8;background:transparent;transition:all .24s cubic-bezier(.4,0,.2,1)}
      .hs-seg button.active{background:#34C759;color:#041A12;box-shadow:0 3px 10px rgba(52,199,89,.35)}
      .hs-auto-card{margin:12px auto;width:min(94%,460px);background:rgba(15,23,42,.88);color:#F8FAFC;border:1px solid rgba(56,189,248,.28);border-radius:18px;padding:13px 14px;direction:rtl;box-shadow:0 8px 24px rgba(0,0,0,.25)}
    `;
    document.head.appendChild(st);
  }

  function getSubId() {
    try {
      const c = JSON.parse(localStorage.getItem(CFG_KEY) || "null");
      if (c && c.agentCode && c.pppUser) return { agentCode: String(c.agentCode).trim().toUpperCase(), username: String(c.pppUser).trim() };
    } catch (_) {}
    return null;
  }

  async function syncRemote(action = "get", patch = null) {
    const id = getSubId();
    if (!id) return;
    const body = Object.assign({ agentCode: id.agentCode, username: id.username, action }, patch || {});
    try {
      const r = await fetch(WORKER + "/api/sub/auto-renew", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => null);
      if (j && j.ok && j.autoRenew) {
        state = { enabled: !!j.autoRenew.enabled, kind: j.autoRenew.kind === "renew_debt" ? "renew_debt" : "renew_cash" };
        renderCard();
        if (action === "set" && typeof showToast === "function") {
          showToast(state.enabled ? `✓ تم تفعيل التجديد التلقائي (${state.kind === "renew_debt" ? "بالدين" : "كاش"})` : "تم إيقاف التجديد التلقائي");
        }
      }
    } catch (_) {}
  }

  function renderCard() {
    if (!getSubId()) return;
    injectCss();
    let card = document.getElementById("haronSubAutoRenewCard");
    if (!card) {
      card = document.createElement("div");
      card.id = "haronSubAutoRenewCard";
      card.className = "hs-auto-card";
      const anchor = document.querySelector("main") || document.body;
      anchor.appendChild(card);
    }
    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
        <div>
          <b style="font-size:13.5px;display:block">🔄 تجديد الاشتراك تلقائياً</b>
          <small style="color:#94A3B8;font-size:11.5px">يُرسل طلب تجديد للوكيل تلقائياً فور انتهاء الاشتراك</small>
        </div>
        <label class="hs-ios-sw"><input type="checkbox" id="hsAutoSw" ${state.enabled ? "checked" : ""}><span class="hs-ios-track"><span class="hs-ios-knob"></span></span></label>
      </div>
      <div class="hs-seg" style="opacity:${state.enabled ? "1" : ".48"};pointer-events:${state.enabled ? "auto" : "none"}">
        <button type="button" id="hsKindCash" class="${state.kind === "renew_cash" ? "active" : ""}">💵 كاش (نقدي)</button>
        <button type="button" id="hsKindDebt" class="${state.kind === "renew_debt" ? "active" : ""}">💳 بالدين (آجل)</button>
      </div>
    `;
    document.getElementById("hsAutoSw").onchange = (e) => syncRemote("set", { enabled: e.target.checked, kind: state.kind });
    document.getElementById("hsKindCash").onclick = () => syncRemote("set", { enabled: true, kind: "renew_cash" });
    document.getElementById("hsKindDebt").onclick = () => syncRemote("set", { enabled: true, kind: "renew_debt" });
  }

  function boot() {
    if (!getSubId()) return;
    renderCard();
    syncRemote("get");
  }
  setTimeout(boot, 1600);
  setInterval(() => { if (getSubId() && !document.getElementById("haronSubAutoRenewCard")) boot(); }, 6000);
})();
