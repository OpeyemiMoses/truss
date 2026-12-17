import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_TESTNET_EXPLORER_BASE_URL,
  DEFAULT_TESTNET_RPC_URL,
  FORBIDDEN_MAINNET_PASSPHRASE,
  NetworkGuardError,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  assertTestnetConfig,
  assertTestnetWalletNetwork,
  buildTestnetExplorerContractUrl,
  buildTestnetExplorerTxUrl,
} from "../src/index.js";

test("accepts valid Stellar Testnet configuration", () => {
  const cfg = assertTestnetConfig({
    network: STELLAR_TESTNET_NETWORK,
    passphrase: STELLAR_TESTNET_PASSPHRASE,
    rpcUrl: DEFAULT_TESTNET_RPC_URL,
    explorerBaseUrl: DEFAULT_TESTNET_EXPLORER_BASE_URL,
  });
  assert.equal(cfg.network, "TESTNET");
  assert.equal(cfg.passphrase, STELLAR_TESTNET_PASSPHRASE);
});

test("rejects Stellar Mainnet passphrase", () => {
  assert.throws(
    () =>
      assertTestnetConfig({
        network: "TESTNET",
        passphrase: FORBIDDEN_MAINNET_PASSPHRASE,
        rpcUrl: DEFAULT_TESTNET_RPC_URL,
      }),
    (err: unknown) => err instanceof NetworkGuardError && err.code === "MAINNET_PASSPHRASE_REJECTED"
  );
});

test("rejects PUBLIC or MAINNET network identifier", () => {
  assert.throws(
    () =>
      assertTestnetConfig({
        network: "MAINNET",
        passphrase: STELLAR_TESTNET_PASSPHRASE,
        rpcUrl: DEFAULT_TESTNET_RPC_URL,
      }),
    (err: unknown) => err instanceof NetworkGuardError && err.code === "NON_TESTNET_NETWORK"
  );
});

test("rejects Mainnet RPC endpoints", () => {
  assert.throws(
    () =>
      assertTestnetConfig({
        network: "TESTNET",
        passphrase: STELLAR_TESTNET_PASSPHRASE,
        rpcUrl: "https://mainnet.sorobanrpc.com",
      }),
    (err: unknown) => err instanceof NetworkGuardError && err.code === "MAINNET_RPC_REJECTED"
  );
});

test("rejects Mainnet explorer URLs", () => {
  assert.throws(
    () =>
      buildTestnetExplorerTxUrl("abc123", "https://stellar.expert/explorer/public"),
    (err: unknown) => err instanceof NetworkGuardError && err.code === "MAINNET_EXPLORER_REJECTED"
  );
});

test("rejects wallet connected to Mainnet/PUBLIC", () => {
  assert.throws(
    () =>
      assertTestnetWalletNetwork({
        network: "PUBLIC",
        networkPassphrase: FORBIDDEN_MAINNET_PASSPHRASE,
      }),
    (err: unknown) => err instanceof NetworkGuardError && err.code === "WALLET_ON_MAINNET"
  );
});

test("accepts wallet connected to Testnet", () => {
  assert.doesNotThrow(() =>
    assertTestnetWalletNetwork({
      network: "TESTNET",
      networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
    })
  );
});

test("builds Testnet explorer links", () => {
  assert.equal(
    buildTestnetExplorerContractUrl("CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF"),
    "https://stellar.expert/explorer/testnet/contract/CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF"
  );
});
