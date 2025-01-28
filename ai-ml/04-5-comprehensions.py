ilst = list()

ilst = [i for i in range(11)]

print(ilst)

hlst = [l for l in "Привет!"]
print(hlst)

olst = [i for i in range(10) if i%2==0]
print(olst)

print()

arr = [i for i in range(25)]
lst = [1 if i%2==0 else 0 for i in range(len(arr))]
print(arr)
print(lst)

mlst = [i * j for i in range(3,6) for j in range(6,9)]
print(*mlst)

slst = [[ i * j for i in range(1,5)] for j in range(5,9)]
print(*slst, sep="\n") 