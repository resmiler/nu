import assert from "node:assert/strict";
import { statSync } from "node:fs";
import test from "node:test";
import { gifts, categories, rub } from "../app/data.ts";

test("У каждого подарка есть категория, цена и изображение", () => {
  assert.ok(gifts.length > 0);
  for (const [index, gift] of gifts.entries()) {
    assert.equal(gift.id, index);
    assert.ok(gift.name.trim());
    assert.ok(categories.slice(1).includes(gift.category));
    assert.ok(Number.isInteger(gift.price) && gift.price > 0);
    assert.ok(statSync(`public/${gift.id}.webp`).size > 0);
  }
});

test("Цены отображаются в рублях с разделителем тысяч", () => {
  assert.match(rub(1290), /^1\s290 ₽$/);
});
