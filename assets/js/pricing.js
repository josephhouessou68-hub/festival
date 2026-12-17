// Version internationale : prix dans la devise du visiteur (calculés par le serveur) et retour de paiement.
(() => {
  const set = (prices) => {
    document.querySelectorAll("[data-price-tier]").forEach((el) => {
      const p = prices[el.getAttribute("data-price-tier")];
      if (!p) return;
      if (el.tagName === "BUTTON" || el.tagName === "A") {
        el.setAttribute("data-price", p.label);
      } else {
        el.innerHTML = `${p.label} <small>${p.currency}</small>`;
      }
    });
    document.querySelectorAll("[data-price-from]").forEach((el) => {
      if (prices.standard) el.textContent = prices.standard.label;
    });
  };
  fetch("/api/pricing?lang=en", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => d && d.prices && set(d.prices))
    .catch(() => {});

  const ref = new URLSearchParams(location.search).get("paid");
  if (ref && /^MDF-[A-Z0-9]{5}$/.test(ref)) {
    const box = document.createElement("p");
    box.className = "form-message is-success";
    box.setAttribute("role", "status");
    box.style.cssText = "max-width:720px;margin:1rem auto;text-align:center";
    box.textContent = "Checking your payment…";
    const anchor = document.querySelector("main .container") || document.querySelector("main");
    if (anchor) anchor.prepend(box);
    let tries = 0;
    const poll = async () => {
      tries += 1;
      try {
        const r = await fetch(`/api/pay/status?ref=${ref}`, { cache: "no-store" });
        const d = await r.json();
        if (d.status === "paid") { box.textContent = `Payment confirmed — your ticket ${ref} (QR code + PDF) is on its way to your inbox.`; return; }
        if (d.status === "rejected") { box.className = "form-message is-error"; box.textContent = "The payment was not completed. You have not been charged."; return; }
      } catch { /* on réessaie */ }
      if (tries < 20) setTimeout(poll, 3000);
      else box.textContent = `Payment received? Your ticket ${ref} will arrive by email within a few minutes.`;
    };
    poll();
  }
})();
