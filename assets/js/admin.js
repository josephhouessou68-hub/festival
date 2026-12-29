(() => {
  const $ = (id) => document.getElementById(id);
  const KEY = "mfb_staff";
  const state = { role: "", groupe: null, groupes: {}, token: "", stream: null, timer: null, busy: false, last: "", lastAt: 0, detector: null };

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

  // Interface adaptée au groupe de la personne connectée.
  const VUES = {
    acces: ["Entrée", "Scanner les pass", "", ""],
    marketing: ["Marketing", "Ventes et audience", "Marketing et communication", "Ton espace affiche les ventes par catégorie de pass, sans données personnelles. D'autres outils arriveront ici."],
    operations: ["Opérations", "Jour J", "Opérations", "Ton espace opérations est en préparation : planning, tâches et checklists du jour J arriveront ici."],
    direction: ["Direction", "Vue d'ensemble", "", ""],
    aucun: ["Bienvenue", "En attente d'attribution", "Ton groupe n'est pas encore attribué", "L'organisation va t'attribuer ton groupe et ta fonction. Reviens bientôt sur cette page."],
  };

  function applyView(data) {
    const key = VUES[state.groupe] ? state.groupe : "aucun";
    const [eyebrow, title, infoTitle, infoText] = VUES[key];
    $("adm-eyebrow").textContent = eyebrow;
    $("adm-title").textContent = title;
    const canScan = key === "acces" || key === "direction";
    $("adm-scan").hidden = !canScan;
    if (!canScan) stopCamera();
    $("adm-info").hidden = !infoText;
    $("adm-info-title").textContent = infoTitle;
    $("adm-info-text").textContent = infoText;
    $("adm-sales").hidden = !(key === "marketing" || key === "direction");
  }

  function renderSales(rows) {
    const list = $("adm-sales-list");
    if (!rows) return;
    list.replaceChildren(...rows.map((row) => {
      const li = document.createElement("li");
      li.append(text("span", row.type), text("span", `${row.personnes} personne${row.personnes > 1 ? "s" : ""} · ${row.billets} billet${row.billets > 1 ? "s" : ""}`));
      return li;
    }));
    if (!rows.length) list.replaceChildren(text("li", "Aucune vente pour l'instant."));
  }

  function groupSelect(selected, emptyLabel) {
    const select = document.createElement("select");
    select.className = "adm__select";
    select.setAttribute("aria-label", "Groupe");
    if (emptyLabel) select.append(new Option(emptyLabel, ""));
    Object.entries(state.groupes).forEach(([key, label]) => {
      if (key === "direction" && state.role !== "admin") return;
      select.append(new Option(label, key));
    });
    select.value = selected && [...select.options].some((o) => o.value === selected) ? selected : "";
    return select;
  }

  async function refresh() {
    const { status, data } = await api("/api/admin/stats");
    if (status === 401) { logout(); return false; }
    if (status !== 200) return true;
    state.role = data.role || "";
    state.groupe = data.groupe || null;
    state.groupes = data.groupes || {};
    applyView(data);
    const today = data.today || {};
    $("adm-day").textContent = today.open
      ? today.number ? `Jour ${today.number} du festival` : "Mode test (hors festival)"
      : "Festival fermé : aucune entrée à valider";
    renderSales(data.sales);
    if (data.perDay) {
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
    }
    return true;
  }

  function rowButtons(li, items, select) {
    const box = document.createElement("div");
    box.className = "adm__actions";
    if (select) box.append(select);
    items.forEach(([label, path, danger, useGroup]) => {
      const b = text("button", label, "adm__mini" + (danger ? " adm__mini--ko" : ""));
      b.type = "button";
      b.addEventListener("click", async () => {
        b.disabled = true;
        const { status, data } = await api(path, { method: "POST", body: useGroup && select ? { groupe: select.value } : undefined });
        if (status === 200 && data.code) alert(`L'e-mail n'a pas pu être envoyé. Code à transmettre (affiché une seule fois) :\n\n${data.code}`);
        else if (status === 200 && data.emailSent === false) alert("Action enregistrée, mais l'e-mail de notification n'a pas été envoyé.");
        else if (status !== 200) alert(data.error || "Action impossible.");
        loadOrg();
      });
      box.append(b);
    });
    li.append(box);
  }

  async function loadOrg() {
    const { status, data } = await api("/api/admin/requests");
    $("adm-org").hidden = status !== 200;
    if (status !== 200) return;
    const reqs = $("adm-reqs");
    reqs.replaceChildren(...(data.requests || []).map((r) => {
      const li = document.createElement("li");
      li.style.flexDirection = "column";
      li.append(text("span", `${r.prenom} ${r.nom} · ${r.age} ans · ${r.sexe}`), text("small", `${r.fonction} · ${r.email}${r.telephone ? " · " + r.telephone : ""}${r.message ? " · " + r.message : ""}`));
      rowButtons(li, [["Approuver", `/api/admin/requests/${r.id}/approve`, false, true], ["Refuser", `/api/admin/requests/${r.id}/refuse`, true]], groupSelect("", r.groupe_suggere ? `Groupe automatique : ${state.groupes[r.groupe_suggere] || r.groupe_suggere}${r.groupe_suggere === "direction" && state.role !== "admin" ? " (à attribuer par le fondateur)" : ""}` : "Groupe : à attribuer plus tard"));
      return li;
    }));
    if (!(data.requests || []).length) reqs.replaceChildren(text("li", "Aucune demande en attente."));
    const team = $("adm-team");
    team.replaceChildren(...(data.team || []).map((m) => {
      const li = document.createElement("li");
      li.style.flexDirection = "column";
      li.append(text("span", `${m.prenom} ${m.nom}${m.active ? "" : " (révoqué)"}`), text("small", `${m.fonction || ""} · ${m.groupe ? (state.groupes[m.groupe] || m.groupe) : "groupe à attribuer"} · ${m.email}`));
      if (m.active) {
        const actions = [];
        if (!m.email_sent) actions.push(["Renvoyer le code", `/api/admin/staff/${m.id}/resend-code`]);
        actions.unshift(["Changer le groupe", `/api/admin/staff/${m.id}/group`, false, true]);
        actions.push(["Révoquer", `/api/admin/staff/${m.id}/revoke`, true]);
        rowButtons(li, actions, groupSelect(m.groupe, "Groupe : à attribuer"));
      }
      return li;
    }));
    if (!(data.team || []).length) team.replaceChildren(text("li", "Aucun membre pour l'instant."));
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
    $("adm-day").textContent = "Espace équipe";
    $("adm-org").hidden = true;
    $("adm-scan").hidden = true;
    $("adm-sales").hidden = true;
    $("adm-info").hidden = true;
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
    loadOrg();
    return true;
  }

  // Courte description affichée sous la fonction choisie.
  const FONCTION_INFOS = {
    Marketing: "Étude des publics, positionnement, stratégie d'acquisition, offres et actions pour attirer festivaliers et partenaires.",
  };
  $("rq-fonction").addEventListener("change", (event) => {
    const info = FONCTION_INFOS[event.target.value] || "";
    $("rq-fonction-hint").textContent = info;
    $("rq-fonction-hint").hidden = !info;
  });

  const show = (req) => { $("adm-login").hidden = req; $("adm-req").hidden = !req; };
  $("adm-req-open").addEventListener("click", () => show(true));
  $("adm-req-back").addEventListener("click", () => show(false));
  $("adm-req").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.target;
    const msg = $("adm-req-msg");
    const body = Object.fromEntries(new FormData(form).entries());
    const submit = form.querySelector(".form-submit");
    submit.disabled = true;
    msg.hidden = true;
    try {
      const response = await fetch("/api/staff/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      msg.className = "form-message" + (response.ok ? "" : " account-error");
      msg.textContent = response.ok
        ? data.emailSent === false ? "Demande enregistrée, mais la notification par e-mail à l'équipe n'a pas été envoyée." : "Demande envoyée. Tu recevras ton code par e-mail dès qu'elle sera validée."
        : data.error || "Envoi impossible.";
      if (response.ok && data.emailSent === false) msg.className += " account-error";
      if (response.ok) { form.reset(); $("rq-fonction-hint").hidden = true; }
    } catch {
      msg.className = "form-message account-error";
      msg.textContent = "Connexion impossible.";
    }
    msg.hidden = false;
    submit.disabled = false;
  });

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
