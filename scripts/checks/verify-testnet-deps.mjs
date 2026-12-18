import {
  Address,
  Asset,
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";

const RPC_URL = process.env.SOROBAN_RPC_URL || "https://soroban-testnet.stellar.org";
const PASSPHRASE = Networks.TESTNET;
const server = new Server(RPC_URL);

const dummyAccount = {
  accountId: () => Keypair.random().publicKey(),
  sequenceNumber: () => "0",
  incrementSequenceNumber: () => {},
};

export const VERIFIED_TESTNET_CONTRACTS = {
  NATIVE_XLM_SAC: Asset.native().contractId(PASSPHRASE),
  CIRCLE_USDC_SAC: new Asset(
    "USDC",
    "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
  ).contractId(PASSPHRASE),
  BLEND_USDC: "CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU",
  BLEND_BLND: "CB22KRA3YZVCNCQI64JQ5WE7UY2VAV7WFLK6A2JN3HEX56T2EDAFO7QF",
  BLEND_WETH: "CAZAQB3D7KSLSNOSQKYD2V4JP5V2Y3B4RDJZRLBFCCIXDCTE3WHSY3UE",
  BLEND_WBTC: "CAP5AMC2OHNVREO66DFIN6DHJMPOBAJ2KCDDIMFBR7WWJH5RZBFM3UEI",
  BLEND_POOL_FACTORY_V2: "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6",
  BLEND_BACKSTOP_V2: "CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA",
  BLEND_TESTNET_V2_POOL: "CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF",
  SOROSWAP_FACTORY: "CDP3HMUH6SMS3S7NPGNDJLULCOXXEPSHY4JKUKMBNQMATHDHWXRRJTBY",
  SOROSWAP_ROUTER: "CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD",
  DEFINDEX_FACTORY: "CDSCWE4GLNBYYTES2OCYDFQA2LLY4RBIAX6ZI32VSUXD7GO6HRPO4A32",
  DEFINDEX_USDC_VAULT: "CBMVK2JK6NTOT2O4HNQAIQFJY232BHKGLIMXDVQVHIIZKDACXDFZDWHN",
  DEFINDEX_XLM_VAULT: "CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6",
  REFLECTOR_CEX_DEX: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63",
};

async function verify() {
  const net = await server.getNetwork();
  if (net.passphrase !== PASSPHRASE) {
    throw new Error(`FAIL-CLOSED: Expected Stellar Testnet passphrase, got: ${net.passphrase}`);
  }
  const latest = await server.getLatestLedger();
  console.log(`Verified Stellar Testnet (protocol ${net.protocolVersion}, ledger ${latest.sequence})`);

  let failed = false;
  for (const [label, contractId] of Object.entries(VERIFIED_TESTNET_CONTRACTS)) {
    const key = xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
        contract: Address.fromString(contractId).toScAddress(),
        key: xdr.ScVal.scvLedgerKeyContractInstance(),
        durability: xdr.ContractDataDurability.persistent(),
      })
    );
    const res = await server.getLedgerEntries(key);
    const entry = res.entries?.[0];
    if (!entry) {
      console.error(`MISSING/ARCHIVED: ${label} (${contractId})`);
      failed = true;
    } else {
      const rem = entry.liveUntilLedgerSeq - res.latestLedger;
      console.log(`LIVE: ${label.padEnd(24)} ${contractId} (TTL +${rem} ledgers)`);
    }
  }

  // Verify live Reflector XLM & USDC freshness
  for (const sym of ["XLM", "USDC"]) {
    const tx = new TransactionBuilder(dummyAccount, {
      fee: "100",
      networkPassphrase: PASSPHRASE,
    })
      .addOperation(
        new Contract(VERIFIED_TESTNET_CONTRACTS.REFLECTOR_CEX_DEX).call(
          "lastprice",
          xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(sym)])
        )
      )
      .setTimeout(30)
      .build();
    const sim = await server.simulateTransaction(tx);
    if (!sim.result?.retval) {
      console.error(`ORACLE ERROR for ${sym}: ${sim.error}`);
      failed = true;
    } else {
      const val = scValToNative(sim.result.retval);
      console.log(`ORACLE LIVE: ${sym}/USD = ${(Number(val.price) / 1e14).toFixed(6)} (ts=${val.timestamp})`);
    }
  }

  if (failed) process.exit(1);
}

verify().catch((err) => {
  console.error(err);
  process.exit(1);
});
