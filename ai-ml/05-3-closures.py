# closure functions
print("\n# closure functions")
def outer(a,b,c):
    d = 3
    def inner(x):
        nonlocal d
        d = d + 1
        return a*b*c*x*d
    return inner

closure_inner=outer(2,2,2)
#print(closure_inner.__closure__, sep="\n")
print(closure_inner(4))

print("# countdown using closure functions")
def countdown(n):
    def step():
        nonlocal n
        r = n
        n = n - 1
        return r
    return step
do_countdown = countdown(10)

for _ in range(10):
    print(do_countdown(), end=" ")
print()


# decorators
print("\n# decorators")
def my_decorator(func):
    def wrapper():
        print("before")
        func()
        print("after")
    return wrapper

@my_decorator
def my_func():
    print("main func")

my_func()

# universal decorator
print("# universal decorator")
def universal_decorator(func):
    def wrapper(*args, **kwargs):
        print(f"Function: {func.__name__}")
        print(f"Arguments: {args}")
        print(f"Ket arguments: {kwargs}")

        result = func(*args,**kwargs)

        print(f"Result: {result}")

        return result
    return wrapper

@universal_decorator
def multiply(a:int, b:int) -> int:
    return a * b

result = multiply(3,5)

