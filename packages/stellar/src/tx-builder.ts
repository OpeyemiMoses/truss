import {
  Address,
  Asset,
  Contract,
  Operation,
  Transaction,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Server, assembleTransaction } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_EXPLORER_BASE_URL,
  DEFAULT_TESTNET_RPC_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_PROTOCOLS,
  VERIFIED_TESTNET_TOKENS,
} from "./constants.js";
import { assertTestnetRpc, buildTestnetExplorerTxUrl } from "./guard.js";

export interface BuiltTestnetTransaction {
  action: string;
  network: "TESTNET";
  networkPassphrase: string;
  unsignedXdr: string;
  estimatedFeeStroops: string;
  simulatedReturnValue: unknown;
  builtAt: string;
}

export interface SubmittedTestnetTransaction {
  txHash: string;
  status: "SUCCESS" | "FAILED";
  ledger: number | null;
  returnValue: unknown;
  explorerUrl: string;
}

export type TrussTxAction =
  | {
      type: "create_strategy_vault";
      sourceAddress: string;
      name: string;
      symbol: string;
      baseAsset: string;
      riskClass?: number;
      allocations: Array<{
        adapter: string;
        venue: string;
        asset: string;
        targetBps: number;
      }>;
    }
  | {
      type: "vault_deposit";
      sourceAddress: string;
      vaultId: string;
      asset: string;
      amount: string;
      minSharesOut?: string;
    }
  | {
      type: "vault_deposit_and_convert";
      sourceAddress: string;
      vaultId: string;
      asset: string;
      amount: string;
      minSharesOut?: string;
      swapMinOuts?: string[];
      deadlineSecondsFromNow?: number;
    }
  | {
      type: "vault_deploy_all_idle";
      sourceAddress: string;
      vaultId: string;
      minOutBps?: number;
    }
  | {
      type: "vault_deposit_and_deploy_all";
      sourceAddress: string;
      vaultId: string;
      asset: string;
      amount: string;
      minSharesOut?: string;
      minOutBps?: number;
    }
  | {
      type: "vault_prepare_exit";
      sourceAddress: string;
      vaultId: string;
      outAsset: string;
      shares: string;
      minOut?: string;
      deadlineSecondsFromNow?: number;
    }
  | {
      type: "vault_rebalance_prepare";
      sourceAddress: string;
      vaultId: string;
      deadlineSecondsFromNow?: number;
    }
  | {
      type: "vault_allocate_idle";
      sourceAddress: string;
      vaultId: string;
      asset: string;
      minOutBps?: number;
    }
  | {
      type: "vault_swap_idle";
      sourceAddress: string;
      vaultId: string;
      path: string[];
      amountIn: string;
      amountOutMin: string;
      deadlineSecondsFromNow?: number;
    }
  | {
      type: "vault_redeem";
      sourceAddress: string;
      vaultId: string;
      shares: string;
      outAsset: string;
      minAmountOut?: string;
    }
  | {
      type: "vault_set_allocations";
      sourceAddress: string;
      vaultId: string;
      allocations: Array<{
        adapter: string;
        venue: string;
        asset: string;
        targetBps: number;
      }>;
    }
  | {
      type: "vault_set_operator";
      sourceAddress: string;
      vaultId: string;
      operator: string;
      allowAllocationEdits: boolean;
      expiresAtLedger?: number;
      expiresInDays?: number;
    }
  | {
      type: "vault_revoke_operator";
      sourceAddress: string;
      vaultId: string;
    }
  | {
      type: "operator_deploy_all_idle";
      sourceAddress: string;
      vaultId: string;
      minOutBps?: number;
    }
  | {
      type: "operator_rebalance_prepare";
      sourceAddress: string;
      vaultId: string;
      deadlineSecondsFromNow?: number;
    }
  | {
      type: "operator_set_allocations";
      sourceAddress: string;
      vaultId: string;
      allocations: Array<{
        adapter: string;
        venue: string;
        asset: string;
        targetBps: number;
      }>;
    }
  | {
      type: "vault_withdraw_from_venue";
      sourceAddress: string;
      vaultId: string;
      allocIndex: number;
      amount: string;
      minOut?: string;
    }
  | {
      type: "soroswap_direct_swap";
      sourceAddress: string;
      path: string[];
      amountIn: string;
      amountOutMin: string;
      deadlineSecondsFromNow?: number;
    }
  | {
      type: "add_usdc_trustline";
      sourceAddress: string;
    }
  | {
      type: "cdp_lock_and_borrow";
      sourceAddress: string;
      vaultId: string;
      shares: string;
      trssAmount: string;
    }
  | {
      type: "cdp_repay_and_release";
      sourceAddress: string;
      vaultId: string;
      trssAmount: string;
      releaseShares: string;
    }
  | {
      type: "cdp_borrow_and_swap";
      sourceAddress: string;
      vaultId: string;
      shares: string;
      trssAmount: string;
      path: string[];
      minAmountOut?: string;
      deadlineSecondsFromNow?: number;
    }
  | {
      type: "cdp_swap_and_repay";
      sourceAddress: string;
      vaultId: string;
      path: string[];
      amountIn: string;
      minTrssOut?: string;
      repayTrssAmount: string;
      releaseShares: string;
      deadlineSecondsFromNow?: number;
    }
  | {
      type: "cdp_redeem_from_reserve";
      sourceAddress: string;
      trssAmount: string;
      outAsset: string;
      minAmountOut?: string;
    }
  | {
      type: "cdp_liquidate";
      sourceAddress: string;
      borrower: string;
      vaultId: string;
      repayAmount: string;
      redeemOutAsset?: string | null;
    }
  | {
      type: "admin_set_paused";
      sourceAddress: string;
      globalPaused: boolean;
      borrowPaused: boolean;
    };

