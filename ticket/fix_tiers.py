with open("deploy_anvil.py", "r", encoding="utf-8") as f:
    code = f.read()

old_func = code[code.index("def get_tier_id_by_index"):code.index("def main():")]
new_func = """def get_tier_id_by_index(index: int) -> int:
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


"""

with open("deploy_anvil.py", "w", encoding="utf-8") as f:
    f.write(code.replace(old_func, new_func))

print("Tranches mises a jour avec succes.")
