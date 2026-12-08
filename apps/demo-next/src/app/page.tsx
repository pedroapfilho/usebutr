"use client";

import type {
  Account,
  ChainBase,
  ConnectedWallet,
  WalletAdapter,
  WalletGroup,
} from "@usebutr/core";
import { CHAINS_BY_PLATFORM, groupByWallet } from "@usebutr/core";
import {
  useBalance,
  useConnect,
  useConnectedWallets,
  useConnectionStatus,
  useDiscoveredWallets,
  useWallet,
  useWalletManager,
} from "@usebutr/react";
import Image from "next/image";
import {
  type ChangeEvent,
  type ReactNode,
  type SyntheticEvent,
  useState,
  useSyncExternalStore,
} from "react";

type SignState =
  | { kind: "idle" }
  | { kind: "signing" }
  | { kind: "ok" }
  | { kind: "error"; message: string };

const hideBrokenImage = (event: SyntheticEvent<HTMLImageElement>) => {
  event.currentTarget.hidden = true;
};

const SIGN_MESSAGE_TEXT = "Hello from the butr demo";

const AccountRow = ({ account, wallet }: { account: Account; wallet: ConnectedWallet }) => {
  const isCurrent = account.walletAddress === wallet.account.walletAddress;
  const { signMessage } = wallet.connector;
  const [state, setState] = useState<SignState>({ kind: "idle" });

  const handleSign = async (sign: NonNullable<typeof signMessage>) => {
    setState({ kind: "signing" });

    try {
      const bytes = new TextEncoder().encode(SIGN_MESSAGE_TEXT);
      await sign(bytes, { account });
      setState({ kind: "ok" });
    } catch (error) {
      setState({
        kind: "error",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  };

  let signIndicator: ReactNode = null;

  if (state.kind === "ok") {
    signIndicator = <span className="text-success-foreground text-xs">✓ signed</span>;
  } else if (state.kind === "error") {
    signIndicator = (
      <span className="text-danger-foreground text-xs" title={state.message}>
        ✗ failed
      </span>
    );
  }

  return (
    <li
      className={`flex items-center justify-between gap-2 rounded-md border px-2 py-1 ${
        isCurrent
          ? "border-success-border bg-success-surface text-success-foreground-deep"
          : "border-border-default text-foreground-secondary"
      }`}
    >
      <span className="font-mono text-xs break-all">{account.walletAddress}</span>
      {signMessage ? (
        <span className="flex shrink-0 items-center gap-2">
          {signIndicator}
          <button
            aria-label={state.kind === "signing" ? "Signing…" : "Sign"}
            className="border-border-strong hover:bg-surface-subtle rounded border bg-white px-2 py-0.5 text-xs disabled:opacity-50 pointer-coarse:min-h-11 pointer-coarse:px-3"
            disabled={state.kind === "signing"}
            onClick={() => {
              void handleSign(signMessage);
            }}
            type="button"
          >
            {state.kind === "signing" ? "…" : "Sign"}
          </button>
        </span>
      ) : null}
    </li>
  );
};

const AccountPicker = ({ wallet }: { wallet: ConnectedWallet }) => (
  <div className="space-y-1">
    <ul className="space-y-1">
      {wallet.accounts.map((account) => (
        <AccountRow account={account} key={account.id} wallet={wallet} />
      ))}
    </ul>
    <p className="text-foreground-muted text-xs">
      Active account is set in your wallet. Use Sign to test per-account signing.
    </p>
  </div>
);

const ChainPicker = ({
  switchChain,
  wallet,
}: {
  switchChain: (chain: ChainBase) => Promise<void>;
  wallet: ConnectedWallet;
}) => {
  // EVM-only discovery, so every connected wallet is on an EVM chain.
  const chains = CHAINS_BY_PLATFORM.evm;
  const selectId = `chain-picker-${wallet.connector.id}`;
  const [switchError, setSwitchError] = useState<string | null>(null);

  // switchChain rejects on user rejection (4001) and unknown network (4902),
  // both routine. The select is controlled on the wallet's current chain, so
  // an unhandled rejection would silently snap it back with no explanation.
  const handleChange = async (event: ChangeEvent<HTMLSelectElement>) => {
    const target = chains.find((c) => c.id === event.target.value);

    if (!target) {
      return;
    }

    setSwitchError(null);

    try {
      await switchChain(target);
    } catch (error) {
      setSwitchError(error instanceof Error ? error.message : "Failed to switch chain");
    }
  };

  return (
    <div>
      <label className="sr-only" htmlFor={selectId}>
        Chain
      </label>
      <select
        className="border-border-strong w-full rounded-md border bg-white px-2 py-1 text-base"
        id={selectId}
        onChange={(event) => {
          void handleChange(event);
        }}
        value={wallet.account.chain.id}
      >
        {chains.some((c) => c.id === wallet.account.chain.id) ? null : (
          <option value={wallet.account.chain.id}>{wallet.account.chain.name} (current)</option>
        )}
        {chains.map((chain) => (
          <option key={chain.id} value={chain.id}>
            {chain.name}
          </option>
        ))}
      </select>
      {switchError === null ? null : (
        <p className="text-danger-accent mt-1 text-xs wrap-anywhere" role="alert">
          {switchError}
        </p>
      )}
    </div>
  );
};

const ConnectedWalletCard = ({ wallet }: { wallet: ConnectedWallet }) => {
  const active = useWallet();
  const { disconnect, requestAccounts, setActive } = useWalletManager();
  const balance = useBalance(wallet);
  const isActive = active?.connector.id === wallet.connector.id;
  const { switchChain } = wallet.connector;

  let balanceText: string;

  if (balance.status === "success") {
    balanceText = `${balance.data.formatted} ${balance.data.symbol}`;
  } else if (balance.status === "loading") {
    balanceText = "…";
  } else if (balance.status === "error") {
    balanceText = "error";
  } else {
    balanceText = "—";
  }

  return (
    <div className="border-border-default space-y-3 rounded-lg border bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {wallet.connector.icon !== undefined && wallet.connector.icon !== "" ? (
            <Image
              alt=""
              className="size-8 shrink-0 rounded object-cover"
              height={32}
              onError={hideBrokenImage}
              src={wallet.connector.icon}
              width={32}
            />
          ) : null}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="min-w-0 font-semibold wrap-anywhere">{wallet.connector.name}</h3>
              {isActive ? (
                <span className="bg-success-surface-hover text-success-foreground shrink-0 rounded-full px-2 py-0.5 text-xs font-medium">
                  active
                </span>
              ) : null}
            </div>
            <p className="text-foreground-muted text-xs">{wallet.account.chain.name}</p>
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {isActive ? null : (
            <button
              className="border-border-strong hover:bg-surface-subtle rounded-md border px-3 py-1.5 text-sm pointer-coarse:min-h-11"
              onClick={() => {
                setActive(wallet.connector.id);
              }}
              type="button"
            >
              Make active
            </button>
          )}
          <button
            className="border-border-strong hover:bg-surface-subtle rounded-md border px-3 py-1.5 text-sm pointer-coarse:min-h-11"
            onClick={() => {
              disconnect(wallet.connector.id);
            }}
            type="button"
          >
            Disconnect
          </button>
        </div>
      </div>
      <dl className="sm:grid-cols-wallet-detail grid gap-y-1.5 text-sm">
        <dt className="text-foreground-muted">Address</dt>
        <dd>
          <AccountPicker wallet={wallet} />
        </dd>
        <dt className="text-foreground-muted">Balance</dt>
        <dd className="font-mono text-xs break-all">{balanceText}</dd>
        {switchChain ? (
          <>
            <dt className="text-foreground-muted">Chain</dt>
            <dd>
              <ChainPicker switchChain={switchChain} wallet={wallet} />
            </dd>
          </>
        ) : null}
      </dl>
      {wallet.connector.requestAccounts ? (
        <button
          className="border-border-strong hover:bg-surface-subtle rounded-md border px-3 py-1.5 text-sm pointer-coarse:min-h-11"
          onClick={() => {
            void requestAccounts(wallet.connector.id);
          }}
          type="button"
        >
          Request more accounts
        </button>
      ) : null}
    </div>
  );
};

const ConnectedList = ({ wallets }: { wallets: ReadonlyArray<ConnectedWallet> }) => (
  <section>
    <h2 className="mb-3 flex items-center gap-2 font-semibold">
      Connected
      <span className="bg-surface-muted text-foreground-muted rounded-full px-2 py-0.5 font-mono text-xs tabular-nums">
        {wallets.length}
      </span>
    </h2>
    <ul className="space-y-3">
      {wallets.map((wallet) => (
        <li key={wallet.connector.id}>
          <ConnectedWalletCard wallet={wallet} />
        </li>
      ))}
    </ul>
  </section>
);

const StatusBar = ({ status }: { status: string }) => (
  <div className="text-foreground-subtle flex items-center gap-2 text-sm">
    <span className="font-medium">Status:</span>
    <output
      aria-live="polite"
      className="bg-surface-muted rounded-full px-2 py-0.5 font-mono text-xs"
    >
      {status}
    </output>
  </div>
);

const WalletBrandRow = ({ brand }: { brand: WalletGroup }) => {
  const { connect, connectingId } = useConnect();

  return (
    <div className="border-border-default rounded-lg border bg-white px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-3">
          {brand.icon !== undefined && brand.icon !== "" ? (
            <Image
              alt=""
              className="size-6 shrink-0 rounded object-cover"
              height={24}
              onError={hideBrokenImage}
              src={brand.icon}
              width={24}
            />
          ) : null}
          <span className="min-w-0 font-medium wrap-anywhere">{brand.name}</span>
        </span>
        <span className="ml-auto flex flex-wrap justify-end gap-2">
          {brand.adapters.map((adapter) => {
            const isConnecting = connectingId === adapter.id;

            return (
              <button
                aria-busy={isConnecting}
                aria-label={`${brand.name}, ${adapter.chainPlatform}`}
                className="border-border-strong hover:bg-surface-subtle min-h-11 rounded-md border px-2 py-1 font-mono text-xs uppercase disabled:opacity-50"
                disabled={isConnecting}
                key={adapter.id}
                onClick={() => {
                  connect(adapter.id);
                }}
                type="button"
              >
                {adapter.chainPlatform}
              </button>
            );
          })}
        </span>
      </div>
    </div>
  );
};

const subscribeToNothing = () => () => undefined;

const useIsClient = () =>
  useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );

