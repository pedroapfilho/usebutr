import type {
  Account,
  ChainBase,
  ChainPlatform,
  ConnectorEvent,
  TransactionOptions,
} from "@usebutr/core";
import {
  buildAccount,
  CHAIN_NAMESPACES,
  CHAINS_BY_PLATFORM,
  ConnectionError,
  resolveChain,
} from "@usebutr/core";

/** An exposed address, or a transport's account record that carries one. */
type ExposedAccount = string | { readonly address: string };

type ChainTargetInput = {
  /** The platform the transport speaks; its chains are in that platform's
   *  CAIP-2 namespace. */
  platform: ChainPlatform;
  /** The wallet's name, for error messages. */
  wallet: string;
};

/** Whom one adapter call acts as. Rejects with `NotConnected` or
 *  `AccountNotExposed`. */
type AccountTarget = {
  /** The exposed entry to act as, an address or a record carrying one:
   *  `requested` when the wallet exposes it, else the active (first) entry.
   *  EVM addresses compare case-insensitively, since EIP-55 casing is only a
   *  checksum; every other namespace compares exactly. */
  account: <Exposed extends ExposedAccount>(
    exposed: ReadonlyArray<Exposed>,
    requested?: Account,
  ) => Exposed;
  /** The transport's session, or `NotConnected` when it has none. */
  connected: <Session>(session: Session | null | undefined) => Session;
};

/** Where one adapter call goes and whom it acts as. Also rejects with
 *  `ChainMismatch`. */
type ChainTarget<Reach> = AccountTarget & {
  /** Resolves the chain a call targets, given its `chain` option. */
  chain: (requested?: ChainBase) => Reach;
};

/**
 * Where one call of a routed transport goes and whom it acts as. It holds the
 * chain calls go to when they name none, and speaks registry ids to butr and
 * the transport's own ids to the wallet.
 */
type RoutedChainTarget<Exposed extends ExposedAccount> = ChainTarget<string> & {
  /** `exposed` narrowed to the current chain, as butr accounts. Defaults to
   *  every account the transport exposes. */
  accounts: (exposed?: ReadonlyArray<Exposed>) => Array<Account>;
  /** Whether `account` is valid on the current chain. */
  covers: (account: Exposed) => boolean;
  /** The chain a call without `chain` goes to. */
  current: () => ChainBase;
  /** Re-points at a chain the wallet moved to by itself. Tells no listener:
   *  the caller reports the change with the wallet's own event. */
  follow: (chainId: string) => void;
  /** The chain one call goes to, as the transport names it, and the account
   *  it acts as among those valid there that `accepts` keeps. */
  resolve: (
    options?: TransactionOptions,
    accepts?: (account: Exposed) => boolean,
  ) => { account: Exposed; chain: string };
  /** Re-points every later call and tells listeners the accounts on the new
   *  chain. Defined when the transport reaches more than one chain, since the
   *  wallet itself never moves. */
  switchChain?: (chain: ChainBase) => Promise<void>;
};

type RoutedChainTargetInput<Exposed extends ExposedAccount> = ChainTargetInput & {
  /** Every account the transport exposes, active first. */
  accounts: () => ReadonlyArray<Exposed>;
  /** Ids the transport names its reachable chains by: the chains a Wallet
   *  Standard wallet advertises, or the chains a WalletConnect session
   *  approved. Aliases count as the registry chain they name. */
  chains: () => ReadonlyArray<string>;
  /** The chains `account` is valid on, as the transport names them. */
  chainsOf: (account: Exposed) => ReadonlyArray<string>;
  /** Delivers `switchChain`'s `accountsChanged` to the adapter's listeners. */
  emit: (event: ConnectorEvent) => void;
  /** The chain calls go to until `switchChain`, by id or alias. */
  start: string;
};

type SwitchingChainTarget = ChainTarget<Promise<void>> & {
  exclusive: <Args extends ReadonlyArray<unknown>, Result>(
    operation: (...args: Args) => Promise<Result>,
  ) => (...args: Args) => Promise<Result>;
};

type SwitchingChainTargetInput = ChainTargetInput & {
  /** Whether the wallet can be asked to move to `chain` at all. */
  canSwitch: (chain: ChainBase) => boolean;
  /** The wallet's network as a CAIP-2 id; `undefined` when it does not say. */
  current: () => Promise<string | undefined>;
  switchTo: (chain: ChainBase) => Promise<void>;
  /** Whether a `switchTo` rejection means the wallet does not know the chain
   *  (EIP-3326 `4902`), as opposed to the user declining the switch. */
  unknownChain?: (cause: unknown) => boolean;
};

type FixedChainTargetInput = ChainTargetInput & {
  chain: ChainBase;
};

const addressOf = (exposed: ExposedAccount): string =>
  typeof exposed === "string" ? exposed : exposed.address;

const mismatch = (message: string, cause?: unknown) =>
  new ConnectionError("ChainMismatch", message, cause === undefined ? undefined : { cause });

/** The registry id of a chain a caller or wallet may name by an alias. */
const toRegistryId = (platform: ChainPlatform, id: string): string =>
  resolveChain(id, CHAINS_BY_PLATFORM[platform]).id;

/** `chain`'s registry id; rejects a chain outside the platform's namespace. */
const registryId = ({ platform, wallet }: ChainTargetInput, chain: ChainBase): string => {
  const namespace = CHAIN_NAMESPACES[platform];

  if (chain.namespace !== namespace) {
    throw mismatch(`Wallet ${wallet} takes "${namespace}" chains, not "${chain.id}"`);
  }

  return toRegistryId(platform, chain.id);
};

/**
 * The account half of a chain target, for a transport where no call takes a
 * chain (injected Polkadot extensions).
 */
