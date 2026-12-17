import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_EXPLORER_BASE_URL,
  FORBIDDEN_MAINNET_PASSPHRASE,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
} from "./constants.js";

export class NetworkGuardError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "NetworkGuardError";
    this.code = code;
  }
}

export interface NetworkConfigInput {
  network?: string | null;
  passphrase?: string | null;
  rpcUrl?: string | null;
  explorerBaseUrl?: string | null;
}

const FORBIDDEN_HOST_PATTERNS = [
  /mainnet/i,
  /pubnet/i,
  /^https?:\/\/horizon\.stellar\.org/i,
  /^https?:\/\/soroban\.stellar\.org/i,
  /^https?:\/\/stellar\.expert\/explorer\/public/i,
];

export function assertTestnetConfig(config: NetworkConfigInput): {
  network: typeof STELLAR_TESTNET_NETWORK;
  passphrase: typeof STELLAR_TESTNET_PASSPHRASE;
  rpcUrl: string;
  explorerBaseUrl: string;
} {
  const network = (config.network ?? "").trim().toUpperCase();
  if (network !== STELLAR_TESTNET_NETWORK) {
    throw new NetworkGuardError(
      "NON_TESTNET_NETWORK",
      `TRUSS is locked to Stellar TESTNET only. Refusing network "${config.network ?? ""}".`
    );
  }

  const passphrase = (config.passphrase ?? "").trim();
  if (passphrase === FORBIDDEN_MAINNET_PASSPHRASE) {
    throw new NetworkGuardError(
      "MAINNET_PASSPHRASE_REJECTED",
      "Stellar Mainnet passphrase detected and blocked by fail-closed Testnet guard."
    );
  }
  if (passphrase !== STELLAR_TESTNET_PASSPHRASE) {
    throw new NetworkGuardError(
      "INVALID_TESTNET_PASSPHRASE",
      `Expected Stellar Testnet passphrase "${STELLAR_TESTNET_PASSPHRASE}", got "${passphrase}".`
    );
  }

  const rpcUrl = (config.rpcUrl ?? "").trim();
  if (!rpcUrl) {
    throw new NetworkGuardError("MISSING_RPC_URL", "Stellar Testnet RPC URL is required.");
  }
  let parsedRpc: URL;
  try {
    parsedRpc = new URL(rpcUrl);
  } catch {
    throw new NetworkGuardError("INVALID_RPC_URL", `Invalid RPC URL: "${rpcUrl}".`);
  }
  for (const pattern of FORBIDDEN_HOST_PATTERNS) {
    if (pattern.test(rpcUrl) || pattern.test(parsedRpc.hostname)) {
      throw new NetworkGuardError(
        "MAINNET_RPC_REJECTED",
        `Refusing non-Testnet RPC endpoint "${rpcUrl}".`
      );
    }
  }
  if (!/testnet|localhost|127\.0\.0\.1/i.test(parsedRpc.hostname)) {
    throw new NetworkGuardError(
      "UNVERIFIED_NON_TESTNET_RPC",
      `RPC host "${parsedRpc.hostname}" must explicitly target Stellar Testnet.`
    );
  }

  const explorerBaseUrl = (config.explorerBaseUrl ?? DEFAULT_TESTNET_EXPLORER_BASE_URL)
    .trim()
    .replace(/\/+$/, "");
  for (const pattern of FORBIDDEN_HOST_PATTERNS) {
    if (pattern.test(explorerBaseUrl)) {
      throw new NetworkGuardError(
        "MAINNET_EXPLORER_REJECTED",
        `Refusing non-Testnet explorer base URL "${explorerBaseUrl}".`
      );
    }
  }
  if (!/testnet/i.test(explorerBaseUrl)) {
    throw new NetworkGuardError(
      "INVALID_EXPLORER_URL",
      `Explorer URL "${explorerBaseUrl}" must point to Stellar Testnet.`
    );
  }

  return {
    network: STELLAR_TESTNET_NETWORK,
    passphrase: STELLAR_TESTNET_PASSPHRASE,
    rpcUrl,
    explorerBaseUrl,
  };
}

export function assertTestnetWalletNetwork(input: {
  network?: string | null;
  networkPassphrase?: string | null;
}): void {
  const passphrase = (input.networkPassphrase ?? "").trim();
  const network = (input.network ?? "").trim().toUpperCase();

  if (passphrase === FORBIDDEN_MAINNET_PASSPHRASE || network === "PUBLIC" || network === "MAINNET") {
    throw new NetworkGuardError(
      "WALLET_ON_MAINNET",
      "Connected wallet is on Stellar Mainnet. Switch your wallet to Stellar Testnet to use TRUSS."
    );
  }
  if (passphrase && passphrase !== STELLAR_TESTNET_PASSPHRASE) {
    throw new NetworkGuardError(
      "WALLET_WRONG_PASSPHRASE",
      `Wallet passphrase "${passphrase}" does not match Stellar Testnet.`
    );
  }
  if (network && network !== STELLAR_TESTNET_NETWORK) {
    throw new NetworkGuardError(
      "WALLET_WRONG_NETWORK",
      `Wallet network "${network}" is not TESTNET.`
    );
  }
  if (!passphrase && !network) {
    throw new NetworkGuardError(
      "WALLET_NETWORK_UNKNOWN",
      "Unable to verify wallet network. Failing closed until Stellar Testnet is confirmed."
    );
  }
}

export async function assertTestnetRpc(rpcUrl: string): Promise<{
  passphrase: string;
  protocolVersion: number;
  friendbotUrl?: string;
}> {
  assertTestnetConfig({
    network: STELLAR_TESTNET_NETWORK,
    passphrase: STELLAR_TESTNET_PASSPHRASE,
    rpcUrl,
  });

  const server = new Server(rpcUrl);
  const net = await server.getNetwork();
  if (net.passphrase !== STELLAR_TESTNET_PASSPHRASE) {
    throw new NetworkGuardError(
      "RPC_NETWORK_MISMATCH",
      `RPC at "${rpcUrl}" reported passphrase "${net.passphrase}", not Stellar Testnet.`
    );
  }

  return {
    passphrase: net.passphrase,
    protocolVersion: Number(net.protocolVersion),
    friendbotUrl: net.friendbotUrl,
  };
}

export function buildTestnetExplorerTxUrl(
  txHash: string,
  explorerBaseUrl: string = DEFAULT_TESTNET_EXPLORER_BASE_URL
): string {
  assertTestnetConfig({
    network: STELLAR_TESTNET_NETWORK,
    passphrase: STELLAR_TESTNET_PASSPHRASE,
    rpcUrl: "https://soroban-testnet.stellar.org",
    explorerBaseUrl,
  });
  return `${explorerBaseUrl.replace(/\/+$/, "")}/tx/${encodeURIComponent(txHash)}`;
}

export function buildTestnetExplorerContractUrl(
  contractId: string,
  explorerBaseUrl: string = DEFAULT_TESTNET_EXPLORER_BASE_URL
): string {
  assertTestnetConfig({
    network: STELLAR_TESTNET_NETWORK,
    passphrase: STELLAR_TESTNET_PASSPHRASE,
    rpcUrl: "https://soroban-testnet.stellar.org",
    explorerBaseUrl,
  });
  return `${explorerBaseUrl.replace(/\/+$/, "")}/contract/${encodeURIComponent(contractId)}`;
}
