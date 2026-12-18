import type { StoreApi } from "zustand/vanilla";
import { createStore } from "zustand/vanilla";

import { logError, logWarn } from "../logger";
import type { WalletSnapshot } from "../storage/persistence";
import { EMPTY_PERSISTED } from "../storage/wallet-state-codec";
import { createWalletStorage } from "../storage/wallet-storage";
import type { Account, ChainPlatform, ConnectedWallet, WalletAdapter } from "../types";
import { ConnectionError, toConnectionError } from "../types/errors";

import { createConnectorLifecycle } from "./connector-lifecycle";
import { openSession, readAccounts, teardown } from "./connector-session";
import { persistedStateChanged, toPersistedState } from "./persisted-state";
import type { StoreState, WalletEvent } from "./reducer";
import { initialState, reducer, seededState } from "./reducer";
import type { HydrationOutcome, WalletManagerConfig, WalletState } from "./types";

const DEFAULT_SLOW_CONNECT_THRESHOLD_MS = 5000;

type WalletManager = Pick<StoreApi<WalletState>, "getInitialState" | "getState" | "subscribe"> & {
  /** Clears `connectionError` and returns `connectionStatus` to idle. */
  clearConnectionError: () => void;
  /** Resolves the connected wallet; rejects with a `ConnectionError`. */
  connect: (connectorId: string) => Promise<ConnectedWallet>;
  disconnect: (connectorId: string) => void;
  /** Disconnects every wallet and forgets every persisted connection. */
  disconnectAll: () => void;
  /** Opens the wallet's account picker, then refreshes the pool entry. A no-op
   *  for wallets without `requestAccounts`. Rejects with a `ConnectionError`:
   *  `NotConnected` when the wallet then exposes no accounts. */
  requestAccounts: (connectorId: string) => Promise<void>;
  /** Selects an exposed account without changing its chain or the account
   *  list. Unknown wallets and accounts are ignored. */
  setAccount: (connectorId: string, account: Account) => void;
  setActive: (connectorId: string) => void;
  setSelection: (chainPlatform: ChainPlatform, connectorId: string) => void;
  /**
   * Subscribes the sources, hydrates persisted connections (once per
   * manager) and bridges wallet events. The returned function undoes all of
   * it except hydration, so a StrictMode remount is safe.
   */
  start: () => () => void;
};

type RestoreResult =
  | { connectorId: string; ok: true }
  | { connectorId: string; error: ConnectionError; ok: false };

type ConnectionLifetime = { closeWhenIdle?: WalletAdapter; pending: number };

/** `"restoring"`: storage is loaded and its entries are reconnecting. */
type HydrationPhase = "idle" | "loading" | "restoring" | "done";

const toError = (cause: unknown): Error =>
  cause instanceof Error ? cause : new Error(String(cause));

/** A consumer callback that throws must not break the manager. */
const safely = <Args extends ReadonlyArray<unknown>>(
  name: string,
  callback: ((...args: Args) => void) | undefined,
  ...args: Args
) => {
  try {
    callback?.(...args);
  } catch (error) {
    logWarn(`${name} threw:`, error);
  }
};

/**
 * Framework-free: React binds it through `WalletManagerProvider`, anything
 * else calls `start()` itself. Creating one has no side effects, so it is
 * safe during a server render.
 */
