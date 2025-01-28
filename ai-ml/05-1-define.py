def printHi(name):
    print(f"Hi there, {name}!")


name = "Василий" #input("Имя: ")
printHi(name)


def pow(x):
    return x ** 2

x = 3 #input
print(pow(x))


def sumList(dlist):
    summ = 0
    for item in dlist:
        summ += item
    return summ

dlist = [i for i in range(10)]
print(sumList(dlist))

#lambda functions
lambda_multiply = lambda a, b : a * b #defining lambda-function
print(lambda_multiply(6,4) ) #and calling it

(lambda a,b: print(a*b))(6,8) #self-called lambda-function

#args & kwargs 
print("# *args and *kwargs")
def show_values(*args):
    for item in args:
        print(item)
    print(sum(args))

show_values(2,4,6,8)


def show_kwargs(**kwargs):
    print(kwargs)
    print(kwargs["a"]*kwargs["b"])

show_kwargs(a = 6, b = 8)

#built-in functions
#help(sumq)
lst = [1,2,3,4,5]
tpl = (1,2,3,4,5)
st = { 1,2,3,4,5}
dct = { 1:1, 2:2, 3:3, 4:4, 5:5 }
print(sum(dct))
print(max(dct))
print(min(dct))
print(max(1,2,3))
print(round(1.2345,1))

flst = [1.23,2.34,3.45,4.56,5.67]
print(list(map(round,flst)))

slst = ["автомобиль", "велосипед", "самокат", "светофор"]
def add_red(thing):
    return "Красный " + thing
print(list(map(add_red,slst)))

print(list(map(lambda s: "Оранжевый " + s,slst)))

nmbrs = list(range(20))
print(list(map(lambda x: str(x) + " even" if x % 2 == 0 else str(x) + " odd",nmbrs)))

eval("print(1+2+3+4+5)")

def isEven(x):
    return x % 2 == 0

print(list(filter(isEven,nmbrs)))

print(list(filter(lambda x: x % 2 == 0, nmbrs)))

grades = {'Alice':7.5, 'Bob': 8, 'Charlie': 8.5, 'Diana': 9, 'Elon': 9.5 }
print(dict(filter(lambda item: float(item[1])>=8.5 ,grades.items())))
print(list(grades.values()))
###??? print(dict(filter(lambda item: float(item)>=8.5 ,list(grades.values()))))

names = ['Alice', 'Bob', 'Charlie']
ages = [25,35,45]
scores = [80, 90,95]
zipped = list(zip(names,ages,scores))
print(zipped)

#unzip
print("# unzip")
tpl_names, tpl_ages, tpl_scores = zip(*zipped)
new_names = list(tpl_names)
new_ages = list(tpl_ages)
new_scores = list(tpl_scores)
print(tpl_names)
print(tpl_ages)
print(tpl_scores)
print(new_names)
print(new_ages)
print(new_scores)

