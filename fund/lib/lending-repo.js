const { all, get, run, transaction } = require("./db");

const REQUEST_STATUSES = [
  "draft",
  "ready",
  "queued",
  "submitted",
  "manual",
  "offers",
  "accepted",
  "funded",
  "repaying",
  "closed",
  "rejected",
  "cancelled",
];

const REQUEST_FIELDS = [
  "protocol_id",
  "channel",
  "amount",
  "asset",
  "network",
  "rate_max",
  "duration_days",
  "ltv",
  "collateral",
  "collateral_amount",
  "purpose",
  "contact_name",
  "contact_channel",
  "safe_address",
  "status",
  "adapter",
  "message",
  "dossier",
  "payload",
  "policy",
  "external_ref",
  "submitted_at",
  "funded_at",
  "next_action",
  "next_action_on",
  "notes",
];

function today() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(iso, days) {
  const date = new Date(`${iso || today()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Number(days || 0));
  return date.toISOString().slice(0, 10);
}

function addMonths(iso, months) {
  const date = new Date(`${iso || today()}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + Number(months || 0));
  return date.toISOString().slice(0, 10);
}

function listRequests(filters = {}) {
  const where = [];
  const params = [];
  if (filters.status) {
    where.push("status = ?");
    params.push(filters.status);
  }
  if (filters.protocol_id) {
    where.push("protocol_id = ?");
    params.push(filters.protocol_id);
  }
  if (filters.channel) {
    where.push("channel = ?");
    params.push(filters.channel);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  return all(
    `SELECT * FROM loan_requests ${clause} ORDER BY id DESC LIMIT 500`,
    params
  );
}

function getRequest(id) {
  return get("SELECT * FROM loan_requests WHERE id = ?", [id]) || null;
}

function createRequest(data) {
  const fields = REQUEST_FIELDS.filter((field) => Object.prototype.hasOwnProperty.call(data, field));
  const columns = fields.join(", ");
  const placeholders = fields.map(() => "?").join(", ");
  const result = run(
    `INSERT INTO loan_requests (${columns}) VALUES (${placeholders})`,
    fields.map((field) => data[field])
  );
  return getRequest(result.lastInsertRowid);
}

function updateRequest(id, data) {
  const fields = REQUEST_FIELDS.filter((field) => Object.prototype.hasOwnProperty.call(data, field));
  if (!fields.length) return getRequest(id);
  const sets = fields.map((field) => `${field} = ?`).join(", ");
  run(
    `UPDATE loan_requests SET ${sets}, updated_at = datetime('now') WHERE id = ?`,
    [...fields.map((field) => data[field]), id]
  );
  return getRequest(id);
}

function deleteRequest(id) {
  return run("DELETE FROM loan_requests WHERE id = ?", [id]).changes > 0;
}

function addEvent(requestId, kind, message, actor = "bot") {
  run(
    "INSERT INTO loan_events (request_id, kind, message, actor) VALUES (?, ?, ?, ?)",
    [requestId, String(kind), String(message || ""), String(actor)]
  );
  return get("SELECT * FROM loan_events WHERE id = last_insert_rowid()");
}

function listEvents(requestId) {
  return all("SELECT * FROM loan_events WHERE request_id = ? ORDER BY id ASC", [requestId]);
}

function listRepayments(requestId) {
  return all(
    "SELECT * FROM loan_repayments WHERE request_id = ? ORDER BY month ASC, id ASC",
    [requestId]
  );
}

function clearPlannedRepayments(requestId) {
  run("DELETE FROM loan_repayments WHERE request_id = ? AND status = 'planned'", [requestId]);
}

const PRINCIPAL_STEPS = [0.05, 0.2, 0.4, 0.7, 0.9, 1.0];

function buildSchedule(request, startDate = today()) {
  const principal = Number(request.amount) || 0;
  const annualRate = Number(request.rate_max) || 0;
  const rows = [];
  let outstanding = principal;
  let previousCumulative = 0;
  for (let month = 1; month <= 6; month += 1) {
    const cumulative = PRINCIPAL_STEPS[month - 1];
    const principalDue = Math.max(0, Math.round(principal * (cumulative - previousCumulative) * 100) / 100);
    const interestDue = Math.round((outstanding * (annualRate / 100 / 12)) * 100) / 100;
    outstanding = Math.max(0, outstanding - principalDue);
    rows.push({
      month,
      due_date: addMonths(startDate, month),
      principal: principalDue,
      interest: interestDue,
      amount: Math.round((principalDue + interestDue) * 100) / 100,
    });
    previousCumulative = cumulative;
  }
  return rows;
}

function createSchedule(requestId, startDate = today()) {
  const request = getRequest(requestId);
  if (!request) return [];
  const rows = buildSchedule(request, startDate);
  return transaction(() => {
    clearPlannedRepayments(requestId);
    for (const row of rows) {
      run(
        `INSERT INTO loan_repayments (request_id, month, due_date, principal, interest, amount, status)
         VALUES (?, ?, ?, ?, ?, ?, 'planned')`,
        [requestId, row.month, row.due_date, row.principal, row.interest, row.amount]
      );
    }
    return listRepayments(requestId);
  });
}

function markRepaymentPaid(id, txHash = "") {
  run(
    `UPDATE loan_repayments SET status = 'paid', paid_at = datetime('now'), tx_hash = ? WHERE id = ?`,
    [String(txHash || ""), id]
  );
  return get("SELECT * FROM loan_repayments WHERE id = ?", [id]) || null;
}

function listIntents(requestId) {
  if (requestId) {
    return all("SELECT * FROM safe_intents WHERE request_id = ? ORDER BY id DESC", [requestId]);
  }
  return all("SELECT * FROM safe_intents ORDER BY id DESC LIMIT 200");
}

function createIntent(data) {
  const result = run(
    `INSERT INTO safe_intents (request_id, kind, chain_id, to_addr, value_wei, data, description, status, simulation)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.request_id || null,
      data.kind,
      data.chain_id || 1,
      data.to_addr,
      String(data.value_wei || "0"),
      data.data || "0x",
      data.description || "",
      data.status || "draft",
      JSON.stringify(data.simulation || {}),
    ]
  );
  return get("SELECT * FROM safe_intents WHERE id = ?", [result.lastInsertRowid]) || null;
}

function updateIntent(id, data) {
  const allowed = ["status", "safe_tx_hash", "simulation", "error", "data", "to_addr", "value_wei"];
  const fields = allowed.filter((field) => Object.prototype.hasOwnProperty.call(data, field));
  if (!fields.length) return get("SELECT * FROM safe_intents WHERE id = ?", [id]) || null;
  const sets = fields.map((field) => `${field} = ?`).join(", ");
  run(
    `UPDATE safe_intents SET ${sets}, updated_at = datetime('now') WHERE id = ?`,
    [...fields.map((field) => data[field]), id]
  );
  return get("SELECT * FROM safe_intents WHERE id = ?", [id]) || null;
}

function getIntent(id) {
  return get("SELECT * FROM safe_intents WHERE id = ?", [id]) || null;
}

function enqueueJob(kind, requestId = null, runAfter = "") {
  const running = get(
    "SELECT id FROM bot_jobs WHERE kind = ? AND request_id IS ? AND status IN ('queued','running')",
    [kind, requestId]
  );
  if (running) return get("SELECT * FROM bot_jobs WHERE id = ?", [running.id]);
  const result = run(
    "INSERT INTO bot_jobs (kind, request_id, run_after) VALUES (?, ?, ?)",
    [kind, requestId, runAfter || ""]
  );
  return get("SELECT * FROM bot_jobs WHERE id = ?", [result.lastInsertRowid]);
}

function listJobs(status) {
  if (status) {
    return all("SELECT * FROM bot_jobs WHERE status = ? ORDER BY id DESC LIMIT 200", [status]);
  }
  return all("SELECT * FROM bot_jobs ORDER BY id DESC LIMIT 200");
}

function claimJobs(limitCount = 5) {
  const now = new Date().toISOString().replace("T", " ").slice(0, 19);
  return transaction(() => {
    const rows = all(
      `SELECT * FROM bot_jobs
       WHERE status = 'queued' AND (run_after = '' OR run_after <= ?)
       ORDER BY id ASC LIMIT ?`,
      [now, limitCount]
    );
    for (const row of rows) {
      run("UPDATE bot_jobs SET status = 'running', attempts = attempts + 1, updated_at = datetime('now') WHERE id = ?", [
        row.id,
      ]);
    }
    return rows;
  });
}

function finishJob(id, ok, error = "") {
  run(
    `UPDATE bot_jobs SET status = ?, last_error = ?, updated_at = datetime('now') WHERE id = ?`,
    [ok ? "done" : "failed", String(error || ""), id]
  );
}

function stats() {
  const totals = get(
    `SELECT
       COUNT(*) AS total,
       COALESCE(SUM(CASE WHEN status IN ('submitted','manual','offers') THEN amount ELSE 0 END), 0) AS submitted,
       COALESCE(SUM(CASE WHEN status IN ('accepted','funded','repaying') THEN amount ELSE 0 END), 0) AS secured,
       COALESCE(SUM(CASE WHEN status IN ('funded','repaying','closed') THEN amount ELSE 0 END), 0) AS funded
     FROM loan_requests`
  );
  return {
    total: Number(totals?.total || 0),
    submittedAmount: Number(totals?.submitted || 0),
    securedAmount: Number(totals?.secured || 0),
    fundedAmount: Number(totals?.funded || 0),
    queuedJobs: Number(get("SELECT COUNT(*) AS n FROM bot_jobs WHERE status = 'queued'")?.n || 0),
    activeRequests: Number(
      get(
        `SELECT COUNT(*) AS n FROM loan_requests WHERE status IN ('ready','queued','submitted','manual','offers','accepted','funded','repaying')`
      )?.n || 0
    ),
  };
}

module.exports = {
  REQUEST_STATUSES,
  listRequests,
  getRequest,
  createRequest,
  updateRequest,
  deleteRequest,
  addEvent,
  listEvents,
  listRepayments,
  clearPlannedRepayments,
  buildSchedule,
  createSchedule,
  markRepaymentPaid,
  listIntents,
  createIntent,
  updateIntent,
  getIntent,
  enqueueJob,
  listJobs,
  claimJobs,
  finishJob,
  stats,
  addDays,
  addMonths,
  today,
};
