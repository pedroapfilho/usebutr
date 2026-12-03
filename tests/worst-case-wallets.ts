import type { Page } from "@playwright/test";

type WorstCaseWallet = {
  accounts: Array<string>;
  balanceHex: string;
  chainIdHex: string;
  connectError?: string;
  icon: string;
  name: string;
  rdns: string;
};

const address = (seed: number) => `0x${seed.toString(16).padStart(2, "0").repeat(20)}`;

const SQUARE_ICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'%3E%3Crect width='8' height='8' fill='%23f6851b'/%3E%3C/svg%3E";

const PANORAMA_ICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='20' viewBox='0 0 400 20'%3E%3Crect width='400' height='20' fill='%232563eb'/%3E%3C/svg%3E";

const LONG_NAME_WALLET = "Enkrypt: ETH, BTC and Solana Wallet (Development Build 2.14.0-alpha)";
const MANY_ACCOUNTS_WALLET = "Jo";
const RTL_WALLET = "محفظة نور الهدى";
const CJK_WALLET = "欧易钱包";
const LONG_ERROR_WALLET = "Benachrichtigungseinstellungen";

const LONG_ERROR =
  'Internal JSON-RPC error. {"code":-32603,"data":{"originalError":{"url":"https://mainnet.rpc.example.com/v3/9f8e7d6c5b4a4c3d8e2f1a0b9c8d7e6f/eth_requestAccounts?retry=3","requestId":"9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f"}}}';

const WORST_CASE_WALLETS: Array<WorstCaseWallet> = [
  {
    accounts: [address(1)],
    balanceHex: "0x0",
    chainIdHex: "0x1",
    icon: SQUARE_ICON,
    name: "Phantom",
    rdns: "app.phantom",
  },
  {
    accounts: [address(2)],
    balanceHex: "0x661efdf2e3b19f7c045f15",
    chainIdHex: "0x13e31",
    icon: PANORAMA_ICON,
    name: LONG_NAME_WALLET,
    rdns: "com.example.enkrypt",
  },
  {
    accounts: Array.from({ length: 12 }, (_, index) => address(index + 16)),
    balanceHex: "0x1",
    chainIdHex: "0x1",
    icon: "data:image/png;base64,AAAA",
    name: MANY_ACCOUNTS_WALLET,
    rdns: "test.example.jo",
  },
  {
    accounts: [address(3)],
    balanceHex: "0x0",
    chainIdHex: "0x1",
    connectError: LONG_ERROR,
    icon: "",
    name: LONG_ERROR_WALLET,
    rdns: "test.example.benachrichtigung",
  },
  {
    accounts: [address(4)],
    balanceHex: "0x0",
    chainIdHex: "0x1",
    icon: SQUARE_ICON,
    name: CJK_WALLET,
    rdns: "test.example.cjk",
  },
  {
    accounts: [address(5)],
    balanceHex: "0x0",
    chainIdHex: "0x1",
    icon: SQUARE_ICON,
    name: RTL_WALLET,
    rdns: "test.example.rtl",
  },
  {
    accounts: [address(6)],
    balanceHex: "0x0",
    chainIdHex: "0x1",
    icon: SQUARE_ICON,
    name: "🦊 Fox <b>Wallet</b> &amp; Co",
    rdns: "test.example.fox",
  },
];

const worstCaseInitScript = (wallets: Array<WorstCaseWallet>) => {
  const announcers = wallets.map((wallet, index) => {
    let connected = false;
    const listeners = new Map<string, Set<(...args: Array<unknown>) => void>>();

    const provider = {
      on: (event: string, listener: (...args: Array<unknown>) => void) => {
        listeners.set(event, (listeners.get(event) ?? new Set()).add(listener));
      },
      removeListener: (event: string, listener: (...args: Array<unknown>) => void) => {
        listeners.get(event)?.delete(listener);
      },
      request: ({ method }: { method: string }): Promise<Array<string> | string | null> => {
        if (method === "eth_requestAccounts") {
          if (wallet.connectError !== undefined) {
            return Promise.reject(Object.assign(new Error(wallet.connectError), { code: -32_603 }));
          }

          connected = true;

          for (const listener of listeners.get("accountsChanged") ?? []) {
            listener(wallet.accounts);
          }

          return Promise.resolve(wallet.accounts);
        }

        if (method === "eth_accounts") {
          return Promise.resolve(connected ? wallet.accounts : []);
        }

        if (method === "eth_chainId") {
          return Promise.resolve(wallet.chainIdHex);
        }

        if (method === "eth_getBalance") {
          return Promise.resolve(wallet.balanceHex);
        }

        if (method === "personal_sign") {
          return Promise.reject(new Error(wallet.connectError ?? "User rejected the request"));
        }

        return Promise.resolve(null);
      },
    };

    return () => {
      window.dispatchEvent(
        new CustomEvent("eip6963:announceProvider", {
          detail: {
            info: {
              icon: wallet.icon,
              name: wallet.name,
              rdns: wallet.rdns,
              uuid: `00000000-0000-4000-8000-${index.toString().padStart(12, "0")}`,
            },
            provider,
          },
        }),
      );
    };
  });

  const announceAll = () => {
    for (const announce of announcers) {
      announce();
    }
  };

  window.addEventListener("eip6963:requestProvider", announceAll);
  setTimeout(announceAll, 0);
};

const installWorstCaseWallets = (page: Page) =>
  page.addInitScript(worstCaseInitScript, WORST_CASE_WALLETS);

export {
  CJK_WALLET,
  RTL_WALLET,
  LONG_ERROR_WALLET,
  LONG_NAME_WALLET,
  MANY_ACCOUNTS_WALLET,
  installWorstCaseWallets,
};
