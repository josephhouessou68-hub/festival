const test = require("node:test");
const assert = require("node:assert/strict");

process.env.DB_PATH = ":memory:";
process.env.SAFE_ADDRESS = "0x1111111111111111111111111111111111111111";
process.env.SAFE_CHAIN_ID = "1";
process.env.BOT_MAX_REQUEST_USD = "100000";
process.env.BOT_MAX_DAILY_USD = "250000";

const policy = require("../lib/policy");
const service = require("../lib/lending-service");
const lending = require("../lib/lending-repo");
const defi = require("../lib/defi");
const safe = require("../lib/safe");
const { messageFor } = require("../lib/templates");

const SAFE = process.env.SAFE_ADDRESS;

function baseRequest(overrides = {}) {
  return {
    protocol_id: "aave-v3",
    amount: 50000,
    asset: "USDC",
    network: "ethereum",
    rate_max: 12,
    duration_days: 90,
    ltv: 50,
    collateral: "WBTC",
    collateral_amount: 1,
    safe_address: SAFE,
    ...overrides,
  };
}

test("tranches respectent le plafond et couvrent le montant", () => {
  const parts = policy.tranches(120000, 50000);
  assert.ok(parts.every((part) => part <= 50000));
  assert.equal(parts.reduce((sum, part) => sum + part, 0), 120000);
  assert.deepEqual(policy.tranches(50000, 50000), [50000]);
});

test("policy accepte une demande Aave collaterisee sous plafond", () => {
  const check = policy.check(baseRequest());
  assert.equal(check.ok, true, JSON.stringify(check.errors));
  assert.equal(check.limits.maxRequest, 100000);
});

test("policy bloque une LTV excessive et un montant hors plafond", () => {
  const ltv = policy.check(baseRequest({ ltv: 85 }));
  assert.equal(ltv.ok, false);
  assert.ok(ltv.errors.some((entry) => entry.code === "ltv_too_high"));

  const cap = policy.check(baseRequest({ amount: 150000 }));
  assert.equal(cap.ok, false);
  assert.ok(cap.errors.some((entry) => entry.code === "amount_over_cap"));
});

test("policy bloque les protocoles KYB par defaut", () => {
  const check = policy.check(baseRequest({ protocol_id: "maple" }));
  assert.equal(check.ok, false);
  assert.ok(check.errors.some((entry) => entry.code === "kyb_required"));
});

test("message template contient les elements du plan", () => {
  const message = messageFor(baseRequest());
  assert.match(message, /Gnosis Safe/);
  assert.match(message, /50\s000 USD/);
  assert.match(message, /Aave/);
});

test("workflow complet draft -> accept -> fund -> schedule", () => {
  const created = service.createRequest(baseRequest());
  assert.equal(created.status, "ready");
  assert.ok(created.message.length > 50);

  const accepted = service.acceptRequest(created.id, { amount: 50000, rate: 12, duration_days: 90 });
  assert.equal(accepted.status, "accepted");
  assert.equal(accepted.schedule.length, 6);
  const principal = accepted.schedule.reduce((sum, row) => sum + row.principal, 0);
  assert.ok(Math.abs(principal - 50000) < 1, `principal=${principal}`);

  const funded = service.fundRequest(created.id, { amount: 50000, tx_hash: "0xabc" });
  assert.equal(funded.status, "funded");
  assert.equal(funded.flow.direction, "in");
  assert.equal(funded.debt.status, "encaisse");

  const repaying = service.markRepaying(created.id);
  assert.equal(repaying.status, "repaying");
  const closed = service.closeRequest(created.id);
  assert.equal(closed.status, "closed");
});

test("soumission manuelle transforme la demande en statut manual", async () => {
  const created = service.createRequest(
    baseRequest({ protocol_id: "union", amount: 25000, collateral: "", collateral_amount: 0 })
  );
  assert.equal(created.status, "ready");
  const submitted = await service.submitRequest(created.id, { actor: "test" });
  assert.equal(submitted.status, "manual");
  assert.equal(submitted.submission.mode, "manual");
  assert.ok(lending.listEvents(created.id).some((event) => event.kind === "submitted"));
});

test("soumission dry-run ne modifie pas le statut et retourne le payload", async () => {
  const created = service.createRequest(
    baseRequest({ protocol_id: "unlloo", amount: 25000, collateral: "", collateral_amount: 0 })
  );
  const result = await service.submitRequest(created.id, { dryRun: true });
  assert.equal(result.dry_run, true);
  assert.ok(result.payload);
  assert.equal(lending.getRequest(created.id).status, "ready");
});

test("intents Aave encodent supply et borrow", () => {
  const request = lending.createRequest({
    protocol_id: "aave-v3",
    amount: 50000,
    asset: "USDC",
    network: "ethereum",
    safe_address: SAFE,
    collateral: "WBTC",
    collateral_amount: 1,
    rate_max: 12,
    duration_days: 90,
    ltv: 50,
  });
  const supply = defi.buildAaveIntent(request, "supply");
  const borrow = defi.buildAaveIntent(request, "borrow");
  assert.match(supply.data, /^0x[0-9a-f]+$/i);
  assert.match(borrow.data, /^0x[0-9a-f]+$/i);
  assert.equal(supply.to_addr, defi.NETWORKS.ethereum.aavePool);
});

test("hash Safe deterministe et signature de proposition preparee", () => {
  const intent = {
    to_addr: SAFE,
    value_wei: "0",
    data: "0x",
    chain_id: 1,
  };
  const safeTx = safe.buildSafeTx(intent, 3);
  const hash = safe.hashSafeTx(safeTx, 1, SAFE);
  assert.match(hash, /^0x[0-9a-f]{64}$/);
  assert.equal(hash, safe.hashSafeTx(safeTx, 1, SAFE));
});
