const VAULT_ERROR_MESSAGES: Record<number, string> = {
  3: "Allocation percentages must total 100% across supported venues.",
  4: "This vault is backing active TRSS debt and cannot be modified until repaid.",
  5: "Some of your shares are locked as collateral. Unlock them first to withdraw.",
  6: "Only the vault owner can perform this action.",
  7: "Please enter a valid positive amount.",
  8: "Protocol actions are temporarily paused for safety.",
  9: "This asset is not supported by this vault.",
  10: "Selected yield venue is currently unavailable.",
  11: "Live market pricing is temporarily unavailable. Try again in a moment.",
  12: "Market prices are refreshing. Please wait a moment and try again.",
  13: "Price moved beyond your protection limit. Try again.",
  14: "Insufficient balance or vault shares for this action. Deposit first to continue.",
  17: "Not enough instant liquidity is available right now. Try a smaller amount.",
};

const CDP_ERROR_MESSAGES: Record<number, string> = {
  3: "Only verified TRUSS vaults can be used as collateral.",
  4: "Market prices are refreshing. Please wait a moment and try again.",
  5: "Requested TRSS exceeds your collateral borrow limit. Lock more shares or borrow less.",
  7: "Please enter a valid amount.",
  8: "Borrowing is temporarily paused for safety.",
  9: "This vault is not eligible to back TRSS borrowing.",
  11: "Protocol borrow limit has been reached for this tier.",
  12: "You cannot unlock more shares than are currently locked.",
  13: "Unlocking that many shares would push your position below the safety threshold.",
  14: "This vault has no active TRSS debt to repay.",
  15: "Live market pricing is temporarily unavailable.",
  16: "Selected reserve asset is not supported.",
  17: "Not enough liquidity in the stability reserve for that amount.",
  18: "Output fell below your slippage protection threshold.",
};

/**
 * Converts low-level Soroban/wallet errors into clear, human-readable messages.
 */
export function formatFriendlyError(raw: unknown, actionHint?: string): string {
  const msg = raw instanceof Error ? raw.message : String(raw || "");

  if (/User declined|cancelled|canceled|rejected/i.test(msg)) {
    return "Signature was cancelled in Freighter.";
  }
  if (/Account not found|404/i.test(msg)) {
    return "Your Testnet wallet needs XLM before transacting. Click Fund Testnet XLM first.";
  }
  if (/ENOTFOUND|ETIMEDOUT|EAI_AGAIN|fetch failed|network/i.test(msg)) {
    return "Stellar Testnet connection hiccuped. Please click Sync or try again.";
  }

  const codeMatch = msg.match(/Error\(Contract,\s*#(\d+)\)/);
  if (codeMatch) {
    const code = Number(codeMatch[1]);
    if (
      actionHint === "soroswap_direct_swap" ||
      /soroswap_direct_swap/i.test(msg)
    ) {
      if (code === 10) {
        return "Insufficient token balance in your wallet for this swap.";
      }
      if (code === 13) {
        return "Enable a USDC trustline in your wallet or verify your input token balance before swapping.";
      }
    }
    if (code === 13 && actionHint === "cdp_redeem_from_reserve") {
      return "Enable a USDC trustline in your wallet before redeeming USDC.";
    }
    const isCdpAction =
      actionHint?.startsWith("cdp_") || /cdp_|lock_and_borrow|repay_and_release|redeem_from_reserve/i.test(msg);
    const table = isCdpAction ? CDP_ERROR_MESSAGES : VAULT_ERROR_MESSAGES;
    if (table[code]) {
      return table[code];
    }
  }

  if (/Soroban simulation failed/i.test(msg)) {
    return "This transaction cannot complete with the current amount or vault balance. Check your balances and try again.";
  }

  return msg || "Action could not be completed. Please try again.";
}
