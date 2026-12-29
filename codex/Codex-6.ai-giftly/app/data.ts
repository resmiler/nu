export const categories = [
  "Все подарки",
  "Для дома",
  "Игрушки",
  "Гаджеты",
  "Сладости",
  "Аксессуары",
];
export const gifts = [
  "Кружка «Сирень»",
  "Мишка Тедди",
  "Моментальная камера",
  "Свеча «Пузырьки»",
  "Термостакан",
  "Шоколадные трюфели",
  "Наушники «Зефир»",
  "Суккулент «Улыбка»",
  "Блокнот «Лаванда»",
  "Вязаный плед",
  "Ночник «Утёнок»",
  "Носки «Мандаринки»",
].map((name, id) => ({
  name,
  id,
  price: [1290, 1890, 6990, 890, 1590, 1190, 3490, 790, 690, 2990, 1490, 490][
    id
  ],
  category: categories[[1, 2, 3, 1, 5, 4, 3, 1, 5, 1, 1, 5][id]],
}));
export const rub = (price: number) => price.toLocaleString("ru-RU") + " ₽";

// Choose uniformly from the catalog, skipping the previous result on a reroll.
export function surprise(previous?: number, random = Math.random) {
  const pool =
    gifts.length > 1 ? gifts.filter((gift) => gift.id !== previous) : gifts;
  return pool[Math.floor(random() * pool.length)];
}