const createAccountTarget = ({ platform, wallet }: ChainTargetInput): AccountTarget => {
  const sameAddress =
    platform === "evm"
      ? (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
      : (a: string, b: string) => a === b;

  const notConnected = () =>
    new ConnectionError("NotConnected", `Wallet ${wallet} has no connected account`);

  return {
    account: (exposed, requested) => {
      const [active] = exposed;

      if (active === undefined) {
        throw notConnected();
      }

      if (requested === undefined) {
        return active;
      }

      const match = exposed.find((entry) => sameAddress(addressOf(entry), requested.walletAddress));

      if (match === undefined) {
        throw new ConnectionError(
          "AccountNotExposed",
          `Wallet ${wallet} does not expose account ${requested.walletAddress}`,
        );
      }

      return match;
    },
    connected: (session) => {
      if (session === null || session === undefined) {
        throw notConnected();
      }

      return session;
    },
  };
};

/**
 * A transport that takes the chain per call (Wallet Standard, WalletConnect):
 * a call reaches any advertised chain without moving the wallet.
 */
const createRoutedChainTarget = <Exposed extends ExposedAccount>({
  accounts,
  chains,
  chainsOf,
  emit,
  start,
  ...input
}: RoutedChainTargetInput<Exposed>): RoutedChainTarget<Exposed> => {
  const base = createAccountTarget(input);
  const registry = CHAINS_BY_PLATFORM[input.platform];
  const prefix = `${CHAIN_NAMESPACES[input.platform]}:`;
  const toRegistry = (chainId: string) => toRegistryId(input.platform, chainId);
  let currentId = start;

  const reachable = () => chains().filter((chain) => chain.startsWith(prefix));

  /** The id the transport names a registry chain by. */
  const toTransportId = (id: string) => reachable().find((chain) => toRegistry(chain) === id) ?? id;

  const validOn = (account: Exposed, chainId: string) => {
    const id = toRegistry(chainId);

    return chainsOf(account).some((chain) => toRegistry(chain) === id);
  };

  const current = () => resolveChain(currentId, registry);

  const chain = (requested?: ChainBase) => {
    if (requested === undefined) {
      return toTransportId(toRegistry(currentId));
    }

    const id = registryId(input, requested);
    const advertised = reachable().map(toRegistry);

    if (!advertised.includes(id)) {
      throw mismatch(
        `Wallet ${input.wallet} does not advertise chain "${id}". Advertised: ${advertised.join(", ")}`,
      );
    }

    return toTransportId(id);
  };

  const toAccounts = (exposed: ReadonlyArray<Exposed> = accounts()) => {
    const on = current();

    return exposed.flatMap((account) =>
      validOn(account, currentId) ? [buildAccount(addressOf(account), on)] : [],
    );
  };

  return {
    ...base,
    accounts: toAccounts,
    chain,
    covers: (account) => validOn(account, currentId),
    current,
    follow: (chainId) => {
      currentId = chainId;
    },
    resolve: (options, accepts = () => true) => {
      const id = chain(options?.chain);
      const exposed = accounts().filter((account) => validOn(account, id) && accepts(account));

      return { account: base.account(exposed, options?.account), chain: id };
    },
    ...(new Set(reachable().map(toRegistry)).size > 1 && {
      switchChain: async (to: ChainBase) => {
        currentId = chain(to);
        emit({ accounts: toAccounts(), type: "accountsChanged" });
        await Promise.resolve();
      },
    }),
  };
};

/**
 * A wallet with one global network (injected EVM, Unisat, sats-connect): a
 * call naming another chain moves the whole wallet there first.
 */
const createSwitchingChainTarget = ({
  canSwitch,
  current,
  switchTo,
  unknownChain,
  ...input
}: SwitchingChainTargetInput): SwitchingChainTarget => {
  let busy = false;

  return {
    ...createAccountTarget(input),
    chain: async (requested) => {
      if (requested === undefined) {
        return;
      }

      const id = registryId(input, requested);
      const from = await current();

      if (from !== undefined && toRegistryId(input.platform, from) === id) {
        return;
      }

      const cannotSwitch = (cause?: unknown) =>
        mismatch(
          `Wallet ${input.wallet} is on ${from ?? "an unreported chain"} and cannot switch to "${id}"`,
          cause,
        );

      if (!canSwitch(requested)) {
        throw cannotSwitch();
      }

      try {
        await switchTo(requested);
      } catch (error) {
        throw unknownChain?.(error) === true ? cannotSwitch(error) : error;
      }
    },
    exclusive:
      (operation) =>
      async (...args) => {
        if (busy) {
          throw new ConnectionError(
            "RequestPending",
            `Wallet ${input.wallet} has a pending transaction or network switch`,
          );
        }

        busy = true;

        try {
          return await operation(...args);
        } finally {
          busy = false;
        }
      },
  };
};

/**
 * A transport bound to one chain (Ledger device apps): a call naming any other
 * chain is refused. Throws at construction for a chain outside `platform`.
 */
const createFixedChainTarget = ({
  chain,
  ...input
}: FixedChainTargetInput): ChainTarget<string> => {
  const id = registryId(input, chain);

  return {
    ...createAccountTarget(input),
    chain: (requested) => {
      if (requested !== undefined && registryId(input, requested) !== id) {
        throw mismatch(
          `Wallet ${input.wallet} signs for "${chain.id}" only, not "${requested.id}"`,
        );
      }

      return chain.id;
    },
  };
};

export type { AccountTarget, ChainTarget, RoutedChainTarget };

export {
  createAccountTarget,
  createFixedChainTarget,
  createRoutedChainTarget,
  createSwitchingChainTarget,
};
