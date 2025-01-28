lst = [1,3,5,6,"str"]
print(lst)
print(len(lst))

for elm in lst:
    print(elm)


str = "строка"
for let in str:
    print(let)

print(lst[4])
print(lst[-1])


sublst = [1,2,3,["a","b","c"]]
print(sublst)
print(sublst[3][1])

print(lst[1:4])

print(lst[::2])

lst = lst * 2 
print(lst)

tmp = [elm for idx, elm in enumerate(lst)]
print(*tmp, sep=', ')
    