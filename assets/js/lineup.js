(() => {
  const form = document.getElementById("lineup-form");
  if (!form) return;
  const msg = document.getElementById("lineup-msg");
  const EN = form.dataset.lang === "en";
  const KEY = "mfb_lineup_device";
  const say = (text, ok) => {
    msg.textContent = text;
    msg.className = "form-message" + (ok ? " is-success" : " account-error");
    msg.hidden = false;
  };
  const lock = () => {
    form.querySelector(".form-submit").disabled = true;
    form.querySelector("input[name=artiste]").disabled = true;
  };
  let deviceId = "";
  try {
    deviceId = localStorage.getItem(KEY) || "";
    if (!deviceId) {
      deviceId = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^A-Za-z0-9_-]/g, "").padEnd(24, "x");
    }
  } catch { /* stockage indisponible */ }
  try {
    if (localStorage.getItem(KEY + "_done")) { lock(); say(EN ? "You have already made your suggestion. Thank you!" : "Tu as déjà fait ta proposition. Merci !", true); }
  } catch { /* ignoré */ }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(form).entries());
    body.deviceId = deviceId;
    const btn = form.querySelector(".form-submit");
    btn.disabled = true;
    try {
      const response = await fetch("/api/lineup/propose", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (response.ok || response.status === 409) {
        try { localStorage.setItem(KEY, deviceId); localStorage.setItem(KEY + "_done", "1"); } catch { /* ignoré */ }
        lock();
        say(response.ok ? (EN ? "Thank you! Your suggestion has been sent." : "Merci ! Ta proposition a bien été envoyée.") : (EN ? "You have already made your suggestion. Thank you!" : data.error), true);
        return;
      }
      say(EN ? "Could not send. Please try again." : data.error || "Envoi impossible.", false);
    } catch {
      say(EN ? "Connection failed. Please try again." : "Connexion impossible. Réessaie.", false);
    }
    btn.disabled = false;
  });
})();
