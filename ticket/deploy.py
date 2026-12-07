import json
import subprocess

CONTRACT_FILE = "MadForBounceTicket.sol"
OUTPUT_JSON = "MadForBounceTicket_compiled.json"

NODE_COMPILER_SCRIPT = f"""
const fs = require("fs");
const path = require("path");
const solc = require("solc");

const contractFile = "{CONTRACT_FILE}";
const sourceCode = fs.readFileSync(contractFile, "utf8");

function findImports(importPath) {{
  const candidates = [
    path.resolve("node_modules", importPath),
    path.resolve("madforbounce-hardhat/node_modules", importPath),
    path.resolve(importPath),
  ];
  for (const filePath of candidates) {{
    if (fs.existsSync(filePath)) {{
      return {{ contents: fs.readFileSync(filePath, "utf8") }};
    }}
  }}
  return {{ error: "Fichier introuvable : " + importPath }};
}}

const input = {{
  language: "Solidity",
  sources: {{
    [contractFile]: {{ content: sourceCode }},
  }},
  settings: {{
    optimizer: {{ enabled: true, runs: 200 }},
    outputSelection: {{
      "*": {{
        "*": ["abi", "evm.bytecode.object"],
      }},
    }},
  }},
}};

const output = JSON.parse(solc.compile(JSON.stringify(input), {{ import: findImports }}));
process.stdout.write(JSON.stringify(output));
"""


def main():
    print(f"Compilation de {CONTRACT_FILE} en cours...")
    proc = subprocess.run(
        ["node", "-e", NODE_COMPILER_SCRIPT],
        capture_output=True,
        text=True,
    )

    if proc.returncode != 0:
        raise RuntimeError(f"Erreur Node/solc :\n{proc.stderr}")

    output = json.loads(proc.stdout)

    if "errors" in output:
        fatal_errors = [e for e in output["errors"] if e.get("severity") == "error"]
        if fatal_errors:
            for err in fatal_errors:
                print(err.get("formattedMessage", err))
            raise RuntimeError("Echec de la compilation Solidity.")

    compiled = output["contracts"][CONTRACT_FILE]
    contract_name = list(compiled.keys())[0]
    contract_data = compiled[contract_name]

    with open(OUTPUT_JSON, "w", encoding="utf-8") as f:
        json.dump(
            {
                "contractName": contract_name,
                "abi": contract_data["abi"],
                "bytecode": contract_data["evm"]["bytecode"]["object"],
            },
            f,
            indent=2,
        )

    print(f"Compilation reussie ! '{contract_name}' sauvegarde dans '{OUTPUT_JSON}'.")


if __name__ == "__main__":
    main()
