# Contributing to TRUSS

Thank you for your interest in contributing to **TRUSS**, an open-source personal multi-venue yield strategy router and overcollateralized liquidity protocol (`TRSS`) built on Stellar Soroban.

## Development Workflow

1. Fork the repository and create a topic branch from `main`.
2. Install dependencies with `pnpm install`.
3. Build shared workspace packages:
   ```bash
   pnpm --filter @truss/schemas --filter @truss/stellar build
   ```
4. Start the web app locally:
   ```bash
   pnpm dev:web
   ```

## Repository Standards

- **Stellar Testnet Only:** Fail-closed network guards enforce `TESTNET` (`Test SDF Network ; September 2015`). Never introduce Mainnet passphrases, RPC URLs, or private keys into commits.
- **Punctuation Hygiene:** Em dash characters (`\u2014`) are disallowed across all source files and documentation. Run `pnpm lint:punctuation` to verify.
- **Full Check Suite:** Before opening a pull request, ensure all checks pass:
  ```bash
  pnpm check:all
  ```
- **Contract Changes:** Any Soroban Rust changes under `contracts/` must include unit tests (`cargo test`) and pass optimized WASM builds (`pnpm build:contracts`).

## Security & Responsible Disclosure

Please do not disclose smart contract vulnerabilities publicly in open issues before a patch can be prepared. Open a private security advisory or contact the maintainers via GitHub.