const WalletPicker = ({
  available,
  hasConnected,
}: {
  available: ReadonlyArray<WalletAdapter>;
  hasConnected: boolean;
}) => {
  const isClient = useIsClient();

  if (available.length === 0 && !isClient) {
    return null;
  }

  if (available.length === 0 && !hasConnected) {
    return (
      <section className="border-border-default bg-surface-subtle rounded-lg border p-6">
        <h2 className="font-semibold">No wallets detected</h2>
        <p className="text-foreground-subtle mt-2 text-sm">
          Install a browser wallet to get started. Try{" "}
          <a
            className="text-info-accent underline"
            href="https://metamask.io/download"
            rel="noopener noreferrer"
            target="_blank"
          >
            MetaMask
          </a>{" "}
          (EVM) or{" "}
          <a
            className="text-info-accent underline"
            href="https://phantom.app/download"
            rel="noopener noreferrer"
            target="_blank"
          >
            Phantom
          </a>{" "}
          (Solana).
        </p>
      </section>
    );
  }

  if (available.length === 0) {
    return null;
  }

  const brands = groupByWallet(available);

  return (
    <section>
      <h2 className="mb-3 font-semibold">
        {hasConnected ? "Connect another" : "Available wallets"}
      </h2>
      <ul className="space-y-2">
        {brands.map((brand) => (
          <li key={brand.walletKey}>
            <WalletBrandRow brand={brand} />
          </li>
        ))}
      </ul>
    </section>
  );
};

