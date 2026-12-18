import { createSwitchingChainTarget, logWarn } from "@usebutr/adapter-kit";
import type {
  Account,
  BitcoinAdapter,
  BitcoinTransfer,
  ChainBase,
  ConnectorEvent,
  TransactionOptions,
} from "@usebutr/core";
import {
  base64ToBytes,
  BITCOIN_CHAINS,
  buildAccount,
  bytesToHex,
  CHAINS_BY_PLATFORM,
  hexToBytes,
  resolveChain,
} from "@usebutr/core";

import { bitcoinMessageText } from "../message";

import { GENERIC_BITCOIN_ICON } from "./icon";
import type { InjectedIdentity } from "./identity";

type NetworkRead = { addresses?: ReadonlyArray<string> };

type UnisatNetwork = "livenet" | "mainnet" | "signet" | "testnet";

/** The only networks UniSat's `switchNetwork` accepts. */
type SwitchableNetwork = "livenet" | "testnet";

/** UniSat-style provider: a single object on `window.unisat` with the
 *  same four methods every UniSat-derivative wallet exposes (UniSat
 *  itself, OKX Wallet's Bitcoin path at `window.okxwallet.bitcoin`). */
type UnisatProvider = {
  getAccounts: () => Promise<ReadonlyArray<string>>;
  getNetwork?: () => Promise<UnisatNetwork>;
  on?: (
    event: "accountsChanged" | "networkChanged",
    listener: (...args: Array<UnisatEventValue>) => void,
  ) => void;
  pushPsbt?: (psbtHex: string) => Promise<string>;
  removeListener?: (
    event: "accountsChanged" | "networkChanged",
    listener: (...args: Array<UnisatEventValue>) => void,
  ) => void;
  requestAccounts: () => Promise<ReadonlyArray<string>>;
  sendBitcoin?: (recipient: string, amount: number) => Promise<string>;
  signMessage: (message: string, type?: "ecdsa" | "bip322-simple") => Promise<string>;
  signPsbt: (psbtHex: string, options?: UnisatSignPsbtOptions) => Promise<string>;
  /** UniSat has it; OKX's `window.okxwallet.bitcoin` is pinned to mainnet. */
  switchNetwork?: (network: SwitchableNetwork) => Promise<void>;
};

type UnisatEventItem = number | string | null;

type UnisatEventValue = ReadonlyArray<UnisatEventItem> | string | undefined;

type UnisatSignPsbtOptions = {
  autoFinalized?: boolean;
};

const NETWORK_CHAINS: ReadonlyMap<string, ChainBase> = new Map<UnisatNetwork, ChainBase>([
  ["livenet", BITCOIN_CHAINS.mainnet],
  ["mainnet", BITCOIN_CHAINS.mainnet],
  ["signet", BITCOIN_CHAINS.signet],
  ["testnet", BITCOIN_CHAINS.testnet],
]);

const SWITCH_NETWORKS: ReadonlyMap<string, SwitchableNetwork> = new Map([
  [BITCOIN_CHAINS.mainnet.id, "livenet"],
  [BITCOIN_CHAINS.testnet.id, "testnet"],
]);

const toStringArray = (value: UnisatEventValue | undefined): Array<string> =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/**
 * One adapter covers `window.unisat`, `window.okxwallet.bitcoin` and `window.btc`.
 * The network is wallet-wide, so a call targeting another chain switches it
 * first, or rejects when the provider cannot switch.
 */
