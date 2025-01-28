import numpy as np

lst = [1, 2, 3, 4, 5]
arr = np.array(lst)

print(lst)
print(arr)
print(type(arr)) 

arr = np.delete(arr,0)
print(arr)

arr_range = np.arange(1,9)
print(f"arr_range: {arr_range}")

zero_arr = np.zeros((3,4))
print(zero_arr)

ones_arr = np.ones((4,3),dtype = np.int8)
print(ones_arr)

full_arr = np.full((4,5),'Num')
print(full_arr)

rnd_arr = np.random.randint(1,11,(3,5))
print(rnd_arr)

print(np.argmax(rnd_arr, axis=1))