function serializeBigInts(val: unknown): unknown {
  if (typeof val === "bigint") return val.toString();
  if (Array.isArray(val)) return val.map(serializeBigInts);
  if (val && typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeBigInts(v);
    }
    return out;
  }
  return val;
}

function buildOperationForAction(action: TrussTxAction, latestLedger = 0): xdr.Operation {
  switch (action.type) {
    case "create_strategy_vault": {
      const saltBytes = new Uint8Array(32);
      globalThis.crypto.getRandomValues(saltBytes);
      const salt = Buffer.from(saltBytes);
      const allocVec = xdr.ScVal.scvVec(
        action.allocations.map((a) =>
          xdr.ScVal.scvMap([
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol("adapter"),
              val: new Address(a.adapter).toScVal(),
            }),
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol("asset"),
              val: new Address(a.asset).toScVal(),
            }),
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol("target_bps"),
              val: xdr.ScVal.scvU32(a.targetBps),
            }),
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol("venue"),
              val: new Address(a.venue).toScVal(),
            }),
          ])
        )
      );
      return new Contract(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussFactory).call(
        "create_strategy_vault",
        new Address(action.sourceAddress).toScVal(),
        xdr.ScVal.scvBytes(salt),
        xdr.ScVal.scvString(action.name),
        xdr.ScVal.scvString(action.symbol),
        new Address(action.baseAsset).toScVal(),
        allocVec,
        xdr.ScVal.scvU32(action.riskClass ?? 1)
      );
    }

    case "vault_deposit":
      return new Contract(action.vaultId).call(
        "deposit",
        new Address(action.asset).toScVal(),
        nativeToScVal(BigInt(action.amount), { type: "i128" }),
        nativeToScVal(BigInt(action.minSharesOut ?? "1"), { type: "i128" })
      );

    case "vault_deposit_and_convert": {
      const deadline = BigInt(
        Math.floor(Date.now() / 1000) + (action.deadlineSecondsFromNow ?? 600)
      );
      const minOuts = (action.swapMinOuts ?? ["1"]).map((v) =>
        nativeToScVal(BigInt(v), { type: "i128" })
      );
      return new Contract(action.vaultId).call(
        "deposit_and_convert",
        new Address(action.asset).toScVal(),
        nativeToScVal(BigInt(action.amount), { type: "i128" }),
        nativeToScVal(BigInt(action.minSharesOut ?? "1"), { type: "i128" }),
        new Address(DEPLOYED_TRUSS_TESTNET_CONTRACTS.soroswapAdapter).toScVal(),
        new Address(VERIFIED_TESTNET_PROTOCOLS.soroswap.router).toScVal(),
        xdr.ScVal.scvVec(minOuts),
        nativeToScVal(deadline, { type: "u64" })
      );
    }

    case "vault_deploy_all_idle":
      return new Contract(action.vaultId).call(
        "deploy_all_idle",
        xdr.ScVal.scvU32(action.minOutBps ?? 9500)
      );

    case "vault_deposit_and_deploy_all":
      return new Contract(action.vaultId).call(
        "deposit_and_deploy_all",
        new Address(action.asset).toScVal(),
        nativeToScVal(BigInt(action.amount), { type: "i128" }),
        nativeToScVal(BigInt(action.minSharesOut ?? "1"), { type: "i128" }),
        xdr.ScVal.scvU32(action.minOutBps ?? 9500)
      );

    case "vault_prepare_exit": {
      const deadline = BigInt(
        Math.floor(Date.now() / 1000) + (action.deadlineSecondsFromNow ?? 600)
      );
      return new Contract(action.vaultId).call(
        "prepare_exit",
        new Address(action.outAsset).toScVal(),
        nativeToScVal(BigInt(action.shares), { type: "i128" }),
        new Address(DEPLOYED_TRUSS_TESTNET_CONTRACTS.soroswapAdapter).toScVal(),
        new Address(VERIFIED_TESTNET_PROTOCOLS.soroswap.router).toScVal(),
        nativeToScVal(BigInt(action.minOut ?? "1"), { type: "i128" }),
        nativeToScVal(deadline, { type: "u64" })
      );
    }

    case "vault_rebalance_prepare": {
      const deadline = BigInt(
        Math.floor(Date.now() / 1000) + (action.deadlineSecondsFromNow ?? 600)
      );
      return new Contract(action.vaultId).call(
        "rebalance_prepare",
        new Address(DEPLOYED_TRUSS_TESTNET_CONTRACTS.soroswapAdapter).toScVal(),
        new Address(VERIFIED_TESTNET_PROTOCOLS.soroswap.router).toScVal(),
        nativeToScVal(deadline, { type: "u64" })
      );
    }

    case "vault_allocate_idle":
      return new Contract(action.vaultId).call(
        "allocate_idle",
        new Address(action.asset).toScVal(),
        xdr.ScVal.scvU32(action.minOutBps ?? 9500)
      );

    case "vault_swap_idle": {
      const deadline = BigInt(
        Math.floor(Date.now() / 1000) + (action.deadlineSecondsFromNow ?? 600)
      );
      return new Contract(action.vaultId).call(
        "swap_idle",
        new Address(DEPLOYED_TRUSS_TESTNET_CONTRACTS.soroswapAdapter).toScVal(),
        new Address(VERIFIED_TESTNET_PROTOCOLS.soroswap.router).toScVal(),
        xdr.ScVal.scvVec(action.path.map((p) => new Address(p).toScVal())),
        nativeToScVal(BigInt(action.amountIn), { type: "i128" }),
        nativeToScVal(BigInt(action.amountOutMin), { type: "i128" }),
        nativeToScVal(deadline, { type: "u64" })
      );
    }

    case "vault_redeem":
      return new Contract(action.vaultId).call(
        "redeem",
        new Address(action.sourceAddress).toScVal(),
        nativeToScVal(BigInt(action.shares), { type: "i128" }),
        new Address(action.outAsset).toScVal(),
        nativeToScVal(BigInt(action.minAmountOut ?? "1"), { type: "i128" })
      );

    case "vault_set_allocations": {
      const allocVec = xdr.ScVal.scvVec(
        action.allocations.map((a) =>
          xdr.ScVal.scvMap([
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol("adapter"),
              val: new Address(a.adapter).toScVal(),
            }),
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol("asset"),
              val: new Address(a.asset).toScVal(),
            }),
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol("target_bps"),
              val: xdr.ScVal.scvU32(a.targetBps),
            }),
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol("venue"),
              val: new Address(a.venue).toScVal(),
            }),
          ])
        )
      );
      return new Contract(action.vaultId).call("set_allocations", allocVec);
    }

    case "vault_set_operator": {
      const days = Math.max(1, Math.min(30, action.expiresInDays ?? 7));
      const expiresAt = action.expiresAtLedger ?? latestLedger + days * 17_280;
      return new Contract(action.vaultId).call(
        "set_operator",
        new Address(action.operator).toScVal(),
        xdr.ScVal.scvBool(action.allowAllocationEdits),
        xdr.ScVal.scvU32(expiresAt)
      );
    }

    case "vault_revoke_operator":
      return new Contract(action.vaultId).call("revoke_operator");

    case "operator_deploy_all_idle":
      return new Contract(action.vaultId).call(
        "operator_deploy_all_idle",
        xdr.ScVal.scvU32(action.minOutBps ?? 9500)
      );

    case "operator_rebalance_prepare": {
      const deadline = BigInt(
        Math.floor(Date.now() / 1000) + (action.deadlineSecondsFromNow ?? 600)
      );
      return new Contract(action.vaultId).call(
        "operator_rebalance_prepare",
        new Address(DEPLOYED_TRUSS_TESTNET_CONTRACTS.soroswapAdapter).toScVal(),
        new Address(VERIFIED_TESTNET_PROTOCOLS.soroswap.router).toScVal(),
        nativeToScVal(deadline, { type: "u64" })
      );
    }

    case "operator_set_allocations": {
      const allocVec = xdr.ScVal.scvVec(
        action.allocations.map((a) =>
          xdr.ScVal.scvMap([
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol("adapter"),
              val: new Address(a.adapter).toScVal(),
            }),
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol("asset"),
              val: new Address(a.asset).toScVal(),
            }),
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol("target_bps"),
              val: xdr.ScVal.scvU32(a.targetBps),
            }),
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol("venue"),
              val: new Address(a.venue).toScVal(),
            }),
          ])
        )
      );
      return new Contract(action.vaultId).call("operator_set_allocations", allocVec);
    }

    case "vault_withdraw_from_venue":
      return new Contract(action.vaultId).call(
        "withdraw_from_venue",
        new Address(action.sourceAddress).toScVal(),
        xdr.ScVal.scvU32(action.allocIndex),
        nativeToScVal(BigInt(action.amount), { type: "i128" }),
        nativeToScVal(BigInt(action.minOut ?? "1"), { type: "i128" })
      );

    case "soroswap_direct_swap": {
      const deadline = BigInt(
        Math.floor(Date.now() / 1000) + (action.deadlineSecondsFromNow ?? 600)
      );
      return new Contract(VERIFIED_TESTNET_PROTOCOLS.soroswap.router).call(
        "swap_exact_tokens_for_tokens",
        nativeToScVal(BigInt(action.amountIn), { type: "i128" }),
        nativeToScVal(BigInt(action.amountOutMin), { type: "i128" }),
        xdr.ScVal.scvVec(action.path.map((p) => new Address(p).toScVal())),
        new Address(action.sourceAddress).toScVal(),
        nativeToScVal(deadline, { type: "u64" })
      );
    }

    case "cdp_lock_and_borrow":
      return new Contract(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp).call(
        "lock_and_borrow",
        new Address(action.sourceAddress).toScVal(),
        new Address(action.vaultId).toScVal(),
        nativeToScVal(BigInt(action.shares), { type: "i128" }),
        nativeToScVal(BigInt(action.trssAmount), { type: "i128" })
      );

    case "cdp_repay_and_release":
      return new Contract(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp).call(
        "repay_and_release",
        new Address(action.sourceAddress).toScVal(),
        new Address(action.vaultId).toScVal(),
        nativeToScVal(BigInt(action.trssAmount), { type: "i128" }),
        nativeToScVal(BigInt(action.releaseShares), { type: "i128" })
      );

    case "cdp_borrow_and_swap": {
      const deadline = BigInt(
        Math.floor(Date.now() / 1000) + (action.deadlineSecondsFromNow ?? 600)
      );
      return new Contract(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCdpRouter).call(
        "borrow_and_swap",
        new Address(action.sourceAddress).toScVal(),
        new Address(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp).toScVal(),
        new Address(action.vaultId).toScVal(),
        nativeToScVal(BigInt(action.shares), { type: "i128" }),
        nativeToScVal(BigInt(action.trssAmount), { type: "i128" }),
        new Address(VERIFIED_TESTNET_PROTOCOLS.soroswap.router).toScVal(),
        xdr.ScVal.scvVec(action.path.map((p) => new Address(p).toScVal())),
        nativeToScVal(BigInt(action.minAmountOut ?? "1"), { type: "i128" }),
        nativeToScVal(deadline, { type: "u64" })
      );
    }

    case "cdp_swap_and_repay": {
      const deadline = BigInt(
        Math.floor(Date.now() / 1000) + (action.deadlineSecondsFromNow ?? 600)
      );
      return new Contract(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCdpRouter).call(
        "swap_and_repay",
        new Address(action.sourceAddress).toScVal(),
        new Address(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp).toScVal(),
        new Address(action.vaultId).toScVal(),
        new Address(VERIFIED_TESTNET_PROTOCOLS.soroswap.router).toScVal(),
        xdr.ScVal.scvVec(action.path.map((p) => new Address(p).toScVal())),
        nativeToScVal(BigInt(action.amountIn), { type: "i128" }),
        nativeToScVal(BigInt(action.minTrssOut ?? "1"), { type: "i128" }),
        nativeToScVal(BigInt(action.repayTrssAmount), { type: "i128" }),
        nativeToScVal(BigInt(action.releaseShares), { type: "i128" }),
        nativeToScVal(deadline, { type: "u64" })
      );
    }

    case "cdp_redeem_from_reserve":
      return new Contract(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp).call(
        "redeem_from_reserve",
        new Address(action.sourceAddress).toScVal(),
        nativeToScVal(BigInt(action.trssAmount), { type: "i128" }),
        new Address(action.outAsset).toScVal(),
        nativeToScVal(BigInt(action.minAmountOut ?? "1"), { type: "i128" })
      );

    case "cdp_liquidate": {
      const outAssetArg = action.redeemOutAsset
        ? new Address(action.redeemOutAsset).toScVal()
        : xdr.ScVal.scvVoid();
      return new Contract(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp).call(
        "liquidate",
        new Address(action.sourceAddress).toScVal(),
        new Address(action.borrower).toScVal(),
        new Address(action.vaultId).toScVal(),
        nativeToScVal(BigInt(action.repayAmount), { type: "i128" }),
        outAssetArg
      );
    }

    case "add_usdc_trustline": {
      const issuer = VERIFIED_TESTNET_TOKENS.BLEND_USDC.issuer;
      if (!issuer) throw new Error("Missing BLEND_USDC issuer");
      return Operation.changeTrust({
        asset: new Asset("USDC", issuer),
      });
    }

    case "admin_set_paused":
      return new Contract(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCore).call(
        "set_paused",
        new Address(action.sourceAddress).toScVal(),
        xdr.ScVal.scvBool(action.globalPaused),
        xdr.ScVal.scvBool(action.borrowPaused)
      );
  }
}