const buildUnisatAdapter = (
  { id, name, walletKey }: InjectedIdentity,
  provider: UnisatProvider,
): BitcoinAdapter => {
  // Bound so they keep `this`: they are methods on the wallet's own object.
  const getNetwork = provider.getNetwork?.bind(provider);
  const on = provider.on?.bind(provider);
  const sendBitcoin = provider.sendBitcoin?.bind(provider);
  const switchNetwork = provider.switchNetwork?.bind(provider);

  // Providers without `getNetwork` (legacy `window.btc`) are mainnet wallets.
  let chain: ChainBase = BITCOIN_CHAINS.mainnet;

  const readChain = async (): Promise<ChainBase> => {
    if (getNetwork === undefined) {
      return chain;
    }

    const network = await getNetwork();
    const match = NETWORK_CHAINS.get(network);

    if (match === undefined) {
      throw new Error(`Wallet ${name} reported an unknown network "${network}"`);
    }

    return match;
  };

  const labelChain = async () => {
    try {
      return await readChain();
    } catch {
      return chain;
    }
  };

  const toAccounts = (addresses: ReadonlyArray<string>) =>
    addresses.map((address) => buildAccount(address, chain));

  const readAccounts = async (): Promise<ReadonlyArray<Account>> => {
    const addresses = await provider.getAccounts();

    if (addresses.length > 0) {
      chain = await labelChain();
    }

    return toAccounts(addresses);
  };

  const target = createSwitchingChainTarget({
    canSwitch: (to) => switchNetwork !== undefined && SWITCH_NETWORKS.has(to.id),
    current: async () => {
      chain = await readChain();

      return chain.id;
    },
    platform: "bitcoin",
    switchTo: async (to) => {
      const network = SWITCH_NETWORKS.get(to.id);

      if (switchNetwork !== undefined && network !== undefined) {
        await switchNetwork(network);
        chain = resolveChain(to.id, CHAINS_BY_PLATFORM.bitcoin);
      }
    },
    wallet: name,
  });

  // UniSat takes no sender: it always signs with its active account.
  const assertActive = async (account?: Account): Promise<void> => {
    const accounts = await provider.getAccounts();
    target.account(accounts.slice(0, 1), account);
  };

  // A Bitcoin address encodes its network, so the wallet moves first and
  // the account is matched on the network it will sign on.
  const prepare = async (options?: TransactionOptions): Promise<void> => {
    await target.chain(options?.chain);
    await assertActive(options?.account);
  };

  return {
    chainPlatform: "bitcoin",

    async connect() {
      await provider.requestAccounts();
    },

    getAccounts: readAccounts,

    getSigner: () => Promise.resolve({ kind: "unisat", provider }),

    icon: GENERIC_BITCOIN_ICON,
    id,
    name,

    async restore() {
      const accounts = await provider.getAccounts();

      if (accounts.length === 0) {
        throw new Error("No authorized accounts for silent reconnect");
      }
    },

    async signMessage(message, options) {
      const text = bitcoinMessageText(message, name);
      await assertActive(options?.account);
      const signature = await provider.signMessage(text);

      return { signature: base64ToBytes(signature), signedMessage: message };
    },

    signTransaction: target.exclusive(async (psbt, options) => {
      await prepare(options);

      return hexToBytes(await provider.signPsbt(bytesToHex(psbt)));
    }),

    ...(sendBitcoin !== undefined && {
      sendTx: target.exclusive(
        async ({ amount, recipient }: BitcoinTransfer, options?: TransactionOptions) => {
          await prepare(options);

          return sendBitcoin(recipient, Number(amount));
        },
      ),
    }),

    ...(on !== undefined && {
      subscribe: (listener: (event: ConnectorEvent) => void) => {
        let subscribed = true;
        let pending: NetworkRead | undefined;

        const emit = (addresses: ReadonlyArray<string>) => {
          listener({ accounts: toAccounts(addresses), type: "accountsChanged" });
        };

        const onAccountsChanged = (...args: ReadonlyArray<UnisatEventValue>) => {
          if (!subscribed) {
            return;
          }

          const addresses = toStringArray(args[0]);

          if (pending) {
            pending.addresses = addresses;
          }

          emit(addresses);
        };

        const reemitAccounts = async () => {
          if (!subscribed) {
            return;
          }

          const read: NetworkRead = {};
          pending = read;

          try {
            const [addresses, network] = await Promise.all([provider.getAccounts(), labelChain()]);

            if (pending === read) {
              chain = network;
              emit(read.addresses ?? addresses);
            }
          } catch (error) {
            logWarn(`${name} accounts could not be re-read after a network change:`, error);
          } finally {
            if (pending === read) {
              pending = undefined;
            }
          }
        };

        const onNetworkChanged = () => {
          void reemitAccounts();
        };

        on("accountsChanged", onAccountsChanged);
        on("networkChanged", onNetworkChanged);

        return () => {
          subscribed = false;
          pending = undefined;
          provider.removeListener?.("accountsChanged", onAccountsChanged);
          provider.removeListener?.("networkChanged", onNetworkChanged);
        };
      },
    }),

    ...(switchNetwork !== undefined && { switchChain: target.exclusive(target.chain) }),

    walletKey,
  };
};

export type { UnisatProvider };

export { buildUnisatAdapter };
