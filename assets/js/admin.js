(() => {
  const $ = (id) => document.getElementById(id);
  const KEY = "mfb_staff";
  const state = { token: "", stream: null, timer: null, busy: false, last: "", lastAt: 0, detector: null };

  const fmtTime = (value) => (value ? new Date(value).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Porto-Novo" }) : "");
  const nice = (ticket) => [ticket.prenom, ticket.nom].filter(Boolean).join(" ");

  async function api(path, options = {}) {
    const response = await fetch(path, {
      method: options.method || "GET",
      headers: { Authorization: `Bearer ${state.token}`, "Content-Type": "application/json" },
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });
    let data = {};
    try { data = await response.json(); } catch { /* réponse vide */ }
    return { status: response.status, data };
  }

  function text(tag, value, className) {
    const el = document.createElement(tag);
    el.textContent = value;
    if (className) el.className = className;
    return el;
  }

  function stat(value, label) {
    const box = document.createElement("div");
    box.className = "adm__stat";
    box.append(text("strong", String(value)), text("span", label));
    return box;
  }

  async function refresh() {
    const { status, data } = await api("/api/admin/stats");
    if (status === 401) { logout(); return false; }
    if (status !== 200) return true;
    const today = data.today || {};
    $("adm-day").textContent = today.open
      ? today.number ? `Jour ${today.number} du festival` : "Mode test (hors festival)"
      : "Festival fermé : aucune entrée à valider";
    const scansToday = (data.perDay || []).find((row) => row.day === today.day);
    $("adm-stats").replaceChildren(
      stat(scansToday ? scansToday.billets : 0, "Scannés aujourd'hui"),
      stat(scansToday ? scansToday.personnes : 0, "Personnes"),
      stat(data.paid ? data.paid.billets : 0, "Billets payés")
    );
    const list = $("adm-recent");
    list.replaceChildren(...(data.recent || []).map((row) => {
      const li = document.createElement("li");
      const left = document.createElement("div");
      left.append(text("span", nice(row) || row.reference), text("small", `${row.type} · ${row.reference}`));
      li.append(left, text("span", `${fmtTime(row.scanned_at)}${row.quantite > 1 ? ` · ×${row.quantite}` : ""}`));
      return li;
    }));
    if (!data.recent || !data.recent.length) list.replaceChildren(text("li", "Aucun scan pour l'instant."));
    return true;
  }

  const REASONS = {
    inconnu: ["Billet inconnu", "Ce code ne correspond à aucun billet.", "ko"],
    non_paye: ["Pass invalide", "Pass non acheté ou paiement non confirmé : entrée refusée.", "ko"],
    deja_utilise: ["Déjà scanné", "Ce billet est déjà entré aujourd'hui.", "warn"],
    hors_festival: ["Festival fermé", "Aucune entrée à valider ce jour.", "ko"],
  };

  function showResult(data, status) {
    const box = $("adm-result");
    box.hidden = false;
    box.className = "adm__result";
    box.replaceChildren();
    if (data.ok) {
      box.classList.add("adm__result--ok");
      box.append(text("h2", "Valide"), text("p", nice(data) || data.reference, "adm__big"),
        text("p", `${data.type}${data.quantite > 1 ? ` · ${data.quantite} personnes` : ""}`),
        text("p", `${data.reference}${data.jour ? ` · Jour ${data.jour}` : ""}`));
      const undo = text("button", "Annuler ce scan", "adm__undo");
      undo.type = "button";
      undo.addEventListener("click", async () => {
        await api("/api/admin/undo", { method: "POST", body: { code: data.reference } });
        box.hidden = true;
        refresh();
      });
      box.append(undo);
      if (navigator.vibrate) navigator.vibrate(80);
    } else {
      const [title, detail, tone] = REASONS[data.reason] || ["Erreur", status === 401 ? "Accès refusé." : "Réessaie.", "ko"];
      box.classList.add(`adm__result--${tone}`);
      box.append(text("h2", title), text("p", detail));
      if (data.reference) box.append(text("p", `${nice(data)} · ${data.type} · ${data.reference}`, "adm__big"));
      if (data.statut === "attente_paiement") box.append(text("p", "Paiement en attente."));
      if (data.statut === "paiement_refuse") box.append(text("p", "Paiement refusé."));
      if (data.scannedAt) box.append(text("p", `Premier scan à ${fmtTime(data.scannedAt)}`));
      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    }
  }

  async function submitCode(code) {
    const clean = String(code || "").trim();
    if (!clean || state.busy) return;
    state.busy = true;
    try {
      const { status, data } = await api("/api/admin/scan", { method: "POST", body: { code: clean } });
      if (status === 401) { logout(); return; }
      showResult(data, status);
      refresh();
    } catch {
      showResult({ ok: false, reason: "erreur" }, 0);
    } finally {
      state.busy = false;
    }
  }

  // --- Caméra ---
  async function loadJsQr() {
    if (window.jsQR) return;
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "assets/js/vendor/jsQR.js";
      s.onload = resolve;
      s.onerror = reject;
      document.head.append(s);
    });
  }

  async function startCamera() {
    const note = $("adm-cam-note");
    note.hidden = true;
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      note.textContent = "La caméra n'est pas disponible ici : ouvre cette page en HTTPS dans Chrome ou Safari, ou saisis le numéro du pass.";
      note.hidden = false;
      return;
    }
    try {
      // Déclenche la fenêtre d'autorisation du navigateur (« Autoriser l'accès à la caméra »).
      state.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    } catch (error) {
      const name = error && error.name;
      note.textContent =
        name === "NotAllowedError" || name === "SecurityError"
          ? "Accès à la caméra refusé. Appuie sur le cadenas à côté de l'adresse du site, choisis « Autoriser » pour la caméra, puis recharge la page."
          : name === "NotFoundError"
            ? "Aucune caméra détectée sur cet appareil. Saisis le numéro du pass."
            : name === "NotReadableError"
              ? "La caméra est utilisée par une autre application. Ferme-la puis réessaie."
              : "Impossible d'ouvrir la caméra. Saisis le numéro du pass.";
      note.hidden = false;
      return;
    }
    const video = $("adm-video");
    video.srcObject = state.stream;
    await video.play();
    $("adm-camera").hidden = false;
    $("adm-cam-btn").textContent = "Arrêter la caméra";
    if ("BarcodeDetector" in window) {
      try { state.detector = new BarcodeDetector({ formats: ["qr_code"] }); } catch { state.detector = null; }
    }
    if (!state.detector) await loadJsQr();
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    state.timer = setInterval(async () => {
      if (state.busy || video.readyState < 2) return;
      let value = "";
      try {
        if (state.detector) {
          const found = await state.detector.detect(video);
          value = found[0] ? found[0].rawValue : "";
        } else {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0);
          const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = window.jsQR(image.data, image.width, image.height);
          value = code ? code.data : "";
        }
      } catch { return; }
      const now = Date.now();
      if (value && !(value === state.last && now - state.lastAt < 4000)) {
        state.last = value;
        state.lastAt = now;
        submitCode(value);
      }
    }, 250);
  }

  function stopCamera() {
    clearInterval(state.timer);
    if (state.stream) state.stream.getTracks().forEach((track) => track.stop());
    state.stream = null;
    $("adm-camera").hidden = true;
    $("adm-cam-btn").textContent = "Scanner un QR code";
  }

  function logout() {
    stopCamera();
    try { sessionStorage.removeItem(KEY); } catch { /* ignoré */ }
    state.token = "";
    $("adm-app").hidden = true;
    $("adm-logout").hidden = true;
    $("adm-login").hidden = false;
    $("adm-day").textContent = "Espace staff";
  }

  async function enter(token) {
    state.token = token;
    const { status } = await api("/api/admin/stats");
    if (status !== 200) {
      state.token = "";
      return false;
    }
    try { sessionStorage.setItem(KEY, token); } catch { /* ignoré */ }
    $("adm-login").hidden = true;
    $("adm-app").hidden = false;
    $("adm-logout").hidden = false;
    await refresh();
    return true;
  }

  $("adm-login").addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = $("adm-login-error");
    error.hidden = true;
    const ok = await enter($("adm-token").value.trim());
    $("adm-token").value = "";
    if (!ok) {
      error.textContent = "Code incorrect.";
      error.hidden = false;
    }
  });
  $("adm-logout").addEventListener("click", logout);
  $("adm-cam-btn").addEventListener("click", () => (state.stream ? stopCamera() : startCamera()));
  $("adm-manual").addEventListener("submit", (event) => {
    event.preventDefault();
    submitCode($("adm-code").value);
    $("adm-code").value = "";
  });

  // Informe l'utilisateur de l'état de l'autorisation caméra avant le premier scan.
  if (navigator.permissions && navigator.permissions.query) {
    navigator.permissions.query({ name: "camera" }).then((status) => {
      const btn = $("adm-cam-btn");
      const apply = () => {
        const note = $("adm-cam-note");
        if (status.state === "denied") {
          note.textContent = "La caméra est bloquée pour ce site. Appuie sur le cadenas à côté de l'adresse, autorise la caméra, puis recharge la page.";
          note.hidden = false;
        } else if (status.state === "prompt" && !state.stream) {
          btn.textContent = "Autoriser la caméra et scanner";
        }
      };
      apply();
      status.onchange = apply;
    }).catch(() => {});
  }

  let saved = "";
  try { saved = sessionStorage.getItem(KEY) || ""; } catch { /* ignoré */ }
  if (saved) enter(saved);
})();
