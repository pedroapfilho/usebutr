---
"@usebutr/adapter-kit": patch
"@usebutr/testing": patch
"@usebutr/core": patch
"@usebutr/evm": patch
"@usebutr/bitcoin": patch
"@usebutr/polkadot": patch
"@usebutr/walletconnect": patch
---

Keep disconnects and account changes made during hydration or a wallet prompt. Retrying the same connector keeps the latest attempt's status. EVM and UniSat ignore stale event reads, Polkadot discards superseded extension sessions, and WalletConnect waits for teardown before pairing again.

EVM and injected Bitcoin adapters reject overlapping transactions and network switches with `RequestPending` so another request cannot move a transaction to the wrong network.
