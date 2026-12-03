import type { WalletGroup } from "@usebutr/core";
import { useConnect } from "@usebutr/react";
import type { SyntheticEvent } from "react";

const hideBrokenImage = (event: SyntheticEvent<HTMLImageElement>) => {
  event.currentTarget.hidden = true;
};

const WalletBrandRow = ({ brand }: { brand: WalletGroup }) => {
  const { connect, connectingId } = useConnect();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="flex min-w-0 items-center gap-3">
        {brand.icon !== undefined && brand.icon !== "" ? (
          <img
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
              aria-label={`${brand.name} (${adapter.chainPlatform})`}
              className="hover:border-brand hover:bg-brand/10 hover:text-brand-accent border-border-strong min-h-11 rounded-md border px-2 py-1 font-mono text-xs uppercase transition duration-150 ease-out disabled:opacity-50 motion-reduce:transition-none"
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
  );
};

export { WalletBrandRow, hideBrokenImage };
