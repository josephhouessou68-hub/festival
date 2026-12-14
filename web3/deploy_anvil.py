import json
import time
import urllib.request
from Crypto.Hash import keccak

RPC_URL = "http://127.0.0.1:8545"
COMPILED_FILE = "MadForBounceTicket_compiled.json"
WALLETS_FILE = "wallets_mdf26.json"
BATCH_SIZE = 100

OWNER_ADDRESS = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"    # Compte #0 Anvil
SCANNER_ADDRESS = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"  # Compte #1 Anvil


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


def wait_for_receipt(tx_hash: str):
    while True:
        receipt = rpc_call("eth_getTransactionReceipt", [tx_hash])
        if receipt is not None:
            if receipt.get("status") != "0x1":
                raise RuntimeError(f"Transaction echouee : {tx_hash}")
            return receipt
        time.sleep(0.05)


def get_selector(signature: str) -> bytes:
    k = keccak.new(digest_bits=256)
    k.update(signature.encode("utf-8"))
    return k.digest()[:4]


def enc_uint256(val: int) -> bytes:
    return val.to_bytes(32, "big")


def enc_address(addr: str) -> bytes:
    return bytes.fromhex(addr.lower().replace("0x", "")).rjust(32, b"\x00")


def enc_string(text: str) -> bytes:
    raw = text.encode("utf-8")
    padded_len = ((len(raw) + 31) // 32) * 32
    return enc_uint256(len(raw)) + raw.ljust(padded_len, b"\x00")


def enc_string_array(items: list[str]) -> bytes:
    n = len(items)
    encoded_items = [enc_string(s) for s in items]
    offsets = []
    current_offset = n * 32
    for item_bytes in encoded_items:
        offsets.append(enc_uint256(current_offset))
        current_offset += len(item_bytes)
    return enc_uint256(n) + b"".join(offsets) + b"".join(encoded_items)


def enc_address_array(items: list[str]) -> bytes:
    return enc_uint256(len(items)) + b"".join(enc_address(a) for a in items)


def enc_uint256_array(items: list[int]) -> bytes:
    return enc_uint256(len(items)) + b"".join(enc_uint256(v) for v in items)


def get_tier_id_by_index(index: int) -> int:
    if 1 <= index <= 23750:
        return 1  # REGULAR (23 750)
    if 23751 <= index <= 26750:
        return 2  # PREMIUM (3 000)
    if 26751 <= index <= 29750:
        return 3  # VIP (3 000)
    if 29751 <= index <= 29850:
        return 4  # APEX SALON (100)
    if 29851 <= index <= 30000:
        return 5  # STAFF (150)
    raise ValueError(f"Index hors limites : {index}")


def main():
    with open(COMPILED_FILE, "r", encoding="utf-8") as f:
        compiled = json.load(f)
    bytecode = compiled["bytecode"]

    print("1. Deploiement du smart contract sur Anvil...")
    uri_arg = enc_uint256(32) + enc_string("https://madforbounce.bj{id}.json")
    deploy_data = "0x" + bytecode + uri_arg.hex()

    tx_hash = rpc_call("eth_sendTransaction", [{
        "from": OWNER_ADDRESS,
        "data": deploy_data,
        "gas": hex(6_000_000),
    }])
    receipt = wait_for_receipt(tx_hash)
    contract_address = receipt["contractAddress"]
    print(f"   Contrat deploye : {contract_address}")

    print("2. Autorisation du terminal scanner...")
    scanner_data = (
        get_selector("setScanner(address,bool)")
        + enc_address(SCANNER_ADDRESS)
        + enc_uint256(1)
    )
    tx_scanner = rpc_call("eth_sendTransaction", [{
        "from": OWNER_ADDRESS,
        "to": contract_address,
        "data": "0x" + scanner_data.hex(),
        "gas": hex(200_000),
    }])
    wait_for_receipt(tx_scanner)
    print(f"   Scanner autorise : {SCANNER_ADDRESS}")

    with open(WALLETS_FILE, "r", encoding="utf-8") as f:
        wallets = json.load(f)

    total = len(wallets)
    total_batches = (total + BATCH_SIZE - 1) // BATCH_SIZE
    mint_selector = get_selector("mintAndRegisterBatch(string[],address[],uint256[])")

    print(f"3. Mint de {total} billets NFT en {total_batches} lots...")
    for i in range(0, total, BATCH_SIZE):
        batch = wallets[i : i + BATCH_SIZE]
        serials = [w["serial_number"] for w in batch]
        addresses = [w["address"] for w in batch]
        tier_ids = [
            get_tier_id_by_index(w.get("index", i + idx + 1))
            for idx, w in enumerate(batch)
        ]

        enc_s = enc_string_array(serials)
        enc_a = enc_address_array(addresses)
        enc_t = enc_uint256_array(tier_ids)

        offset_s = 96
        offset_a = offset_s + len(enc_s)
        offset_t = offset_a + len(enc_a)

        call_data = (
            mint_selector
            + enc_uint256(offset_s)
            + enc_uint256(offset_a)
            + enc_uint256(offset_t)
            + enc_s
            + enc_a
            + enc_t
        )

        tx_mint = rpc_call("eth_sendTransaction", [{
            "from": OWNER_ADDRESS,
            "to": contract_address,
            "data": "0x" + call_data.hex(),
            "gas": hex(25_000_000),
        }])
        wait_for_receipt(tx_mint)

        batch_num = (i // BATCH_SIZE) + 1
        if batch_num % 10 == 0 or batch_num == total_batches:
            print(f"   Lot {batch_num}/{total_batches} : {i + len(batch)}/{total} billets mintes")

    with open("deployment_mdf26.json", "w", encoding="utf-8") as f:
        json.dump({
            "contractAddress": contract_address,
            "owner": OWNER_ADDRESS,
            "scanner": SCANNER_ADDRESS,
            "rpcUrl": RPC_URL,
            "totalMinted": total,
        }, f, indent=2)

    print("\nTermine ! Tous les billets ont ete mintes et sauvegardes dans deployment_mdf26.json.")


if __name__ == "__main__":
    main()
