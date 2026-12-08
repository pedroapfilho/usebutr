import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import type { ConnectedWallet } from "@usebutr/core";
import { bytesToBase58, SVM_CHAINS } from "@usebutr/core";
import {
  useConnect,
  useDiscoveredWallets,
  useSelectedWallet,
  useSigner,
  useWalletManager,
} from "@usebutr/react";
import type { SolanaSignAndSendTransactionFeature, SolanaSignMessageFeature } from "@usebutr/svm";
import { findAccount, getFeature } from "@usebutr/wallet-standard-shared";
import { useEffect, useMemo, useState } from "react";

const DEVNET = "https://api.devnet.solana.com";
const BURN_ADDRESS = new PublicKey("11111111111111111111111111111111");

const connection = new Connection(DEVNET, "confirmed");

const formatError = (error: Error | string): string => {
  if (error instanceof Error) {
    return error.message;
  }

  return error;
};

const Row = ({ children, label }: { children: React.ReactNode; label: string }) => (
  <div className="border-border-default flex items-baseline gap-3 rounded-lg border bg-white p-4">
    <span className="text-foreground-muted w-28 shrink-0 text-xs font-medium tracking-wide uppercase">
      {label}
    </span>
    <span className="text-foreground-primary text-sm">{children}</span>
  </div>
);

