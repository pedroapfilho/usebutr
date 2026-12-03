/**
 * The `walletKey` of a wallet named `name`: lower-case letters and digits of any script,
 * without the word "wallet", so "OKX Wallet" on one channel and "OKX" on
 * another are the same wallet.
 */
const toWalletKey = (name: string): string => {
  const lower = name.toLowerCase();
  const key = lower.replaceAll(/\bwallet\b|[^\p{L}\p{N}]/gv, "");

  return key === "" ? lower.replaceAll(/[^\p{L}\p{N}]/gv, "") : key;
};

export { toWalletKey };
