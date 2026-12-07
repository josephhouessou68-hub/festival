const lending = require("./lending-repo");
const service = require("./lending-service");
const bot = require("./bot");
const policy = require("./policy");
const { listProtocols, getProtocol } = require("./protocols");
const repo = require("./repo");

function idOf(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

async function handleLending(req, res, url, helpers) {
  const { sendJson, sendError, readJson } = helpers;
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const segments = pathname.split("/").filter(Boolean);
  if (segments[0] !== "api") return false;
  const resource = segments[1] || "";
  const method = req.method || "GET";

  if (resource === "protocols") {
    if (method !== "GET") {
      sendError(res, 405, "Methode non autorisee.");
      return true;
    }
    const protocols = listProtocols({
      channel: url.searchParams.get("channel") || undefined,
      kyb: url.searchParams.get("kyb") || undefined,
      kyc: url.searchParams.get("kyc") || undefined,
      collateral: url.searchParams.get("collateral") || undefined,
    });
    sendJson(res, 200, { total: protocols.length, protocols });
    return true;
  }

  if (resource === "loan-requests") {
    const id = idOf(segments[2]);
    const action = segments[3] || "";

    if (!segments[2]) {
      if (method === "GET") {
        const rows = lending.listRequests({
          status: url.searchParams.get("status") || undefined,
          protocol_id: url.searchParams.get("protocol_id") || undefined,
          channel: url.searchParams.get("channel") || undefined,
        });
        sendJson(res, 200, rows.map(hydrate));
        return true;
      }
      if (method === "POST") {
        const created = service.createRequest(await readJson(req));
        sendJson(res, 201, created);
        return true;
      }
      sendError(res, 405, "Methode non autorisee.");
      return true;
    }

    if (!id) {
      sendError(res, 400, "Identifiant invalide.");
      return true;
    }

    if (!action && method === "GET") {
      sendJson(res, 200, service.getRequestDetails(id));
      return true;
    }
    if (!action && method === "PATCH") {
      sendJson(res, 200, service.updateRequest(id, await readJson(req)));
      return true;
    }
    if (!action && method === "DELETE") {
      sendJson(res, 200, { ok: lending.deleteRequest(id) });
      return true;
    }

    if (action === "prepare" && method === "POST") {
      sendJson(res, 200, service.prepareRequest(id));
      return true;
    }
    if (action === "submit" && method === "POST") {
      const body = await readJson(req);
      const result = await service.submitRequest(id, {
        dryRun: Boolean(body.dry_run),
        force: Boolean(body.force),
        actor: "api",
      });
      sendJson(res, 200, result);
      return true;
    }
    if (action === "accept" && method === "POST") {
      sendJson(res, 200, service.acceptRequest(id, await readJson(req)));
      return true;
    }
    if (action === "fund" && method === "POST") {
      sendJson(res, 200, service.fundRequest(id, await readJson(req)));
      return true;
    }
    if (action === "repaying" && method === "POST") {
      sendJson(res, 200, service.markRepaying(id));
      return true;
    }
    if (action === "close" && method === "POST") {
      sendJson(res, 200, service.closeRequest(id));
      return true;
    }
    if (action === "intents" && method === "POST") {
      const body = await readJson(req);
      const kind = String(body.kind || "").toLowerCase();
      const intent = service.createIntent(id, kind, {
        amount: body.amount,
        full: Boolean(body.full),
        network: body.network,
      });
      sendJson(res, 201, intent);
      return true;
    }
    if (action === "events" && method === "GET") {
      sendJson(res, 200, lending.listEvents(id));
      return true;
    }
    if (action === "repayments" && method === "GET") {
      sendJson(res, 200, lending.listRepayments(id));
      return true;
    }
    if (action === "repayments" && method === "POST") {
      sendJson(res, 201, lending.createSchedule(id));
      return true;
    }

    sendError(res, 404, "Route inconnue.");
    return true;
  }

  if (resource === "loan-stats") {
    if (method !== "GET") {
      sendError(res, 405, "Methode non autorisee.");
      return true;
    }
    sendJson(res, 200, {
      ...lending.stats(),
      settings: {
        safe_address: repo.getSettings().safe_address,
        network: repo.getSettings().network,
      },
      bot: bot.config(),
    });
    return true;
  }

  if (resource === "loan-tranches") {
    if (method !== "GET") {
      sendError(res, 405, "Methode non autorisee.");
      return true;
    }
    const amount = Number(url.searchParams.get("amount") || 0);
    const max = Number(url.searchParams.get("max") || 50000);
    sendJson(res, 200, { amount, max, tranches: policy.tranches(amount, max) });
    return true;
  }

  if (resource === "repayments") {
    const id = idOf(segments[2]);
    if (!id) {
      sendError(res, 400, "Identifiant invalide.");
      return true;
    }
    if (method === "POST") {
      const body = await readJson(req);
      const row = lending.markRepaymentPaid(id, body.tx_hash || "");
      sendJson(res, row ? 200 : 404, row || { error: "Echeance introuvable." });
      return true;
    }
    sendError(res, 405, "Methode non autorisee.");
    return true;
  }

  if (resource === "intents") {
    const id = idOf(segments[2]);
    const action = segments[3] || "";
    if (!segments[2]) {
      if (method !== "GET") {
        sendError(res, 405, "Methode non autorisee.");
        return true;
      }
      sendJson(res, 200, lending.listIntents());
      return true;
    }
    if (!id) {
      sendError(res, 400, "Identifiant invalide.");
      return true;
    }
    if (!action && method === "GET") {
      const intent = lending.getIntent(id);
      sendJson(res, intent ? 200 : 404, intent || { error: "Intent introuvable." });
      return true;
    }
    if (action === "simulate" && method === "POST") {
      sendJson(res, 200, await service.simulateIntentById(id));
      return true;
    }
    if (action === "propose" && method === "POST") {
      const body = await readJson(req);
      sendJson(res, 200, await service.proposeIntentById(id, { nonce: body.nonce }));
      return true;
    }
    if (action === "executed" && method === "POST") {
      const body = await readJson(req);
      sendJson(res, 200, service.markIntentExecuted(id, body.tx_hash || ""));
      return true;
    }
    sendError(res, 404, "Route inconnue.");
    return true;
  }

  if (resource === "bot") {
    const action = segments[2] || "";
    if (action === "status" && method === "GET") {
      sendJson(res, 200, bot.status());
      return true;
    }
    if (action === "tick" && method === "POST") {
      const body = await readJson(req);
      sendJson(res, 200, await bot.tick(Math.max(1, Math.min(20, Number(body.limit) || 5))));
      return true;
    }
    if (action === "jobs" && method === "GET") {
      sendJson(res, 200, lending.listJobs(url.searchParams.get("status") || undefined));
      return true;
    }
    if (action === "jobs" && method === "POST") {
      const body = await readJson(req);
      const allowed = ["submit_request", "follow_up", "prepare_request", "repay_check"];
      if (!allowed.includes(body.kind)) {
        sendError(res, 400, `Job inconnu. Valeurs : ${allowed.join(", ")}.`);
        return true;
      }
      const job = lending.enqueueJob(body.kind, idOf(body.request_id), body.run_after || "");
      sendJson(res, 201, job);
      return true;
    }
    sendError(res, 404, "Route inconnue.");
    return true;
  }

  if (resource === "protocol-detail") {
    if (method !== "GET") {
      sendError(res, 405, "Methode non autorisee.");
      return true;
    }
    const protocol = getProtocol(url.searchParams.get("id") || segments[2]);
    sendJson(res, protocol ? 200 : 404, protocol || { error: "Protocole introuvable." });
    return true;
  }

  return false;
}

function hydrate(row) {
  const parsed = service.safeParse(row.policy, {});
  return {
    ...row,
    dossier: service.safeParse(row.dossier, {}),
    payload: service.safeParse(row.payload, {}),
    policyOk: parsed.ok !== false,
    policyErrors: parsed.errors || [],
  };
}

module.exports = {
  handleLending,
};
