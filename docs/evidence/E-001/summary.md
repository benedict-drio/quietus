# E-001 Spike loop on Base Sepolia + Reactive Lasna (2026-11-30)

- Approve (owner -> spender, 100 SPK): 0x9479cc5e33eba9b365830175dad3acf63fb34cbd9b407c08644d4a4519cd7cfb block 65670178
- Pull (spender transferFrom 10 SPK): 0x566295e159557f74efb0547bf5a3687fddd76de09fb4f0c5c448995bb8c6bd97 block 65670206 ts 1796055910
- Lasna reaction: 0x78c7b87069135e694a57a8e77f01e1905087be9c3a664b086e5873bf24464a13 block 9628332 (react ok, 1 callback requested)
- Callback (Revoked at owner wallet, via proxy): 0x6f50a885f140c9f95b43cc32905e5dc829de3ead017fdba46506976cbe439d5a block 65670211 ts 1796055911  to=0x476f44b11f5c942c58f4c8e3d0300e5710743585 from=0xf9f61c1d3325e2d4abb55dd9e0db84f7a0d914b0 status=0x1
- Pull -> revoke: 5 blocks, 1 s on Base Sepolia's clock
