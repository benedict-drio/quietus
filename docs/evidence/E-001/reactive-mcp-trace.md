**CALLBACK_NOT_POSTED** (cannot_prove) — Reaction succeeded; callback problem: No delivery result for the callback (log 1) to Base Sepolia, and no CallbackPosted event exists on this network in the last 30,000 blocks: results are not being posted back, so delivery cannot be read from Reactive.
- [sequencing] SEQUENCED_CARRIED (proven): Origin block 65670206 was processed in Reactive block 9628332; the log was carried for reaction (it matched an active subscriber then).
  - rnk_getBlockSequences 9628332: row with the origin tx and log index
- [reaction] REACTED (proven): react() succeeded and requested 1 callback(s).
  - reactive tx 0x78c7b87069135e694a57a8e77f01e1905087be9c3a664b086e5873bf24464a13: block 9628332, gasUsed 91251 (https://lasna.reactscan.net/tx/0x78c7b87069135e694a57a8e77f01e1905087be9c3a664b086e5873bf24464a13)
- [callback] GAS_BUDGET (likely): Of gasLimit 300000, about 145800 reaches the target (proxy overhead 130000, intrinsic ~24200).
- [callback] DEST_FUNDING (proven): Recipient on Base Sepolia (84532) now: debt 0 native, reserves 0.0029993358486 native at proxy 0x476F44b11F5C942c58f4c8E3d0300E5710743585.
- [delivery] CALLBACK_NOT_POSTED (cannot_prove): No delivery result for the callback (log 1) to Base Sepolia, and no CallbackPosted event exists on this network in the last 30,000 blocks: results are not being posted back, so delivery cannot be read from Reactive.
  - getCallbacks 0x78c7b87069135e694a57a8e77f01e1905087be9c3a664b086e5873bf24464a13: empty
- [delivery] NO_FAILURE_SEEN (cannot_prove): No CallbackFailure for 0x92E82EcB3Cc16fb4230109EFC15aC69Ac557EA53 at the Base Sepolia proxy in blocks 65670152-65670347: the callback either succeeded or was never delivered. Check the recipient's own events.
Limits:
- The type of the first callback parameter was not verified; pass functionSignature to check it.
