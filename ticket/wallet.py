import csv
import json
import secrets
import string
from ecdsa import SigningKey, SECP256k1
from Crypto.Hash import keccak

TOTAL_WALLETS = 30000
PREFIX = "MDF26-"
CHARSET = string.ascii_uppercase + string.digits
JSON_FILENAME = "wallets_mdf26.json"
CSV_FILENAME = "wallets_mdf26.csv"


def generate_unique_serials(count: int) -> list[str]:
    serials = set()
    while len(serials) < count:
        suffix = "".join(secrets.choice(CHARSET) for _ in range(5))
        serials.add(f"{PREFIX}{suffix}")
    return list(serials)


def create_evm_wallet() -> tuple[str, str]:
    private_key_bytes = secrets.token_bytes(32)
    sk = SigningKey.from_string(private_key_bytes, curve=SECP256k1)
    vk = sk.get_verifying_key()
    public_key_bytes = vk.to_string()

    k = keccak.new(digest_bits=256)
    k.update(public_key_bytes)
    raw_address = k.hexdigest()[-40:]

    checksum_hash = keccak.new(digest_bits=256)
    checksum_hash.update(raw_address.encode("ascii"))
    checksum_hex = checksum_hash.hexdigest()

    checksum_address = "0x" + "".join(
        char.upper() if int(checksum_hex[i], 16) >= 8 else char
        for i, char in enumerate(raw_address)
    )
    return checksum_address, "0x" + private_key_bytes.hex()


def main():
    print(f"Génération de {TOTAL_WALLETS} numéros de série uniques...")
    serials = generate_unique_serials(TOTAL_WALLETS)

    wallets_data = []
    print("Génération des wallets EVM en cours...")

    for index, serial in enumerate(serials, start=1):
        address, private_key = create_evm_wallet()
        wallets_data.append({
            "index": index,
            "serial_number": serial,
            "address": address,
            "private_key": private_key,
        })

    with open(JSON_FILENAME, mode="w", encoding="utf-8") as json_file:
        json.dump(wallets_data, json_file, indent=2, ensure_ascii=False)

    with open(CSV_FILENAME, mode="w", newline="", encoding="utf-8") as csv_file:
        fieldnames = ["index", "serial_number", "address", "private_key"]
        writer = csv.DictWriter(csv_file, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(wallets_data)

    print(f"Terminé ! {TOTAL_WALLETS} wallets exportés dans '{JSON_FILENAME}' et '{CSV_FILENAME}'.")


if __name__ == "__main__":
    main()
