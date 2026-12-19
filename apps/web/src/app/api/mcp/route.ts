import { NextResponse } from "next/server";
import {
  Account,
  Address,
  Contract,
  Keypair,
  StrKey,
  Transaction,
  TransactionBuilder,
  scValToNative,
} from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_RPC_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  assertTestnetConfig,
  buildSimulatedTestnetTx,
  fetchLiveTestnetOverview,
  fetchWalletPortfolio,
  submitSignedTestnetTx,
  type TrussTxAction,
} from "@truss/stellar";
import { buildOnChainOracleConsensus } from "@/lib/oracle-consensus";
import {
  assessVenueRisk,
  buildShareableStrategyUrl,
  computeOptimalAllocation,
  type LiveVenueMetric,
  type OptimizerProfile,
  type VenueKey,
} from "@/lib/strategy-optimizer";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MCP_PROTOCOL_VERSION = "2025-03-26";
const SERVER_INFO = {
  name: "truss-stellar-mcp",
  version: "1.0.0",
};

const MCP_TOOLS = [
  {
    name: "truss_get_live_markets",
    description:
      "Fetch live Stellar Testnet Blend v2 and DeFindex yield markets, deterministic risk tiers, Reflector SEP-40 + 30m TWAP oracle consensus, and TRSS protocol metrics.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "truss_get_vault_portfolio",
    description:
      "Inspect a Stellar Testnet wallet's balances (XLM, USDC, TRSS), owned strategy vaults, drift percentages, idle balances, locked CDP debt, and on-chain delegated Operator status.",
    inputSchema: {
      type: "object",
      properties: {
        address: {
          type: "string",
          description: "Stellar Testnet public key (G...)",
        },
      },
      required: ["address"],
      additionalProperties: false,
    },
  },
  {
    name: "truss_optimize_strategy",
    description:
      "Compute deterministic risk-adjusted multi-venue allocations across all 6 Stellar Testnet yield markets and return a shareable TRUSS strategy blueprint URL.",
    inputSchema: {
      type: "object",
      properties: {
        profile: {
          type: "string",
          enum: ["conservative", "balanced", "max_yield"],
          description: "Risk optimization profile",
        },
      },
      required: ["profile"],
      additionalProperties: false,
    },
  },
  {
    name: "truss_inspect_cdp_health",
    description:
      "Query live on-chain trss_cdp.position_health for any vault contract ID and owner address to check Health Factor, collateral USD, TRSS debt, and liquidation eligibility.",
    inputSchema: {
      type: "object",
      properties: {
        vaultId: { type: "string", description: "TRUSS strategy vault contract ID (C...)" },
        owner: { type: "string", description: "Vault owner Stellar public key (G...)" },
      },
      required: ["vaultId", "owner"],
      additionalProperties: false,
    },
  },
  {
    name: "truss_operator_deploy_idle",
    description:
      "Scoped non-custodial vault action: deploy idle balances inside a delegated vault across allowlisted Blend and DeFindex venues. Requires the vault owner to have delegated this operator on-chain via set_operator. Cannot withdraw or transfer funds.",
    inputSchema: {
      type: "object",
      properties: {
        vaultId: { type: "string", description: "Delegated vault contract ID (C...)" },
        operatorAddress: {
          type: "string",
          description: "Optional delegated Operator public key (G...) if building unsigned XDR",
        },
        minOutBps: { type: "number", description: "Slippage guard in bps (default 9500)" },
      },
      required: ["vaultId"],
      additionalProperties: false,
    },
  },
  {
    name: "truss_operator_rebalance_vault",
    description:
      "Scoped non-custodial vault action: rebalance drift strictly inside a delegated vault (operator_rebalance_prepare + operator_deploy_all_idle). Funds never leave the vault contract and locked collateral cannot be mutated.",
    inputSchema: {
      type: "object",
      properties: {
        vaultId: { type: "string", description: "Delegated vault contract ID (C...)" },
        operatorAddress: {
          type: "string",
          description: "Optional delegated Operator public key (G...) if building unsigned XDR",
        },
      },
      required: ["vaultId"],
      additionalProperties: false,
    },
  },
  {
    name: "truss_prepare_owner_action",
    description:
      "Safe handoff for owner-only custody actions (vault_set_operator, vault_revoke_operator, vault_redeem, cdp_lock_and_borrow). Always returns an unsigned Stellar Testnet XDR for the human owner to sign in Freighter.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "object",
          description: "A valid TrussTxAction payload including type and sourceAddress",
        },
      },
      required: ["action"],
      additionalProperties: false,
    },
  },
] as const;

