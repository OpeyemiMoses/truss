import assert from "node:assert/strict";
import test from "node:test";
import { formatBaseUnits, riskParametersSchema, strategyConfigSchema } from "../src/index.js";

const OWNER = "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ";
const ADAPTER = "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6";
const VENUE = "CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF";
const XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const USDC = "CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU";

test("validates strategy allocations totaling 10,000 bps", () => {
  const parsed = strategyConfigSchema.parse({
    name: "Balanced Blend Testnet",
    ownerAddress: OWNER,
    baseAssetContractId: USDC,
    allocations: [
      { protocolId: "blend_v2", adapterContractId: ADAPTER, venueContractId: VENUE, assetContractId: USDC, targetBps: 6000 },
      { protocolId: "blend_v2", adapterContractId: ADAPTER, venueContractId: VENUE, assetContractId: XLM, targetBps: 4000 },
    ],
  });
  assert.equal(parsed.allocations.length, 2);
});

test("rejects strategy allocations not summing to 10,000 bps", () => {
  const res = strategyConfigSchema.safeParse({
    name: "Invalid Split",
    ownerAddress: OWNER,
    baseAssetContractId: USDC,
    allocations: [
      { protocolId: "blend_v2", adapterContractId: ADAPTER, venueContractId: VENUE, assetContractId: USDC, targetBps: 5000 },
    ],
  });
  assert.equal(res.success, false);
});

test("rejects risk parameters where liquidation threshold <= max LTV", () => {
  const res = riskParametersSchema.safeParse({
    haircutBps: 500,
    maxLtvBps: 7500,
    liquidationThresholdBps: 7500,
    liquidationBonusBps: 500,
    borrowRateBps: 400,
    debtCeilingBaseUnits: "1000000000000",
  });
  assert.equal(res.success, false);
});

test("formats integer base units without floating-point loss", () => {
  assert.equal(formatBaseUnits("158367378398", 7, 2), "15836.73");
});
