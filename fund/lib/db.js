const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { parseCsv } = require("./csv");
const {
  DEFAULT_SETTINGS,
  tasksFor,
} = require("./seed");

const DEFAULT_DB_PATH = path.join(__dirname, "..", "data", "fund.db");
const DB_PATH = process.env.DB_PATH || DEFAULT_DB_PATH;

if (DB_PATH !== ":memory:") {
  fs.mkdirSync(path.dirname(path.resolve(DB_PATH)), { recursive: true });
}

const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day INTEGER NOT NULL,
    week INTEGER NOT NULL,
    due_date TEXT,
    title TEXT NOT NULL,
    deliverable TEXT,
    owner TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'todo'
      CHECK (status IN ('todo','doing','done','blocked')),
    proof TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    n INTEGER,
    name TEXT NOT NULL,
    link TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT '',
    eligibility TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'P2'
      CHECK (priority IN ('P0','P1','P2','P3')),
    status TEXT NOT NULL DEFAULT 'a_qualifier'
      CHECK (status IN ('a_qualifier','contacte','en_discussion','soumis','engage','encaisse','refuse')),
    target_amount REAL NOT NULL DEFAULT 0,
    committed_amount REAL NOT NULL DEFAULT 0,
    contact TEXT NOT NULL DEFAULT '',
    contacted_on TEXT NOT NULL DEFAULT '',
    next_action TEXT NOT NULL DEFAULT '',
    next_action_on TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS flows (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('in','out')),
    category TEXT NOT NULL DEFAULT 'autre',
    counterparty TEXT NOT NULL DEFAULT '',
    asset TEXT NOT NULL DEFAULT 'USDC',
    amount REAL NOT NULL DEFAULT 0,
    network TEXT NOT NULL DEFAULT '',
    safe_address TEXT NOT NULL DEFAULT '',
    tx_hash TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'prevu'
      CHECK (status IN ('prevu','engage','recu','regle','annule')),
    due_date TEXT NOT NULL DEFAULT '',
    fees REAL NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS debts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    counterparty TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT '',
    principal REAL NOT NULL DEFAULT 0,
    rate REAL NOT NULL DEFAULT 0,
    start_date TEXT NOT NULL DEFAULT '',
    maturity TEXT NOT NULL DEFAULT '',
    collateral TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pipeline'
      CHECK (status IN ('pipeline','engage','encaisse','rembourse','defaut')),
    proof TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS decisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    decision TEXT NOT NULL,
    rationale TEXT NOT NULL DEFAULT '',
    impact TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS loan_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    protocol_id TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'manual',
    amount REAL NOT NULL DEFAULT 0,
    asset TEXT NOT NULL DEFAULT 'USDC',
    network TEXT NOT NULL DEFAULT 'ethereum',
    rate_max REAL NOT NULL DEFAULT 0,
    duration_days INTEGER NOT NULL DEFAULT 90,
    ltv REAL NOT NULL DEFAULT 0,
    collateral TEXT NOT NULL DEFAULT '',
    collateral_amount REAL NOT NULL DEFAULT 0,
    purpose TEXT NOT NULL DEFAULT '',
    contact_name TEXT NOT NULL DEFAULT '',
    contact_channel TEXT NOT NULL DEFAULT '',
    safe_address TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft','ready','queued','submitted','manual','offers','accepted','funded','repaying','closed','rejected','cancelled')),
    adapter TEXT NOT NULL DEFAULT 'manual',
    message TEXT NOT NULL DEFAULT '',
    dossier TEXT NOT NULL DEFAULT '{}',
    payload TEXT NOT NULL DEFAULT '{}',
    policy TEXT NOT NULL DEFAULT '{}',
    external_ref TEXT NOT NULL DEFAULT '',
    submitted_at TEXT NOT NULL DEFAULT '',
    funded_at TEXT NOT NULL DEFAULT '',
    next_action TEXT NOT NULL DEFAULT '',
    next_action_on TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS loan_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER NOT NULL REFERENCES loan_requests(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    message TEXT NOT NULL DEFAULT '',
    actor TEXT NOT NULL DEFAULT 'bot',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS loan_repayments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER NOT NULL REFERENCES loan_requests(id) ON DELETE CASCADE,
    month INTEGER NOT NULL DEFAULT 1,
    due_date TEXT NOT NULL,
    principal REAL NOT NULL DEFAULT 0,
    interest REAL NOT NULL DEFAULT 0,
    amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'planned'
      CHECK (status IN ('planned','paid','late','cancelled')),
    tx_hash TEXT NOT NULL DEFAULT '',
    paid_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS safe_intents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER REFERENCES loan_requests(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    chain_id INTEGER NOT NULL DEFAULT 1,
    to_addr TEXT NOT NULL,
    value_wei TEXT NOT NULL DEFAULT '0',
    data TEXT NOT NULL DEFAULT '0x',
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft','simulated','proposed','executed','failed')),
    safe_tx_hash TEXT NOT NULL DEFAULT '',
    simulation TEXT NOT NULL DEFAULT '{}',
    error TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS bot_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    request_id INTEGER REFERENCES loan_requests(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'queued'
      CHECK (status IN ('queued','running','done','failed')),
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT NOT NULL DEFAULT '',
    run_after TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS tasks_day_idx ON tasks (day);
  CREATE INDEX IF NOT EXISTS contacts_status_idx ON contacts (status);
  CREATE INDEX IF NOT EXISTS flows_date_idx ON flows (date);
  CREATE INDEX IF NOT EXISTS debts_status_idx ON debts (status);
  CREATE INDEX IF NOT EXISTS loan_requests_status_idx ON loan_requests (status);
  CREATE INDEX IF NOT EXISTS loan_requests_protocol_idx ON loan_requests (protocol_id);
  CREATE INDEX IF NOT EXISTS loan_events_request_idx ON loan_events (request_id);
  CREATE INDEX IF NOT EXISTS loan_repayments_request_idx ON loan_repayments (request_id);
  CREATE INDEX IF NOT EXISTS safe_intents_request_idx ON safe_intents (request_id);
  CREATE INDEX IF NOT EXISTS bot_jobs_status_idx ON bot_jobs (status, run_after);
`);

function all(sql, params = []) {
  return db.prepare(sql).all(...params);
}

function get(sql, params = []) {
  return db.prepare(sql).get(...params);
}

function run(sql, params = []) {
  const result = db.prepare(sql).run(...params);
  return {
    changes: Number(result.changes || 0),
    lastInsertRowid: Number(result.lastInsertRowid || 0),
  };
}

function transaction(fn) {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function countRows(table) {
  const row = get(`SELECT COUNT(*) AS total FROM ${table}`);
  return row ? row.total : 0;
}

function seedSettings() {
  const insert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING"
  );
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    insert.run(key, String(value));
  }
}

function seedTasks(startDate) {
  if (countRows("tasks") > 0) {
    return 0;
  }
  const insert = db.prepare(`
    INSERT INTO tasks (day, week, due_date, title, deliverable, owner, status, proof, notes, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const tasks = tasksFor(startDate);
  for (const task of tasks) {
    insert.run(
      task.day,
      task.week,
      task.due_date,
      task.title,
      task.deliverable,
      task.owner,
      task.status,
      task.proof,
      task.notes,
      task.sort_order
    );
  }
  return tasks.length;
}

function seedContacts() {
  if (countRows("contacts") > 0) {
    return 0;
  }

  const csvPath = path.join(__dirname, "..", "pipeline-contacts.csv");
  if (!fs.existsSync(csvPath)) {
    return 0;
  }

  const rows = parseCsv(fs.readFileSync(csvPath, "utf8"));
  if (rows.length < 2) {
    return 0;
  }

  const header = rows[0].map((cell) => String(cell).trim());
  const index = Object.fromEntries(header.map((key, position) => [key, position]));
  const pick = (row, key) => (index[key] === undefined ? "" : String(row[index[key]] || "").trim());

  const insert = db.prepare(`
    INSERT INTO contacts (
      n, name, link, type, eligibility, priority, status, target_amount,
      committed_amount, contact, contacted_on, next_action, next_action_on, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const statusMap = {
    "a qualifier": "a_qualifier",
    contacte: "contacte",
    "en discussion": "en_discussion",
    soumis: "soumis",
    engage: "engage",
    encaisse: "encaisse",
    refuse: "refuse",
  };

  let inserted = 0;
  for (const row of rows.slice(1)) {
    const priority = pick(row, "priorite").toUpperCase();
    const statusKey = pick(row, "statut").toLowerCase();
    insert.run(
      Number(pick(row, "n")) || null,
      pick(row, "nom") || "Sans nom",
      pick(row, "lien"),
      pick(row, "type"),
      pick(row, "eligibilite"),
      ["P0", "P1", "P2", "P3"].includes(priority) ? priority : "P2",
      statusMap[statusKey] || "a_qualifier",
      Number(pick(row, "ticket_vise_usd")) || 0,
      Number(pick(row, "montant_engage_usd")) || 0,
      pick(row, "contact"),
      pick(row, "date_contact"),
      pick(row, "prochaine_action"),
      pick(row, "date_prochaine_action"),
      pick(row, "notes")
    );
    inserted += 1;
  }
  return inserted;
}

function seed() {
  transaction(() => {
    seedSettings();
    const startDate =
      get("SELECT value FROM settings WHERE key = ?", ["sprint_start"])?.value ||
      DEFAULT_SETTINGS.sprint_start;
    seedTasks(startDate);
    seedContacts();
  });
}

seed();

module.exports = {
  db,
  dbPath: DB_PATH,
  all,
  get,
  run,
  transaction,
  countRows,
  close: () => db.close(),
};