const createWalletManager = (
  config: WalletManagerConfig = {},
  options: { initialState?: WalletSnapshot } = {},
): WalletManager => {
  const storage = config.storage ?? createWalletStorage();

  const store = createStore<StoreState>()(() =>
    options.initialState ? seededState(options.initialState) : initialState,
  );

  const { getState } = store;

  /** True when `event` changed the state, i.e. the reducer accepted it. */
  const dispatch = (event: WalletEvent): boolean => {
    const state = getState();
    const next = reducer(state, event);
    store.setState(next, true);

    return next !== state;
  };

  const findAdapter = (connectorId: string) =>
    getState().adapters.find((adapter) => adapter.id === connectorId);

  const lifetimes = new Map<string, ConnectionLifetime>();

  const lifetimeOf = (connectorId: string) => {
    const lifetime = lifetimes.get(connectorId) ?? { pending: 0 };
    lifetime.pending += 1;
    lifetimes.set(connectorId, lifetime);

    return lifetime;
  };

  // Discovery caches an adapter and hands it back on the next connect, so a
  // session the pool does not hold must not stay open on it.
  const closeUnlessPooled = async (connector: WalletAdapter) => {
    if (getState().pool.get(connector.id)?.connector === connector) {
      return;
    }

    const lifetime = lifetimes.get(connector.id);

    if (lifetime) {
      lifetime.closeWhenIdle = connector;

      return;
    }

    await teardown(connector);
  };

  const releaseLifetime = async (connectorId: string, lifetime: ConnectionLifetime) => {
    lifetime.pending -= 1;

    if (lifetime.pending !== 0) {
      return;
    }

    if (lifetimes.get(connectorId) === lifetime) {
      lifetimes.delete(connectorId);
    }

    if (lifetime.closeWhenIdle) {
      await closeUnlessPooled(lifetime.closeWhenIdle);
    }
  };

  const invalidateConnection = (connectorId: string) => {
    lifetimes.delete(connectorId);

    if (getState().connectingConnectorId === connectorId) {
      dispatch({ type: "STATUS_RESET" });
    }
  };

  const reportStorageError = (cause: unknown) => {
    if (config.onStorageError) {
      safely("onStorageError", config.onStorageError, toError(cause));
    } else {
      logWarn("wallet persistence failed:", cause);
    }
  };

  let hydration: HydrationPhase = "idle";
  let intentChanged = false;
  let forgotten: Set<string> | "all" = new Set();
  /** False after a `load` that rejected: storage that could not be read is
   *  never overwritten with the empty state standing in for it. */
  let storageLoaded = false;

  // Persistence: a pure function of state, written after every change once
  // hydration is done. Saves are coalesced so an async driver never writes
  // an older state after a newer one.
  let saving: "idle" | "busy" | "stale" = "idle";

  const persist = async () => {
    if (saving !== "idle") {
      saving = "stale";

      return;
    }

    saving = "stale";

    while (saving === "stale") {
      saving = "busy";

      try {
        await storage.save(toPersistedState(getState()));
      } catch (error) {
        reportStorageError(error);
      }
    }

    saving = "idle";
  };

  store.subscribe((state, prev) => {
    if (hydration === "done" && storageLoaded && persistedStateChanged(state, prev)) {
      void persist();
    }
  });

  const lifecycle = createConnectorLifecycle({
    onAccountsChanged: (connectorId, accounts) => {
      dispatch({ accounts, active: accounts[0], connectorId, type: "ACCOUNTS_CHANGED" });
    },
    onDisconnected: (connectorId) => {
      invalidateConnection(connectorId);
      const wallet = getState().pool.get(connectorId);

      if (wallet === undefined) {
        return;
      }

      // Discovery caches the adapter and hands it back on the next connect,
      // so it must not be reused while still holding the ended session.
      void teardown(wallet.connector);
      dispatch({ byUser: false, connectorId, type: "DISCONNECTED" });
      safely("onDisconnect", config.onDisconnect, wallet, { byUser: false });
    },
  });

  const commitSession = async (
    wallet: ConnectedWallet,
    lifetime: ConnectionLifetime,
    attempt?: symbol,
  ) => {
    const connectorId = wallet.connector.id;

    const event: WalletEvent =
      attempt === undefined
        ? { connectorId, entry: wallet, type: "ENTRY_RESTORED" }
        : { attempt, connectorId, entry: wallet, type: "CONNECT_SUCCEEDED" };

    if (lifetimes.get(connectorId) !== lifetime || !dispatch(event)) {
      await closeUnlessPooled(wallet.connector);

      return false;
    }

    safely("onConnect", config.onConnect, wallet, { reconnected: attempt === undefined });

    return true;
  };

  // Hydration: silent reconnect of every dormant entry whose adapter exists,
  // then of each late adapter the moment a source announces it.
  const restore = async (connectorId: string): Promise<RestoreResult | null> => {
    const adapter = findAdapter(connectorId);

    if (adapter === undefined || !getState().dormant.has(connectorId)) {
      return null;
    }

    const lifetime = lifetimeOf(connectorId);

    try {
      const wallet = await openSession(adapter, {
        close: () => closeUnlessPooled(adapter),
        restore: true,
      });

      if (!(await commitSession(wallet, lifetime))) {
        return null;
      }

      return { connectorId, ok: true };
    } catch (error) {
      if (lifetimes.get(connectorId) !== lifetime) {
        return null;
      }

      dispatch({ connectorId, type: "RESTORE_FAILED" });

      return { connectorId, error: toConnectionError(error), ok: false };
    } finally {
      await releaseLifetime(connectorId, lifetime);
    }
  };

  const restoreLate = async (connectorId: string) => {
    const result = await restore(connectorId);

    if (result?.ok === false) {
      logWarn(`silent reconnect failed for ${connectorId}:`, result.error);
    }
  };

  const hydrate = async () => {
    hydration = "loading";
    let persisted = EMPTY_PERSISTED;

    try {
      persisted = await storage.load();
      storageLoaded = true;
    } catch (error) {
      reportStorageError(error);
    }

    if (forgotten === "all") {
      persisted = EMPTY_PERSISTED;
    } else if (forgotten.size > 0) {
      const excluded = forgotten;
      const entries = Object.entries(persisted.pool).filter(([id]) => !excluded.has(id));
      persisted = { ...persisted, pool: Object.fromEntries(entries) };
      forgotten.clear();
    }

    dispatch({
      entries: persisted.pool,
      isUserDisconnected: intentChanged
        ? getState().isUserDisconnected
        : persisted.isUserDisconnected,
      type: "STORAGE_LOADED",
    });
    hydration = "restoring";

    const ids = [...getState().dormant.keys()];
    // An adapter announced mid-pass is restored by `register`, and still
    // belongs in the outcome as pending.
    const pendingIds = ids.filter((id) => findAdapter(id) === undefined);
    const settled = await Promise.all(ids.map(restore));
    const results = settled.filter((result) => result !== null);
    dispatch({
      activeConnectorId: persisted.activeConnectorId,
      selection: persisted.selection,
      type: "HYDRATED",
    });
    hydration = "done";

    if (storageLoaded) {
      void persist();
    }

    const outcome: HydrationOutcome = {
      dropped: results.flatMap((result) =>
        result.ok ? [] : [{ connectorId: result.connectorId, reason: result.error }],
      ),
      pendingIds,
      restoredIds: results.flatMap((result) => (result.ok ? [result.connectorId] : [])),
    };

    if (config.onHydrated) {
      safely("onHydrated", config.onHydrated, outcome);
    } else {
      for (const { connectorId, reason } of outcome.dropped) {
        logWarn(`silent reconnect failed for ${connectorId}:`, reason);
      }
    }
  };

  const register = (adapter: WalletAdapter) => {
    const registered = dispatch({ adapter, type: "ADAPTER_REGISTERED" });

    if (registered && (hydration === "restoring" || hydration === "done")) {
      void restoreLate(adapter.id);
    }
  };

  const subscribeSource = (source: NonNullable<WalletManagerConfig["sources"]>[number]) => {
    try {
      return source(register);
    } catch (error) {
      logError("a wallet source threw on subscribe:", error);

      return () => {};
    }
  };

  return {
    clearConnectionError: () => {
      dispatch({ type: "STATUS_RESET" });
    },

    connect: async (connectorId) => {
      const lifetime = lifetimeOf(connectorId);
      const attempt = Symbol(connectorId);
      intentChanged = true;
      dispatch({ attempt, connectorId, type: "CONNECT_STARTED" });

      const slowTimer = config.onSlowConnect
        ? setTimeout(() => {
            if (lifetimes.get(connectorId) === lifetime) {
              safely("onSlowConnect", config.onSlowConnect, connectorId);
            }
          }, config.slowConnectThresholdMs ?? DEFAULT_SLOW_CONNECT_THRESHOLD_MS)
        : undefined;

      try {
        const connector = findAdapter(connectorId);

        if (connector === undefined) {
          throw new ConnectionError(
            "WalletNotFound",
            `No wallet adapter is registered as "${connectorId}"`,
          );
        }

        const wallet = await openSession(connector, {
          close: () => closeUnlessPooled(connector),
          restore: false,
        });

        if (!(await commitSession(wallet, lifetime, attempt))) {
          throw new ConnectionError(
            "NotConnected",
            `Connection to ${connector.name} was disconnected`,
          );
        }

        return wallet;
      } catch (error) {
        const failure = toConnectionError(error);

        if (lifetimes.get(connectorId) === lifetime) {
          dispatch({ attempt, error: failure, type: "CONNECT_FAILED" });
          safely("onConnectError", config.onConnectError, failure, connectorId);
        }

        throw failure;
      } finally {
        clearTimeout(slowTimer);
        await releaseLifetime(connectorId, lifetime);
      }
    },

    disconnect: (connectorId) => {
      intentChanged = true;

      if ((hydration === "idle" || hydration === "loading") && forgotten !== "all") {
        const { pool } = getState();

        if (pool.size === 1 && pool.has(connectorId)) {
          forgotten = "all";
        } else {
          forgotten.add(connectorId);
        }
      }

      invalidateConnection(connectorId);
      const wallet = getState().pool.get(connectorId);
      dispatch({ byUser: true, connectorId, type: "DISCONNECTED" });

      if (wallet !== undefined) {
        void teardown(wallet.connector);
        safely("onDisconnect", config.onDisconnect, wallet, { byUser: true });
      }
    },

    disconnectAll: () => {
      intentChanged = true;
      forgotten = "all";
      lifetimes.clear();
      const wallets = [...getState().pool.values()];
      dispatch({ type: "RESET" });

      for (const wallet of wallets) {
        void teardown(wallet.connector);
        safely("onDisconnect", config.onDisconnect, wallet, { byUser: true });
      }
    },

    getInitialState: store.getInitialState,
    getState,

    requestAccounts: async (connectorId) => {
      const connector = getState().pool.get(connectorId)?.connector;

      if (connector?.requestAccounts === undefined) {
        return;
      }

      try {
        await connector.requestAccounts();
        const wallet = getState().pool.get(connectorId);

        if (wallet?.connector !== connector) {
          return;
        }

        const { accounts } = await readAccounts(connector);

        if (getState().pool.get(connectorId) === wallet) {
          dispatch({ accounts, connectorId, type: "ACCOUNTS_CHANGED" });
        }
      } catch (error) {
        throw toConnectionError(error);
      }
    },

    setAccount: (connectorId, account) => {
      const wallet = getState().pool.get(connectorId);
      const active = wallet?.accounts.find((candidate) => candidate.id === account.id);

      if (wallet === undefined || active === undefined) {
        return;
      }

      dispatch({ accounts: wallet.accounts, active, connectorId, type: "ACCOUNTS_CHANGED" });
    },

    setActive: (connectorId) => {
      dispatch({ connectorId, type: "ACTIVE_CHANGED" });
    },

    setSelection: (chainPlatform, connectorId) => {
      dispatch({ chainPlatform, connectorId, type: "SELECTION_CHANGED" });
    },

    start: () => {
      const unsubscribes = (config.sources ?? []).map(subscribeSource);
      lifecycle.sync(getState().pool);

      const unsubscribePool = store.subscribe((state, prev) => {
        if (state.pool !== prev.pool) {
          lifecycle.sync(state.pool);
        }
      });

      if (hydration === "idle") {
        void hydrate();
      }

      return () => {
        for (const unsubscribe of unsubscribes) {
          try {
            unsubscribe();
          } catch (error) {
            logWarn("a wallet source threw on unsubscribe:", error);
          }
        }

        unsubscribePool();
        lifecycle.detachAll();
      };
    },

    subscribe: store.subscribe,
  };
};

export type { WalletManager };

export { createWalletManager };
