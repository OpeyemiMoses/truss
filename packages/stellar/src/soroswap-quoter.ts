import { Contract, Keypair, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_RPC_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_PROTOCOLS,
  VERIFIED_TESTNET_TOKENS,
} from "./constants.js";
import { assertTestnetRpc } from "./guard.js";

export interface LiveSwapQuote {
  tokenIn: string;
  tokenOut: string;
  amountIn: string;
  expectedAmountOut: string;
  minAmountOut: string;
  slippageBps: number;
  path: string[];
  routeLabels: string[];
  priceImpactBps: number;
  feeBps: number;
  routerContractId: string;
  quotedAt: string;
}

interface PoolEdge {
  pairId: string;
  token0: string;
  token1: string;
  reserve0: bigint;
  reserve1: bigint;
}

function makeDummyAccount() {
  const pub = Keypair.random().publicKey();
  return {
    accountId: () => pub,
    sequenceNumber: () => "0",
    incrementSequenceNumber: () => {},
  };
}

async function simRead<T>(server: Server, contractId: string, method: string): Promise<T> {
  const tx = new TransactionBuilder(makeDummyAccount(), {
    fee: "100",
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
  })
    .addOperation(new Contract(contractId).call(method))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if ("error" in sim && sim.error) {
    throw new Error(`Soroswap quote sim failed on ${contractId}.${method}: ${sim.error}`);
  }
  if (!("result" in sim) || !sim.result?.retval) {
    throw new Error(`Empty return from ${contractId}.${method}`);
  }
  return scValToNative(sim.result.retval) as T;
}

/**
 * Exact Soroswap / UniswapV2 constant-product output with 0.30% (30 bps) fee using BigInt.
 */
export function computeAmmAmountOut(
  amountIn: bigint,
  reserveIn: bigint,
  reserveOut: bigint
): bigint {
  if (amountIn <= 0n || reserveIn <= 0n || reserveOut <= 0n) return 0n;
  const amountInWithFee = amountIn * 997n;
  const numerator = amountInWithFee * reserveOut;
  const denominator = reserveIn * 1000n + amountInWithFee;
  return numerator / denominator;
}

function computeHopOut(edge: PoolEdge, tokenIn: string, amountIn: bigint): {
  tokenOut: string;
  amountOut: bigint;
  spotRatioNum: bigint;
  spotRatioDen: bigint;
} | null {
  if (edge.token0 === tokenIn) {
    const out = computeAmmAmountOut(amountIn, edge.reserve0, edge.reserve1);
    return {
      tokenOut: edge.token1,
      amountOut: out,
      spotRatioNum: edge.reserve1,
      spotRatioDen: edge.reserve0,
    };
  }
  if (edge.token1 === tokenIn) {
    const out = computeAmmAmountOut(amountIn, edge.reserve1, edge.reserve0);
    return {
      tokenOut: edge.token0,
      amountOut: out,
      spotRatioNum: edge.reserve0,
      spotRatioDen: edge.reserve1,
    };
  }
  return null;
}

/**
 * Queries Stellar Testnet Soroswap pools and computes the optimal 1-hop or 2-hop swap route.
 */
