# E-006 · A failed revoke is retried until it lands (2026-12-02)

Token: QuietusSlowRevokeToken `0xFc8F4a20E1F2c769e6b9B7a2676511f8c6B6c94B` (Base Sepolia), a test ERC-20 that refuses a zero-approval for 8 s after a pull, so the first revoke genuinely fails.

1. Pull: [0xf84de9f4…](https://base-sepolia.blockscout.com/tx/0xf84de9f4cad997607855cd2ae1e47c220441e91add574594e179754658c5ad16)
2. Lasna request, attempt 1: [0x0861796b…](https://lasna.reactscan.net/tx/0x0861796b046559f769e3d7ee1d775b442cb49fa3a949550d8de7c9af81d96095)
3. Delivery fails at the Base Sepolia callback proxy (`CallbackFailure` for the wallet): [0xff095cd4…](https://base-sepolia.blockscout.com/tx/0xff095cd45616ce5cbde03891ef33921b5acacdc5f79041c783e41b7709c64770)
4. No `Revoked` acknowledgement, so on a Cron10 tick Lasna requests attempt 2: [0x420e9a8f…](https://lasna.reactscan.net/tx/0x420e9a8f3570408799bebefa0b04fbdbea24c0576ac5ad37936afa7514e58a9b)
5. Revoke lands in the wallet: [0x3cb67ecd…](https://base-sepolia.blockscout.com/tx/0x3cb67ecdf3893435ac861bf8b417ffb28f8df92515360968bb8bd889a9990293), 28 s (138 blocks) after the pull; allowance 0
6. Acknowledged on Lasna (`Discharged`): [0xe83f9cb7…](https://lasna.reactscan.net/tx/0xe83f9cb71bca73f9d4b742c675553fbddbf4beb8c26fc7d566c50e1ddbfa3f34)

Receipts: `docs/evidence/E-006/`. Re-run: `python3 -I contracts/script/loop.py 1 --token 0xFc8F4a20E1F2c769e6b9B7a2676511f8c6B6c94B`.