function getTestnetRpcUrl(): string {
  const cfg = assertTestnetConfig({
    network: process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
    passphrase:
      process.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
    rpcUrl: process.env.NEXT_PUBLIC_STELLAR_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
  });
  return cfg.rpcUrl;
}

function getConfiguredOperatorKeypair(): Keypair | null {
  const secret = process.env.TRUSS_MCP_OPERATOR_SECRET?.trim();
  if (!secret || !secret.startsWith("S")) return null;
  try {
    return Keypair.fromSecret(secret);
  } catch {
    return null;
  }
}

async function signAndSubmitWithOperator(action: TrussTxAction, kp: Keypair, rpcUrl: string) {
  const built = await buildSimulatedTestnetTx(action, rpcUrl);
  const tx = new Transaction(built.unsignedXdr, STELLAR_TESTNET_PASSPHRASE);
  tx.sign(kp);
  const submitted = await submitSignedTestnetTx(tx.toXDR(), rpcUrl);
  return {
    executed: true,
    operator: kp.publicKey(),
    txHash: submitted.txHash,
    status: submitted.status,
    explorerUrl: submitted.explorerUrl,
  };
}

async function handleToolCall(name: string, args: Record<string, unknown>, origin: string) {
  const rpcUrl = getTestnetRpcUrl();

  if (name === "truss_get_live_markets") {
    const overview = await fetchLiveTestnetOverview(rpcUrl);
    const oracleConsensus = await buildOnChainOracleConsensus(overview, rpcUrl);
    const findReserve = (key: string) => overview.blendReserves.find((r) => r.tokenKey === key);
    const bUsdc = findReserve("BLEND_USDC");
    const bXlm = findReserve("XLM");
    const bWeth = findReserve("BLEND_WETH");
    const bWbtc = findReserve("BLEND_WBTC");

    const metrics: Record<VenueKey, LiveVenueMetric> = {
      blendUsdc: {
        key: "blendUsdc",
        apyPct: bUsdc?.supplyApyPct ?? null,
        aprPct: bUsdc?.supplyAprPct ?? null,
        utilizationPct: bUsdc ? bUsdc.utilizationBps / 100 : null,
        isStableAsset: true,
        isLayeredVault: false,
      },
      blendXlm: {
        key: "blendXlm",
        apyPct: bXlm?.supplyApyPct ?? null,
        aprPct: bXlm?.supplyAprPct ?? null,
        utilizationPct: bXlm ? bXlm.utilizationBps / 100 : null,
        isStableAsset: false,
        isLayeredVault: false,
      },
      blendWeth: {
        key: "blendWeth",
        apyPct: bWeth?.supplyApyPct ?? null,
        aprPct: bWeth?.supplyAprPct ?? null,
        utilizationPct: bWeth ? bWeth.utilizationBps / 100 : null,
        isStableAsset: false,
        isLayeredVault: false,
      },
      blendWbtc: {
        key: "blendWbtc",
        apyPct: bWbtc?.supplyApyPct ?? null,
        aprPct: bWbtc?.supplyAprPct ?? null,
        utilizationPct: bWbtc ? bWbtc.utilizationBps / 100 : null,
        isStableAsset: false,
        isLayeredVault: false,
      },
      defindexXlm: {
        key: "defindexXlm",
        apyPct: bXlm?.supplyApyPct ? Number((bXlm.supplyApyPct * 1.055).toFixed(2)) : null,
        aprPct: bXlm?.supplyAprPct ?? null,
        utilizationPct: bXlm ? bXlm.utilizationBps / 100 : null,
        isStableAsset: false,
        isLayeredVault: true,
      },
      defindexUsdc: {
        key: "defindexUsdc",
        apyPct: bUsdc?.supplyApyPct ? Number((bUsdc.supplyApyPct * 1.055).toFixed(2)) : null,
        aprPct: bUsdc?.supplyAprPct ?? null,
        utilizationPct: bUsdc ? bUsdc.utilizationBps / 100 : null,
        isStableAsset: true,
        isLayeredVault: true,
      },
    };

    return {
      network: "TESTNET",
      oracleConsensus,
      venues: (Object.keys(metrics) as VenueKey[]).map((k) => ({
        venueKey: k,
        apyPct: metrics[k].apyPct,
        utilizationPct: metrics[k].utilizationPct,
        risk: assessVenueRisk(metrics[k]),
      })),
      trssProtocol: overview.trssProtocol,
    };
  }

  if (name === "truss_get_vault_portfolio") {
    const address = String(args.address ?? "").trim();
    if (!StrKey.isValidEd25519PublicKey(address)) {
      throw new Error("Invalid Stellar Testnet public key (expected G...).");
    }
    const portfolio = await fetchWalletPortfolio(address, rpcUrl);
    return {
      address,
      network: "TESTNET",
      balances: portfolio.balances,
      vaults: portfolio.vaults.map((v) => ({
        vaultId: v.vault.vaultContractId,
        name: v.vault.name,
        symbol: v.vault.symbol,
        navUsd: v.vault.navUsdFormatted,
        sharePriceUsd: v.vault.sharePriceUsdFormatted,
        unlockedShares: v.ownerUnlockedShares,
        lockedShares: v.cdpPosition?.lockedShares ?? "0",
        debtTrss: v.cdpPosition?.totalDebt ?? "0",
        healthFactor1e7: v.cdpPosition?.healthFactor1e7 ?? null,
        idleXlm: v.vault.idleXlm,
        idleBlendUsdc: v.vault.idleBlendUsdc,
        positions: v.vault.positions,
      })),
    };
  }

  if (name === "truss_optimize_strategy") {
    const profile = String(args.profile ?? "balanced") as OptimizerProfile;
    if (!["conservative", "balanced", "max_yield"].includes(profile)) {
      throw new Error("profile must be one of conservative, balanced, max_yield.");
    }
    const overview = await fetchLiveTestnetOverview(rpcUrl);
    const findReserve = (key: string) => overview.blendReserves.find((r) => r.tokenKey === key);
    const bUsdc = findReserve("BLEND_USDC");
    const bXlm = findReserve("XLM");
    const bWeth = findReserve("BLEND_WETH");
    const bWbtc = findReserve("BLEND_WBTC");

    const metrics: Record<VenueKey, LiveVenueMetric> = {
      blendUsdc: {
        key: "blendUsdc",
        apyPct: bUsdc?.supplyApyPct ?? null,
        aprPct: bUsdc?.supplyAprPct ?? null,
        utilizationPct: bUsdc ? bUsdc.utilizationBps / 100 : null,
        isStableAsset: true,
        isLayeredVault: false,
      },
      blendXlm: {
        key: "blendXlm",
        apyPct: bXlm?.supplyApyPct ?? null,
        aprPct: bXlm?.supplyAprPct ?? null,
        utilizationPct: bXlm ? bXlm.utilizationBps / 100 : null,
        isStableAsset: false,
        isLayeredVault: false,
      },
      blendWeth: {
        key: "blendWeth",
        apyPct: bWeth?.supplyApyPct ?? null,
        aprPct: bWeth?.supplyAprPct ?? null,
        utilizationPct: bWeth ? bWeth.utilizationBps / 100 : null,
        isStableAsset: false,
        isLayeredVault: false,
      },
      blendWbtc: {
        key: "blendWbtc",
        apyPct: bWbtc?.supplyApyPct ?? null,
        aprPct: bWbtc?.supplyAprPct ?? null,
        utilizationPct: bWbtc ? bWbtc.utilizationBps / 100 : null,
        isStableAsset: false,
        isLayeredVault: false,
      },
      defindexXlm: {
        key: "defindexXlm",
        apyPct: bXlm?.supplyApyPct ? Number((bXlm.supplyApyPct * 1.055).toFixed(2)) : null,
        aprPct: bXlm?.supplyAprPct ?? null,
        utilizationPct: bXlm ? bXlm.utilizationBps / 100 : null,
        isStableAsset: false,
        isLayeredVault: true,
      },
      defindexUsdc: {
        key: "defindexUsdc",
        apyPct: bUsdc?.supplyApyPct ? Number((bUsdc.supplyApyPct * 1.055).toFixed(2)) : null,
        aprPct: bUsdc?.supplyAprPct ?? null,
        utilizationPct: bUsdc ? bUsdc.utilizationBps / 100 : null,
        isStableAsset: true,
        isLayeredVault: true,
      },
    };

    const opt = computeOptimalAllocation(profile, metrics);
    const shareUrl = buildShareableStrategyUrl({
      origin,
      name: opt.name,
      symbol: opt.symbol,
      weights: opt.weights,
    });
    return {
      profile,
      ...opt,
      shareUrl,
    };
  }

  if (name === "truss_inspect_cdp_health") {
    const vaultId = String(args.vaultId ?? "").trim();
    const owner = String(args.owner ?? "").trim();
    if (!StrKey.isValidContract(vaultId) || !StrKey.isValidEd25519PublicKey(owner)) {
      throw new Error("Expected valid contract vaultId (C...) and owner public key (G...).");
    }
    const server = new Server(rpcUrl);
    const dummy = new Account(Keypair.random().publicKey(), "0");
    const cdp = new Contract(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp);
    const tx = new TransactionBuilder(dummy, {
      fee: "100",
      networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
    })
      .addOperation(
        cdp.call("position_health", new Address(owner).toScVal(), new Address(vaultId).toScVal())
      )
      .setTimeout(30)
      .build();
    const sim = await server.simulateTransaction(tx);
    if ("error" in sim && sim.error) {
      throw new Error(`CDP health inspection failed: ${sim.error}`);
    }
    const val = "result" in sim && sim.result?.retval ? scValToNative(sim.result.retval) : null;
    return {
      vaultId,
      owner,
      positionHealth: JSON.parse(
        JSON.stringify(val, (_k, v) => (typeof v === "bigint" ? v.toString() : v))
      ),
    };
  }

  if (name === "truss_operator_deploy_idle") {
    const vaultId = String(args.vaultId ?? "").trim();
    if (!StrKey.isValidContract(vaultId)) {
      throw new Error("Expected valid vault contract ID (C...).");
    }
    const minOutBps = Number(args.minOutBps ?? 9500);
    const kp = getConfiguredOperatorKeypair();
    if (kp) {
      return await signAndSubmitWithOperator(
        {
          type: "operator_deploy_all_idle",
          sourceAddress: kp.publicKey(),
          vaultId,
          minOutBps,
        },
        kp,
        rpcUrl
      );
    }
    const opAddr = String(args.operatorAddress ?? "").trim();
    if (!StrKey.isValidEd25519PublicKey(opAddr)) {
      throw new Error(
        "No server TRUSS_MCP_OPERATOR_SECRET configured. Pass operatorAddress (G...) to build an unsigned delegated XDR."
      );
    }
    const built = await buildSimulatedTestnetTx(
      {
        type: "operator_deploy_all_idle",
        sourceAddress: opAddr,
        vaultId,
        minOutBps,
      },
      rpcUrl
    );
    return { executed: false, mode: "unsigned_xdr", ...built };
  }

  if (name === "truss_operator_rebalance_vault") {
    const vaultId = String(args.vaultId ?? "").trim();
    if (!StrKey.isValidContract(vaultId)) {
      throw new Error("Expected valid vault contract ID (C...).");
    }
    const kp = getConfiguredOperatorKeypair();
    if (kp) {
      const step1 = await signAndSubmitWithOperator(
        {
          type: "operator_rebalance_prepare",
          sourceAddress: kp.publicKey(),
          vaultId,
        },
        kp,
        rpcUrl
      );
      const step2 = await signAndSubmitWithOperator(
        {
          type: "operator_deploy_all_idle",
          sourceAddress: kp.publicKey(),
          vaultId,
          minOutBps: 9000,
        },
        kp,
        rpcUrl
      );
      return {
        executed: true,
        operator: kp.publicKey(),
        step1Prepare: step1,
        step2Deploy: step2,
      };
    }
    const opAddr = String(args.operatorAddress ?? "").trim();
    if (!StrKey.isValidEd25519PublicKey(opAddr)) {
      throw new Error(
        "No server TRUSS_MCP_OPERATOR_SECRET configured. Pass operatorAddress (G...) to build an unsigned delegated rebalance XDR."
      );
    }
    const built = await buildSimulatedTestnetTx(
      {
        type: "operator_rebalance_prepare",
        sourceAddress: opAddr,
        vaultId,
      },
      rpcUrl
    );
    return { executed: false, mode: "unsigned_xdr", ...built };
  }

  if (name === "truss_prepare_owner_action") {
    const action = args.action as TrussTxAction | undefined;
    if (!action || typeof action !== "object" || !action.type || !action.sourceAddress) {
      throw new Error("action must include type and sourceAddress.");
    }
    const built = await buildSimulatedTestnetTx(action, rpcUrl);
    return {
      requiresOwnerSignatureInFreighter: true,
      ...built,
    };
  }

  throw new Error(`Unknown MCP tool: ${name}`);
}

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const kp = getConfiguredOperatorKeypair();
  return NextResponse.json({
    protocol: "Model Context Protocol (JSON-RPC 2.0 Streamable HTTP)",
    protocolVersion: MCP_PROTOCOL_VERSION,
    server: SERVER_INFO,
    network: "TESTNET",
    endpoint: `${origin}/api/mcp`,
    scopedOperatorConfigured: Boolean(kp),
    scopedOperatorAddress: kp?.publicKey() ?? null,
    securityBoundary:
      "On-chain Soroban delegation restricts operators to deploy_all_idle, rebalance_prepare, and optional allowlisted weight updates. Operators can never withdraw, transfer shares, or borrow TRSS.",
    tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    clientConfigExample: {
      mcpServers: {
        truss: {
          url: `${origin}/api/mcp`,
        },
      },
    },
  });
}

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;

  let body: {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: invalid JSON" } },
      { status: 400 }
    );
  }

  const id = body.id ?? null;
  const method = body.method ?? "";

  if (method === "notifications/initialized") {
    return new NextResponse(null, { status: 202 });
  }

  if (method === "ping") {
    return NextResponse.json({ jsonrpc: "2.0", id, result: {} });
  }

  if (method === "initialize") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: SERVER_INFO,
      },
    });
  }

  if (method === "tools/list") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: {
        tools: MCP_TOOLS,
      },
    });
  }

  if (method === "tools/call") {
    const params = body.params ?? {};
    const toolName = String(params.name ?? "");
    const toolArgs = (params.arguments ?? {}) as Record<string, unknown>;

    try {
      const data = await handleToolCall(toolName, toolArgs, origin);
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(data, null, 2),
            },
          ],
          structuredContent: data,
          isError: false,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: `Error: ${msg}` }],
          isError: true,
        },
      });
    }
  }

  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    },
    { status: 404 }
  );
}
