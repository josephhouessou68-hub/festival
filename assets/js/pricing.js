// Prix dans la devise du visiteur (calculés par le serveur d'après son pays) et retour de paiement.
(() => {
  const lang = document.documentElement.lang === "en" ? "en" : "fr";
  const T = lang === "en"
    ? { check: "Checking your payment…", ok: (r) => `Payment confirmed — your ticket ${r} (QR code + PDF) is on its way to your inbox.`, ko: "The payment was not completed. You have not been charged.", late: (r) => `Payment received? Your ticket ${r} will arrive by email within a few minutes.` }
    : { check: "Vérification de ton paiement…", ok: (r) => `Paiement confirmé — ton billet ${r} (QR code + PDF) arrive dans ta boîte mail.`, ko: "Le paiement n'a pas abouti. Tu n'as pas été débité.", late: (r) => `Paiement effectué ? Ton billet ${r} arrive par e-mail dans quelques minutes.` };
  const label = (p) => (p.currency === "XOF" ? `${p.label.replace(/\s*FCFA$/, "")} <small>FCFA</small>` : `${p.label} <small>${p.currency}</small>`);
  const set = (prices) => {
    document.querySelectorAll("[data-price-tier]").forEach((el) => {
      const p = prices[el.getAttribute("data-price-tier")];
      if (!p) return;
      if (el.tagName === "BUTTON" || el.tagName === "A") el.setAttribute("data-price", p.label);
      else el.innerHTML = label(p);
    });
    document.querySelectorAll("[data-price-from]").forEach((el) => { if (prices.standard) el.textContent = prices.standard.label; });
  };
  const cc = document.documentElement.dataset.cc || "";
  fetch(`/api/pricing?lang=${lang}&cc=${cc}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => d && d.prices && set(d.prices))
    .catch(() => {});

  const ref = new URLSearchParams(location.search).get("paid");
  if (ref && /^MDF-[A-Z0-9]{5}$/.test(ref)) {
    const box = document.createElement("p");
    box.className = "form-message is-success";
    box.setAttribute("role", "status");
    box.style.cssText = "max-width:720px;margin:1rem auto;text-align:center";
    box.textContent = T.check;
    const anchor = document.querySelector("main .container") || document.querySelector("main");
    if (anchor) anchor.prepend(box);
    let tries = 0;
    const poll = async () => {
      tries += 1;
      try {
        const r = await fetch(`/api/pay/status?ref=${ref}`, { cache: "no-store" });
        const d = await r.json();
        if (d.status === "paid") { box.textContent = T.ok(ref); return; }
        if (d.status === "rejected") { box.className = "form-message is-error"; box.textContent = T.ko; return; }
      } catch { /* on réessaie */ }
      if (tries < 20) setTimeout(poll, 3000);
      else box.textContent = T.late(ref);
    };
    poll();
  }
})();
