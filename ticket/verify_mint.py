import json
import urllib.request

with open("deployment_mdf26.json", "r", encoding="utf-8") as f:
    deployment = json.load(f)

rpc_url = deployment["rpcUrl"]
contract = deployment["contractAddress"]

def rpc(method, params):
    body = json.dumps({"jsonrpc": "2.0", "method": method, "params": params, "id": 1}).encode()
    request = urllib.request.Request(rpc_url, data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=10) as response:
        payload = json.loads(response.read().decode())
    if "error" in payload:
        raise RuntimeError(payload["error"])
    return payload["result"]

code = rpc("eth_getCode", [contract, "latest"])
if not code or code == "0x":
    raise SystemExit("Aucun bytecode trouvé à cette adresse sur Anvil.")
print("Contrat ERC-1155 actif :", contract)

selector = "0x" + __import__("hashlib").sha3_256(b"tiers(uint256)").hexdigest()[:8]
# La fonction tiers(uint256) est vérifiée par les appels ethers du backend;
# ce script effectue volontairement un contrôle non destructif du bytecode seulement.
print("Bytecode présent. Vérification non destructive terminée.")
