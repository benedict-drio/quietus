#!/usr/bin/env python3
"""Run real approve -> pull -> revoke loops against the deployed contracts and record each one.

    python3 -I contracts/script/loop.py [count] [--second-pull] [--chain base|unichain] [--token <address>]

Per loop: the wallet approves the spender, the spender pulls 10 tokens, and we wait for the
wallet's own Revoked event (the callback ordered by QuietusReactive on Lasna) and for the
reactive contract's Discharged acknowledgement. With --second-pull, the spender then sends a
real second transferFrom with a fixed gas limit, so the refusal is a mined, reverted tx.

Each loop is appended as one JSON line to docs/evidence/loops.jsonl. Latency is measured on
Base Sepolia's own clock: pull block -> revoke block, in blocks and in block-timestamp seconds.
"""

import json
import os
import subprocess
import sys
import time
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEPLOY = json.load(open(os.path.join(ROOT, "contracts", "deployments", "testnet.json")))
OUT = os.path.join(ROOT, "docs", "evidence", "loops.jsonl")


def load_env():
    env = {}
    for line in open(os.path.join(ROOT, ".env")):
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env[k] = v
    return env


ENV = load_env()
CHAINS = {
    "base": (84532, "base-sepolia", ENV["BASE_SEPOLIA_RPC"], "baseSepolia"),
    "unichain": (1301, "unichain-sepolia", ENV["UNICHAIN_SEPOLIA_RPC"], "unichainSepolia"),
}
_arg = sys.argv[sys.argv.index("--chain") + 1] if "--chain" in sys.argv else "base"
CHAIN, CHAIN_NAME, BASE, _prefix = CHAINS[_arg]  # BASE = the destination chain's RPC
LASNA = ENV["LASNA_RPC"]
WALLET, SPENDER = DEPLOY["wallet"], ENV["SPENDER_ADDR"]
TOKEN = sys.argv[sys.argv.index("--token") + 1] if "--token" in sys.argv else DEPLOY[_prefix + "TestErc20"]
RC = DEPLOY["reactive"]
PROXY = DEPLOY[_prefix + "CallbackProxy"]


def rpc(url, method, params):
    req = urllib.request.Request(
        url,
        data=json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode(),
        headers={"content-type": "application/json", "user-agent": "quietus-loop"},
    )
    for attempt in range(5):
        try:
            res = json.load(urllib.request.urlopen(req, timeout=30))
            if "error" in res:
                raise RuntimeError(res["error"])
            return res["result"]
        except Exception:
            if attempt == 4:
                raise
            time.sleep(1 + attempt)


def cast(*args):
    return subprocess.run(["cast", *args], capture_output=True, text=True)


def send(pk, to, sig, *args, gas=None):
    cmd = ["send", to, sig, *args, "--private-key", pk, "--rpc-url", BASE, "--json"]
    if gas:
        cmd += ["--gas-limit", str(gas)]
    r = cast(*cmd)
    out = r.stdout.strip()
    if not out:
        raise RuntimeError(r.stderr.strip()[:300])
    return json.loads(out)


def call(rpc_url, to, sig, *args):
    r = cast("call", to, sig, *args, "--rpc-url", rpc_url)
    if r.returncode:
        raise RuntimeError(r.stderr.strip()[:300])
    return r.stdout.strip().split()[0]


def block_ts(url, n):
    return int(rpc(url, "eth_getBlockByNumber", [hex(n), False])["timestamp"], 16)


def wait(desc, fn, timeout=120, every=0.4):
    start = time.time()
    while time.time() - start < timeout:
        v = fn()
        if v:
            return v
        time.sleep(every)
    raise TimeoutError(f"timed out waiting for {desc}")


def topic(sig):
    return cast("keccak", sig).stdout.strip()


REVOKED = topic("Revoked(address,address)")
REQUESTED = topic("RevokeRequested(uint256,address,address,address,uint256,uint8)")
DISCHARGED = topic("Discharged(uint256,address,address,uint256)")
CALLBACK_FAILURE = topic("CallbackFailure(address,bytes)")
pad = lambda a: "0x" + a.lower().replace("0x", "").rjust(64, "0")


def lasna_logs(t0, from_block):
    head = int(rpc(LASNA, "eth_blockNumber", []), 16)
    return rpc(LASNA, "eth_getLogs", [{"address": RC, "topics": [t0, pad(hex(CHAIN))], "fromBlock": hex(from_block), "toBlock": hex(head)}])


