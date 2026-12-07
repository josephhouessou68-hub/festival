const { toCsv } = require("./csv");
const repo = require("./repo");
const {
  authRequired,
  isAuthenticated,
  loginCookie,
  logoutCookie,
  checkPassword,
  canAttempt,
  registerFailure,
  resetAttempts,
} = require("./auth");
const { countRows, dbPath } = require("./db");
const { handleLending } = require("./lending-api");

const VERSION = "1.0.0";
const MAX_BODY = 1024 * 1024;
const STARTED_AT = Date.now();

const CATEGORIES = [
  { value: "financement", label: "Financement (DeFi/P2P)" },
  { value: "vente", label: "Preventes / billetterie" },
  { value: "sponsor", label: "Partenaires / sponsors" },
  { value: "subvention", label: "Subvention" },
  { value: "production", label: "Production & setup" },
  { value: "marketing", label: "Marketing & ventes" },
  { value: "ops", label: "Ops / admin / compliance" },
  { value: "dette_interets", label: "Interets / frais de dette" },
  { value: "remboursement_principal", label: "Remboursement principal" },
  { value: "autre", label: "Autre" },
];

const NETWORKS = [
  "ethereum",
  "base",
  "arbitrum",
  "optimism",
  "polygon",
  "tron",
  "bitcoin",
  "autre",
];

const ASSETS = ["USDC", "USDT", "DAI", "BTC", "ETH", "autre"];

const LABELS = {
  task: {
    todo: "A faire",
    doing: "En cours",
    done: "Fait",
    blocked: "Bloque",
  },
  contact: {
    a_qualifier: "A qualifier",
    contacte: "Contacte",
    en_discussion: "En discussion",
    soumis: "Soumis",
    engage: "Engage",
    encaisse: "Encaisse",
    refuse: "Refuse",
  },
  flow: {
    prevu: "Prevu",
    engage: "Engage",
    recu: "Recu",
    regle: "Regle",
    annule: "Annule",
  },
  debt: {
    pipeline: "Pipeline",
    engage: "Engage",
    encaisse: "Encaisse",
    rembourse: "Rembourse",
    defaut: "Defaut",
  },
};

function sendJson(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(body);
}

