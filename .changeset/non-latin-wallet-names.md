---
"@usebutr/adapter-kit": patch
"@usebutr/wallet-standard-shared": patch
---

Wallets named in a non-Latin script keep their own `walletKey` and Wallet Standard id. They used to collapse to an empty key, so `groupByWallet` merged them into one row and discovery dropped all but the first.