def one_loop(second_pull):
    key = call(LASNA, RC, "key(uint256,address,address)(bytes32)", str(CHAIN), TOKEN, SPENDER)
    lasna_start = int(rpc(LASNA, "eth_blockNumber", []), 16)

    approve = send(ENV["WALLET_PK"], TOKEN, "approve(address,uint256)", SPENDER, str(100 * 10**18))
    wait("arming on Lasna", lambda: call(LASNA, RC, "isArmed(bytes32)(bool)", key) == "true")

    pull = send(ENV["SPENDER_PK"], TOKEN, "transferFrom(address,address,uint256)", WALLET, SPENDER, str(10 * 10**18))
    pull_block = int(pull["blockNumber"], 16)

    def revoked():
        logs = rpc(BASE, "eth_getLogs", [{"address": WALLET, "topics": [REVOKED, pad(TOKEN), pad(SPENDER)], "fromBlock": hex(pull_block), "toBlock": "latest"}])
        return logs[0] if logs else None

    rv = wait("Revoked at the wallet", revoked)
    revoke_block = int(rv["blockNumber"], 16)
    allowance = call(BASE, TOKEN, "allowance(address,address)(uint256)", WALLET, SPENDER)

    def requested():
        for l in lasna_logs(REQUESTED, lasna_start):
            # data: wallet, originTxHash, attempt
            if int(l["data"][2 + 64 : 2 + 128], 16) == int(pull["transactionHash"], 16):
                return l
        return None

    req = wait("RevokeRequested on Lasna", requested, timeout=60)
    dis = wait("Discharged on Lasna", lambda: next((l for l in lasna_logs(DISCHARGED, int(req["blockNumber"], 16)) if l["topics"][3] == pad(SPENDER)), None), timeout=60)

    # Every request Lasna made for this outflow (attempt 1, and any Cron retries), and any delivery
    # that failed at the destination proxy before the revoke landed.
    attempts = [l for l in lasna_logs(REQUESTED, lasna_start) if int(l["data"][2 + 64 : 2 + 128], 16) == int(pull["transactionHash"], 16)]
    failures = rpc(BASE, "eth_getLogs", [{"address": PROXY, "topics": [CALLBACK_FAILURE, pad(WALLET)], "fromBlock": hex(pull_block), "toBlock": hex(revoke_block)}])

    rec = {
        "chain": CHAIN_NAME,
        "erc20": TOKEN,
        "requests": [{"lasnaTx": l["transactionHash"], "attempt": int(l["data"][2 + 128 : 2 + 192], 16)} for l in attempts],
        "failedDeliveries": [f["transactionHash"] for f in failures],
        "approveTx": approve["transactionHash"],
        "approveBlock": int(approve["blockNumber"], 16),
        "pullTx": pull["transactionHash"],
        "pullBlock": pull_block,
        "lasnaReactionTx": req["transactionHash"],
        "lasnaReactionBlock": int(req["blockNumber"], 16),
        "revokeTx": rv["transactionHash"],
        "revokeBlock": revoke_block,
        "lasnaAckTx": dis["transactionHash"],
        "blocks": revoke_block - pull_block,
        "seconds": block_ts(BASE, revoke_block) - block_ts(BASE, pull_block),
        "allowanceAfter": allowance,
    }

    if second_pull:
        r = cast("send", TOKEN, "transferFrom(address,address,uint256)", WALLET, SPENDER, "1", "--private-key", ENV["SPENDER_PK"],
                 "--rpc-url", BASE, "--gas-limit", "120000", "--json")
        out = (r.stdout or "").strip()
        receipt = json.loads(out) if out.startswith("{") else None
        if receipt is None:
            # cast may refuse to print a failed receipt as JSON; read the hash from its error text.
            import re
            m = re.search(r"0x[0-9a-fA-F]{64}", r.stderr or "")
            receipt = rpc(BASE, "eth_getTransactionReceipt", [m.group(0)]) if m else None
        rec["secondPullTx"] = receipt["transactionHash"] if receipt else None
        rec["secondPullStatus"] = int(receipt["status"], 16) if receipt else None

    rec["recordedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    return rec


def main():
    count = int(next((a for a in sys.argv[1:] if a.isdigit() and len(a) < 4), "1"))
    second = "--second-pull" in sys.argv
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    for i in range(count):
        rec = one_loop(second and i == count - 1)
        with open(OUT, "a") as f:
            f.write(json.dumps(rec) + "\n")
        if rec.get("secondPullTx"):
            rp = os.path.join(ROOT, "contracts", "deployments", "refusals.json")
            refs = json.load(open(rp))
            refs["refusals"].append({"chain": rec["chain"], "tx": rec["secondPullTx"]})
            json.dump(refs, open(rp, "w"), indent=2)
        print(f"loop {i + 1}/{count}: pull {rec['pullTx'][:10]}… -> revoke {rec['revokeTx'][:10]}… "
              f"{rec['blocks']} blocks, {rec['seconds']} s, allowance {rec['allowanceAfter']}"
              + (f", second pull status {rec.get('secondPullStatus')} {rec.get('secondPullTx')}" if "secondPullTx" in rec else ""))


if __name__ == "__main__":
    main()