const Content = () => {
  const status = useConnectionStatus();
  const { error } = useConnect();
  const connected = useConnectedWallets();
  const discovered = useDiscoveredWallets();

  const available = discovered.filter((d) => !connected.some((c) => c.connector.id === d.id));

  return (
    <div className="space-y-6">
      <StatusBar status={status} />
      {connected.length > 0 ? <ConnectedList wallets={connected} /> : null}
      <WalletPicker available={available} hasConnected={connected.length > 0} />
      {error ? (
        <p
          aria-live="assertive"
          className="border-danger-border bg-danger-surface text-danger-foreground rounded-md border p-3 text-sm wrap-anywhere"
          role="alert"
        >
          {error.kind}: {error.message}
        </p>
      ) : null}
    </div>
  );
};

const Page = () => (
  <>
    <a
      className="sr-only px-4 py-2 text-sm focus-visible:not-sr-only focus-visible:fixed focus-visible:top-4 focus-visible:left-4 focus-visible:z-50 focus-visible:rounded focus-visible:bg-white focus-visible:shadow"
      href="#main"
    >
      Skip to content
    </a>
    <main className="text-foreground-primary mx-auto max-w-2xl px-6 py-10 font-sans" id="main">
      <header className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight">butr · Next.js</h1>
        <p className="text-foreground-muted mt-1 text-sm">
          EVM-only manual wiring with <code>@usebutr/react</code> + <code>@usebutr/evm</code>.
          Discovery via EIP-6963; no SVM in the bundle.
        </p>
      </header>
      <Content />
    </main>
  </>
);

export default Page;