const Connected = ({
  onDisconnect,
  wallet,
}: {
  onDisconnect: () => void;
  wallet: ConnectedWallet<"svm">;
}) => {
  const signer = useSigner(wallet);
  const [balance, setBalance] = useState<string>("…");
  const [signature, setSignature] = useState<string | null>(null);
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Signing goes through the wallet's own Wallet Standard features, which
  // butr hands over as the raw wallet; web3.js only builds and reads.
  const walletStd = signer.data?.kind === "wallet-standard" ? signer.data.wallet : null;

  const signerError =
    signer.status === "error"
      ? formatError(signer.error instanceof Error ? signer.error : String(signer.error))
      : null;

  const shownError = errorMsg ?? signerError;

  const publicKey = useMemo(
    () => new PublicKey(wallet.account.walletAddress),
    [wallet.account.walletAddress],
  );

  useEffect(() => {
    // SAFETY: the effect cleanup sets this after the await; TypeScript cannot see writes from closures
    let cancelled = false as boolean;
    void (async () => {
      try {
        const lamports = await connection.getBalance(publicKey);

        if (!cancelled) {
          setBalance(`${lamports / LAMPORTS_PER_SOL} SOL`);
        }
      } catch (error) {
        if (!cancelled) {
          setBalance("error");
        }

        console.warn("getBalance failed:", error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [publicKey]);

  const handleSign = async () => {
    if (!walletStd) {
      return;
    }

    setErrorMsg(null);

    try {
      const feature = getFeature<SolanaSignMessageFeature>(
        walletStd,
        "solana:signMessage",
        "signMessage",
      );

      if (feature === undefined) {
        throw new Error("Wallet does not advertise solana:signMessage");
      }

      const message = new TextEncoder().encode("Hello from butr + @solana/web3.js");
      const account = findAccount(walletStd.accounts, wallet.account.walletAddress);

      if (account === undefined) {
        throw new Error("Wallet does not expose the active account");
      }

      const outputs = await feature.signMessage({ account, message });
      const output = outputs.at(0);

      if (output === undefined) {
        throw new Error("signMessage returned no outputs");
      }

      setSignature(bytesToBase58(output.signature));
    } catch (error) {
      setErrorMsg(formatError(error instanceof Error ? error : String(error)));
    }
  };

  const handleSendTx = async () => {
    if (!walletStd) {
      return;
    }

    setErrorMsg(null);

    try {
      const tx = new Transaction().add(
        SystemProgram.transfer({
          fromPubkey: publicKey,
          lamports: 0,
          toPubkey: BURN_ADDRESS,
        }),
      );

      const { blockhash } = await connection.getLatestBlockhash();
      tx.recentBlockhash = blockhash;
      tx.feePayer = publicKey;

      const feature = getFeature<SolanaSignAndSendTransactionFeature>(
        walletStd,
        "solana:signAndSendTransaction",
        "signAndSendTransaction",
      );

      if (feature === undefined) {
        throw new Error("Wallet does not advertise solana:signAndSendTransaction");
      }

      const account = findAccount(walletStd.accounts, wallet.account.walletAddress);

      if (account === undefined) {
        throw new Error("Wallet does not expose the active account");
      }

      const serialised = tx.serialize({ requireAllSignatures: false });

      const outputs = await feature.signAndSendTransaction({
        account,
        chain: SVM_CHAINS.devnet.id,
        transaction: new Uint8Array(serialised),
      });

      const output = outputs.at(0);

      if (output === undefined) {
        throw new Error("signAndSendTransaction returned no outputs");
      }

      setTxSignature(bytesToBase58(output.signature));
    } catch (error) {
      setErrorMsg(formatError(error instanceof Error ? error : String(error)));
    }
  };

  return (
    <section className="space-y-4">
      <div className="border-success-border bg-success-surface flex items-center justify-between gap-3 rounded-lg border p-4">
        <div className="min-w-0">
          <p className="text-success-foreground text-xs font-medium tracking-wide uppercase">
            Connected
          </p>
          <p className="text-foreground-primary font-mono text-sm wrap-anywhere">
            {wallet.connector.name}
          </p>
          <p className="text-foreground-muted font-mono text-xs break-all">
            {wallet.account.walletAddress}
          </p>
        </div>
        <button
          className="border-border-strong hover:bg-surface-subtle shrink-0 rounded-md border bg-white px-3 py-1.5 text-sm pointer-coarse:min-h-11"
          onClick={onDisconnect}
          type="button"
        >
          Disconnect
        </button>
      </div>
      <Row label="Network">Solana Devnet (via web3.js Connection)</Row>
      <Row label="Balance">{balance}</Row>
      <div className="flex flex-wrap gap-2">
        <button
          className="border-border-strong hover:bg-surface-subtle rounded-md border bg-white px-3 py-1.5 text-sm disabled:opacity-50 pointer-coarse:min-h-11"
          disabled={!walletStd}
          onClick={() => {
            void handleSign();
          }}
          type="button"
        >
          Sign &quot;Hello from butr + @solana/web3.js&quot;
        </button>
        <button
          className="border-border-strong hover:bg-surface-subtle rounded-md border bg-white px-3 py-1.5 text-sm disabled:opacity-50 pointer-coarse:min-h-11"
          disabled={!walletStd}
          onClick={() => {
            void handleSendTx();
          }}
          type="button"
        >
          Send 0 SOL to System Program
        </button>
      </div>
      {signature !== null && signature !== "" ? (
        <Row label="Signature">
          <code className="font-mono text-xs break-all">{signature}</code>
        </Row>
      ) : null}
      {txSignature !== null && txSignature !== "" ? (
        <Row label="Tx signature">
          <a
            className="text-info-accent font-mono text-xs break-all hover:underline"
            href={`https://explorer.solana.com/tx/${txSignature}?cluster=devnet`}
            rel="noreferrer noopener"
            target="_blank"
          >
            {txSignature}
          </a>
        </Row>
      ) : null}
      {shownError !== null && shownError !== "" ? (
        <p className="border-danger-border bg-danger-surface text-danger-foreground rounded-md border p-3 text-sm wrap-anywhere">
          {shownError}
        </p>
      ) : null}
    </section>
  );
};

const Content = () => {
  const active = useSelectedWallet("svm");
  const { connect } = useConnect();
  const { disconnect } = useWalletManager();
  const discovered = useDiscoveredWallets();

  if (!active) {
    return (
      <section className="space-y-3">
        <h2 className="font-semibold">Available wallets</h2>
        {discovered.length === 0 ? (
          <p className="text-foreground-muted text-sm">
            No Wallet Standard wallets detected. Install Phantom, Solflare, or Backpack and refresh.
          </p>
        ) : (
          <ul className="space-y-2">
            {discovered.map((wallet) => (
              <li key={wallet.id}>
                <button
                  className="border-border-default hover:bg-surface-subtle flex w-full items-center gap-3 rounded-lg border bg-white px-4 py-3 text-left"
                  onClick={() => {
                    connect(wallet.id);
                  }}
                  type="button"
                >
                  {wallet.icon !== undefined && wallet.icon !== "" ? (
                    <img
                      alt=""
                      className="size-6 shrink-0 rounded object-cover"
                      height={24}
                      src={wallet.icon}
                      width={24}
                    />
                  ) : null}
                  <span className="min-w-0 font-medium wrap-anywhere">{wallet.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  return (
    <Connected
      onDisconnect={() => {
        disconnect(active.connector.id);
      }}
      wallet={active}
    />
  );
};

const App = () => (
  <>
    <a
      className="sr-only px-4 py-2 text-sm focus-visible:not-sr-only focus-visible:fixed focus-visible:top-4 focus-visible:left-4 focus-visible:z-50 focus-visible:rounded focus-visible:bg-white focus-visible:shadow"
      href="#main"
    >
      Skip to content
    </a>
    <main className="text-foreground-primary mx-auto max-w-2xl px-6 py-10 font-sans" id="main">
      <header className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight">butr + @solana/web3.js</h1>
        <p className="text-foreground-muted mt-1 text-sm">
          butr discovers Solana Wallet Standard wallets and manages the connection.{" "}
          <code>@solana/web3.js</code> provides <code>Connection</code> for chain reads and the{" "}
          <code>Transaction</code>/<code>SystemProgram</code> builders; signing + sending flow
          through the wallet&apos;s native Wallet Standard features.
        </p>
        <p className="border-warning-border bg-warning-surface text-warning-foreground-strong mt-3 rounded-md border p-3 text-xs">
          <strong>Legacy.</strong> <code>@solana/web3.js</code> v1 is in maintenance mode. For new
          apps, prefer framework-kit (<code>demo-with-solana-framework-kit</code>), gill (
          <code>demo-with-gill</code>), or <code>@solana/kit</code> (
          <code>demo-with-solana-kit</code>).
        </p>
      </header>
      <Content />
    </main>
  </>
);

export { App };
