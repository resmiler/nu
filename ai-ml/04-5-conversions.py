lst = [1,2,3,4,5,5,5,5]
tpl = tuple(lst)
set = set(lst)
print(lst)
print(tpl)
print(set)

goods = ['каша','молоко','ягоды','хлеб','бананы']
print(goods)
goods.append('творог')
print(goods)
goods.insert(1,'сыр')
print(goods)
goods.remove('хлеб')
print(goods)
idx = goods.index('молоко')
print(idx)
val = goods.pop(idx)
print(val)
print(goods)
goods.sort()
print(goods)


