#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");

const envPath = path.join(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const lending = require("../lib/lending-repo");
const service = require("../lib/lending-service");
const bot = require("../lib/bot");
const policy = require("../lib/policy");
const { listProtocols } = require("../lib/protocols");

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token.startsWith("--")) {
      const [key, inline] = token.slice(2).split("=");
      if (inline !== undefined) {
        flags[key] = inline;
      } else if (argv[index + 1] && !argv[index + 1].startsWith("--")) {
        flags[key] = argv[index + 1];
        index += 1;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(token);
    }
  }
  return { positional, flags };
}

function print(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function num(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function help() {
  process.stdout.write(`MFB Fund Ops - bot de demandes de pret

Usage: node scripts/bot.js <commande> [options]

Commandes:
  protocols [--channel=defi|p2p_btc|p2p_reputation|kyc_credit|event_finance|institutional]
  stats
  list [--status=draft|ready|submitted|manual|accepted|funded|repaying|closed]
  show <id>
  draft --protocol=<id> --amount=<usd> [--asset=USDC] [--network=ethereum]
        [--duration=90] [--rate=12] [--ltv=50] [--collateral=BTC]
        [--collateral-amount=1.2] [--safe=0x...] [--purpose=...]
  prepare <id>
  submit <id> [--dry-run] [--force]
  accept <id> [--amount=] [--rate=] [--duration=]
  fund <id> --amount= --tx-hash= [--network=] [--asset=]
  intents <id> --kind=supply|borrow|repay|withdraw [--amount=] [--full]
  simulate <intentId>
  propose <intentId> [--nonce=]
  tick [--limit=5]
  tranches --amount= --max=50000

Variables .env utiles:
  SAFE_ADDRESS, SAFE_CHAIN_ID, RPC_URL
  BOT_MAX_REQUEST_USD, BOT_MAX_DAILY_USD, BOT_ALLOW_KYB
  SUBMIT_WEBHOOK_URL ou SUBMIT_<PROTOCOLE>_URL
  TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID, DISCORD_WEBHOOK_URL
  BOT_ALLOW_SIGNING=1 + SAFE_SIGNER_PRIVATE_KEY (proposition Safe)
  BOT_WORKER=1 (worker dans le serveur), BOT_WORKER_INTERVAL_SEC
`);
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const command = positional[0] || "help";
  const id = positional[1] ? Number(positional[1]) : null;

  if (command === "help" || command === "--help" || command === "-h") {
    help();
    return;
  }

  if (command === "protocols") {
    const protocols = listProtocols({
      channel: flags.channel,
      kyb: flags.kyb,
      kyc: flags.kyc,
      collateral: flags.collateral,
    });
    print(
      protocols.map((protocol) => ({
        id: protocol.id,
        name: protocol.name,
        channel: protocol.channel,
        adapter: protocol.adapter,
        kyb: protocol.kyb,
        kyc: protocol.kyc,
        collateral: protocol.collateral,
        maxAmount: protocol.maxAmount,
        submissionConfigured: protocol.submissionConfigured,
      }))
    );
    return;
  }

  if (command === "stats") {
    print(bot.status());
    return;
  }

  if (command === "list") {
    print(
      lending.listRequests({ status: flags.status, channel: flags.channel, protocol_id: flags.protocol }).map(
        (row) => ({
          id: row.id,
          protocol: row.protocol_id,
          amount: row.amount,
          asset: row.asset,
          status: row.status,
          next_action_on: row.next_action_on,
          external_ref: row.external_ref,
        })
      )
    );
    return;
  }

  if (command === "show") {
    print(service.getRequestDetails(id));
    return;
  }

  if (command === "draft") {
    const created = service.createRequest({
      protocol_id: flags.protocol,
      amount: num(flags.amount),
      asset: flags.asset,
      network: flags.network,
      duration_days: num(flags.duration),
      rate_max: num(flags.rate),
      ltv: num(flags.ltv),
      collateral: flags.collateral,
      collateral_amount: num(flags["collateral-amount"]),
      safe_address: flags.safe,
      purpose: flags.purpose,
      contact_name: flags.contact,
      contact_channel: flags["contact-channel"],
    });
    print({
      id: created.id,
      status: created.status,
      protocol: created.protocol_id,
      policy: created.policy,
      message: created.message,
    });
    return;
  }

  if (command === "prepare") {
    print(service.prepareRequest(id, "cli"));
    return;
  }

  if (command === "submit") {
    const result = await service.submitRequest(id, {
      dryRun: Boolean(flags["dry-run"]),
      force: Boolean(flags.force),
      actor: "cli",
    });
    print(result);
    return;
  }

  if (command === "accept") {
    print(
      service.acceptRequest(id, {
        amount: num(flags.amount),
        rate: num(flags.rate),
        duration_days: num(flags.duration),
      })
    );
    return;
  }

  if (command === "fund") {
    print(
      service.fundRequest(id, {
        amount: num(flags.amount),
        tx_hash: flags["tx-hash"],
        network: flags.network,
        asset: flags.asset,
      })
    );
    return;
  }

  if (command === "intents") {
    print(
      service.createIntent(id, String(flags.kind || "").toLowerCase(), {
        amount: num(flags.amount),
        full: Boolean(flags.full),
      })
    );
    return;
  }

  if (command === "simulate") {
    print(await service.simulateIntentById(id));
    return;
  }

  if (command === "propose") {
    print(await service.proposeIntentById(id, { nonce: num(flags.nonce) }));
    return;
  }

  if (command === "tick") {
    print(await bot.tick(num(flags.limit) || 5));
    return;
  }

  if (command === "tranches") {
    const amount = num(flags.amount) || 0;
    const max = num(flags.max) || 50000;
    print({ amount, max, tranches: policy.tranches(amount, max) });
    return;
  }

  process.stderr.write(`Commande inconnue : ${command}\n`);
  help();
  process.exitCode = 1;
}

main().catch((error) => {
  process.stderr.write(`Erreur : ${error.message}\n`);
  if (error.policy) {
    process.stderr.write(`${JSON.stringify(error.policy, null, 2)}\n`);
  }
  process.exitCode = 1;
});
