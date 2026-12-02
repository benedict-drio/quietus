#!/usr/bin/env bash
# Deploy Quietus to Reactive Lasna + Base Sepolia and delegate the protected wallet.
#
#   contracts/script/deploy.sh            # every step; skips any already recorded
#
# Reads keys from the repo's .env (gitignored). Writes every address and tx hash to
# contracts/deployments/testnet.json, which the app and the loop harness read.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ../.env; set +a

OUT=deployments/testnet.json
mkdir -p deployments
[ -f "$OUT" ] || echo '{}' > "$OUT"
get() { python3 -I -c 'import json,sys;d=json.load(open(sys.argv[1]));print(d.get(sys.argv[2],""))' "$OUT" "$1"; }
put() { python3 -I -c 'import json,sys;p=sys.argv[1];d=json.load(open(p));d[sys.argv[2]]=sys.argv[3];json.dump(d,open(p,"w"),indent=2);open(p,"a").write("\n")' "$OUT" "$1" "$2"; echo "  $1 = $2"; }
deployed_to() { python3 -I -c 'import json,sys;print(json.load(sys.stdin)["deployedTo"])'; }
tx_hash() { python3 -I -c 'import json,sys;print(json.load(sys.stdin)["transactionHash"])'; }

put wallet "$WALLET_ADDR"
put lasnaChainId 5318007
put baseSepoliaChainId 84532
put unichainSepoliaChainId 1301
put baseSepoliaCallbackProxy "$BASE_SEPOLIA_CALLBACK_PROXY"

if [ -z "$(get reactive)" ]; then
  echo "-> QuietusReactive on Lasna (watches Base Sepolia + Unichain Sepolia; funded with 2 lREACT)"
  # --constructor-args must come last: it swallows every value after it.
  put reactive "$(forge create src/QuietusReactive.sol:QuietusReactive --broadcast --value 2ether \
    --private-key "$DEPLOYER_PK" --rpc-url "$LASNA_RPC" --json \
    --constructor-args "$WALLET_ADDR" "[84532,1301]" | deployed_to)"
fi
RC=$(get reactive)

if [ -z "$(get baseSepoliaDelegate)" ]; then
  echo "-> QuietusDelegate on Base Sepolia"
  put baseSepoliaDelegate "$(forge create src/QuietusDelegate.sol:QuietusDelegate --broadcast \
    --private-key "$DEPLOYER_PK" --rpc-url "$BASE_SEPOLIA_RPC" --json \
    --constructor-args "$BASE_SEPOLIA_CALLBACK_PROXY" "$RC" | deployed_to)"
fi
DELEGATE=$(get baseSepoliaDelegate)

if [ -z "$(get baseSepoliaTestErc20)" ]; then
  echo "-> QuietusTestToken on Base Sepolia"
  put baseSepoliaTestErc20 "$(forge create src/demo/TestToken.sol:QuietusTestToken --broadcast \
    --private-key "$DEPLOYER_PK" --rpc-url "$BASE_SEPOLIA_RPC" --json | deployed_to)"
fi
TOKEN=$(get baseSepoliaTestErc20)

if [ -z "$(get walletFundedTx)" ]; then
  echo "-> gas for the wallet and the spender, test tokens for the wallet"
  put walletFundedTx "$(cast send "$WALLET_ADDR" --value 0.01ether --private-key "$DEPLOYER_PK" --rpc-url "$BASE_SEPOLIA_RPC" --json | tx_hash)"
  cast send "$SPENDER_ADDR" --value 0.005ether --private-key "$DEPLOYER_PK" --rpc-url "$BASE_SEPOLIA_RPC" >/dev/null
  cast send "$TOKEN" "mint(address,uint256)" "$WALLET_ADDR" 1000000000000000000000000 --private-key "$DEPLOYER_PK" --rpc-url "$BASE_SEPOLIA_RPC" >/dev/null
fi

if [ -z "$(get baseSepoliaDelegationTx)" ]; then
  echo "-> the wallet delegates to QuietusDelegate (EIP-7702, self-sponsored)"
  put baseSepoliaDelegationTx "$(echo y | cast send "$WALLET_ADDR" --auth "$DELEGATE" --private-key "$WALLET_PK" --rpc-url "$BASE_SEPOLIA_RPC" --json | tx_hash)"
fi
CODE=$(cast code "$WALLET_ADDR" --rpc-url "$BASE_SEPOLIA_RPC")
EXPECTED="0xef0100$(echo "${DELEGATE#0x}" | tr 'A-F' 'a-f')"
[ "$CODE" = "$EXPECTED" ] || { echo "wallet code $CODE != $EXPECTED"; exit 1; }
echo "  wallet code: $CODE (delegated)"

if [ -z "$(get baseSepoliaReserveTx)" ]; then
  echo "-> prepay callback fees for the wallet on the Base Sepolia proxy"
  put baseSepoliaReserveTx "$(cast send "$BASE_SEPOLIA_CALLBACK_PROXY" "depositTo(address)" "$WALLET_ADDR" --value 0.005ether --private-key "$DEPLOYER_PK" --rpc-url "$BASE_SEPOLIA_RPC" --json | tx_hash)"
fi
echo "done: $OUT"