/**
 * Builds and live-simulates an unsigned Stellar Testnet transaction ready for Freighter signing.
 * Fails closed if the RPC is not Stellar Testnet or if Soroban simulation fails.
 */
export async function buildSimulatedTestnetTx(
  action: TrussTxAction,
  rpcUrl: string = DEFAULT_TESTNET_RPC_URL
): Promise<BuiltTestnetTransaction> {
  await assertTestnetRpc(rpcUrl);
  const server = new Server(rpcUrl);
  const account = await server.getAccount(action.sourceAddress);
  const latestLedger =
    action.type === "vault_set_operator" && !action.expiresAtLedger
      ? (await server.getLatestLedger()).sequence
      : 0;
  const op = buildOperationForAction(action, latestLedger);

  const tx = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
  })
    .addOperation(op)
    .setTimeout(180)
    .build();

  // Classic operations (like ChangeTrust) do not use Soroban simulation.
  if (action.type === "add_usdc_trustline") {
    return {
      action: action.type,
      network: "TESTNET",
      networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
      unsignedXdr: tx.toXDR(),
      estimatedFeeStroops: tx.fee,
      simulatedReturnValue: { trustline: "USDC" },
      builtAt: new Date().toISOString(),
    };
  }

  const sim = await server.simulateTransaction(tx);
  if ("error" in sim && sim.error) {
    throw new Error(`Soroban simulation failed for ${action.type}: ${sim.error}`);
  }

  const assembled = assembleTransaction(tx, sim).build();
  const retVal =
    "result" in sim && sim.result?.retval
      ? serializeBigInts(scValToNative(sim.result.retval))
      : null;

  return {
    action: action.type,
    network: "TESTNET",
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
    unsignedXdr: assembled.toXDR(),
    estimatedFeeStroops: assembled.fee,
    simulatedReturnValue: retVal,
    builtAt: new Date().toISOString(),
  };
}

