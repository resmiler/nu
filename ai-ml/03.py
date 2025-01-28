
age = int(input("Возраст: "))

if age >= 18:
    print("Совершеннолетний")
else:
    print("Несовершеннолетний")


color = input("введи r/g/b: ")
match color:
    case "r":
        print("red")
    case "g":
        print("green")
    case "b":
        print("blue")
        