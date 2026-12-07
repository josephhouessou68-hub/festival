const { db, all, get, run, transaction } = require("./db");
const {
  WEEKLY_TARGETS,
  SCENARIOS,
  SCENARIO_ROWS,
  REPAYMENT_PLAN,
  WATERFALL,
} = require("./seed");

const TASK_STATUS = ["todo", "doing", "done", "blocked"];
const CONTACT_STATUS = [
  "a_qualifier",
  "contacte",
  "en_discussion",
  "soumis",
  "engage",
  "encaisse",
  "refuse",
];
const FLOW_STATUS = ["prevu", "engage", "recu", "regle", "annule"];
const DEBT_STATUS = ["pipeline", "engage", "encaisse", "rembourse", "defaut"];
const PRIORITIES = ["P0", "P1", "P2", "P3"];

const SETTING_KEYS = [
  "target_amount",
  "sprint_start",
  "safe_address",
  "network",
  "currency",
  "scenario",
  "organization",
];

const CONTACT_WEIGHTS = {
  a_qualifier: 0,
  contacte: 0.1,
  en_discussion: 0.25,
  soumis: 0.5,
  engage: 1,
  encaisse: 1,
  refuse: 0,
};

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function scalar(sql, params = []) {
  const row = get(sql, params);
  if (!row) return 0;
  return number(Object.values(row)[0], 0);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function diffDays(fromIso, toIso) {
  const from = new Date(`${fromIso}T00:00:00Z`).getTime();
  const to = new Date(`${toIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return Math.round((to - from) / 86_400_000);
}

function monthsBetween(fromIso, toIso) {
  if (!fromIso || !toIso) return 0;
  const from = new Date(`${fromIso}T00:00:00Z`);
  const to = new Date(`${toIso}T00:00:00Z`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 0;
  return Math.max(
    0,
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
      (to.getUTCMonth() - from.getUTCMonth())
  );
}

function updateRow(table, id, data, fields, withUpdatedAt = true) {
  const sets = [];
  const params = [];
  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(data, field)) {
      sets.push(`${field} = ?`);
      params.push(data[field]);
    }
  }
  if (!sets.length) {
    return get(`SELECT * FROM ${table} WHERE id = ?`, [id]) || null;
  }
  if (withUpdatedAt) {
    sets.push("updated_at = datetime('now')");
  }
  params.push(id);
  run(`UPDATE ${table} SET ${sets.join(", ")} WHERE id = ?`, params);
  return get(`SELECT * FROM ${table} WHERE id = ?`, [id]) || null;
}

function removeRow(table, id) {
  const result = run(`DELETE FROM ${table} WHERE id = ?`, [id]);
  return result.changes > 0;
}

/* Tasks */

function listTasks(filters = {}) {
  const where = [];
  const params = [];
  if (filters.week) {
    where.push("week = ?");
    params.push(number(filters.week));
  }
  if (filters.status) {
    where.push("status = ?");
    params.push(filters.status);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  return all(
    `SELECT * FROM tasks ${clause} ORDER BY day ASC, sort_order ASC, id ASC`,
    params
  );
}

function createTask(data) {
  const day = Math.min(21, Math.max(1, Math.round(number(data.day, 1))));
  const result = run(
    `INSERT INTO tasks (day, week, due_date, title, deliverable, owner, status, proof, notes, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      day,
      Math.ceil(day / 7),
      String(data.due_date || ""),
      String(data.title || "Nouvelle tache").trim(),
      String(data.deliverable || ""),
      String(data.owner || ""),
      TASK_STATUS.includes(data.status) ? data.status : "todo",
      String(data.proof || ""),
      String(data.notes || ""),
      number(data.sort_order, day * 10 + 99),
    ]
  );
  return get("SELECT * FROM tasks WHERE id = ?", [result.lastInsertRowid]);
}

function updateTask(id, data) {
  const patch = { ...data };
  if (patch.status && !TASK_STATUS.includes(patch.status)) delete patch.status;
  if (Object.prototype.hasOwnProperty.call(patch, "day")) {
    const day = Math.min(21, Math.max(1, Math.round(number(patch.day, 1))));
    patch.day = day;
    patch.week = Math.ceil(day / 7);
  }
  return updateRow("tasks", id, patch, [
    "day",
    "week",
    "due_date",
    "title",
    "deliverable",
    "owner",
    "status",
    "proof",
    "notes",
    "sort_order",
  ]);
}

/* Contacts */

function listContacts(filters = {}) {
  const where = [];
  const params = [];
  if (filters.status) {
    where.push("status = ?");
    params.push(filters.status);
  }
  if (filters.priority) {
    where.push("priority = ?");
    params.push(filters.priority);
  }
  if (filters.q) {
    where.push("(lower(name) LIKE ? OR lower(type) LIKE ? OR lower(notes) LIKE ?)");
    const term = `%${String(filters.q).toLowerCase()}%`;
    params.push(term, term, term);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  return all(
    `SELECT * FROM contacts ${clause}
     ORDER BY priority ASC, target_amount DESC, n ASC, id ASC`,
    params
  );
}

function createContact(data) {
  const result = run(
    `INSERT INTO contacts (n, name, link, type, eligibility, priority, status,
      target_amount, committed_amount, contact, contacted_on, next_action, next_action_on, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      number(data.n, 0) || null,
      String(data.name || "Nouveau contact").trim(),
      String(data.link || ""),
      String(data.type || ""),
      String(data.eligibility || ""),
      PRIORITIES.includes(data.priority) ? data.priority : "P2",
      CONTACT_STATUS.includes(data.status) ? data.status : "a_qualifier",
      number(data.target_amount, 0),
      number(data.committed_amount, 0),
      String(data.contact || ""),
      String(data.contacted_on || ""),
      String(data.next_action || ""),
      String(data.next_action_on || ""),
      String(data.notes || ""),
    ]
  );
  return get("SELECT * FROM contacts WHERE id = ?", [result.lastInsertRowid]);
}

function updateContact(id, data) {
  const patch = { ...data };
  if (patch.status && !CONTACT_STATUS.includes(patch.status)) delete patch.status;
  if (patch.priority && !PRIORITIES.includes(patch.priority)) delete patch.priority;
  return updateRow("contacts", id, patch, [
    "n",
    "name",
    "link",
    "type",
    "eligibility",
    "priority",
    "status",
    "target_amount",
    "committed_amount",
    "contact",
    "contacted_on",
    "next_action",
    "next_action_on",
    "notes",
  ]);
}

/* Flows */

function listFlows(filters = {}) {
  const where = [];
  const params = [];
  if (filters.direction) {
    where.push("direction = ?");
    params.push(filters.direction);
  }
  if (filters.status) {
    where.push("status = ?");
    params.push(filters.status);
  }
  if (filters.category) {
    where.push("category = ?");
    params.push(filters.category);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  return all(
    `SELECT * FROM flows ${clause} ORDER BY date DESC, id DESC`,
    params
  );
}

function createFlow(data) {
  const result = run(
    `INSERT INTO flows (date, direction, category, counterparty, asset, amount,
      network, safe_address, tx_hash, status, due_date, fees, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      String(data.date || today()),
      data.direction === "out" ? "out" : "in",
      String(data.category || "autre"),
      String(data.counterparty || ""),
      String(data.asset || "USDC"),
      number(data.amount, 0),
      String(data.network || ""),
      String(data.safe_address || ""),
      String(data.tx_hash || ""),
      FLOW_STATUS.includes(data.status) ? data.status : "prevu",
      String(data.due_date || ""),
      number(data.fees, 0),
      String(data.notes || ""),
    ]
  );
  return get("SELECT * FROM flows WHERE id = ?", [result.lastInsertRowid]);
}

function updateFlow(id, data) {
  const patch = { ...data };
  if (patch.status && !FLOW_STATUS.includes(patch.status)) delete patch.status;
  if (patch.direction && !["in", "out"].includes(patch.direction)) delete patch.direction;
  return updateRow(
    "flows",
    id,
    patch,
    [
      "date",
      "direction",
      "category",
      "counterparty",
      "asset",
      "amount",
      "network",
      "safe_address",
      "tx_hash",
      "status",
      "due_date",
      "fees",
      "notes",
    ],
    false
  );
}

/* Debts */

function listDebts(filters = {}) {
  const where = [];
  const params = [];
  if (filters.status) {
    where.push("status = ?");
    params.push(filters.status);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  return all(
    `SELECT * FROM debts ${clause}
     ORDER BY (maturity = '') ASC, maturity ASC, id DESC`,
    params
  );
}

function createDebt(data) {
  const result = run(
    `INSERT INTO debts (counterparty, kind, principal, rate, start_date, maturity,
      collateral, status, proof, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      String(data.counterparty || "Nouvelle contrepartie").trim(),
      String(data.kind || ""),
      number(data.principal, 0),
      number(data.rate, 0),
      String(data.start_date || ""),
      String(data.maturity || ""),
      String(data.collateral || ""),
      DEBT_STATUS.includes(data.status) ? data.status : "pipeline",
      String(data.proof || ""),
      String(data.notes || ""),
    ]
  );
  return get("SELECT * FROM debts WHERE id = ?", [result.lastInsertRowid]);
}

function updateDebt(id, data) {
  const patch = { ...data };
  if (patch.status && !DEBT_STATUS.includes(patch.status)) delete patch.status;
  return updateRow(
    "debts",
    id,
    patch,
    [
      "counterparty",
      "kind",
      "principal",
      "rate",
      "start_date",
      "maturity",
      "collateral",
      "status",
      "proof",
      "notes",
    ],
    false
  );
}

/* Decisions */

function listDecisions() {
  return all("SELECT * FROM decisions ORDER BY date DESC, id DESC");
}

function createDecision(data) {
  const result = run(
    "INSERT INTO decisions (date, decision, rationale, impact) VALUES (?, ?, ?, ?)",
    [
      String(data.date || today()),
      String(data.decision || "").trim(),
      String(data.rationale || ""),
      String(data.impact || ""),
    ]
  );
  return get("SELECT * FROM decisions WHERE id = ?", [result.lastInsertRowid]);
}

/* Settings */

function getSettings() {
  const rows = all("SELECT key, value FROM settings");
  const settings = {};
  for (const row of rows) {
    settings[row.key] = row.value;
  }
  return settings;
}

function updateSettings(data) {
  const upsert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  transaction(() => {
    for (const key of SETTING_KEYS) {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        upsert.run(key, String(data[key] ?? ""));
      }
    }
  });
  return getSettings();
}

/* Summary */

function weekRange(startDate, week) {
  const offset = (week - 1) * 7;
  return { from: addDays(startDate, offset), to: addDays(startDate, offset + 6) };
}

function getSummary() {
  const settings = getSettings();
  const target = number(settings.target_amount, 0);
  const startDate = settings.sprint_start || "2026-11-18";
  const now = today();

  const received = scalar("SELECT COALESCE(SUM(amount), 0) FROM flows WHERE direction = 'in' AND status = 'recu'");
  const spent = scalar("SELECT COALESCE(SUM(amount + fees), 0) FROM flows WHERE direction = 'out' AND status = 'regle'");
  const presales = scalar("SELECT COALESCE(SUM(amount), 0) FROM flows WHERE direction = 'in' AND status = 'recu' AND category = 'vente'");
  const plannedIn = scalar("SELECT COALESCE(SUM(amount), 0) FROM flows WHERE direction = 'in' AND status IN ('prevu','engage')");
  const plannedOut = scalar("SELECT COALESCE(SUM(amount), 0) FROM flows WHERE direction = 'out' AND status IN ('prevu','engage')");

  const debtActive = scalar("SELECT COALESCE(SUM(principal), 0) FROM debts WHERE status IN ('engage','encaisse')");
  const debtPipeline = scalar("SELECT COALESCE(SUM(principal), 0) FROM debts WHERE status = 'pipeline'");
  const contactsCommitted = scalar("SELECT COALESCE(SUM(committed_amount), 0) FROM contacts WHERE status IN ('engage','encaisse')");
  const secured = debtActive + contactsCommitted;
  const progressAmount = Math.max(secured, received);

  const contactsByStatus = {};
  for (const row of all("SELECT status, COUNT(*) AS total, COALESCE(SUM(target_amount),0) AS amount FROM contacts GROUP BY status")) {
    contactsByStatus[row.status] = { total: row.total, amount: number(row.amount) };
  }

  let pipelineWeighted = 0;
  let pipelineTotal = 0;
  for (const row of all("SELECT status, target_amount FROM contacts")) {
    const weight = CONTACT_WEIGHTS[row.status] || 0;
    pipelineWeighted += number(row.target_amount) * weight;
    if (["contacte", "en_discussion", "soumis"].includes(row.status)) {
      pipelineTotal += number(row.target_amount);
    }
  }

  const tasksByStatus = {};
  for (const row of all("SELECT status, COUNT(*) AS total FROM tasks GROUP BY status")) {
    tasksByStatus[row.status] = row.total;
  }

  const totalTasks = scalar("SELECT COUNT(*) FROM tasks");
  const doneTasks = tasksByStatus.done || 0;

  const weeks = WEEKLY_TARGETS.map((week) => {
    const range = weekRange(startDate, week.week);
    const weekReceived = scalar(
      "SELECT COALESCE(SUM(amount), 0) FROM flows WHERE direction = 'in' AND status = 'recu' AND date >= ? AND date <= ?",
      [range.from, range.to]
    );
    const tasksTotal = scalar("SELECT COUNT(*) FROM tasks WHERE week = ?", [week.week]);
    const tasksDone = scalar("SELECT COUNT(*) FROM tasks WHERE week = ? AND status = 'done'", [week.week]);
    const tasksBlocked = scalar("SELECT COUNT(*) FROM tasks WHERE week = ? AND status = 'blocked'", [week.week]);
    return {
      ...week,
      from: range.from,
      to: range.to,
      received: weekReceived,
      tasksTotal,
      tasksDone,
      tasksBlocked,
      taskPct: tasksTotal ? Math.round((tasksDone / tasksTotal) * 100) : 0,
      receivedPct: week.base ? Math.round((weekReceived / (week.base * 1000)) * 100) : 0,
    };
  });

  const elapsed = Math.min(21, Math.max(0, (diffDays(startDate, now) ?? 0) + 1));
  const daysLeft = Math.max(0, 21 - elapsed);

  const debtCost = all("SELECT principal, rate, start_date, maturity FROM debts WHERE status IN ('engage','encaisse')")
    .reduce((sum, debt) => {
      const months = monthsBetween(debt.start_date, debt.maturity);
      return sum + number(debt.principal) * (number(debt.rate) / 100) * (months / 12);
    }, 0);

  const alerts = [];

  const overdueTasks = all(
    "SELECT id, title, due_date FROM tasks WHERE status != 'done' AND due_date != '' AND due_date < ? ORDER BY due_date ASC",
    [now]
  );
  for (const task of overdueTasks) {
    alerts.push({
      level: "warning",
      text: `Tache en retard (${task.due_date}) : ${task.title}`,
      route: "#/sprint",
    });
  }

  const blockedTasks = scalar("SELECT COUNT(*) FROM tasks WHERE status = 'blocked'");
  if (blockedTasks > 0) {
    alerts.push({
      level: "danger",
      text: `${blockedTasks} tache(s) bloquee(s) a traiter`,
      route: "#/sprint",
    });
  }

  const lateContacts = all(
    "SELECT id, name, next_action_on FROM contacts WHERE next_action_on != '' AND next_action_on < ? AND status NOT IN ('refuse','encaisse') ORDER BY next_action_on ASC",
    [now]
  );
  for (const contact of lateContacts) {
    alerts.push({
      level: "warning",
      text: `Relance en retard (${contact.next_action_on}) : ${contact.name}`,
      route: "#/pipeline",
    });
  }

  const upcomingDebts = all(
    "SELECT id, counterparty, maturity, principal FROM debts WHERE status IN ('engage','encaisse') AND maturity != '' AND maturity <= ? ORDER BY maturity ASC",
    [addDays(now, 30)]
  );
  for (const debt of upcomingDebts) {
    alerts.push({
      level: "warning",
      text: `Echeance proche (${debt.maturity}) : ${debt.counterparty} - ${Math.round(number(debt.principal)).toLocaleString("fr-FR")} USD`,
      route: "#/engagements",
    });
  }

  const lateFlows = all(
    "SELECT id, counterparty, due_date, direction FROM flows WHERE status IN ('prevu','engage') AND due_date != '' AND due_date < ? ORDER BY due_date ASC",
    [now]
  );
  for (const flow of lateFlows) {
    alerts.push({
      level: "warning",
      text: `Flux ${flow.direction === "in" ? "attendu" : "a regler"} en retard (${flow.due_date}) : ${flow.counterparty || "sans contrepartie"}`,
      route: "#/flux",
    });
  }

  if (!settings.safe_address) {
    alerts.push({
      level: "info",
      text: "Adresse du Gnosis Safe non renseignee (Parametres)",
      route: "#/parametres",
    });
  }

  const gap = target - progressAmount;
  if (gap > 0 && daysLeft <= 3) {
    alerts.push({
      level: "danger",
      text: `Ecart de ${Math.round(gap).toLocaleString("fr-FR")} USD a J-${daysLeft} : activer le plan B`,
      route: "#/sprint",
    });
  }

  const recentFlows = all("SELECT * FROM flows ORDER BY date DESC, id DESC LIMIT 6");

  const nextActions = [];
  for (const task of all(
    "SELECT id, title, due_date FROM tasks WHERE status IN ('todo','doing') AND due_date != '' ORDER BY due_date ASC LIMIT 5"
  )) {
    nextActions.push({
      date: task.due_date,
      text: task.title,
      kind: "Tache",
      route: "#/sprint",
    });
  }
  for (const contact of all(
    "SELECT id, name, next_action, next_action_on FROM contacts WHERE next_action != '' AND status NOT IN ('refuse','encaisse') ORDER BY next_action_on ASC LIMIT 5"
  )) {
    nextActions.push({
      date: contact.next_action_on || "9999-12-31",
      text: `${contact.name} : ${contact.next_action}`,
      kind: "Contact",
      route: "#/pipeline",
    });
  }
  nextActions.sort((a, b) => String(a.date).localeCompare(String(b.date)));

  return {
    settings,
    target,
    kpis: {
      secured,
      received,
      spent,
      cash: received - spent,
      presales,
      plannedIn,
      plannedOut,
      debtActive,
      debtPipeline,
      debtCost,
      contactsCommitted,
      pipelineWeighted,
      pipelineTotal,
      progressAmount,
      gap,
    },
    progress: {
      targetPct: target ? Math.min(100, Math.round((progressAmount / target) * 100)) : 0,
      securedPct: target ? Math.min(100, Math.round((secured / target) * 100)) : 0,
      receivedPct: target ? Math.min(100, Math.round((received / target) * 100)) : 0,
      tasksPct: totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0,
      elapsed,
      daysLeft,
      totalTasks,
      doneTasks,
    },
    weeks,
    tasksByStatus,
    contactsByStatus,
    alerts: alerts.slice(0, 14),
    recentFlows,
    nextActions: nextActions.slice(0, 8),
  };
}

/* Reference data */

function getScenarios() {
  return { rows: SCENARIO_ROWS, scenarios: SCENARIOS };
}

function getRepayment() {
  return { plan: REPAYMENT_PLAN, waterfall: WATERFALL };
}

module.exports = {
  TASK_STATUS,
  CONTACT_STATUS,
  FLOW_STATUS,
  DEBT_STATUS,
  PRIORITIES,
  CONTACT_WEIGHTS,
  listTasks,
  createTask,
  updateTask,
  deleteTask: (id) => removeRow("tasks", id),
  listContacts,
  createContact,
  updateContact,
  deleteContact: (id) => removeRow("contacts", id),
  listFlows,
  createFlow,
  updateFlow,
  deleteFlow: (id) => removeRow("flows", id),
  listDebts,
  createDebt,
  updateDebt,
  deleteDebt: (id) => removeRow("debts", id),
  listDecisions,
  createDecision,
  deleteDecision: (id) => removeRow("decisions", id),
  getSettings,
  updateSettings,
  getSummary,
  getScenarios,
  getRepayment,
};