/**
 * Submits a user-signed Stellar Testnet XDR transaction and waits for final ledger confirmation.
 */
export async function submitSignedTestnetTx(
  signedXdr: string,
  rpcUrl: string = DEFAULT_TESTNET_RPC_URL,
  explorerBaseUrl: string = DEFAULT_TESTNET_EXPLORER_BASE_URL
): Promise<SubmittedTestnetTransaction> {
  await assertTestnetRpc(rpcUrl);
  const server = new Server(rpcUrl);

  // Re-parse strictly under Stellar Testnet passphrase (rejects Mainnet-signed envelopes).
  const parsedTx = new Transaction(signedXdr, STELLAR_TESTNET_PASSPHRASE);
  const sent = await server.sendTransaction(parsedTx);
  if (sent.status === "ERROR") {
    throw new Error(`Stellar Testnet RPC rejected transaction: ${JSON.stringify(sent.errorResult)}`);
  }

  const txHash = sent.hash;
  for (let i = 0; i < 40; i++) {
    const status = await server.getTransaction(txHash);
    if (status.status === "SUCCESS") {
      const ret = status.returnValue ? serializeBigInts(scValToNative(status.returnValue)) : null;
      return {
        txHash,
        status: "SUCCESS",
        ledger: status.ledger ?? null,
        returnValue: ret,
        explorerUrl: buildTestnetExplorerTxUrl(txHash, explorerBaseUrl),
      };
    }
    if (status.status === "FAILED") {
      return {
        txHash,
        status: "FAILED",
        ledger: status.ledger ?? null,
        returnValue: null,
        explorerUrl: buildTestnetExplorerTxUrl(txHash, explorerBaseUrl),
      };
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`Timed out waiting for Stellar Testnet confirmation on tx ${txHash}`);
}
