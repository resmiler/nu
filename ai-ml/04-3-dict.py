dct = dict()
dct = { "Пять": 5, "Десять": 10, "Сто": 100 }
print(dct)
print(dct["Пять"])
print(dct.get("Десять", "Нет"))
print(dct.get("Двадцать", "Нет"))
dct["Двадцать"] = 20
print(dct.get("Двадцать", "Нет"))

for k in dct.keys():
    print(f"{k}")

for k,v in dct.items():
    print(f"{k}: {v}")

pprint(dct)