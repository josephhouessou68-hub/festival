import json
import urllib.request
from Crypto.Hash import keccak

with open("deployment_mdf26.json", "r", encoding="utf-8") as f:
    deploy_info = json.load(f)

with open("wallets_mdf26.json", "r", encoding="utf-8") as f:
    wallets = json.load(f)

RPC_URL = deploy_info["rpcUrl"]
CONTRACT_ADDRESS = deploy_info["contractAddress"]


def rpc_call(method: str, params: list):
    payload = json.dumps({
        "jsonrpc": "2.0",
        "method": method,
        "params": params,
        "id": 1,
    }).encode("utf-8")
    req = urllib.request.Request(
        RPC_URL,
        data=payload,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req) as resp:
        result = json.loads(resp.read().decode("utf-8"))
    if "error" in result:
        raise RuntimeError(f"Erreur RPC {method}: {result['error']}")
    return result["result"]


def get_selector(signature: str) -> str:
    k = keccak.new(digest_bits=256)
    k.update(signature.encode("utf-8"))
    return k.hexdigest()[:8]


def enc_uint256(val: int) -> str:
    return val.to_bytes(32, "big").hex()


def enc_address(addr: str) -> str:
    return addr.lower().replace("0x", "").rjust(64, "0")


def main():
    print(f"Verification du contrat : {CONTRACT_ADDRESS}\n")

    # 1. Verification des compteurs par categorie via tiers(uint256)
    tiers_selector = get_selector("tiers(uint256)")
    tier_names = {1: "REGULAR", 2: "PREMIUM", 3: "VIP", 4: "APEX SALON", 5: "STAFF"}
    total_minted_onchain = 0

    print("=== 1. STOCKS MINTES ON-CHAIN ===")
    for tier_id, name in tier_names.items():
        data = "0x" + tiers_selector + enc_uint256(tier_id)
        res = rpc_call("eth_call", [{"to": CONTRACT_ADDRESS, "data": data}, "latest"])
        raw = bytes.fromhex(res[2:])

        # Struct TicketTier: offset_name (0..32), maxSupply (32..64), minted (64..96), isTransferable (96..128)
        max_supply = int.from_bytes(raw[32:64], "big")
        minted = int.from_bytes(raw[64:96], "big")
        total_minted_onchain += minted

        statut = "OK" if minted == max_supply else "INCOMPLET"
        print(f"  Tier {tier_id} ({name:<10}) : {minted:>5} / {max_supply:<5} [{statut}]")

    print(f"\n  TOTAL ON-CHAIN : {total_minted_onchain} / 30000 billets NFT\n")

    # 2. Verification du solde ERC-1155 balanceOf(address,uint256) sur 1 wallet par categorie
    print("=== 2. VERIFICATION D'ECHANTILLONS DE WALLETS ===")
    balance_selector = get_selector("balanceOf(address,uint256)")
    samples = [
        (0, 1, "REGULAR"),        # Index 1
        (23750, 2, "PREMIUM"),    # Index 23751
        (26750, 3, "VIP"),        # Index 26751
        (29750, 4, "APEX SALON"), # Index 29751
        (29850, 5, "STAFF"),      # Index 29851
    ]

    for idx_zero, tier_id, label in samples:
        w = wallets[idx_zero]
        addr = w["address"]
        serial = w["serial_number"]

        data = "0x" + balance_selector + enc_address(addr) + enc_uint256(tier_id)
        res = rpc_call("eth_call", [{"to": CONTRACT_ADDRESS, "data": data}, "latest"])
        balance = int(res, 16)

        print(f"  Index {idx_zero + 1:<5} | {serial} | {label:<10} | {addr} -> Solde NFT = {balance}")


if __name__ == "__main__":
    main()
