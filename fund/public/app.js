(() => {
  "use strict";

  const state = {
    meta: null,
    summary: null,
    settings: null,
    contacts: [],
    flows: [],
    tasks: [],
    debts: [],
    decisions: [],
    scenarios: null,
    health: null,
    auth: { authRequired: false, authenticated: true },
    scenario: "base",
    filters: {
      contacts: { q: "", status: "", priority: "" },
      flows: { direction: "", status: "", category: "" },
      tasks: { week: "", status: "" },
    },
  };

  const loginEl = document.getElementById("login");
  const appEl = document.getElementById("app");
  const viewEl = document.getElementById("view");
  const titleEl = document.getElementById("page-title");
  const modalRoot = document.getElementById("modal-root");
  const toastEl = document.getElementById("toast");
  const loginForm = document.getElementById("login-form");
  const loginError = document.getElementById("login-error");
  const logoutBtn = document.getElementById("logout");
  const sideTarget = document.getElementById("side-target");

  const moneyFmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
  const decimalFmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

  const WEEK_LABELS = {
    1: "Semaine 1 · Structuration",
    2: "Semaine 2 · Exécution",
    3: "Semaine 3 · Closing",
  };

  const PAGES = {
    dashboard: { title: "Tableau de bord", render: renderDashboard },
    sprint: { title: "Sprint J1-J21", render: renderSprint },
    pipeline: { title: "Pipeline de financement", render: renderPipeline },
    flux: { title: "Journal des flux", render: renderFlux },
    engagements: { title: "Registre des engagements", render: renderEngagements },
    scenarios: { title: "Scénarios & remboursement", render: renderScenarios },
    rapports: { title: "Rapports & exports", render: renderRapports },
    parametres: { title: "Paramètres", render: renderParametres },
  };

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function money(value) {
    return `${moneyFmt.format(Math.round(Number(value) || 0))} $`;
  }

  function kusd(value) {
    return `${moneyFmt.format(Math.round((Number(value) || 0) / 1000))} k$`;
  }

  function plain(value) {
    return moneyFmt.format(Math.round(Number(value) || 0));
  }

  function pct(value) {
    const number = Number(value) || 0;
    return `${Math.max(0, Math.min(100, Math.round(number)))} %`;
  }

  function fmtDate(value) {
    if (!value) return "—";
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return esc(value);
    return date.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function fmtDateShort(value) {
    if (!value) return "—";
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return esc(value);
    return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
  }

  function today() {
    return state.meta?.today || new Date().toISOString().slice(0, 10);
  }

  function isOverdue(value, status, terminal = ["done", "regle", "recu", "annule", "refuse", "rembourse"]) {
    return Boolean(value) && value < today() && !terminal.includes(status);
  }

  function label(kind, value) {
    return state.meta?.labels?.[kind]?.[value] || value || "—";
  }

  function categoryLabel(value) {
    const found = state.meta?.categories?.find((item) => item.value === value);
    return found ? found.label : value || "—";
  }

  function badge(value, extra = "") {
    return `<span class="badge badge--${esc(value)} ${extra}">${esc(value)}</span>`;
  }

  function statusBadge(kind, value) {
    return `<span class="badge badge--${esc(value)}">${esc(label(kind, value))}</span>`;
  }

  function priorityBadge(value) {
    return `<span class="badge badge--${esc(String(value).toLowerCase())}">${esc(value)}</span>`;
  }

  function safeHref(url) {
    const candidate = String(url || "").trim();
    return /^https?:\/\//i.test(candidate) ? candidate : "";
  }

  function externalLink(url, text) {
    const href = safeHref(url);
    if (!href) return esc(text || url || "—");
    return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(text || href)}</a>`;
  }

  function shortHash(hash) {
    const value = String(hash || "").trim();
    if (!value) return "—";
    if (value.length <= 14) return esc(value);
    return `<span class="mono" title="${esc(value)}">${esc(value.slice(0, 8))}…${esc(value.slice(-4))}</span>`;
  }

  function spinner(text = "Chargement…") {
    return `<div class="empty">${esc(text)}</div>`;
  }

  function empty(text) {
    return `<div class="table-empty">${esc(text)}</div>`;
  }

  function toast(message, type = "success") {
    toastEl.textContent = message;
    toastEl.className = `toast toast--${type}`;
    toastEl.hidden = false;
    window.clearTimeout(toast._timer);
    toast._timer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 3600);
  }

  async function api(path, options = {}) {
    const config = { ...options };
    config.headers = { ...(options.headers || {}) };
    if (config.body && !config.headers["Content-Type"]) {
      config.headers["Content-Type"] = "application/json";
    }
    const response = await fetch(path, config);
    const text = await response.text();
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (error) {
        data = { error: text };
      }
    }
    if (response.status === 401) {
      showLogin();
      throw new Error("Authentification requise.");
    }
    if (!response.ok) {
      throw new Error(data.error || `Erreur ${response.status}`);
    }
    return data;
  }

  /* Auth */

  async function boot() {
    try {
      const status = await fetch("/api/auth/status").then((response) => response.json());
      state.auth = status;
      if (status.authRequired && !status.authenticated) {
        showLogin();
        return;
      }
      showApp();
      await loadMeta();
      await route();
    } catch (error) {
      viewEl.innerHTML = `<div class="card"><p class="form-error">Impossible de joindre le serveur : ${esc(error.message)}</p></div>`;
      appEl.hidden = false;
    }
  }

  function showLogin() {
    appEl.hidden = true;
    loginEl.hidden = false;
    loginError.textContent = "";
    window.setTimeout(() => loginForm.querySelector("input[name=password]")?.focus(), 60);
  }

  function showApp() {
    loginEl.hidden = true;
    appEl.hidden = false;
    logoutBtn.hidden = !state.auth.authRequired;
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginError.textContent = "";
    const password = loginForm.querySelector("input[name=password]").value;
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        loginError.textContent = data.error || "Connexion impossible.";
        return;
      }
      loginForm.reset();
      state.auth = { authRequired: true, authenticated: true };
      showApp();
      await loadMeta();
      await route();
    } catch (error) {
      loginError.textContent = "Serveur injoignable.";
    }
  });

  logoutBtn.addEventListener("click", async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (error) {
      // ignore
    }
    state.auth = { authRequired: true, authenticated: false };
    showLogin();
  });

  /* Meta & routing */

  async function loadMeta() {
    state.meta = await api("/api/meta");
    state.scenario = state.scenario || "base";
    const versionEl = document.getElementById("version");
    if (versionEl) versionEl.textContent = `v${state.meta.version}`;
  }

  function currentPage() {
    const hash = window.location.hash.replace(/^#\/?/, "").split("?")[0];
    return PAGES[hash] ? hash : "dashboard";
  }

  async function route() {
    const page = currentPage();
    titleEl.textContent = PAGES[page].title;
    document.querySelectorAll("#nav a").forEach((link) => {
      link.classList.toggle("active", link.dataset.route === page);
    });
    viewEl.innerHTML = spinner();
    try {
      await PAGES[page].render();
    } catch (error) {
      viewEl.innerHTML = `<div class="card"><p class="form-error">${esc(error.message)}</p><p class="small muted">Vérifie que le serveur est démarré, puis clique sur Actualiser.</p></div>`;
    }
  }

  window.addEventListener("hashchange", () => {
    closeModal();
    route();
  });

  document.querySelector('[data-action="refresh"]').addEventListener("click", () => route());

  /* Rendering helpers */

  function progressBar(value, tone = "") {
    const width = Math.max(0, Math.min(100, Number(value) || 0));
    return `<div class="progress"><div class="progress__bar ${tone}" style="width:${width}%"></div></div>`;
  }

  function kpiCard({ label: title, value, meta, tone = "", spark = "" }) {
    return `
      <article class="kpi">
        <p class="kpi__label">${esc(title)}</p>
        <p class="kpi__value ${tone ? `kpi__value--${tone}` : ""}">${value}</p>
        ${meta ? `<p class="kpi__meta">${meta}</p>` : ""}
        ${spark ? `<div class="kpi__spark">${spark}</div>` : ""}
      </article>`;
  }

  function updateSideTarget(summary) {
    if (!summary) return;
    sideTarget.innerHTML = `
      <p class="mini-target__label">Objectif sécurisé</p>
      <p class="mini-target__value">${pct(summary.progress.targetPct)}</p>
      <div class="progress progress--thin" style="margin:6px 0 6px"><div class="progress__bar" style="width:${summary.progress.targetPct}%"></div></div>
      <p class="mini-target__meta">${esc(money(summary.kpis.progressAmount))} / ${esc(money(summary.target))}</p>`;
  }

  /* Dashboard */

  async function renderDashboard() {
    const summary = await api("/api/summary");
    state.summary = summary;
    updateSideTarget(summary);
    const k = summary.kpis;
    const p = summary.progress;

    const alertsHtml = summary.alerts.length
      ? summary.alerts
          .map(
            (alert) => `
        <a class="alert alert--${esc(alert.level)}" href="${esc(alert.route)}">
          <span class="alert__dot"></span><span>${esc(alert.text)}</span>
        </a>`
          )
          .join("")
      : `<p class="empty">Aucune alerte. Le sprint est sous contrôle.</p>`;

    const actionsHtml = summary.nextActions.length
      ? summary.nextActions
          .map(
            (action) => `
        <a class="action" href="${esc(action.route)}">
          <span class="action__date">${action.date === "9999-12-31" ? "à planifier" : fmtDateShort(action.date)}</span>
          <span>${esc(action.text)}<span class="action__kind">${esc(action.kind)}</span></span>
        </a>`
          )
          .join("")
      : `<p class="empty">Rien de planifié. Ajoute une prochaine action à un contact.</p>`;

    const weeksHtml = summary.weeks
      .map((week) => {
        const target = week.base * 1000;
        const width = target ? Math.min(100, Math.round((week.received / target) * 100)) : 0;
        return `
        <div class="bar-row">
          <span class="bar-row__label">${esc(week.label)}</span>
          <div class="progress" title="Réalisé ${esc(money(week.received))} / cible base ${esc(money(target))}">
            <div class="progress__bar ${week.received >= target ? "progress__bar--green" : ""}" style="width:${width}%"></div>
          </div>
          <span class="bar-row__value">${pct(width)}</span>
        </div>`;
      })
      .join("");

    const sprintHtml = summary.weeks
      .map(
        (week) => `
      <div class="stack" style="gap:6px">
        <div class="row">
          <span class="small muted">${esc(week.label)}</span>
          <span class="spacer"></span>
          <span class="small">${week.tasksDone}/${week.tasksTotal} · ${pct(week.taskPct)}</span>
        </div>
        ${progressBar(week.taskPct, week.tasksBlocked ? "progress__bar--coral" : "progress__bar--blue")}
      </div>`
      )
      .join("");

    const recentHtml = summary.recentFlows.length
      ? summary.recentFlows
          .map(
            (flow) => `
        <tr>
          <td class="nowrap">${fmtDate(flow.date)}</td>
          <td>${flow.direction === "in" ? '<span class="badge badge--green">Entrée</span>' : '<span class="badge badge--danger">Sortie</span>'}</td>
          <td>${esc(categoryLabel(flow.category))}</td>
          <td class="cell-main"><span class="cell-title">${esc(flow.counterparty || "Sans contrepartie")}</span></td>
          <td class="num">${flow.direction === "in" ? "+" : "−"}${esc(money(flow.amount))}</td>
          <td>${statusBadge("flow", flow.status)}</td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="6">${empty("Aucun mouvement enregistré.")}</td></tr>`;

    viewEl.innerHTML = `
      <section class="hero">
        <div class="hero__grid">
          <div>
            <h2>Sprint financement <span>J1 → J21</span></h2>
            <p class="hero__sub">${esc(k.progressAmount > 0 ? "Les fondations sont posées : sécurise les tranches restantes, convertis les réservations et documente chaque flux vers le Safe." : "Jour 1 : inventorie les actifs, vérifie le Gnosis Safe et ouvre le data room.")}</p>
            <div style="margin-top:18px">
              <div class="row" style="margin-bottom:7px">
                <span class="small muted">Progression vers l'objectif</span>
                <span class="spacer"></span>
                <span class="small"><strong>${esc(money(k.progressAmount))}</strong> / ${esc(money(summary.target))} · ${pct(p.targetPct)}</span>
              </div>
              ${progressBar(p.targetPct)}
            </div>
            <div class="row" style="margin-top:12px;gap:14px">
              <span class="tag">Jour ${p.elapsed}/21</span>
              <span class="tag">J-${p.daysLeft}</span>
              <span class="tag">${p.tasksPct} % des tâches</span>
            </div>
          </div>
          <div class="hero__metrics">
            <div class="hero__metric"><span>Encaissé sur le Safe</span><strong>${esc(kusd(k.received))}</strong></div>
            <div class="hero__metric"><span>Engagements signés</span><strong>${esc(kusd(k.secured))}</strong></div>
            <div class="hero__metric"><span>Écart à l'objectif</span><strong>${esc(kusd(Math.max(0, k.gap)))}</strong></div>
            <div class="hero__metric"><span>Trésorerie nette</span><strong>${esc(kusd(k.cash))}</strong></div>
          </div>
        </div>
      </section>

      <section class="kpi-grid">
        ${kpiCard({ label: "Sécurisé (engagements)", value: esc(kusd(k.secured)), meta: `Contacts ${esc(kusd(k.contactsCommitted))} + dettes ${esc(kusd(k.debtActive))}`, tone: "acid", spark: progressBar(p.targetPct) })}
        ${kpiCard({ label: "Encaissé", value: esc(kusd(k.received)), meta: `Dont préventes ${esc(kusd(k.presales))}`, tone: "green", spark: progressBar(summary.target ? (k.received / summary.target) * 100 : 0, "progress__bar--green") })}
        ${kpiCard({ label: "Pipeline pondéré", value: esc(kusd(k.pipelineWeighted)), meta: `Potentiel brut ${esc(kusd(k.pipelineTotal))}`, tone: "blue", spark: progressBar(summary.target ? (k.pipelineWeighted / summary.target) * 100 : 0, "progress__bar--blue") })}
        ${kpiCard({ label: "Dette active", value: esc(kusd(k.debtActive)), meta: `Coût estimé ${esc(kusd(k.debtCost))}`, tone: "coral" })}
        ${kpiCard({ label: "Trésorerie nette", value: esc(kusd(k.cash)), meta: `Entrées ${esc(kusd(k.received))} · sorties ${esc(kusd(k.spent))}` })}
        ${kpiCard({ label: "Prévu (non reçu)", value: esc(kusd(k.plannedIn)), meta: `À régler ${esc(kusd(k.plannedOut))}` })}
      </section>

      <section class="grid grid--dashboard">
        <div class="stack">
          <div class="card">
            <div class="card__head"><h2>Alertes</h2><a class="card__link" href="#/sprint">Voir le sprint</a></div>
            <div class="alert-list">${alertsHtml}</div>
          </div>
          <div class="card">
            <div class="card__head"><h2>Prochaines actions</h2><a class="card__link" href="#/pipeline">Pipeline</a></div>
            <div class="action-list">${actionsHtml}</div>
          </div>
          <div class="card">
            <div class="card__head"><h2>Derniers mouvements</h2><a class="card__link" href="#/flux">Journal des flux</a></div>
            <div class="table-wrap">
              <table class="data">
                <thead><tr><th>Date</th><th>Sens</th><th>Catégorie</th><th>Contrepartie</th><th class="num">Montant</th><th>Statut</th></tr></thead>
                <tbody>${recentHtml}</tbody>
              </table>
            </div>
          </div>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card__head"><h2>Cibles hebdo</h2><span class="small muted">Base</span></div>
            <div class="bar-list">${weeksHtml}</div>
            <p class="small muted" style="margin-top:12px">Cibles base : ${summary.weeks.map((week) => `${esc(week.label.split(" ")[0])} ${esc(money(week.base * 1000))}`).join(" · ")}</p>
          </div>
          <div class="card">
            <div class="card__head"><h2>Avancement sprint</h2><span class="small muted">${p.doneTasks}/${p.totalTasks}</span></div>
            <div class="bar-list">${sprintHtml}</div>
          </div>
          <div class="card">
            <div class="card__head"><h2>Raccourcis</h2></div>
            <div class="row">
              <button class="btn btn--primary btn--small" data-action="add-flow">Nouveau flux</button>
              <button class="btn btn--small" data-action="add-contact">Nouveau contact</button>
              <button class="btn btn--small" data-action="add-debt">Nouvel engagement</button>
            </div>
          </div>
        </div>
      </section>`;
  }

  /* Sprint */

  async function renderSprint() {
    state.tasks = await api("/api/tasks");
    const filters = state.filters.tasks;
    const all = state.tasks;
    const done = all.filter((task) => task.status === "done").length;
    const doing = all.filter((task) => task.status === "doing").length;
    const blocked = all.filter((task) => task.status === "blocked").length;
    const overdue = all.filter((task) => isOverdue(task.due_date, task.status)).length;

    const filtered = all.filter((task) => {
      if (filters.week && String(task.week) !== String(filters.week)) return false;
      if (filters.status && task.status !== filters.status) return false;
      return true;
    });

    const weeks = [1, 2, 3]
      .map((week) => {
        const tasks = filtered.filter((task) => task.week === week);
        if (!tasks.length) return "";
        const total = all.filter((task) => task.week === week).length;
        const weekDone = all.filter((task) => task.week === week && task.status === "done").length;
        const weekPct = total ? Math.round((weekDone / total) * 100) : 0;
        return `
        <section class="week-section">
          <div class="week-head">
            <h2>${esc(WEEK_LABELS[week])}</h2>
            ${progressBar(weekPct)}
            <span class="small muted">${weekDone}/${total}</span>
          </div>
          <div class="stack" style="gap:8px">
            ${tasks.map(taskRow).join("")}
          </div>
        </section>`;
      })
      .join("");

    viewEl.innerHTML = `
      <section class="kpi-grid">
        ${kpiCard({ label: "Tâches terminées", value: `${done}/${all.length}`, meta: pct(all.length ? (done / all.length) * 100 : 0), tone: "green", spark: progressBar(all.length ? (done / all.length) * 100 : 0, "progress__bar--green") })}
        ${kpiCard({ label: "En cours", value: String(doing), meta: "À finaliser aujourd'hui", tone: "blue" })}
        ${kpiCard({ label: "Bloquées", value: String(blocked), meta: blocked ? "Priorité du rituel quotidien" : "Aucun blocage", tone: blocked ? "coral" : "" })}
        ${kpiCard({ label: "En retard", value: String(overdue), meta: "Échéance dépassée", tone: overdue ? "coral" : "" })}
      </section>

      <div class="card">
        <div class="toolbar">
          <select class="select" id="filter-week">
            <option value="">Toutes les semaines</option>
            ${[1, 2, 3].map((week) => `<option value="${week}" ${String(filters.week) === String(week) ? "selected" : ""}>Semaine ${week}</option>`).join("")}
          </select>
          <select class="select" id="filter-status">
            <option value="">Tous les statuts</option>
            ${state.meta.statuses.task.map((status) => `<option value="${esc(status)}" ${filters.status === status ? "selected" : ""}>${esc(label("task", status))}</option>`).join("")}
          </select>
          <span class="spacer"></span>
          <button class="btn btn--primary btn--small" data-action="add-task">Ajouter une tâche</button>
        </div>
        ${weeks || empty("Aucune tâche pour ce filtre.")}
      </div>`;

    document.getElementById("filter-week")?.addEventListener("change", (event) => {
      state.filters.tasks.week = event.target.value;
      renderSprint();
    });
    document.getElementById("filter-status")?.addEventListener("change", (event) => {
      state.filters.tasks.status = event.target.value;
      renderSprint();
    });
  }

  function taskRow(task) {
    const proof = safeHref(task.proof);
    return `
      <article class="task ${task.status === "done" ? "task--done" : ""} ${task.status === "blocked" ? "task--blocked" : ""}">
        <button class="task__check" type="button" data-action="toggle-task" data-id="${task.id}" aria-label="${task.status === "done" ? "Marquer à faire" : "Marquer terminé"}">✓</button>
        <div>
          <div class="row" style="gap:8px">
            <span class="task__day">J${task.day}</span>
            <span class="task__title">${esc(task.title)}</span>
            ${task.status === "blocked" ? '<span class="badge badge--blocked">Bloquée</span>' : ""}
          </div>
          ${task.deliverable ? `<p class="task__deliverable">Livrable : ${esc(task.deliverable)}</p>` : ""}
          <div class="task__meta">
            <span>${esc(fmtDate(task.due_date))}</span>
            ${task.owner ? `<span>· ${esc(task.owner)}</span>` : ""}
            ${task.status !== "done" && isOverdue(task.due_date, task.status) ? '<span class="badge badge--danger">En retard</span>' : ""}
            ${proof ? `<span>· <a href="${esc(proof)}" target="_blank" rel="noopener noreferrer">Preuve</a></span>` : ""}
            ${task.notes ? `<span>· ${esc(task.notes)}</span>` : ""}
          </div>
        </div>
        <div class="task__actions">
          <select class="select select--inline" data-inline-status="tasks" data-id="${task.id}">
            ${state.meta.statuses.task.map((status) => `<option value="${esc(status)}" ${task.status === status ? "selected" : ""}>${esc(label("task", status))}</option>`).join("")}
          </select>
          <button class="btn btn--ghost btn--icon" data-action="edit-task" data-id="${task.id}">Éditer</button>
          <button class="btn btn--danger btn--icon" data-action="delete-task" data-id="${task.id}">×</button>
        </div>
      </article>`;
  }

  /* Pipeline */

  async function renderPipeline() {
    state.contacts = await api("/api/contacts");
    const filters = state.filters.contacts;
    const all = state.contacts;

    const filtered = all.filter((contact) => {
      if (filters.status && contact.status !== filters.status) return false;
      if (filters.priority && contact.priority !== filters.priority) return false;
      if (filters.q) {
        const haystack = `${contact.name} ${contact.type} ${contact.notes} ${contact.contact}`.toLowerCase();
        if (!haystack.includes(filters.q.toLowerCase())) return false;
      }
      return true;
    });

    const weights = { a_qualifier: 0, contacte: 0.1, en_discussion: 0.25, soumis: 0.5, engage: 1, encaisse: 1, refuse: 0 };
    const committed = all
      .filter((contact) => ["engage", "encaisse"].includes(contact.status))
      .reduce((sum, contact) => sum + Number(contact.committed_amount || 0), 0);
    const weighted = all.reduce(
      (sum, contact) => sum + Number(contact.target_amount || 0) * (weights[contact.status] || 0),
      0
    );
    const activePipeline = all
      .filter((contact) => ["contacte", "en_discussion", "soumis"].includes(contact.status))
      .reduce((sum, contact) => sum + Number(contact.target_amount || 0), 0);
    const engagedCount = all.filter((contact) => ["engage", "encaisse"].includes(contact.status)).length;

    const rows = filtered.length
      ? filtered
          .map(
            (contact) => `
        <tr>
          <td class="nowrap muted">${contact.n || "—"}</td>
          <td class="cell-main">
            <span class="cell-title">${externalLink(contact.link, contact.name)}</span>
            <span class="cell-sub">${esc(contact.type || "Type non précisé")}</span>
          </td>
          <td>${priorityBadge(contact.priority)}</td>
          <td class="num">${esc(kusd(contact.target_amount))}</td>
          <td>
            <select class="select select--inline" data-inline-status="contacts" data-id="${contact.id}">
              ${state.meta.statuses.contact.map((status) => `<option value="${esc(status)}" ${contact.status === status ? "selected" : ""}>${esc(label("contact", status))}</option>`).join("")}
            </select>
          </td>
          <td class="cell-main">
            ${contact.next_action ? `<span class="cell-title">${esc(contact.next_action)}</span>` : '<span class="muted">—</span>'}
            <span class="cell-sub ${isOverdue(contact.next_action_on, contact.status) ? "form-error" : ""}">${contact.next_action_on ? esc(fmtDate(contact.next_action_on)) : "Pas de date"}</span>
          </td>
          <td class="num">${esc(kusd(contact.committed_amount))}</td>
          <td>
            <div class="row-actions">
              <button class="btn btn--ghost btn--icon" data-action="edit-contact" data-id="${contact.id}">Éditer</button>
              <button class="btn btn--danger btn--icon" data-action="delete-contact" data-id="${contact.id}">×</button>
            </div>
          </td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="8">${empty("Aucun contact pour ces filtres.")}</td></tr>`;

    viewEl.innerHTML = `
      <section class="kpi-grid">
        ${kpiCard({ label: "Contacts", value: String(all.length), meta: `${all.filter((contact) => contact.priority === "P0").length} en P0 · ${all.filter((contact) => contact.priority === "P1").length} en P1` })}
        ${kpiCard({ label: "Pipeline actif", value: esc(kusd(activePipeline)), meta: "Contactés, en discussion, soumis", tone: "blue" })}
        ${kpiCard({ label: "Pipeline pondéré", value: esc(kusd(weighted)), meta: "Probabilité par statut", tone: "acid" })}
        ${kpiCard({ label: "Engagé / encaissé", value: esc(kusd(committed)), meta: `${engagedCount} source(s)`, tone: "green" })}
      </section>

      <div class="card">
        <div class="toolbar">
          <input class="input input--search" id="contact-search" type="search" placeholder="Rechercher un nom, un type, une note…" value="${esc(filters.q)}" />
          <select class="select" id="contact-status">
            <option value="">Tous les statuts</option>
            ${state.meta.statuses.contact.map((status) => `<option value="${esc(status)}" ${filters.status === status ? "selected" : ""}>${esc(label("contact", status))}</option>`).join("")}
          </select>
          <select class="select" id="contact-priority">
            <option value="">Toutes priorités</option>
            ${state.meta.statuses.priority.map((priority) => `<option value="${esc(priority)}" ${filters.priority === priority ? "selected" : ""}>${esc(priority)}</option>`).join("")}
          </select>
          <span class="spacer"></span>
          <a class="btn btn--ghost btn--small" href="/api/export/contacts.csv">Export CSV</a>
          <button class="btn btn--primary btn--small" data-action="add-contact">Nouveau contact</button>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead>
              <tr><th>#</th><th>Source</th><th>Priorité</th><th class="num">Ticket visé</th><th>Statut</th><th>Prochaine action</th><th class="num">Engagé</th><th></th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;

    bindContactFilters();
  }

  function bindContactFilters() {
    const filters = state.filters.contacts;
    const search = document.getElementById("contact-search");
    search?.addEventListener("input", (event) => {
      filters.q = event.target.value;
      const caret = event.target.selectionStart;
      renderPipeline().then(() => {
        const next = document.getElementById("contact-search");
        if (next) {
          next.focus();
          next.setSelectionRange(caret, caret);
        }
      });
    });
    document.getElementById("contact-status")?.addEventListener("change", (event) => {
      filters.status = event.target.value;
      renderPipeline();
    });
    document.getElementById("contact-priority")?.addEventListener("change", (event) => {
      filters.priority = event.target.value;
      renderPipeline();
    });
  }

  /* Flux */

  async function renderFlux() {
    state.flows = await api("/api/flows");
    const filters = state.filters.flows;
    const all = state.flows;
    const filtered = all.filter((flow) => {
      if (filters.direction && flow.direction !== filters.direction) return false;
      if (filters.status && flow.status !== filters.status) return false;
      if (filters.category && flow.category !== filters.category) return false;
      return true;
    });

    const received = all
      .filter((flow) => flow.direction === "in" && flow.status === "recu")
      .reduce((sum, flow) => sum + Number(flow.amount || 0), 0);
    const spent = all
      .filter((flow) => flow.direction === "out" && flow.status === "regle")
      .reduce((sum, flow) => sum + Number(flow.amount || 0) + Number(flow.fees || 0), 0);
    const plannedIn = all
      .filter((flow) => flow.direction === "in" && ["prevu", "engage"].includes(flow.status))
      .reduce((sum, flow) => sum + Number(flow.amount || 0), 0);
    const plannedOut = all
      .filter((flow) => flow.direction === "out" && ["prevu", "engage"].includes(flow.status))
      .reduce((sum, flow) => sum + Number(flow.amount || 0), 0);

    const rows = filtered.length
      ? filtered
          .map(
            (flow) => `
        <tr>
          <td class="nowrap">${fmtDate(flow.date)}</td>
          <td>${flow.direction === "in" ? '<span class="badge badge--green">Entrée</span>' : '<span class="badge badge--danger">Sortie</span>'}</td>
          <td>${esc(categoryLabel(flow.category))}</td>
          <td class="cell-main"><span class="cell-title">${esc(flow.counterparty || "—")}</span>${flow.notes ? `<span class="cell-sub">${esc(flow.notes)}</span>` : ""}</td>
          <td class="num ${flow.direction === "in" ? "" : "form-error"}">${flow.direction === "in" ? "+" : "−"}${esc(money(flow.amount))}${Number(flow.fees) ? `<span class="cell-sub">frais ${esc(money(flow.fees))}</span>` : ""}</td>
          <td>${esc(flow.asset)}</td>
          <td>${esc(flow.network || "—")}</td>
          <td>${shortHash(flow.tx_hash)}</td>
          <td>
            <select class="select select--inline" data-inline-status="flows" data-id="${flow.id}">
              ${state.meta.statuses.flow.map((status) => `<option value="${esc(status)}" ${flow.status === status ? "selected" : ""}>${esc(label("flow", status))}</option>`).join("")}
            </select>
          </td>
          <td class="nowrap ${isOverdue(flow.due_date, flow.status) ? "form-error" : ""}">${flow.due_date ? fmtDate(flow.due_date) : "—"}</td>
          <td>
            <div class="row-actions">
              <button class="btn btn--ghost btn--icon" data-action="edit-flow" data-id="${flow.id}">Éditer</button>
              <button class="btn btn--danger btn--icon" data-action="delete-flow" data-id="${flow.id}">×</button>
            </div>
          </td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="11">${empty("Aucun flux pour ces filtres.")}</td></tr>`;

    viewEl.innerHTML = `
      <section class="kpi-grid">
        ${kpiCard({ label: "Entrées reçues", value: esc(kusd(received)), meta: "Statut « reçu »", tone: "green" })}
        ${kpiCard({ label: "Sorties réglées", value: esc(kusd(spent)), meta: "Montant + frais", tone: "coral" })}
        ${kpiCard({ label: "Trésorerie nette", value: esc(kusd(received - spent)), meta: "Entrées − sorties", tone: received - spent >= 0 ? "acid" : "coral" })}
        ${kpiCard({ label: "Attendu", value: esc(kusd(plannedIn)), meta: `À régler ${esc(kusd(plannedOut))}`, tone: "blue" })}
      </section>

      <div class="card">
        <div class="toolbar">
          <select class="select" id="flow-direction">
            <option value="">Tous les sens</option>
            <option value="in" ${filters.direction === "in" ? "selected" : ""}>Entrées</option>
            <option value="out" ${filters.direction === "out" ? "selected" : ""}>Sorties</option>
          </select>
          <select class="select" id="flow-status">
            <option value="">Tous les statuts</option>
            ${state.meta.statuses.flow.map((status) => `<option value="${esc(status)}" ${filters.status === status ? "selected" : ""}>${esc(label("flow", status))}</option>`).join("")}
          </select>
          <select class="select" id="flow-category">
            <option value="">Toutes catégories</option>
            ${state.meta.categories.map((category) => `<option value="${esc(category.value)}" ${filters.category === category.value ? "selected" : ""}>${esc(category.label)}</option>`).join("")}
          </select>
          <span class="spacer"></span>
          <a class="btn btn--ghost btn--small" href="/api/export/flows.csv">Export CSV</a>
          <button class="btn btn--primary btn--small" data-action="add-flow">Nouveau flux</button>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead>
              <tr><th>Date</th><th>Sens</th><th>Catégorie</th><th>Contrepartie</th><th class="num">Montant</th><th>Actif</th><th>Réseau</th><th>Tx</th><th>Statut</th><th>Échéance</th><th></th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;

    document.getElementById("flow-direction")?.addEventListener("change", (event) => {
      filters.direction = event.target.value;
      renderFlux();
    });
    document.getElementById("flow-status")?.addEventListener("change", (event) => {
      filters.status = event.target.value;
      renderFlux();
    });
    document.getElementById("flow-category")?.addEventListener("change", (event) => {
      filters.category = event.target.value;
      renderFlux();
    });
  }

  /* Engagements */

  async function renderEngagements() {
    state.debts = await api("/api/debts");
    const all = state.debts;
    const active = all.filter((debt) => ["engage", "encaisse"].includes(debt.status));
    const principalActive = active.reduce((sum, debt) => sum + Number(debt.principal || 0), 0);
    const pipeline = all
      .filter((debt) => debt.status === "pipeline")
      .reduce((sum, debt) => sum + Number(debt.principal || 0), 0);
    const reimbursed = all
      .filter((debt) => debt.status === "rembourse")
      .reduce((sum, debt) => sum + Number(debt.principal || 0), 0);
    const cost = active.reduce((sum, debt) => {
      const start = debt.start_date ? new Date(`${debt.start_date}T00:00:00`) : null;
      const end = debt.maturity ? new Date(`${debt.maturity}T00:00:00`) : null;
      let months = 0;
      if (start && end && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
        months = Math.max(0, (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()));
      }
      return sum + Number(debt.principal || 0) * (Number(debt.rate || 0) / 100) * (months / 12);
    }, 0);

    const rows = all.length
      ? all
          .map(
            (debt) => `
        <tr>
          <td class="cell-main"><span class="cell-title">${esc(debt.counterparty)}</span><span class="cell-sub">${esc(debt.kind || "—")}</span></td>
          <td class="num">${esc(money(debt.principal))}</td>
          <td class="num">${decimalFmt.format(Number(debt.rate) || 0)} %</td>
          <td class="nowrap">${fmtDate(debt.start_date)}</td>
          <td class="nowrap ${isOverdue(debt.maturity, debt.status, ["rembourse", "defaut"]) ? "form-error" : ""}">${fmtDate(debt.maturity)}</td>
          <td>${esc(debt.collateral || "—")}</td>
          <td>
            <select class="select select--inline" data-inline-status="debts" data-id="${debt.id}">
              ${state.meta.statuses.debt.map((status) => `<option value="${esc(status)}" ${debt.status === status ? "selected" : ""}>${esc(label("debt", status))}</option>`).join("")}
            </select>
          </td>
          <td>${safeHref(debt.proof) ? `<a href="${esc(safeHref(debt.proof))}" target="_blank" rel="noopener noreferrer">Preuve</a>` : "—"}</td>
          <td>
            <div class="row-actions">
              <button class="btn btn--ghost btn--icon" data-action="edit-debt" data-id="${debt.id}">Éditer</button>
              <button class="btn btn--danger btn--icon" data-action="delete-debt" data-id="${debt.id}">×</button>
            </div>
          </td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="9">${empty("Aucun engagement enregistré. Ajoute les dettes DeFi/P2P dès qu'elles sont signées.")}</td></tr>`;

    viewEl.innerHTML = `
      <section class="kpi-grid">
        ${kpiCard({ label: "Dette active", value: esc(kusd(principalActive)), meta: `${active.length} engagement(s)`, tone: "coral" })}
        ${kpiCard({ label: "Coût estimé", value: esc(kusd(cost)), meta: "Intérêts sur la durée", tone: "acid" })}
        ${kpiCard({ label: "Pipeline", value: esc(kusd(pipeline)), meta: "En négociation", tone: "blue" })}
        ${kpiCard({ label: "Remboursé", value: esc(kusd(reimbursed)), meta: "Principal clôturé", tone: "green" })}
      </section>

      <div class="card">
        <div class="card__head">
          <div>
            <h2>Registre des engagements</h2>
            <p>Waterfall : frais/intérêts → réserve → dettes garanties → P2P court terme → autres.</p>
          </div>
          <div class="row">
            <a class="btn btn--ghost btn--small" href="/api/export/debts.csv">Export CSV</a>
            <button class="btn btn--primary btn--small" data-action="add-debt">Nouvel engagement</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead>
              <tr><th>Contrepartie</th><th class="num">Principal</th><th class="num">Taux</th><th>Début</th><th>Échéance</th><th>Collatéral</th><th>Statut</th><th>Preuve</th><th></th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;
  }

  /* Scenarios */

  async function renderScenarios() {
    const [data, summary] = await Promise.all([api("/api/scenarios"), api("/api/summary")]);
    state.scenarios = data;
    state.summary = summary;
    updateSideTarget(summary);

    const active = data.scenarios[state.scenario] || data.scenarios.base;
    const columns = active.columns;
    const rows = data.rows
      .map((row) => {
        const values = active.values[row.key] || [];
        const cls = row.type === "in" ? "is-in" : row.type === "out" ? "is-out" : "is-total";
        return `<tr class="${cls}">
          <td>${esc(row.label)}</td>
          ${values.map((value) => `<td class="num ${value < 0 ? "neg" : ""}">${plain(value)}</td>`).join("")}
        </tr>`;
      })
      .join("");

    const tabs = Object.entries(data.scenarios)
      .map(
        ([key, scenario]) =>
          `<button type="button" class="${key === state.scenario ? "active" : ""}" data-action="scenario-tab" data-scenario="${esc(key)}">${esc(scenario.label)}</button>`
      )
      .join("");

    const repayment = data.repayment.plan
      .map(
        (row) => `<tr>
          <td><strong>${esc(row.month)}</strong></td>
          <td>${esc(row.source)}</td>
          <td>${esc(row.action)}</td>
          <td class="num">${esc(row.share)}</td>
          <td class="small muted">${esc(row.notes)}</td>
        </tr>`
      )
      .join("");

    viewEl.innerHTML = `
      <div class="card">
        <div class="card__head">
          <div>
            <h2>Cash-flow sur 6 mois</h2>
            <p>Montants en kUSD · M4-M6 en cumulé · scénario ${esc(active.label)}</p>
          </div>
          <div class="tabs">${tabs}</div>
        </div>
        <div class="table-wrap">
          <table class="data scenario-table">
            <thead><tr><th>Poste</th>${columns.map((column) => `<th class="num">${esc(column)}</th>`).join("")}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div class="row" style="margin-top:14px">
          <span class="small muted">Scénario de référence : ${esc(data.scenarios[summary.settings.scenario]?.label || "Base")}</span>
          <span class="spacer"></span>
          <button class="btn btn--ghost btn--small" data-action="set-scenario" data-scenario="${esc(state.scenario)}">Définir comme référence</button>
        </div>
      </div>

      <div class="card">
        <div class="card__head"><h2>Plan de remboursement</h2><span class="small muted">3 à 6 mois</span></div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Mois</th><th>Source principale</th><th>Action</th><th class="num">Principal cumulé</th><th>Notes</th></tr></thead>
            <tbody>${repayment}</tbody>
          </table>
        </div>
      </div>

      <div class="grid grid--2">
        <div class="card">
          <div class="card__head"><h2>Waterfall de remboursement</h2></div>
          <ol class="checklist">${data.repayment.waterfall.map((item) => `<li>${esc(item)}</li>`).join("")}</ol>
        </div>
        <div class="card">
          <div class="card__head"><h2>Cibles hebdomadaires</h2></div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th>Semaine</th><th class="num">Prudent</th><th class="num">Base</th><th class="num">Optimiste</th><th class="num">Reçu</th></tr></thead>
              <tbody>
                ${summary.weeks
                  .map(
                    (week) => `<tr>
                      <td>${esc(week.label)}</td>
                      <td class="num">${plain(week.prudent)}</td>
                      <td class="num">${plain(week.base)}</td>
                      <td class="num">${plain(week.optimistic)}</td>
                      <td class="num">${plain(week.received / 1000)}</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
          <p class="small muted" style="margin-top:10px">Les cibles sont en kUSD ; la colonne « Reçu » est calculée sur les flux datés dans chaque semaine du sprint.</p>
        </div>
      </div>`;
  }

  /* Rapports */

  async function renderRapports() {
    const [summary, decisions] = await Promise.all([api("/api/summary"), api("/api/decisions")]);
    state.summary = summary;
    state.decisions = decisions;
    updateSideTarget(summary);

    const k = summary.kpis;
    const decisionRows = decisions.length
      ? decisions
          .map(
            (decision) => `<tr>
          <td class="nowrap">${fmtDate(decision.date)}</td>
          <td class="cell-main"><span class="cell-title">${esc(decision.decision)}</span>${decision.rationale ? `<span class="cell-sub">${esc(decision.rationale)}</span>` : ""}</td>
          <td>${esc(decision.impact || "—")}</td>
          <td><button class="btn btn--danger btn--icon" data-action="delete-decision" data-id="${decision.id}">×</button></td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="4">${empty("Aucune décision documentée.")}</td></tr>`;

    const statusRows = Object.entries(summary.contactsByStatus)
      .map(
        ([status, entry]) => `<tr>
          <td>${statusBadge("contact", status)}</td>
          <td class="num">${entry.total}</td>
          <td class="num">${esc(kusd(entry.amount))}</td>
        </tr>`
      )
      .join("");

    viewEl.innerHTML = `
      <div class="card">
        <div class="card__head">
          <div><h2>Synthèse imprimable</h2><p>État au ${fmtDate(today())}</p></div>
          <div class="row">
            <button class="btn btn--ghost btn--small" data-action="print">Imprimer</button>
            <a class="btn btn--ghost btn--small" href="/api/export/snapshot.json">Snapshot JSON</a>
          </div>
        </div>
        <div class="kpi-grid">
          ${kpiCard({ label: "Objectif", value: esc(kusd(summary.target)) })}
          ${kpiCard({ label: "Sécurisé", value: esc(kusd(k.secured)), tone: "acid" })}
          ${kpiCard({ label: "Encaissé", value: esc(kusd(k.received)), tone: "green" })}
          ${kpiCard({ label: "Trésorerie", value: esc(kusd(k.cash)), tone: k.cash >= 0 ? "" : "coral" })}
          ${kpiCard({ label: "Pipeline pondéré", value: esc(kusd(k.pipelineWeighted)), tone: "blue" })}
          ${kpiCard({ label: "Dette active", value: esc(kusd(k.debtActive)), tone: "coral" })}
        </div>
        <p class="small muted" style="margin-top:14px">Écart à l'objectif : <strong>${esc(money(Math.max(0, k.gap)))}</strong> · tâches terminées : ${summary.progress.doneTasks}/${summary.progress.totalTasks} · J-${summary.progress.daysLeft}.</p>
      </div>

      <div class="grid grid--2">
        <div class="card">
          <div class="card__head"><h2>Pipeline par statut</h2></div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th>Statut</th><th class="num">Contacts</th><th class="num">Ticket visé</th></tr></thead>
              <tbody>${statusRows || `<tr><td colspan="3">${empty("Aucun contact.")}</td></tr>`}</tbody>
            </table>
          </div>
        </div>
        <div class="card">
          <div class="card__head"><h2>Exports</h2></div>
          <div class="row">
            ${["tasks", "contacts", "flows", "debts", "decisions"]
              .map((entity) => `<a class="btn btn--ghost btn--small" href="/api/export/${entity}.csv">${esc(entity)}.csv</a>`)
              .join("")}
          </div>
          <p class="small muted" style="margin-top:12px">Le snapshot JSON contient les paramètres, la synthèse et toutes les tables. Il sert de sauvegarde ou de pièce jointe au data room.</p>
        </div>
      </div>

      <div class="card">
        <div class="card__head">
          <div><h2>Journal des décisions</h2><p>Documente les arbitrages du sprint.</p></div>
          <button class="btn btn--primary btn--small" data-action="add-decision">Ajouter une décision</button>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Date</th><th>Décision</th><th>Impact</th><th></th></tr></thead>
            <tbody>${decisionRows}</tbody>
          </table>
        </div>
      </div>`;
  }

  /* Parametres */

  async function renderParametres() {
    const settings = await api("/api/settings");
    state.settings = settings;
    let health = null;
    try {
      health = await api("/api/health");
      state.health = health;
    } catch (error) {
      health = null;
    }

    const networkOptions = [...new Set([...(state.meta.networks || []), settings.network].filter(Boolean))];
    const counts = health?.counts || {};

    viewEl.innerHTML = `
      <div class="grid grid--2">
        <form class="card" id="settings-form">
          <div class="card__head"><h2>Paramètres du sprint</h2></div>
          <div class="form-grid">
            <label class="field field--wide"><span>Organisation</span><input class="input" name="organization" value="${esc(settings.organization || "")}" /></label>
            <label class="field"><span>Objectif de sécurisation (USD)</span><input class="input" type="number" min="1" step="1000" name="target_amount" value="${esc(settings.target_amount || 0)}" required /></label>
            <label class="field"><span>Date de début (J1)</span><input class="input" type="date" name="sprint_start" value="${esc(settings.sprint_start || "")}" required /></label>
            <label class="field field--wide"><span>Adresse du Gnosis Safe</span><input class="input" name="safe_address" value="${esc(settings.safe_address || "")}" placeholder="0x…" /></label>
            <label class="field"><span>Réseau principal</span>
              <select class="select" name="network">
                ${networkOptions.map((network) => `<option value="${esc(network)}" ${settings.network === network ? "selected" : ""}>${esc(network)}</option>`).join("")}
              </select>
            </label>
            <label class="field"><span>Devise d'affichage</span><input class="input" name="currency" value="${esc(settings.currency || "USD")}" /></label>
            <label class="field field--wide"><span>Scénario de référence</span>
              <select class="select" name="scenario">
                <option value="prudent" ${settings.scenario === "prudent" ? "selected" : ""}>Prudent</option>
                <option value="base" ${settings.scenario === "base" ? "selected" : ""}>Base</option>
                <option value="optimistic" ${settings.scenario === "optimistic" ? "selected" : ""}>Optimiste</option>
              </select>
            </label>
            <p class="form-error field--wide" id="settings-error"></p>
          </div>
          <div class="row" style="margin-top:14px">
            <button class="btn btn--primary" type="submit">Enregistrer</button>
            <a class="btn btn--ghost btn--small" href="/api/export/snapshot.json">Sauvegarde JSON</a>
          </div>
        </form>

        <div class="stack">
          <div class="card">
            <div class="card__head"><h2>Serveur</h2></div>
            <div class="stat-strip">
              <div class="stat"><span>Version</span><strong>v${esc(health?.version || state.meta.version)}</strong></div>
              <div class="stat"><span>Uptime</span><strong>${esc(health ? `${Math.floor(health.uptime / 60)} min` : "—")}</strong></div>
              <div class="stat"><span>Auth</span><strong>${health?.authRequired ? "Activée" : "Locale"}</strong></div>
            </div>
            <p class="small muted" style="margin-top:12px;word-break:break-all">Base : <span class="mono">${esc(health?.dbPath || "—")}</span></p>
            <div class="row" style="margin-top:12px">
              ${Object.entries(counts).map(([key, value]) => `<span class="tag">${esc(key)} · ${value}</span>`).join("")}
            </div>
          </div>
          <div class="card">
            <div class="card__head"><h2>Sécurité</h2></div>
            <p class="small muted">Le serveur écoute sur <span class="mono">${esc(window.location.host)}</span>. Sans mot de passe, garde-le en local. Pour l'exposer, définis <span class="mono">FUND_PASSWORD</span> et un <span class="mono">SESSION_SECRET</span> dans <span class="mono">.env</span>, puis redémarre.</p>
            <div class="note note--blue" style="margin-top:12px">Les secrets ne sont jamais exposés par l'API. Le fichier SQLite reste dans <span class="mono">data/</span> et n'est pas servi par le site.</div>
          </div>
          <div class="card">
            <div class="card__head"><h2>À propos</h2></div>
            <p class="small muted">MFB Fund Ops suit le plan <span class="mono">plan-financement-mdf.md</span> : sprint J1-J21, pipeline de 30 sources, flux on-chain, engagements et scénarios prudent/base/optimiste.</p>
          </div>
        </div>
      </div>`;

    document.getElementById("settings-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.target;
      const formData = new FormData(form);
      const payload = {
        organization: String(formData.get("organization") || ""),
        target_amount: Number(formData.get("target_amount") || 0),
        sprint_start: String(formData.get("sprint_start") || ""),
        safe_address: String(formData.get("safe_address") || ""),
        network: String(formData.get("network") || ""),
        currency: String(formData.get("currency") || "USD"),
        scenario: String(formData.get("scenario") || "base"),
      };
      try {
        state.settings = await api("/api/settings", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        toast("Paramètres enregistrés.");
        await route();
      } catch (error) {
        document.getElementById("settings-error").textContent = error.message;
      }
    });
  }

  /* Forms */

  const ENTITIES = {
    contacts: {
      api: "/api/contacts",
      title: "contact",
      fields: () => [
        { key: "n", label: "Numéro", type: "number", min: 0, step: 1 },
        { key: "name", label: "Nom", type: "text", required: true },
        { key: "link", label: "Lien", type: "url", wide: true, placeholder: "https://…" },
        { key: "type", label: "Type", type: "text" },
        { key: "priority", label: "Priorité", type: "select", options: state.meta.statuses.priority },
        { key: "status", label: "Statut", type: "select", options: state.meta.statuses.contact, labels: (value) => label("contact", value) },
        { key: "target_amount", label: "Ticket visé (USD)", type: "number", min: 0, step: 1000 },
        { key: "committed_amount", label: "Montant engagé (USD)", type: "number", min: 0, step: 1000 },
        { key: "contact", label: "Contact / canal", type: "text" },
        { key: "contacted_on", label: "Contacté le", type: "date" },
        { key: "next_action", label: "Prochaine action", type: "text", wide: true },
        { key: "next_action_on", label: "Date de la prochaine action", type: "date" },
        { key: "eligibility", label: "Éligibilité", type: "textarea", wide: true },
        { key: "notes", label: "Notes", type: "textarea", wide: true },
      ],
      defaults: { priority: "P2", status: "a_qualifier", n: 0, target_amount: 0, committed_amount: 0 },
    },
    flows: {
      api: "/api/flows",
      title: "flux",
      fields: () => [
        { key: "date", label: "Date", type: "date", required: true, default: today() },
        { key: "direction", label: "Sens", type: "select", options: ["in", "out"], labels: (value) => (value === "in" ? "Entrée" : "Sortie"), required: true },
        { key: "category", label: "Catégorie", type: "select", options: state.meta.categories.map((item) => item.value), labels: categoryLabel },
        { key: "status", label: "Statut", type: "select", options: state.meta.statuses.flow, labels: (value) => label("flow", value) },
        { key: "counterparty", label: "Contrepartie", type: "text", wide: true },
        { key: "amount", label: "Montant", type: "number", min: 0, step: 0.01, required: true },
        { key: "asset", label: "Actif", type: "select", options: state.meta.assets },
        { key: "fees", label: "Frais", type: "number", min: 0, step: 0.01 },
        { key: "network", label: "Réseau", type: "select", options: state.meta.networks },
        { key: "safe_address", label: "Adresse Safe", type: "text", wide: true },
        { key: "tx_hash", label: "Hash de transaction", type: "text", wide: true },
        { key: "due_date", label: "Échéance", type: "date" },
        { key: "notes", label: "Notes", type: "textarea", wide: true },
      ],
      defaults: { direction: "in", category: "financement", status: "prevu", asset: "USDC", network: "ethereum", date: today(), amount: 0, fees: 0 },
    },
    debts: {
      api: "/api/debts",
      title: "engagement",
      fields: () => [
        { key: "counterparty", label: "Contrepartie", type: "text", required: true },
        { key: "kind", label: "Type", type: "text", placeholder: "Aave, Hodl Hodl, angel…" },
        { key: "principal", label: "Principal (USD)", type: "number", min: 0, step: 1000 },
        { key: "rate", label: "Taux annuel (%)", type: "number", min: 0, step: 0.1 },
        { key: "start_date", label: "Début", type: "date" },
        { key: "maturity", label: "Échéance", type: "date" },
        { key: "status", label: "Statut", type: "select", options: state.meta.statuses.debt, labels: (value) => label("debt", value) },
        { key: "collateral", label: "Collatéral", type: "text" },
        { key: "proof", label: "Preuve (lien)", type: "url", wide: true },
        { key: "notes", label: "Notes", type: "textarea", wide: true },
      ],
      defaults: { status: "pipeline", principal: 0, rate: 0 },
    },
    tasks: {
      api: "/api/tasks",
      title: "tâche",
      fields: () => [
        { key: "day", label: "Jour (1-21)", type: "number", min: 1, max: 21, step: 1, required: true },
        { key: "due_date", label: "Échéance", type: "date" },
        { key: "title", label: "Titre", type: "text", wide: true, required: true },
        { key: "deliverable", label: "Livrable", type: "text", wide: true },
        { key: "owner", label: "Responsable", type: "text" },
        { key: "status", label: "Statut", type: "select", options: state.meta.statuses.task, labels: (value) => label("task", value) },
        { key: "proof", label: "Preuve (lien)", type: "url", wide: true },
        { key: "notes", label: "Notes", type: "textarea", wide: true },
      ],
      defaults: { day: 1, status: "todo", due_date: today() },
    },
    decisions: {
      api: "/api/decisions",
      title: "décision",
      fields: () => [
        { key: "date", label: "Date", type: "date", default: today() },
        { key: "impact", label: "Impact", type: "text" },
        { key: "decision", label: "Décision", type: "text", wide: true, required: true },
        { key: "rationale", label: "Justification", type: "textarea", wide: true },
      ],
      defaults: { date: today() },
    },
  };

  function fieldHtml(field, value) {
    const span = field.wide ? "field field--wide" : "field";
    const required = field.required ? "required" : "";
    const name = esc(field.key);
    const current = value ?? field.default ?? "";

    if (field.type === "select") {
      const options = (field.options || []).map((option) => {
        const optionValue = typeof option === "string" ? option : option.value;
        const optionLabel = field.labels
          ? field.labels(optionValue)
          : typeof option === "string"
            ? option
            : option.label;
        return `<option value="${esc(optionValue)}" ${String(current) === String(optionValue) ? "selected" : ""}>${esc(optionLabel)}</option>`;
      });
      return `<label class="${span}"><span>${esc(field.label)}</span><select class="select" name="${name}" ${required}>${options.join("")}</select></label>`;
    }

    if (field.type === "textarea") {
      return `<label class="${span}"><span>${esc(field.label)}</span><textarea class="textarea" name="${name}" ${required}>${esc(current)}</textarea></label>`;
    }

    const type = field.type || "text";
    const min = field.min !== undefined ? `min="${field.min}"` : "";
    const max = field.max !== undefined ? `max="${field.max}"` : "";
    const step = field.step !== undefined ? `step="${field.step}"` : "";
    const placeholder = field.placeholder ? `placeholder="${esc(field.placeholder)}"` : "";
    return `<label class="${span}"><span>${esc(field.label)}</span><input class="input" type="${type}" name="${name}" value="${esc(current)}" ${required} ${min} ${max} ${step} ${placeholder} /></label>`;
  }

  function openEntityForm(entity, record = null) {
    const config = ENTITIES[entity];
    if (!config) return;
    const fields = config.fields();
    const values = { ...config.defaults, ...(record || {}) };

    modalRoot.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-label="${record ? "Modifier" : "Ajouter"} ${esc(config.title)}">
        <form class="modal__panel" id="entity-form">
          <div class="modal__head">
            <h2>${record ? "Modifier" : "Ajouter"} ${esc(config.title)}</h2>
            <button class="btn btn--ghost btn--small" type="button" data-modal="close">Fermer</button>
          </div>
          <div class="modal__body">
            <div class="form-grid">
              ${fields.map((field) => fieldHtml(field, values[field.key])).join("")}
              <p class="form-error field--wide" id="form-error"></p>
            </div>
          </div>
          <div class="modal__foot">
            ${record ? `<button class="btn btn--danger" type="button" id="form-delete">Supprimer</button>` : ""}
            <span class="spacer"></span>
            <button class="btn btn--ghost" type="button" data-modal="close">Annuler</button>
            <button class="btn btn--primary" type="submit">${record ? "Enregistrer" : "Créer"}</button>
          </div>
        </form>
      </div>`;

    const modal = modalRoot.querySelector(".modal");
    const form = modalRoot.querySelector("#entity-form");
    const errorEl = modalRoot.querySelector("#form-error");

    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeModal();
    });
    modalRoot.querySelectorAll('[data-modal="close"]').forEach((button) => {
      button.addEventListener("click", closeModal);
    });
    document.addEventListener("keydown", onEscape);
    window.setTimeout(() => form.querySelector("input, select, textarea")?.focus(), 50);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      errorEl.textContent = "";
      const formData = new FormData(form);
      const payload = {};
      for (const field of fields) {
        const raw = formData.get(field.key);
        if (field.type === "number") {
          payload[field.key] = raw === "" || raw === null ? 0 : Number(raw);
        } else {
          payload[field.key] = raw === null ? "" : String(raw);
        }
      }
      try {
        const path = record ? `${config.api}/${record.id}` : config.api;
        await api(path, {
          method: record ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        });
        closeModal();
        toast(record ? "Modifications enregistrées." : `${config.title.charAt(0).toUpperCase()}${config.title.slice(1)} créé.`);
        await route();
      } catch (error) {
        errorEl.textContent = error.message;
      }
    });

    if (record) {
      modalRoot.querySelector("#form-delete").addEventListener("click", async () => {
        if (!window.confirm(`Supprimer ce ${config.title} ? Cette action est définitive.`)) return;
        try {
          await api(`${config.api}/${record.id}`, { method: "DELETE" });
          closeModal();
          toast("Supprimé.");
          await route();
        } catch (error) {
          errorEl.textContent = error.message;
        }
      });
    }
  }

  function onEscape(event) {
    if (event.key === "Escape") closeModal();
  }

  function closeModal() {
    modalRoot.innerHTML = "";
    document.removeEventListener("keydown", onEscape);
  }

  async function deleteEntity(entity, id) {
    const config = ENTITIES[entity];
    if (!config) return;
    if (!window.confirm(`Supprimer ce ${config.title} ? Cette action est définitive.`)) return;
    try {
      await api(`${config.api}/${id}`, { method: "DELETE" });
      toast("Supprimé.");
      await route();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  /* Inline updates & actions */

  viewEl.addEventListener("change", async (event) => {
    const select = event.target.closest("[data-inline-status]");
    if (!select) return;
    const entity = select.dataset.inlineStatus;
    const id = Number(select.dataset.id);
    const status = select.value;
    try {
      await api(`/api/${entity}/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      toast(`Statut mis à jour : ${status}.`);
      await route();
    } catch (error) {
      toast(error.message, "error");
    }
  });

  viewEl.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    const id = Number(button.dataset.id);

    const find = (collection, itemId) => state[collection].find((item) => item.id === itemId);

    switch (action) {
      case "add-contact":
        openEntityForm("contacts");
        break;
      case "edit-contact":
        openEntityForm("contacts", find("contacts", id));
        break;
      case "delete-contact":
        await deleteEntity("contacts", id);
        break;
      case "add-flow":
        openEntityForm("flows");
        break;
      case "edit-flow":
        openEntityForm("flows", find("flows", id));
        break;
      case "delete-flow":
        await deleteEntity("flows", id);
        break;
      case "add-debt":
        openEntityForm("debts");
        break;
      case "edit-debt":
        openEntityForm("debts", find("debts", id));
        break;
      case "delete-debt":
        await deleteEntity("debts", id);
        break;
      case "add-task":
        openEntityForm("tasks");
        break;
      case "edit-task":
        openEntityForm("tasks", find("tasks", id));
        break;
      case "delete-task":
        await deleteEntity("tasks", id);
        break;
      case "toggle-task": {
        const task = find("tasks", id);
        if (!task) return;
        const status = task.status === "done" ? "todo" : "done";
        try {
          await api(`/api/tasks/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
          await route();
        } catch (error) {
          toast(error.message, "error");
        }
        break;
      }
      case "add-decision":
        openEntityForm("decisions");
        break;
      case "delete-decision": {
        if (!window.confirm("Supprimer cette décision ?")) return;
        try {
          await api(`/api/decisions/${id}`, { method: "DELETE" });
          toast("Décision supprimée.");
          await route();
        } catch (error) {
          toast(error.message, "error");
        }
        break;
      }
      case "scenario-tab": {
        state.scenario = button.dataset.scenario || "base";
        await renderScenarios();
        break;
      }
      case "set-scenario": {
        const scenario = button.dataset.scenario || "base";
        try {
          await api("/api/settings", {
            method: "PUT",
            body: JSON.stringify({ scenario }),
          });
          toast("Scénario de référence mis à jour.");
          await route();
        } catch (error) {
          toast(error.message, "error");
        }
        break;
      }
      case "print":
        window.print();
        break;
      default:
        break;
    }
  });

  boot();
})();
