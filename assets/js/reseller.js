(() => {
  const $ = (id) => document.getElementById(id);
  const KEY = "mfb_reseller_session";
  const state = { token: "" };
  const MONEY = (cur, n) => (cur === "XOF" ? `${n.toLocaleString("fr-FR")} FCFA` : `${(n / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} ${cur}`);
  const sums = (o) => Object.entries(o || {}).map(([c, n]) => MONEY(c, n)).join(" + ") || "0";
  const STATUS = { pending: "En attente", active: "Actif", suspended: "Suspendu", refused: "Refusé" };

  async function api(path, options = {}) {
    const response = await fetch(path, {
      method: options.method || "GET",
      headers: { Authorization: `Bearer ${state.token}`, "Content-Type": "application/json" },
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });
    let data = {};
    try { data = await response.json(); } catch { /* vide */ }
    return { status: response.status, data };
  }
  const text = (tag, value, cls) => { const el = document.createElement(tag); el.textContent = value; if (cls) el.className = cls; return el; };
  const stat = (value, label) => { const b = document.createElement("div"); b.className = "adm__stat"; b.append(text("strong", String(value)), text("span", label)); return b; };

  function buttons(li, items) {
    const box = document.createElement("div");
    box.className = "adm__actions";
    items.forEach(([label, run, danger]) => {
      const b = text("button", label, "adm__mini" + (danger ? " adm__mini--ko" : ""));
      b.type = "button";
      b.addEventListener("click", async () => { b.disabled = true; await run(); load(); });
      box.append(b);
    });
    li.append(box);
  }

  const act = (id, action, body) => api(`/api/reseller/${id}/${action}`, { method: "POST", body });
  const show = async (r) => {
    if (r.status !== 200) return alert(r.data.error || "Action impossible.");
    if (r.data.accessCode) alert(`L'e-mail n'a pas pu être envoyé. Code d'accès à transmettre (affiché une seule fois) :\n\n${r.data.accessCode}`);
    else if (r.data.emailSent === false) alert("Action enregistrée, mais l'e-mail de notification n'a pas été envoyé.");
    if (r.data.total) alert(`Commissions marquées payées : ${sums(r.data.total)}`);
  };

  function renderOrg(data) {
    const pending = (data.resellers || []).filter((r) => r.status === "pending");
    const others = (data.resellers || []).filter((r) => r.status !== "pending");
    const pl = $("rs-pending");
    pl.replaceChildren(...pending.map((r) => {
      const li = document.createElement("li");
      li.style.flexDirection = "column";
      li.append(text("span", `${r.nom} · ${r.contact}`), text("small", `${r.activite || ""} · ${r.email}${r.telephone ? " · " + r.telephone : ""} · ${[r.pays, r.ville].filter(Boolean).join(", ")}${r.message ? " · " + r.message : ""}`));
      buttons(li, [["Approuver", async () => show(await act(r.id, "approve"))], ["Refuser", async () => show(await act(r.id, "refuse")), true]]);
      return li;
    }));
    if (!pending.length) pl.replaceChildren(text("li", "Aucune demande en attente."));
    const ll = $("rs-list");
    ll.replaceChildren(...others.map((r) => {
      const li = document.createElement("li");
      li.style.flexDirection = "column";
      li.append(text("span", `${r.nom} · ${STATUS[r.status] || r.status}${r.code ? " · " + r.code : ""}`),
        text("small", r.status === "refused" ? r.email : `${r.contact} · ${r.email} · ${r.commission_pct} % · ${r.ventes} vente(s), ${r.billets} billet(s) · dû : ${sums(r.du)} · payé : ${sums(r.paye)}`));
      if (r.status === "active" || r.status === "suspended") {
        const items = [
          ["Commission", async () => { const v = prompt("Commission en % (0 à 30)", String(r.commission_pct)); if (v !== null) show(await act(r.id, "commission", { pct: v })); }],
          ["Marquer payé", async () => { if (confirm(`Marquer comme payé : ${sums(r.du)} ?`)) show(await act(r.id, "payout")); }],
        ];
        if (r.status === "active") items.push(["Nouveau code", async () => { if (confirm("Générer un nouveau code d'accès et l'envoyer par e-mail ?")) show(await act(r.id, "reset-code")); }], ["Suspendre", async () => show(await act(r.id, "suspend")), true]);
        else items.push(["Réactiver", async () => show(await act(r.id, "reactivate"))]);
        buttons(li, items);
      }
      return li;
    }));
    if (!others.length) ll.replaceChildren(text("li", "Aucun revendeur pour l'instant."));
  }

  function renderMe(me) {
    $("rs-title").textContent = me.nom;
    $("rs-stats").replaceChildren(stat(me.ventes, "ventes"), stat(me.billets, "billets"), stat(sums(me.du), "à recevoir"), stat(sums(me.paye), "déjà payé"));
    $("rs-code").textContent = `Ton code : ${me.code} · commission ${me.commission_pct} %`;
    $("rs-links").replaceChildren(...[["Français", me.links.fr], ["International (anglais)", me.links.en]].map(([label, url]) => {
      const li = document.createElement("li");
      li.style.flexDirection = "column";
      li.append(text("span", label), text("small", url));
      buttons(li, [["Copier", async () => { try { await navigator.clipboard.writeText(url); } catch { prompt("Copie le lien :", url); } }]]);
      return li;
    }));
    const rl = $("rs-recent");
    rl.replaceChildren(...(me.recent || []).map((r) => text("li", `${r.reference} · ${r.type} ×${r.quantite} · ${MONEY(r.currency, r.amount)} · ${r.status === "paid" ? "payé" : "dû"}`)));
    if (!(me.recent || []).length) rl.replaceChildren(text("li", "Aucune vente pour l'instant."));
  }

  async function load() {
    const { status, data } = await api("/api/reseller/me");
    if (status !== 200) return false;
    $("rs-login").hidden = true;
    $("rs-req").hidden = true;
    $("rs-app").hidden = false;
    $("rs-org").hidden = data.role !== "admin";
    $("rs-me").hidden = data.role !== "reseller";
    $("rs-role").textContent = data.role === "admin" ? "Organisation" : "Revendeur";
    if (data.role === "admin") { $("rs-title").textContent = "Gérer les revendeurs"; renderOrg(data); } else renderMe(data.me);
    return true;
  }

  const logout = () => { try { sessionStorage.removeItem(KEY); } catch { /* ignoré */ } state.token = ""; $("rs-app").hidden = true; $("rs-login").hidden = false; $("rs-token").value = ""; };

  $("rs-login").addEventListener("submit", async (event) => {
    event.preventDefault();
    state.token = $("rs-token").value.trim();
    const err = $("rs-login-error");
    err.hidden = true;
    if (await load()) { try { sessionStorage.setItem(KEY, state.token); } catch { /* ignoré */ } }
    else { err.textContent = "Code d'accès invalide ou compte non actif."; err.hidden = false; state.token = ""; }
  });
  $("rs-logout").addEventListener("click", logout);
  const toggle = (req) => { $("rs-login").hidden = req; $("rs-req").hidden = !req; };
  $("rs-req-open").addEventListener("click", () => toggle(true));
  $("rs-req-back").addEventListener("click", () => toggle(false));
  $("rs-req").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.target;
    const msg = $("rs-req-msg");
    const body = Object.fromEntries(new FormData(form).entries());
    body.majeur = form.elements.majeur.checked;
    const submit = form.querySelector(".form-submit");
    submit.disabled = true;
    msg.hidden = true;
    try {
      const response = await fetch("/api/reseller/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      msg.className = "form-message" + (response.ok ? "" : " account-error");
      msg.textContent = response.ok
        ? data.emailSent === false ? "Demande enregistrée, mais la notification par e-mail à l'équipe n'a pas été envoyée." : "Demande envoyée. Tu recevras ton code et ton lien par e-mail dès qu'elle sera validée."
        : data.error || "Envoi impossible.";
      if (response.ok && data.emailSent === false) msg.className += " account-error";
      if (response.ok) form.reset();
    } catch {
      msg.className = "form-message account-error";
      msg.textContent = "Connexion impossible.";
    }
    msg.hidden = false;
    submit.disabled = false;
  });

  try { state.token = sessionStorage.getItem(KEY) || ""; } catch { /* ignoré */ }
  if (state.token) load().then((ok) => { if (!ok) logout(); });
})();
