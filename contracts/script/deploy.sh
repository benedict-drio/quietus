#!/usr/bin/env bash
# Deploy Quietus to Reactive Lasna + Base Sepolia and delegate the protected wallet.
#
#   contracts/script/deploy.sh            # Lasna + Base Sepolia; skips anything already recorded
#   UNICHAIN=1 contracts/script/deploy.sh # also Unichain Sepolia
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
# Retry a command a few times: public RPCs are load-balanced and a lagging node can answer
# "nonce too low" right after the previous transaction.
retry() { local n; for n in 1 2 3 4; do if out=$("$@"); then printf '%s' "$out"; return 0; fi; sleep 3; done; return 1; }
put() { [ -n "$2" ] || { echo "refusing to record an empty $1: the step before it failed" >&2; exit 1; }; python3 -I -c 'import json,sys;p=sys.argv[1];d=json.load(open(p));d[sys.argv[2]]=sys.argv[3];json.dump(d,open(p,"w"),indent=2);open(p,"a").write("\n")' "$OUT" "$1" "$2"; echo "  $1 = $2"; }
deployed_to() { python3 -I -c 'import json,sys;print(json.load(sys.stdin)["deployedTo"])'; }
tx_hash() { python3 -I -c 'import json,sys;print(json.load(sys.stdin)["transactionHash"])'; }

put wallet "$WALLET_ADDR"
put lasnaChainId 5318007
put baseSepoliaChainId 84532
put unichainSepoliaChainId 1301

if [ -z "$(get reactive)" ]; then
  echo "-> QuietusReactive on Lasna (watches Base Sepolia + Unichain Sepolia; funded with 2 lREACT)"
  # --constructor-args must come last: it swallows every value after it.
  put reactive "$(retry forge create src/QuietusReactive.sol:QuietusReactive --broadcast --value 2ether \
    --private-key "$DEPLOYER_PK" --rpc-url "$LASNA_RPC" --json \
    --constructor-args "$WALLET_ADDR" "[84532,1301]" | deployed_to)"
fi
RC=$(get reactive)

# One destination chain: delegate, test ERC-20, gas, the wallet's 7702 delegation, and the
# prepaid callback reserve. Keys are prefixed per chain (baseSepolia*, unichainSepolia*).
destination() {
  local P=$1 RPC=$2 PROXY=$3 NAME=$4
  put "${P}CallbackProxy" "$PROXY"

  if [ -z "$(get ${P}Delegate)" ]; then
    echo "-> QuietusDelegate on $NAME"
    put "${P}Delegate" "$(retry forge create src/QuietusDelegate.sol:QuietusDelegate --broadcast \
      --private-key "$DEPLOYER_PK" --rpc-url "$RPC" --json \
      --constructor-args "$PROXY" "$RC" | deployed_to)"
  fi
  local DELEGATE; DELEGATE=$(get ${P}Delegate)

  if [ -z "$(get ${P}TestErc20)" ]; then
    echo "-> QuietusTestToken on $NAME"
    put "${P}TestErc20" "$(retry forge create src/demo/TestToken.sol:QuietusTestToken --broadcast \
      --private-key "$DEPLOYER_PK" --rpc-url "$RPC" --json | deployed_to)"
  fi
  local TOKEN; TOKEN=$(get ${P}TestErc20)

  if [ -z "$(get ${P}WalletFundedTx)" ] && { [ "$P" != baseSepolia ] || [ -z "$(get walletFundedTx)" ]; }; then
    echo "-> gas for the wallet and the spender on $NAME, test tokens for the wallet"
    put "${P}WalletFundedTx" "$(retry cast send "$WALLET_ADDR" --value 0.01ether --private-key "$DEPLOYER_PK" --rpc-url "$RPC" --json | tx_hash)"
  fi
  if [ -z "$(get ${P}SpenderFundedTx)" ] && { [ "$P" != baseSepolia ] || [ -z "$(get walletFundedTx)" ]; }; then
    put "${P}SpenderFundedTx" "$(retry cast send "$SPENDER_ADDR" --value 0.005ether --private-key "$DEPLOYER_PK" --rpc-url "$RPC" --json | tx_hash)"
  fi
  if [ -z "$(get ${P}MintTx)" ] && { [ "$P" != baseSepolia ] || [ -z "$(get walletFundedTx)" ]; }; then
    put "${P}MintTx" "$(retry cast send "$TOKEN" "mint(address,uint256)" "$WALLET_ADDR" 1000000000000000000000000 --private-key "$DEPLOYER_PK" --rpc-url "$RPC" --json | tx_hash)"
  fi

  if [ -z "$(get ${P}DelegationTx)" ]; then
    echo "-> the wallet delegates to QuietusDelegate on $NAME (EIP-7702, self-sponsored)"
    put "${P}DelegationTx" "$(echo y | retry cast send "$WALLET_ADDR" --auth "$DELEGATE" --private-key "$WALLET_PK" --rpc-url "$RPC" --json | tx_hash)"
  fi
  local CODE EXPECTED
  EXPECTED="0xef0100$(echo "${DELEGATE#0x}" | tr 'A-F' 'a-f')"
  for _ in 1 2 3 4 5 6 7 8 9 10; do  # a lagging RPC node can still report the old code
    CODE=$(cast code "$WALLET_ADDR" --rpc-url "$RPC"); [ "$CODE" = "$EXPECTED" ] && break; sleep 2
  done
  [ "$CODE" = "$EXPECTED" ] || { echo "wallet code on $NAME: $CODE != $EXPECTED"; exit 1; }
  echo "  wallet code on $NAME: $CODE (delegated)"

  if [ -z "$(get ${P}ReserveTx)" ]; then
    echo "-> prepay callback fees for the wallet on the $NAME proxy"
    put "${P}ReserveTx" "$(retry cast send "$PROXY" "depositTo(address)" "$WALLET_ADDR" --value 0.005ether --private-key "$DEPLOYER_PK" --rpc-url "$RPC" --json | tx_hash)"
  fi
}

destination baseSepolia "$BASE_SEPOLIA_RPC" "$BASE_SEPOLIA_CALLBACK_PROXY" "Base Sepolia"
if [ "${UNICHAIN:-0}" = 1 ]; then
  destination unichainSepolia "$UNICHAIN_SEPOLIA_RPC" "$UNICHAIN_SEPOLIA_CALLBACK_PROXY" "Unichain Sepolia"
fi
echo "done: $OUT"
