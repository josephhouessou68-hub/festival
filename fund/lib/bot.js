const lending = require("./lending-repo");
const service = require("./lending-service");
const safe = require("./safe");
const { getProtocol, listProtocols } = require("./protocols");

let timer = null;
let running = false;

function config() {
  const safeConfig = safe.config();
  return {
    worker: process.env.BOT_WORKER === "1",
    intervalSeconds: Number(process.env.BOT_WORKER_INTERVAL_SEC || 30),
    maxRequestUsd: Number(process.env.BOT_MAX_REQUEST_USD || 100000),
    maxDailyUsd: Number(process.env.BOT_MAX_DAILY_USD || 250000),
    signingEnabled: safeConfig.signingEnabled && safeConfig.hasSigner,
    safeConfigured: safeConfig.valid,
    safeChainId: safeConfig.chainId,
    rpcConfigured: Boolean(process.env.RPC_URL),
    submissionChannels: {
      webhook: Boolean(process.env.SUBMIT_WEBHOOK_URL),
      telegram: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
      discord: Boolean(process.env.DISCORD_WEBHOOK_URL),
    },
    manualProtocols: listProtocols().filter((protocol) => !protocol.submissionConfigured).length,
    protocols: listProtocols().length,
  };
}

async function runJob(job) {
  if (job.kind === "submit_request") {
    if (!job.request_id) throw new Error("submit_request sans request_id.");
    await service.submitRequest(job.request_id, { actor: "worker" });
    return "Demande soumise.";
  }

  if (job.kind === "follow_up") {
    const request = lending.getRequest(job.request_id);
    if (!request) return "Demande supprimee.";
    if (!["submitted", "manual", "offers"].includes(request.status)) {
      return `Suivi ignore (statut ${request.status}).`;
    }
    const due = request.next_action_on || lending.addDays(lending.today(), 0);
    lending.addEvent(
      job.request_id,
      "follow_up",
      `Relance a envoyer a ${getProtocol(request.protocol_id)?.name || request.protocol_id} (echeance ${due}).`,
      "worker"
    );
    lending.updateRequest(job.request_id, {
      next_action_on: lending.addDays(lending.today(), 3),
      next_action: "Relancer la contrepartie (72h)",
    });
    lending.enqueueJob("follow_up", job.request_id, `${lending.addDays(lending.today(), 3)} 09:00:00`);
    return "Relance enregistree.";
  }

  if (job.kind === "prepare_request") {
    service.prepareRequest(job.request_id, "worker");
    return "Demande preparee.";
  }

  if (job.kind === "repay_check") {
    const request = lending.getRequest(job.request_id);
    if (!request) return "Demande supprimee.";
    if (!["funded", "repaying"].includes(request.status)) {
      return `Remboursement ignore (statut ${request.status}).`;
    }
    const rows = lending.listRepayments(job.request_id);
    const overdue = rows.filter(
      (row) => row.status === "planned" && row.due_date && row.due_date < lending.today()
    );
    if (overdue.length) {
      lending.addEvent(
        job.request_id,
        "repay_overdue",
        `${overdue.length} echeance(s) en retard : ${overdue.map((row) => `${row.due_date} (${row.amount})`).join(", ")}.`,
        "worker"
      );
    } else {
      lending.addEvent(job.request_id, "repay_ok", "Aucune echeance en retard.", "worker");
    }
    return overdue.length ? `${overdue.length} echeance(s) en retard.` : "Echeancier a jour.";
  }

  throw new Error(`Type de job inconnu : ${job.kind}`);
}

async function tick(limitCount = 5) {
  const jobs = lending.claimJobs(limitCount);
  const results = [];
  for (const job of jobs) {
    try {
      const message = await runJob(job);
      lending.finishJob(job.id, true);
      results.push({ id: job.id, kind: job.kind, ok: true, message });
    } catch (error) {
      const details = error.policy ? `${error.message} ${JSON.stringify(error.policy.errors)}` : error.message;
      lending.finishJob(job.id, false, details);
      results.push({ id: job.id, kind: job.kind, ok: false, error: details });
    }
  }
  return { processed: results.length, results };
}

function startWorker() {
  if (timer) return timer;
  const interval = Math.max(5, Number(process.env.BOT_WORKER_INTERVAL_SEC || 30)) * 1000;
  timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const result = await tick(5);
      if (result.processed) {
        console.log(`[bot] ${result.processed} job(s) traite(s).`);
      }
    } catch (error) {
      console.error("[bot] tick error:", error.message);
    } finally {
      running = false;
    }
  }, interval);
  timer.unref();
  console.log(`[bot] worker actif (${interval / 1000}s).`);
  return timer;
}

function stopWorker() {
  if (timer) clearInterval(timer);
  timer = null;
}

function status() {
  return {
    ...config(),
    stats: lending.stats(),
    jobs: lending.listJobs().slice(0, 20),
  };
}

module.exports = {
  config,
  tick,
  startWorker,
  stopWorker,
  status,
};