export async function quoteLiveSoroswapSwap(params: {
  tokenIn: string;
  tokenOut: string;
  amountIn: string;
  slippageBps?: number;
  rpcUrl?: string;
}): Promise<LiveSwapQuote> {
  const rpcUrl = params.rpcUrl ?? DEFAULT_TESTNET_RPC_URL;
  await assertTestnetRpc(rpcUrl);

  const amountIn = BigInt(params.amountIn);
  if (amountIn <= 0n) {
    throw new Error("amountIn must be positive");
  }
  if (params.tokenIn === params.tokenOut) {
    throw new Error("tokenIn and tokenOut must differ");
  }
  const slippageBps = params.slippageBps ?? 100; // default 1.00%
  if (slippageBps < 0 || slippageBps > 5000) {
    throw new Error("slippageBps must be between 0 and 5000");
  }

  const server = new Server(rpcUrl);
  const pairIds = [
    VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.xlmBlendUsdc,
    VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.xlmCircleUsdc,
    VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.circleBlendUsdc,
    VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.xlmBlendWeth,
    VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.xlmBlendWbtc,
    VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.usdcBlendWeth,
    VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.usdcBlendWbtc,
    DEPLOYED_TRUSS_TESTNET_CONTRACTS.soroswapTrssUsdcPair,
    DEPLOYED_TRUSS_TESTNET_CONTRACTS.soroswapTrssXlmPair,
  ];

  const edges: PoolEdge[] = await Promise.all(
    pairIds.map(async (pairId): Promise<PoolEdge> => {
      const [t0, t1, res] = await Promise.all([
        simRead<string>(server, pairId, "token_0"),
        simRead<string>(server, pairId, "token_1"),
        simRead<[bigint, bigint]>(server, pairId, "get_reserves"),
      ]);
      return {
        pairId,
        token0: String(t0),
        token1: String(t1),
        reserve0: BigInt(res[0]),
        reserve1: BigInt(res[1]),
      };
    })
  );

  interface Candidate {
    path: string[];
    amountOut: bigint;
    feeBps: number;
    priceImpactBps: number;
  }

  const candidates: Candidate[] = [];

  // 1-hop direct routes
  for (const edge of edges) {
    const hop = computeHopOut(edge, params.tokenIn, amountIn);
    if (hop && hop.tokenOut === params.tokenOut && hop.amountOut > 0n) {
      const idealOut = (amountIn * hop.spotRatioNum) / hop.spotRatioDen;
      const impact =
        idealOut > 0n && idealOut > hop.amountOut
          ? Number(((idealOut - hop.amountOut) * 10_000n) / idealOut)
          : 0;
      candidates.push({
        path: [params.tokenIn, params.tokenOut],
        amountOut: hop.amountOut,
        feeBps: 30,
        priceImpactBps: impact,
      });
    }
  }

  // 2-hop routes via intermediate token (e.g. XLM or BLEND_USDC)
  for (const e1 of edges) {
    const hop1 = computeHopOut(e1, params.tokenIn, amountIn);
    if (!hop1 || hop1.amountOut <= 0n || hop1.tokenOut === params.tokenOut) continue;
    for (const e2 of edges) {
      if (e2.pairId === e1.pairId) continue;
      const hop2 = computeHopOut(e2, hop1.tokenOut, hop1.amountOut);
      if (hop2 && hop2.tokenOut === params.tokenOut && hop2.amountOut > 0n) {
        const idealOut =
          (amountIn * hop1.spotRatioNum * hop2.spotRatioNum) /
          (hop1.spotRatioDen * hop2.spotRatioDen);
        const impact =
          idealOut > 0n && idealOut > hop2.amountOut
            ? Number(((idealOut - hop2.amountOut) * 10_000n) / idealOut)
            : 0;
        candidates.push({
          path: [params.tokenIn, hop1.tokenOut, params.tokenOut],
          amountOut: hop2.amountOut,
          feeBps: 60,
          priceImpactBps: impact,
        });
      }
    }
  }

  if (candidates.length === 0) {
    throw new Error(
      `No live Soroswap Testnet route found between ${params.tokenIn} and ${params.tokenOut}`
    );
  }

  // Choose strictly highest real on-chain output amount
  candidates.sort((a, b) => (b.amountOut > a.amountOut ? 1 : b.amountOut < a.amountOut ? -1 : 0));
  const best = candidates[0];
  const minAmountOut = (best.amountOut * BigInt(10_000 - slippageBps)) / 10_000n;

  const labelMap = new Map<string, string>(
    Object.values(VERIFIED_TESTNET_TOKENS).map((t) => [t.contractId, t.displayLabel])
  );
  labelMap.set(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssToken, "TRSS (Testnet)");

  return {
    tokenIn: params.tokenIn,
    tokenOut: params.tokenOut,
    amountIn: amountIn.toString(),
    expectedAmountOut: best.amountOut.toString(),
    minAmountOut: minAmountOut.toString(),
    slippageBps,
    path: best.path,
    routeLabels: best.path.map((addr) => labelMap.get(addr) ?? addr),
    priceImpactBps: best.priceImpactBps,
    feeBps: best.feeBps,
    routerContractId: VERIFIED_TESTNET_PROTOCOLS.soroswap.router,
    quotedAt: new Date().toISOString(),
  };
}
