import { readLastState } from "@/lib/last-read";
import { ADDRESSES } from "@/lib/chain";
import { SignatureLive } from "./signature-live";
import { SealUnbroken } from "./seal-unbroken";

// Server half: reads the last real discharge, so the seal is in the first HTML response, broken.
export async function Signature() {
  const last = await readLastState();
  if (!last.value) return <SealUnbroken readAt={last.readAt} />;
  return (
    <SignatureLive d={last.value} blockSeconds={last.blockSeconds} readAt={last.readAt} explorer={last.explorer}
      walletAddress={ADDRESSES.wallet}
      testToken={ADDRESSES.testTokens.includes(last.value.token.address.toLowerCase())}
    />
  );
}
