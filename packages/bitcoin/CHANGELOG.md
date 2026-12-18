# @usebutr/bitcoin

## 5.0.1

### Patch Changes

- [#273](https://github.com/pedroapfilho/usebutr/pull/273) [`ac2f84e`](https://github.com/pedroapfilho/usebutr/commit/ac2f84e3dec08bf7840e89ede7689fb69fbdb848) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - Keep disconnects and account changes made during hydration or a wallet prompt. Retrying the same connector keeps the latest attempt's status. EVM and UniSat ignore stale event reads, Polkadot discards superseded extension sessions, and WalletConnect waits for teardown before pairing again.

  EVM and injected Bitcoin adapters reject overlapping transactions and network switches with `RequestPending` so another request cannot move a transaction to the wrong network.

- Updated dependencies [[`dbe87dd`](https://github.com/pedroapfilho/usebutr/commit/dbe87dd09a6a38d2363e4d6e628e64f11d67f844), [`ac2f84e`](https://github.com/pedroapfilho/usebutr/commit/ac2f84e3dec08bf7840e89ede7689fb69fbdb848)]:
  - @usebutr/adapter-kit@1.0.1
  - @usebutr/wallet-standard-shared@6.0.1
  - @usebutr/core@6.0.1

## 5.0.0

### Major Changes

- [#263](https://github.com/pedroapfilho/usebutr/pull/263) [`f0cde59`](https://github.com/pedroapfilho/usebutr/commit/f0cde595762c4f942171334408fb115c42949c25) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - Adapter building blocks get their own package, the routed chain target owns the current chain, `restore()` replaces `connect({ silent })`, and every adapter carries the key of the wallet it belongs to.

  **`@usebutr/adapter-kit` is new.** It holds what adapters are built from, so an app that only connects wallets no longer takes a major when those change.

  - `createAccountTarget`, `createRoutedChainTarget`, `createSwitchingChainTarget`, `createFixedChainTarget`, `createConnectorEmitter`, `sanitizeIcon` and `logWarn` moved from `@usebutr/core` to `@usebutr/adapter-kit`. Change the import; the names are the same.
  - `createRoutedChainTarget` takes `{ accounts, chains, chainsOf, emit, start, platform, wallet }` instead of `{ advertised, current, platform, wallet }`. It now holds the chain a call without `chain` goes to, translates between registry ids and the ids the transport names its chains by, and defines `switchChain` when more than one chain is reachable. `resolve(options)` returns the account and chain of one call, `accounts()` the accounts on the current chain, and `chain()` returns the transport's id for the chain, not the registry id.
  - Before a WalletConnect session exists, a call naming a configured chain rejects with `NotConnected` instead of `ChainMismatch`.

  **`restore()` replaces `connect({ silent: true })`.**

  - `Connector.connect` takes no options. `Connector.restore?: () => Promise<void>` is hydration's silent reconnect, defined only where a reconnect can succeed without a prompt.
  - Ledger and injected Polkadot adapters define no `restore`. Hydration reports their wallets in `dropped` with a `NotConnected` reason; before, a Ledger was reported as `Unknown`.
  - A hand-rolled adapter that read `options.silent` moves that branch into `restore`. One that rejected a silent connect deletes the branch.
  - `createFakeAdapter` fakes define `restore`. A test that overrode `connect` to fail a silent reconnect overrides `restore` instead.

  **Every adapter has a `walletKey`.**

  - `Connector.walletKey: string` is the same on every adapter of one wallet, across platforms and channels: `phantom` on its EIP-6963, Solana and Sui adapters. A hand-rolled adapter must set it: `toWalletKey(name)` from `@usebutr/adapter-kit`, or a literal.
  - `groupByWallet(adapters)` in `@usebutr/core` lists each wallet once as `{ adapters, icon, name, walletKey }`. It replaces grouping by name in your picker.
  - `autoDiscovery()` lists a wallet once per platform by its key, not by a normalized name.
  - butr no longer adds a platform to a wallet's name. The injected OKX Bitcoin adapter is named `OKX Wallet` (was `OKX Wallet (Bitcoin)`), and every adapter of a multi-namespace `createWalletConnectAdapters` call is named `WalletConnect` (was `WalletConnect (EVM)` and so on). Their ids are unchanged. Tell platforms apart by `chainPlatform`.
  - `EvmIdentity`, the first argument of `buildEvmAdapter` and `createEip1193Core`, requires `walletKey`.
  - `StoredPoolEntry` carries `walletKey`. Connections persisted by an earlier version lack it and are dropped on the first load, so each user reconnects once. A cookie or custom snapshot you build by hand needs the field.

  **The chain registry.**

  - `EVM_CHAINS_LIST`, `SVM_CHAINS_LIST`, `SUI_CHAINS_LIST`, `BITCOIN_CHAINS_LIST` and `POLKADOT_CHAINS_LIST` are removed. Use `CHAINS_BY_PLATFORM.evm` and so on.
  - `ChainBase` has an optional `nativeCurrency: { decimals, symbol }`, set on every registry chain. EVM `getBalance()` labels the native balance from it.

### Patch Changes

- [#244](https://github.com/pedroapfilho/usebutr/pull/244) [`d373ef9`](https://github.com/pedroapfilho/usebutr/commit/d373ef9056e9aaad3e12b92732f4c5fe8c839d55) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - Require zod ^4.6.7. Earlier 4.x releases can exhaust memory while validating oversized constrained collections (GHSA-mrhx-c7xc-m3w5).
- Updated dependencies [[`f0cde59`](https://github.com/pedroapfilho/usebutr/commit/f0cde595762c4f942171334408fb115c42949c25), [`0a72f02`](https://github.com/pedroapfilho/usebutr/commit/0a72f02b2f0373687c703146b905e06e13b9df68), [`d373ef9`](https://github.com/pedroapfilho/usebutr/commit/d373ef9056e9aaad3e12b92732f4c5fe8c839d55)]:
  - @usebutr/adapter-kit@1.0.0
  - @usebutr/core@6.0.0
  - @usebutr/wallet-standard-shared@6.0.0

## 4.0.0

### Major Changes

- [#241](https://github.com/pedroapfilho/usebutr/pull/241) [`4608394`](https://github.com/pedroapfilho/usebutr/commit/4608394e57870638d1f20e6556f4923166fffcae) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - The injected discovery functions are plain wallet sources that read `window`. `discoverEvmAdapters`, `discoverInjectedAdapter`, `discoverInjectedBitcoinAdapter`, `discoverLegacyBitcoinAdapter` and `discoverInjectedPolkadotAdapters` take only `onAdapter`.

  - The `target` option is gone from all five, along with `InjectedDiscoveryOptions`, `InjectedBitcoinDiscoveryOptions` and `InjectedPolkadotDiscoveryOptions`. Tests stub `window` instead.
  - `discoverInjectedPolkadotAdapters` loses `pollMs`; it reads `window.injectedWeb3` at once and again after 250 ms and 750 ms.
  - The `discoverEvmAdapters` callback no longer receives the EIP-6963 `info` as a second argument.

### Patch Changes

- [#241](https://github.com/pedroapfilho/usebutr/pull/241) [`4608394`](https://github.com/pedroapfilho/usebutr/commit/4608394e57870638d1f20e6556f4923166fffcae) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - - `buildEvmAdapter` takes an identity `{ icon?, id, name }` instead of EIP-6963 info, and `createEip1193Core` is every member it builds except `connect`, `disconnect` and `requestAccounts`. WalletConnect's EVM namespace builds on the core instead of stripping members off the injected adapter.
  - `createWalletStandardCore` returns `feature(name, method)`, which binds a feature and its call target to one name, in place of `resolveTarget(feature, options)`. A Wallet Standard adapter's `disconnect` and the WalletConnect session's now reject when the wallet's own disconnect fails; the manager already logs that.
  - Ledger Bitcoin's default derivation path follows `addressFormat` and the chain: `86'/1'/0'/0` for bech32m on testnet instead of `84'/0'/0'/0`, which the device refused.
  - sats-connect errors keep the wallet's error as `cause`, and injected Polkadot reports a connect that exposes no account as `NotConnected`.

- [#241](https://github.com/pedroapfilho/usebutr/pull/241) [`4608394`](https://github.com/pedroapfilho/usebutr/commit/4608394e57870638d1f20e6556f4923166fffcae) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - Each platform's chain facts have one source. `CHAIN_NAMESPACES` maps a platform to its CAIP-2 namespace and `DEFAULT_CHAINS` maps it to its mainnet, and every adapter reads them instead of restating the namespace string and the default chain.

  - The chain targets (`createAccountTarget`, `createRoutedChainTarget`, `createSwitchingChainTarget`, `createFixedChainTarget`) take `platform` instead of `namespace`: `createSwitchingChainTarget({ platform: "evm", … })`.
  - `createWalletStandardCore` takes `platform` instead of `chains`, `namespace` and `label`, and `preferredChainIds` defaults to the platform's mainnet.
  - `buildBalance(value, decimals, symbol)` builds a `Balance` with its `formatted` string, the rule EVM balances and the fake adapter already followed.
  - `logWarn` adds the `[butr]` prefix itself, and `logError` is no longer exported.
  - The chain targets resolve a chain named by an alias to its registry id, so a Solana cluster named by its genesis hash routes over WalletConnect as it already did over Wallet Standard.
  - A key the default storage cannot read loads as empty and is never written for the rest of the session; before, the first save deleted it. After a custom `load` rejects, the manager saves nothing for the session instead of overwriting the storage with the empty state that stood in for it.
  - `manager.requestAccounts` rejects with a `ConnectionError`, like `connect`.

- Updated dependencies [[`4608394`](https://github.com/pedroapfilho/usebutr/commit/4608394e57870638d1f20e6556f4923166fffcae), [`4608394`](https://github.com/pedroapfilho/usebutr/commit/4608394e57870638d1f20e6556f4923166fffcae)]:
  - @usebutr/wallet-standard-shared@5.0.0
  - @usebutr/core@5.0.0

## 3.0.1

### Patch Changes

- [#232](https://github.com/pedroapfilho/usebutr/pull/232) [`62e8f97`](https://github.com/pedroapfilho/usebutr/commit/62e8f9704692dbef6ad840e7c84a8906863b111a) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - Scope Wallet Standard account reads, events, and signing to each account's advertised chains and operation features. Mixed-platform wallets no longer expose foreign accounts through another platform's adapter, and unsupported account/chain pairs fail before reaching a signing feature.

  Adapter authors must replace separate `resolveAccount` and `resolveChainId` calls with `resolveTarget(feature, options)`, which returns `{ account, chain }` together. Use `toAccount(rawAccount)` to validate sign-in results on the current chain. Registry chain aliases remain supported.

- Updated dependencies [[`62e8f97`](https://github.com/pedroapfilho/usebutr/commit/62e8f9704692dbef6ad840e7c84a8906863b111a), [`62e8f97`](https://github.com/pedroapfilho/usebutr/commit/62e8f9704692dbef6ad840e7c84a8906863b111a), [`62e8f97`](https://github.com/pedroapfilho/usebutr/commit/62e8f9704692dbef6ad840e7c84a8906863b111a)]:
  - @usebutr/core@4.0.1
  - @usebutr/wallet-standard-shared@4.0.0

## 3.0.0

### Major Changes

- [#217](https://github.com/pedroapfilho/usebutr/pull/217) [`dbb5053`](https://github.com/pedroapfilho/usebutr/commit/dbb5053c9c6c31337cbe43b4eab6b423cbcf8702) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - Every adapter resolves the chain and account of a call through `@usebutr/core`'s chain targets, so the same refusal raises the same `ConnectionError` kind everywhere, before the wallet is asked.

  - Wallet Standard and WalletConnect adapters reject a chain the wallet does not advertise or the session did not approve with `ChainMismatch`, instead of a plain `Error` that `toConnectionError` classified as `Unknown`. A chain from another namespace rejects with `ChainMismatch` on every adapter.
  - An account the wallet does not expose rejects with `AccountNotExposed` on every adapter, and a wallet that exposes none with `NotConnected`.
  - Ledger EVM matches addresses case-insensitively, so a lowercase address of an exposed account no longer rejects.
  - Xverse treats its payment and ordinals addresses as one exposed set: `getAccounts()` lists both, payment first.
  - `subscribe` forwards the wallet's account list as is. An empty list now arrives as `accountsChanged` with no accounts instead of `disconnected`; the wallet manager treats both as a disconnect. Wallet Standard unregistering, a deleted WalletConnect session and an EIP-1193 `disconnect` still emit `disconnected`.

- [#217](https://github.com/pedroapfilho/usebutr/pull/217) [`dbb5053`](https://github.com/pedroapfilho/usebutr/commit/dbb5053c9c6c31337cbe43b4eab6b423cbcf8702) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - `autoDiscovery` now owns fallback deferral. It waits for Wallet Standard to load, then gives every channel 150 ms before it lists the fallback channels, and it matches wallets by platform and name.

  - A Bitcoin Wallet Standard wallet no longer hides Unisat, OKX or Xverse. A wallet on both channels, such as Xverse, lists once, even when the Wallet Standard import is slow.
  - A Polkadot extension that injects late lists once. A Wallet Standard Polkadot wallet is no longer hidden by an unrelated `injectedWeb3` extension.
  - `window.ethereum` and `window.btc` name no wallet, so they list only when their platform found nothing else.
  - Every platform shares one Wallet Standard subscription.

  Breaking changes:

  - `PlatformDiscoverer` and `evmDiscoverer`, `svmDiscoverer`, `suiDiscoverer`, `bitcoinDiscoverer` and `polkadotDiscoverer` are removed. Use `autoDiscovery(platforms)` or a package's `discover*Adapters` source.
  - `discoverWalletAdapters` and `DiscoverOptions` are removed from `@usebutr/wallets`. Use `autoDiscovery(platforms, options)`.
  - `discoverInjectedAdapter` and `discoverInjectedBitcoinAdapter` emit when subscribed. Their `settleMs`, `hasAnyEip6963Adapter` and `hasAnyWalletStandardAdapter` options are removed.
  - `window.btc` moved from `discoverInjectedBitcoinAdapter` to the new `discoverLegacyBitcoinAdapter`.
  - `discoverWalletStandard(onAdapter, build, loadModule)` is now `discoverWalletStandard(routes, { loadModule, onReady })`, where each route is `{ build, onAdapter }`.

  `autoDiscovery`, `discoverBitcoinAdapters` and `discoverPolkadotWalletStandardAdapters` accept a `loadModule` that replaces the `@wallet-standard/app` import.

### Minor Changes

- [#217](https://github.com/pedroapfilho/usebutr/pull/217) [`dbb5053`](https://github.com/pedroapfilho/usebutr/commit/dbb5053c9c6c31337cbe43b4eab6b423cbcf8702) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - Add `@usebutr/bitcoin/message`. `bitcoinMessageText(message, wallet)` turns message bytes into the text Unisat, OKX, `window.btc`, Xverse and WalletConnect sign, decoding strictly and keeping a byte-order mark. Bytes that are not valid UTF-8 now reject before the wallet is asked. Unisat and Xverse used to sign a lossy decoding, and WalletConnect signed the message's base64, while all three reported the original bytes as `signedMessage`. Wallet Standard and Ledger still sign any bytes as they are.

### Patch Changes

- Updated dependencies [[`dbb5053`](https://github.com/pedroapfilho/usebutr/commit/dbb5053c9c6c31337cbe43b4eab6b423cbcf8702), [`dbb5053`](https://github.com/pedroapfilho/usebutr/commit/dbb5053c9c6c31337cbe43b4eab6b423cbcf8702), [`dbb5053`](https://github.com/pedroapfilho/usebutr/commit/dbb5053c9c6c31337cbe43b4eab6b423cbcf8702), [`dbb5053`](https://github.com/pedroapfilho/usebutr/commit/dbb5053c9c6c31337cbe43b4eab6b423cbcf8702), [`dbb5053`](https://github.com/pedroapfilho/usebutr/commit/dbb5053c9c6c31337cbe43b4eab6b423cbcf8702), [`dbb5053`](https://github.com/pedroapfilho/usebutr/commit/dbb5053c9c6c31337cbe43b4eab6b423cbcf8702), [`dbb5053`](https://github.com/pedroapfilho/usebutr/commit/dbb5053c9c6c31337cbe43b4eab6b423cbcf8702), [`dbb5053`](https://github.com/pedroapfilho/usebutr/commit/dbb5053c9c6c31337cbe43b4eab6b423cbcf8702)]:
  - @usebutr/wallet-standard-shared@3.0.0
  - @usebutr/core@4.0.0

## 2.0.1

### Patch Changes

- [#208](https://github.com/pedroapfilho/usebutr/pull/208) [`488fe13`](https://github.com/pedroapfilho/usebutr/commit/488fe13fe9cddb99ff6c5d60f798140e6ac4076f) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - Bump runtime dependency ranges to the current non-major line.
- Updated dependencies [[`488fe13`](https://github.com/pedroapfilho/usebutr/commit/488fe13fe9cddb99ff6c5d60f798140e6ac4076f)]:
  - @usebutr/core@3.0.1
  - @usebutr/wallet-standard-shared@2.0.1

## 2.0.0

### Major Changes

- [#203](https://github.com/pedroapfilho/usebutr/pull/203) [`1263f86`](https://github.com/pedroapfilho/usebutr/commit/1263f8666afd43b4f7dbf8df1763709c3edf09d9) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - Adapters now say what they can do by having the method: `capabilities` is gone, and an optional method (`sendTx`, `signMessage`, `getBalance`, `switchChain`, …) exists only when it works for that wallet. No adapter returns a placeholder balance or a receipt that stays pending anymore.

  - `sendTx(tx, { account, chain })` replaces `sendTx` and `sendTxToChain`, and `signMessage`, `signTransaction` and `getBalance` take options objects. `chain` is a `ChainBase`. An adapter either routes the call to that chain, switches the wallet to it, or rejects; none ignores it.
  - An `account` the wallet does not expose now rejects instead of signing with the first account. `chain.name` is the chain's name, never the wallet's.
  - `getAccounts()` resolves the active account first. `getAccount` and `switchAccount` are removed.
  - `getSigner()` resolves a tagged `WalletSigner` (`eip1193`, `wallet-standard`, `walletconnect`, `ledger-*`, …), so it can be narrowed with `switch (signer.kind)` instead of cast.
  - `createWalletManager(config, { initialState })` owns discovery, hydration and persistence, and works without React. `config.sources` replaces the `discovery`, `connectors` and `createConnector` props. `fromAdapters` registers WalletConnect, Ledger and hand-built adapters, which now also appear in `useDiscoveredWallets()`.
  - `WalletManagerProvider` takes `config` and `initialState`. `useSigner(wallet)` and `useBalance(wallet, { token, account })` take the wallet entry itself, and id-taking hooks read the active wallet only when the id is omitted (`null` reads none). The hooks are `useWalletManager`, `useWalletState`, `useConnect`, `useWallet`, `useSelectedWallet` (now typed per platform), `useAccounts`, `useConnectionStatus`, `useIsHydrated`, `useIsReconnecting`, `useDiscoveredWallets`, `useConnectedWallets`, the `…ByPlatform` groupings, `useBalance` and `useSigner`.
  - `manager.connect()` and `useConnect().connectAsync()` resolve the `ConnectedWallet` and reject with a `ConnectionError`, now an `Error` subclass with a `kind` and a new `WalletNotFound` kind. `useConnect().connect()` never rejects: the failure lands in its `error`.
  - `WalletPersistence` is `load()` / `save(state)`, and `createWalletStorage` replaces `new WalletStorage`. Storage keys are unchanged.
  - Chain registries (`EVM_CHAINS`, `SVM_CHAINS`, …, `CHAINS_BY_PLATFORM`) move to `@usebutr/core`, and `BITCOIN_CHAINS` gains `testnet4`. `@usebutr/wallets` loads every platform's signer kinds, so an app that imports only it can narrow `signer.kind`.
  - `@usebutr/react` requires React 19, which its `use()` call already needed.
  - WalletConnect requests on Solana, Sui and Bitcoin now carry their chain, so they no longer fall through to the first namespace in a multi-namespace session. Solana takes `SVM_CHAINS` chains and maps them to the genesis-hash ids WalletConnect sessions use.
  - Ledger's Solana `signTransaction` returns the full signed transaction, Sui signs the intent message, and Bitcoin `signMessage` returns a BIP-137 signature.
  - `@usebutr/testing`'s fake adapter resolves a `signer` you pass instead of registering a test-only signer kind.
  - `setAccount` selects an exposed account without changing any account's chain. Unknown accounts are ignored; chain changes come from the adapter.
  - WalletConnect EVM events use the namespace in `session_event`, including empty account lists that end the connection. Local chain switches still update the manager.
  - Failed persistence saves wait for every key write to finish before reporting failure, so delayed writes cannot overwrite a later disconnect.
  - `@usebutr/svm/transaction` provides the shared legacy/v0 signing codec used by Ledger and WalletConnect, with consistent layout and signature validation.

  See the migration guide at https://docs.usebutr.com/migration.

### Patch Changes

- [#199](https://github.com/pedroapfilho/usebutr/pull/199) [`5d1f234`](https://github.com/pedroapfilho/usebutr/commit/5d1f23403263f7a1f8a48be061727972fe749b5f) Thanks [@pedroapfilho](https://github.com/pedroapfilho)! - Raise the zod dependency floor to 4.6.1.
- Updated dependencies [[`1263f86`](https://github.com/pedroapfilho/usebutr/commit/1263f8666afd43b4f7dbf8df1763709c3edf09d9), [`5d1f234`](https://github.com/pedroapfilho/usebutr/commit/5d1f23403263f7a1f8a48be061727972fe749b5f)]:
  - @usebutr/core@3.0.0
  - @usebutr/wallet-standard-shared@2.0.0

## 1.1.2

### Patch Changes

- Updated dependencies [[`bc5b58c`](https://github.com/pedroapfilho/usebutr/commit/bc5b58cd87601be38dbb77a14e16eaaa36e8f012), [`bc5b58c`](https://github.com/pedroapfilho/usebutr/commit/bc5b58cd87601be38dbb77a14e16eaaa36e8f012)]:
  - @usebutr/wallet-standard-shared@1.0.0
  - @usebutr/core@2.0.1

## 1.1.1

### Patch Changes

- Updated dependencies [302ae4a]
  - @usebutr/wallet-standard-shared@0.5.1

## 1.1.0

### Minor Changes

- 9b1caa2: Correctness pass across the storage, hydration and connector layers. Several of
  these change observable behaviour; the ones worth knowing about before upgrading:

  **Breaking**

  - `SuiWallet.signTransaction` now returns `{ bytes, signature }` instead of
    `Uint8Array`. Sui's `executeTransactionBlock` needs both, and each connector
    previously returned a different half, so the old value could not be broadcast
    and a consumer could not tell which half they held. SVM and Bitcoin keep their
    single-`Uint8Array` shape.
  - `@usebutr/svm`'s `sendTx` returns the signature base58-encoded, matching the
    WalletConnect namespace, the Ledger app, Solana explorers and
    `getSignatureStatuses`. It previously returned base64.
  - `@usebutr/sui`'s feature input types drop the `string` arm from
    `transaction`; wallets only ever accepted the `toJSON()` form. Strings and BCS
    bytes are now wrapped for you, so `sendTx` accepts strictly more than before.

  **Behaviour fixes**

  - `WalletStorage.setPool` and `removePoolEntry` could self-deadlock on a corrupt
    pool payload, leaving `connectWallet` unresolved and every later pool write
    jammed for the page's life. Both are fixed, and `readWalletSnapshot` now shares
    one codec with `WalletStorage` so the server and client decodes cannot drift.
  - A seeded (SSR) entry whose silent reconnect failed used to stay in the pool
    backed by a placeholder connector forever, so `useSigner`/`useBalance`
    reported an error and `useConnectionStatus` reported `"reconnecting"`
    permanently. Those entries are now dropped.
  - `useSigner` and `useBalance` stay `idle` for a wallet that is still
    reconnecting instead of surfacing a placeholder rejection as `status: "error"`.
  - `useConnectionStatus` lets a live `"connecting"`/`"error"` take precedence over
    the derived `"reconnecting"`, so an in-flight attempt and a connection error
    are no longer hidden. New `useIsReconnecting(connectorId?)` answers the
    per-wallet question directly.
  - A background restore no longer writes the connect-attempt status or steals
    `activeConnectorId`, and a superseded `CONNECT_FAILED` no longer overwrites the
    current attempt.
  - An externally-disconnected connector is now torn down, not just dropped from
    the pool, so a cached adapter is not reused while still holding a session.
  - EVM: a malformed provider response is treated as absent rather than `""`, which
    previously produced chain `eip155:0`, zero-length signatures, empty transaction
    hashes and a confident `0 ETH`. `switchChain` gained the same-chain
    short-circuit `sendTxToChain` already had.
  - WalletConnect: accounts carry their own chain instead of all being stamped with
    the active one, so a multi-chain session no longer returns a wrong-chain
    address. One pairing now covers every configured namespace, the pairing URI
    survives a reconnect, and concurrent connects share one pairing.
  - Bitcoin: the sats-connect (Xverse) adapter honours `silent`, so a reload no
    longer triggers an unsolicited approval prompt, and exposes the payment address
    as its single account instead of also presenting the ordinals address as
    spendable.
  - Polkadot: the injected adapter actually delivers events to subscribers,
    `switchChain` notifies like its Wallet Standard sibling, and chain resolution
    prefers the mainnets rather than whatever the wallet listed first.
  - Ledger: the device session is committed atomically, so a locked device no
    longer leaves an open transport that reports itself connected, and concurrent
    connects open one transport.
  - SVM: `sendTxToChain` submits to the chain you asked for instead of the
    adapter's current one, and rejects a chain the wallet does not advertise.
  - `@usebutr/svm`'s `switchChain` capability now counts only `solana:` chains, so
    a multi-namespace wallet no longer advertises a method that always throws.

  **Testing**

  - `createFakePersistence` is now the real `WalletStorage` over memory drivers
    rather than a parallel implementation, so it inherits upsert semantics,
    validation and JSON round-tripping. Two divergences are fixed as a result:
    `setPool` upserts rather than replaces, and `clearAll` leaves the
    user-disconnected flag alone.
  - `createFakeConnectedWallet` rejects being given both an `adapter` and explicit
    `addresses`/`accounts`, a combination whose halves could disagree.

### Patch Changes

- Updated dependencies [9b1caa2]
  - @usebutr/wallet-standard-shared@0.5.0
  - @usebutr/core@2.0.0

## 1.0.1

### Patch Changes

- Updated dependencies [8ecaf89]
  - @usebutr/core@1.1.0
  - @usebutr/wallet-standard-shared@0.4.1

## 1.0.0

### Major Changes

- f0a5116: **Breaking:** the `platform` field is gone from the `PlatformDiscoverer` type in `@usebutr/core`, and from the `evmDiscoverer`, `svmDiscoverer`, `suiDiscoverer`, `bitcoinDiscoverer` and `polkadotDiscoverer` objects that implement it. Nothing read it: the aggregator keys discoverers by `ChainPlatform` in its own registry, so the field only restated the key.

  Migration: read the platform from the `KNOWN_DISCOVERERS` key in `@usebutr/wallets` (`Object.entries(KNOWN_DISCOVERERS)`), or from `adapter.chainPlatform` on a discovered adapter. Custom `PlatformDiscoverer` implementations must drop the `platform` property; keeping it is now an excess-property error.

- f0a5116: **Breaking:** `slugify` is no longer exported from `@usebutr/svm`, `@usebutr/sui` or `@usebutr/bitcoin`. Each package exported a one-argument wrapper that only bound a platform prefix onto the canonical two-argument helper, so three names shadowed one implementation.

  Migration: import `slugify` from `@usebutr/wallet-standard-shared` and pass the platform prefix as the first argument. `slugify(name)` from `@usebutr/svm` becomes `slugify("svm", name)`; the `@usebutr/sui` prefix is `"sui"` and the `@usebutr/bitcoin` prefix is `"btc"`. Adapter ids are byte-for-byte the same.

### Patch Changes

- 7887cf0: Resolve capabilities through `buildWalletCapabilities` from `@usebutr/wallet-standard-shared` instead of a per-package copy of the same object literal. Resolver names, input types and returned flags are unchanged. The injected Polkadot profile now derives its chain count from `POLKADOT_CHAINS_LIST` rather than asserting `switchChain: true` directly; the result is the same.
- 7887cf0: Move each package's `discover*Adapters` function next to the adapter builder it wraps and drop the single-function `wallet-standard.ts` module. The functions are still exported from the package root under the same names; only an internal file boundary went away.
- Updated dependencies [7887cf0]
- Updated dependencies [7887cf0]
- Updated dependencies [f0a5116]
- Updated dependencies [f0a5116]
- Updated dependencies [7887cf0]
  - @usebutr/core@1.0.0
  - @usebutr/wallet-standard-shared@0.4.0

## 0.2.7

### Patch Changes

- efe4550: Share the session plumbing behind the Wallet Standard and WalletConnect CAIP adapters. `@usebutr/wallet-standard-shared` now exports `createWalletStandardCore`, which the Bitcoin, Polkadot, Sui and SVM adapters build on; the WalletConnect Bitcoin, Sui and SVM namespaces share an equivalent CAIP core. Every package's public API is unchanged. The one visible difference is a dev-console warning: a failed SVM disconnect now logs `[butr] SVM Wallet Standard disconnect threw:` instead of `[butr] Wallet Standard disconnect threw:`.
- Updated dependencies [efe4550]
- Updated dependencies [4467a5e]
  - @usebutr/wallet-standard-shared@0.3.0
  - @usebutr/core@0.5.0

## 0.2.6

### Patch Changes

- 99eaef0: Restore guards that the type-aware lint pass narrowed away.

  - `@usebutr/bitcoin`: the sats-connect `getAccounts` reader dropped its optional
    chain on the RPC payload. The declared shape is an assertion over an untyped
    bridge, so a wallet answering without a `result` threw a `TypeError` instead
    of reporting no accounts.
  - `@usebutr/walletconnect`: the Sui and Solana signing paths treated an
    empty-string `transaction` / `transactionBytes` / `bytes` field as a real
    value and decoded it to zero bytes. They now fall through to the signature
    path (Sui `signPersonalMessage`) or the original message, matching the
    previous truthiness checks.
  - `@usebutr/ledger`: the unknown-platform rejection lost the platform name from
    its message, which is the only detail that made the error actionable.

- Updated dependencies [c1309ee]
  - @usebutr/core@0.4.2
  - @usebutr/wallet-standard-shared@0.2.6

## 0.2.5

### Patch Changes

- 937dfae: Bump runtime dependency floors (`@wallet-standard/app` 1.1.1, `@ledgerhq/*` latest minors, `@walletconnect/universal-provider` 2.23.10) and modernize public type declarations from method signatures to property function types (oxlint `method-signature-style`). Type-level only — no runtime behavior change.
- Updated dependencies [937dfae]
  - @usebutr/core@0.4.1
  - @usebutr/wallet-standard-shared@0.2.5

## 0.2.4

### Patch Changes

- a46eecd: Ship unminified ESM so downstream bundlers (Vite/esbuild dep pre-bundling) process the package correctly; fixes a ReferenceError in consumer dev servers. The consuming app minifies once at its own build.
- Updated dependencies [b5322ae]
- Updated dependencies [d5f32c7]
- Updated dependencies [a46eecd]
- Updated dependencies [3f26776]
  - @usebutr/core@0.4.0
  - @usebutr/wallet-standard-shared@0.2.4

## 0.2.3

### Patch Changes

- Updated dependencies [886ee1d]
  - @usebutr/core@0.3.0
  - @usebutr/wallet-standard-shared@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [db5d7e9]
  - @usebutr/core@0.2.2
  - @usebutr/wallet-standard-shared@0.2.2

## 0.2.1

### Patch Changes

- f846e77: Wallet-announced icons are trimmed of surrounding whitespace on ingestion. Some wallets ship data-URI icons with a leading newline, which strict consumers reject — Next.js's `<Image>` throws because `src` must not start with a control character. `@usebutr/core` exports a `sanitizeIcon` helper; the EIP-6963 and Wallet Standard adapters apply it, and an all-whitespace icon now resolves to `undefined` rather than a blank string.
- Updated dependencies [f846e77]
  - @usebutr/core@0.2.1
  - @usebutr/wallet-standard-shared@0.2.1

## 0.2.0

### Minor Changes

- b77a477: Shared Wallet Standard protocol types (`WalletStandardWallet`, `WalletStandardWalletAccount`, `WalletStandardAppModule`, `WalletsApp`, `StandardConnectFeature`, `StandardDisconnectFeature`, `StandardEventsFeature`, `StandardEventsListener`) are imported from `@usebutr/wallet-standard-shared` directly — they are no longer re-exported from `@usebutr/svm`, `@usebutr/sui`, or `@usebutr/bitcoin`. Platform-specific feature shapes still ship from their own packages.

  `@usebutr/svm` adapter ids are now platform-prefixed (`wallet-standard:svm-<slug>`), consistent with the `sui-` and `btc-` prefixes. `slugify` in `@usebutr/wallet-standard-shared` requires a non-empty platform prefix.

### Patch Changes

- Updated dependencies [b77a477]
- Updated dependencies [b77a477]
  - @usebutr/core@0.2.0
  - @usebutr/wallet-standard-shared@0.2.0