function sendText(res, status, body, contentType, headers = {}) {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error("Payload trop volumineux."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(Object.assign(new Error("Corps JSON invalide."), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function text(value, max = 2000) {
  return String(value ?? "").trim().slice(0, max);
}

function amount(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(1e12, parsed));
}

function integer(value, min, max, fallback = min) {
  const parsed = Math.round(Number(value));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function dateStr(value) {
  const candidate = text(value, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(candidate) ? candidate : "";
}

function enumStr(value, allowed) {
  return allowed.includes(value) ? value : undefined;
}

function choose(body, definitions) {
  const output = {};
  for (const [key, transform] of Object.entries(definitions)) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      const value = transform(body[key]);
      if (value !== undefined) output[key] = value;
    }
  }
  return output;
}

const TASK_FIELDS = {
  day: (value) => integer(value, 1, 21, 1),
  due_date: dateStr,
  title: (value) => text(value, 240),
  deliverable: (value) => text(value, 500),
  owner: (value) => text(value, 120),
  status: (value) => enumStr(value, repo.TASK_STATUS),
  proof: (value) => text(value, 800),
  notes: (value) => text(value, 4000),
  sort_order: (value) => integer(value, 0, 99999, 0),
};

const CONTACT_FIELDS = {
  n: (value) => integer(value, 0, 9999, 0),
  name: (value) => text(value, 200),
  link: (value) => text(value, 600),
  type: (value) => text(value, 240),
  eligibility: (value) => text(value, 600),
  priority: (value) => enumStr(value, repo.PRIORITIES),
  status: (value) => enumStr(value, repo.CONTACT_STATUS),
  target_amount: amount,
  committed_amount: amount,
  contact: (value) => text(value, 240),
  contacted_on: dateStr,
  next_action: (value) => text(value, 600),
  next_action_on: dateStr,
  notes: (value) => text(value, 4000),
};

const FLOW_FIELDS = {
  date: dateStr,
  direction: (value) => enumStr(value, ["in", "out"]),
  category: (value) => text(value, 80),
  counterparty: (value) => text(value, 240),
  asset: (value) => text(value, 24),
  amount,
  network: (value) => text(value, 40),
  safe_address: (value) => text(value, 120),
  tx_hash: (value) => text(value, 200),
  status: (value) => enumStr(value, repo.FLOW_STATUS),
  due_date: dateStr,
  fees: amount,
  notes: (value) => text(value, 4000),
};

const DEBT_FIELDS = {
  counterparty: (value) => text(value, 240),
  kind: (value) => text(value, 120),
  principal: amount,
  rate: (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(1000, parsed)) : 0;
  },
  start_date: dateStr,
  maturity: dateStr,
  collateral: (value) => text(value, 400),
  status: (value) => enumStr(value, repo.DEBT_STATUS),
  proof: (value) => text(value, 800),
  notes: (value) => text(value, 4000),
};

const DECISION_FIELDS = {
  date: dateStr,
  decision: (value) => text(value, 400),
  rationale: (value) => text(value, 3000),
  impact: (value) => text(value, 1500),
};

const SETTINGS_FIELDS = {
  target_amount: amount,
  sprint_start: dateStr,
  safe_address: (value) => text(value, 120),
  network: (value) => text(value, 40),
  currency: (value) => text(value, 12),
  scenario: (value) => enumStr(value, ["prudent", "base", "optimistic"]),
  organization: (value) => text(value, 120),
};

function idFrom(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function exportColumns(entity) {
  const columns = {
    tasks: [
      ["day", "jour"],
      ["week", "semaine"],
      ["due_date", "echeance"],
      ["title", "tache"],
      ["deliverable", "livrable"],
      ["owner", "responsable"],
      ["status", "statut"],
      ["proof", "preuve"],
      ["notes", "notes"],
    ],
    contacts: [
      ["n", "n"],
      ["name", "nom"],
      ["link", "lien"],
      ["type", "type"],
      ["eligibility", "eligibilite"],
      ["priority", "priorite"],
      ["status", "statut"],
      ["target_amount", "ticket_vise"],
      ["committed_amount", "montant_engage"],
      ["contact", "contact"],
      ["contacted_on", "contacte_le"],
      ["next_action", "prochaine_action"],
      ["next_action_on", "date_prochaine_action"],
      ["notes", "notes"],
    ],
    flows: [
      ["date", "date"],
      ["direction", "sens"],
      ["category", "categorie"],
      ["counterparty", "contrepartie"],
      ["asset", "actif"],
      ["amount", "montant"],
      ["network", "reseau"],
      ["safe_address", "adresse_safe"],
      ["tx_hash", "tx_hash"],
      ["status", "statut"],
      ["due_date", "echeance"],
      ["fees", "frais"],
      ["notes", "notes"],
    ],
    debts: [
      ["counterparty", "contrepartie"],
      ["kind", "type"],
      ["principal", "principal"],
      ["rate", "taux"],
      ["start_date", "debut"],
      ["maturity", "echeance"],
      ["collateral", "collateral"],
      ["status", "statut"],
      ["proof", "preuve"],
      ["notes", "notes"],
    ],
    decisions: [
      ["date", "date"],
      ["decision", "decision"],
      ["rationale", "justification"],
      ["impact", "impact"],
    ],
  };
  return columns[entity] || null;
}

function listForExport(entity) {
  switch (entity) {
    case "tasks":
      return repo.listTasks();
    case "contacts":
      return repo.listContacts();
    case "flows":
      return repo.listFlows();
    case "debts":
      return repo.listDebts();
    case "decisions":
      return repo.listDecisions();
    default:
      return null;
  }
}

async function handleAuth(req, res, action) {
  if (action === "status") {
    sendJson(res, 200, {
      authRequired: authRequired(),
      authenticated: isAuthenticated(req),
    });
    return;
  }

  if (action === "login") {
    if (req.method !== "POST") {
      sendError(res, 405, "Methode non autorisee.");
      return;
    }
    if (!authRequired()) {
      sendJson(res, 200, { ok: true, authRequired: false });
      return;
    }
    if (!canAttempt(req)) {
      sendError(res, 429, "Trop de tentatives. Reessaie dans quelques minutes.");
      return;
    }
    const body = await readJson(req);
    if (!checkPassword(body.password)) {
      registerFailure(req);
      sendError(res, 401, "Mot de passe incorrect.");
      return;
    }
    resetAttempts(req);
    sendJson(res, 200, { ok: true }, { "Set-Cookie": loginCookie() });
    return;
  }

  if (action === "logout") {
    if (req.method !== "POST") {
      sendError(res, 405, "Methode non autorisee.");
      return;
    }
    sendJson(res, 200, { ok: true }, { "Set-Cookie": logoutCookie() });
    return;
  }

  sendError(res, 404, "Route inconnue.");
}

async function handleApi(req, res, url) {
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const segments = pathname.split("/").filter(Boolean);

  if (segments[0] !== "api") {
    sendError(res, 404, "Route inconnue.");
    return;
  }

  try {
    const resource = segments[1] || "";
    const id = idFrom(segments[2]);
    const method = req.method || "GET";

    if (await handleLending(req, res, url, { sendJson, sendError, readJson })) {
      return;
    }

    if (resource === "health") {
      const payload = {
        ok: true,
        name: "mfb-fund-ops",
        version: VERSION,
        uptime: Math.round((Date.now() - STARTED_AT) / 1000),
        authRequired: authRequired(),
      };
      if (isAuthenticated(req)) {
        payload.dbPath = dbPath;
        payload.counts = {
          tasks: countRows("tasks"),
          contacts: countRows("contacts"),
          flows: countRows("flows"),
          debts: countRows("debts"),
          decisions: countRows("decisions"),
        };
      }
      sendJson(res, 200, payload);
      return;
    }

    if (resource === "auth") {
      await handleAuth(req, res, segments[2]);
      return;
    }

    if (resource === "meta") {
      sendJson(res, 200, {
        version: VERSION,
        labels: LABELS,
        categories: CATEGORIES,
        networks: NETWORKS,
        assets: ASSETS,
        statuses: {
          task: repo.TASK_STATUS,
          contact: repo.CONTACT_STATUS,
          flow: repo.FLOW_STATUS,
          debt: repo.DEBT_STATUS,
          priority: repo.PRIORITIES,
        },
        today: today(),
      });
      return;
    }

    if (resource === "summary") {
      sendJson(res, 200, repo.getSummary());
      return;
    }

    if (resource === "scenarios") {
      sendJson(res, 200, {
        ...repo.getScenarios(),
        repayment: repo.getRepayment(),
      });
      return;
    }

    if (resource === "settings") {
      if (method === "GET") {
        sendJson(res, 200, repo.getSettings());
        return;
      }
      if (method === "PUT" || method === "PATCH") {
        const body = await readJson(req);
        const payload = choose(body, SETTINGS_FIELDS);
        if (Object.prototype.hasOwnProperty.call(payload, "target_amount") && payload.target_amount <= 0) {
          sendError(res, 400, "L'objectif doit etre superieur a 0.");
          return;
        }
        sendJson(res, 200, repo.updateSettings(payload));
        return;
      }
      sendError(res, 405, "Methode non autorisee.");
      return;
    }

    if (resource === "export") {
      if (method !== "GET") {
        sendError(res, 405, "Methode non autorisee.");
        return;
      }
      const target = segments[2] || "";

      if (target === "snapshot.json") {
        const snapshot = {
          exported_at: new Date().toISOString(),
          version: VERSION,
          settings: repo.getSettings(),
          summary: repo.getSummary(),
          tasks: repo.listTasks(),
          contacts: repo.listContacts(),
          flows: repo.listFlows(),
          debts: repo.listDebts(),
          decisions: repo.listDecisions(),
        };
        sendText(
          res,
          200,
          JSON.stringify(snapshot, null, 2),
          "application/json; charset=utf-8",
          { "Content-Disposition": 'attachment; filename="mfb-fund-snapshot.json"' }
        );
        return;
      }

      const entity = target.replace(/\.csv$/i, "");
      const columns = exportColumns(entity);
      if (!columns) {
        sendError(res, 404, "Export inconnu.");
        return;
      }
      const rows = listForExport(entity) || [];
      const csv = toCsv(
        columns.map(([key, label]) => ({ key, label })),
        rows
      );
      sendText(res, 200, csv, "text/csv; charset=utf-8", {
        "Content-Disposition": `attachment; filename="mfb-${entity}-${today()}.csv"`,
      });
      return;
    }

    if (resource === "tasks") {
      if (!segments[2]) {
        if (method === "GET") {
          sendJson(res, 200, repo.listTasks({ week: url.searchParams.get("week"), status: url.searchParams.get("status") }));
          return;
        }
        if (method === "POST") {
          const body = await readJson(req);
          const payload = choose(body, TASK_FIELDS);
          if (!payload.title) {
            sendError(res, 400, "Le titre de la tache est obligatoire.");
            return;
          }
          sendJson(res, 201, repo.createTask(payload));
          return;
        }
        sendError(res, 405, "Methode non autorisee.");
        return;
      }
      if (!id) {
        sendError(res, 400, "Identifiant invalide.");
        return;
      }
      if (method === "PATCH") {
        const body = await readJson(req);
        const updated = repo.updateTask(id, choose(body, TASK_FIELDS));
        if (!updated) {
          sendError(res, 404, "Tache introuvable.");
          return;
        }
        sendJson(res, 200, updated);
        return;
      }
      if (method === "DELETE") {
        const ok = repo.deleteTask(id);
        sendJson(res, ok ? 200 : 404, { ok });
        return;
      }
      sendError(res, 405, "Methode non autorisee.");
      return;
    }

    if (resource === "contacts") {
      if (!segments[2]) {
        if (method === "GET") {
          sendJson(
            res,
            200,
            repo.listContacts({
              status: url.searchParams.get("status"),
              priority: url.searchParams.get("priority"),
              q: url.searchParams.get("q"),
            })
          );
          return;
        }
        if (method === "POST") {
          const body = await readJson(req);
          const payload = choose(body, CONTACT_FIELDS);
          if (!payload.name) {
            sendError(res, 400, "Le nom du contact est obligatoire.");
            return;
          }
          sendJson(res, 201, repo.createContact(payload));
          return;
        }
        sendError(res, 405, "Methode non autorisee.");
        return;
      }
      if (!id) {
        sendError(res, 400, "Identifiant invalide.");
        return;
      }
      if (method === "PATCH") {
        const body = await readJson(req);
        const updated = repo.updateContact(id, choose(body, CONTACT_FIELDS));
        if (!updated) {
          sendError(res, 404, "Contact introuvable.");
          return;
        }
        sendJson(res, 200, updated);
        return;
      }
      if (method === "DELETE") {
        const ok = repo.deleteContact(id);
        sendJson(res, ok ? 200 : 404, { ok });
        return;
      }
      sendError(res, 405, "Methode non autorisee.");
      return;
    }

    if (resource === "flows") {
      if (!segments[2]) {
        if (method === "GET") {
          sendJson(
            res,
            200,
            repo.listFlows({
              direction: url.searchParams.get("direction"),
              status: url.searchParams.get("status"),
              category: url.searchParams.get("category"),
            })
          );
          return;
        }
        if (method === "POST") {
          const body = await readJson(req);
          const payload = choose(body, FLOW_FIELDS);
          if (!payload.date) payload.date = today();
          if (!payload.direction) {
            sendError(res, 400, "Le sens du flux est obligatoire (in/out).");
            return;
          }
          if (!payload.category) payload.category = "autre";
          sendJson(res, 201, repo.createFlow(payload));
          return;
        }
        sendError(res, 405, "Methode non autorisee.");
        return;
      }
      if (!id) {
        sendError(res, 400, "Identifiant invalide.");
        return;
      }
      if (method === "PATCH") {
        const body = await readJson(req);
        const updated = repo.updateFlow(id, choose(body, FLOW_FIELDS));
        if (!updated) {
          sendError(res, 404, "Flux introuvable.");
          return;
        }
        sendJson(res, 200, updated);
        return;
      }
      if (method === "DELETE") {
        const ok = repo.deleteFlow(id);
        sendJson(res, ok ? 200 : 404, { ok });
        return;
      }
      sendError(res, 405, "Methode non autorisee.");
      return;
    }

    if (resource === "debts") {
      if (!segments[2]) {
        if (method === "GET") {
          sendJson(res, 200, repo.listDebts({ status: url.searchParams.get("status") }));
          return;
        }
        if (method === "POST") {
          const body = await readJson(req);
          const payload = choose(body, DEBT_FIELDS);
          if (!payload.counterparty) {
            sendError(res, 400, "La contrepartie est obligatoire.");
            return;
          }
          sendJson(res, 201, repo.createDebt(payload));
          return;
        }
        sendError(res, 405, "Methode non autorisee.");
        return;
      }
      if (!id) {
        sendError(res, 400, "Identifiant invalide.");
        return;
      }
      if (method === "PATCH") {
        const body = await readJson(req);
        const updated = repo.updateDebt(id, choose(body, DEBT_FIELDS));
        if (!updated) {
          sendError(res, 404, "Engagement introuvable.");
          return;
        }
        sendJson(res, 200, updated);
        return;
      }
      if (method === "DELETE") {
        const ok = repo.deleteDebt(id);
        sendJson(res, ok ? 200 : 404, { ok });
        return;
      }
      sendError(res, 405, "Methode non autorisee.");
      return;
    }

    if (resource === "decisions") {
      if (!segments[2]) {
        if (method === "GET") {
          sendJson(res, 200, repo.listDecisions());
          return;
        }
        if (method === "POST") {
          const body = await readJson(req);
          const payload = choose(body, DECISION_FIELDS);
          if (!payload.decision) {
            sendError(res, 400, "La decision est obligatoire.");
            return;
          }
          if (!payload.date) payload.date = today();
          sendJson(res, 201, repo.createDecision(payload));
          return;
        }
        sendError(res, 405, "Methode non autorisee.");
        return;
      }
      if (!id) {
        sendError(res, 400, "Identifiant invalide.");
        return;
      }
      if (method === "DELETE") {
        const ok = repo.deleteDecision(id);
        sendJson(res, ok ? 200 : 404, { ok });
        return;
      }
      sendError(res, 405, "Methode non autorisee.");
      return;
    }

    sendError(res, 404, "Route inconnue.");
  } catch (error) {
    if (error && error.status) {
      sendError(res, error.status, error.message);
      return;
    }
    console.error("Erreur API :", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

module.exports = {
  handleApi,
  VERSION,
};
