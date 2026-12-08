import { useConnect } from "@usebutr/react";
import { useEffect, useState } from "react";
import { renderSVG } from "uqr";

import { clearPairingUri, usePairingUri } from "./pairing-store";
import { useModalDialog } from "./use-modal-dialog";

const COPY_LABELS = { copied: "Copied", failed: "Copy failed", idle: "Copy URI" };

const PairingDialog = () => {
  const uri = usePairingUri();
  const { connectingId } = useConnect();
  const [copyStatus, setCopyStatus] = useState<"copied" | "failed" | "idle">("idle");

  const open = uri !== null;

  useEffect(() => {
    if (uri !== null && connectingId === null) {
      clearPairingUri();
    }
  }, [connectingId, uri]);

  const dialogRef = useModalDialog(open);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog === null) {
      return undefined;
    }

    const handleClose = () => {
      clearPairingUri();
      setCopyStatus("idle");
    };

    dialog.addEventListener("close", handleClose);

    return () => {
      dialog.removeEventListener("close", handleClose);
    };
  }, [dialogRef]);

  const handleCopy = async () => {
    if (uri === null) {
      return;
    }

    try {
      await navigator.clipboard.writeText(uri);
      setCopyStatus("copied");
    } catch (error) {
      console.error("[demo] failed to copy pairing URI:", error);
      setCopyStatus("failed");
    }
  };

  const qrSrc =
    uri === null ? null : `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(uri))}`;

  return (
    <dialog
      aria-label="WalletConnect pairing"
      aria-modal="true"
      className="border-border-default bg-surface-base size-dialog m-auto rounded-xl border p-0 shadow-xl backdrop:bg-black/40 backdrop:backdrop-blur-sm open:flex open:flex-col"
      closedby="any"
      ref={dialogRef}
    >
      <div className="border-border-faint flex items-center justify-between border-b px-5 py-4">
        <h2 className="font-semibold">Scan with your wallet</h2>
        <button
          aria-label="Close dialog"
          className="text-foreground-disabled hover:bg-surface-muted hover:text-foreground-secondary rounded p-1 pointer-coarse:size-11"
          onClick={clearPairingUri}
          type="button"
        >
          ✕
        </button>
      </div>
      <div className="flex flex-col items-center gap-4 p-5">
        {qrSrc !== null && qrSrc !== "" ? (
          <img
            alt="WalletConnect pairing QR code"
            className="border-border-faint size-56 rounded-lg border"
            height={224}
            src={qrSrc}
            width={224}
          />
        ) : null}
        <button
          className="border-border-strong hover:bg-surface-subtle min-h-11 min-w-24 rounded-md border px-3 py-1.5 text-sm"
          onClick={() => {
            void handleCopy();
          }}
          type="button"
        >
          {COPY_LABELS[copyStatus]}
        </button>
        <p aria-live="polite" className="text-foreground-muted text-center text-xs">
          Scan the code with a WalletConnect-compatible mobile wallet, or copy the URI into a
          desktop wallet.
        </p>
      </div>
    </dialog>
  );
};

export { PairingDialog };
