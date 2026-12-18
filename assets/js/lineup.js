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
    const idleLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = EN ? "Sending…" : "Envoi en cours…";
    btn.setAttribute("aria-busy", "true");
    try {
      const response = await fetch("/api/lineup/propose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok || response.status === 409) {
        try { localStorage.setItem(KEY, deviceId); localStorage.setItem(KEY + "_done", "1"); } catch { /* ignoré */ }
        lock();
        if (!response.ok) {
          say(EN ? "You have already made your suggestion. Thank you!" : data.error, true);
        } else if (data.mailSent === false) {
          say(EN ? "Your suggestion was saved, but the email notification is pending." : "Ta proposition est enregistrée, mais la notification par e-mail est en attente.", true);
        } else {
          say(EN ? "Thank you! Your suggestion has been sent." : "Merci ! Ta proposition a bien été envoyée.", true);
        }
        return;
      }
      say(EN ? "Could not send. Please try again." : data.error || "Envoi impossible.", false);
    } catch (error) {
      say(error.name === "TimeoutError"
        ? (EN ? "The server is taking too long to respond. Your suggestion may have been saved; please try again." : "Le serveur met trop de temps à répondre. Ta proposition a peut-être été enregistrée ; réessaie dans un instant.")
        : (EN ? "Connection failed. Please try again." : "Connexion impossible. Réessaie."), false);
    }
    btn.textContent = idleLabel;
    btn.removeAttribute("aria-busy");
    btn.disabled = false;
  });
})();
