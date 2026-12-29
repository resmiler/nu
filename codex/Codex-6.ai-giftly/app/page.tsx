"use client";
import { Surprise } from "./surprise";
import { Chat } from "./chat";
import { useCart } from "./cart";
import { useState, useEffect } from "react";
import { Gift, Search, Heart, ArrowUpDown } from "lucide-react";
import { categories, gifts, rub } from "./data";
export default function Shop() {
  const cart = useCart();
  const [q, query] = useState(""),
    [cat, choose] = useState(0),
    [sort, order] = useState(0),
    [only, toggle] = useState(false),
    [likes, like] = useState<number[]>([]);
  useEffect(() => {
    like(JSON.parse(localStorage.likes || "[]"));
  }, []);
  const list = gifts
    .filter(
      (g) =>
        (!only || likes.includes(g.id)) &&
        (!cat || categories[cat] === g.category) &&
        (g.name + " " + g.category)
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
    .sort((a, b) => sort * (a.price - b.price));
  function reset() {
    query("");
    choose(0);
    toggle(false);
  }
  return (
    <main>
      <header>
        <a className="logo" href="/">
          <Gift size={35} strokeWidth={2.6} />
          Giftly
        </a>
        <label className="search">
          <Search size={20} />
          <input
            type="search"
            placeholder="Найти подарок"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
        </label>
        <a
          href="#catalog"
          aria-label="Избранное"
          onClick={() => {
            reset();
            toggle(!only);
          }}
        >
          <Heart fill={only ? "#ff6962" : "none"} />
          <span>Избранное</span>
        </a>
        {cart.panel}
      </header>
      <section>
        <div>
          <h1>
            Дарите радость
            <br />
            <em>просто так!</em>
          </h1>
          <p>Подарки для близких и для себя</p>
          <div className="gift-actions">
            <Chat cart={cart} />
            <Surprise add={cart.add} />
          </div>
        </div>
        <img src="/hero.webp" alt="" />
      </section>
      <div id="catalog">
        <h2>
          {only ? "Избранное" : "Каталог подарков"} <small>{list.length}</small>
        </h2>
        <label>
          <ArrowUpDown size={17} />
          <select
            aria-label="Сортировка"
            value={sort}
            onChange={(e) => order(+e.target.value)}
          >
            <option value="0">По популярности</option>
            <option value="1">Сначала дешевле</option>
            <option value="-1">Сначала дороже</option>
          </select>
        </label>
      </div>
      <nav>
        {categories.map((c, i) => (
          <button
            key={c}
            className={cat === i ? "active" : ""}
            onClick={() => choose(i)}
          >
            {c}
          </button>
        ))}
      </nav>
      {!list.length && (
        <button onClick={reset}>
          Здесь пока пусто. Показать все подарки →
        </button>
      )}
      <div className="products">
        {list.map(({ id, name, price }) => {
          const liked = likes.includes(id);
          return (
            <article key={id}>
              <img src={"/" + id + ".webp"} alt={name} />
              <button
                className="heart"
                aria-label={"В избранное " + name}
                aria-pressed={liked}
                onClick={() => {
                  const next = liked
                    ? likes.filter((i) => i !== id)
                    : [...likes, id];
                  like(next);
                  localStorage.likes = JSON.stringify(next);
                }}
              >
                <Heart size={19} fill={liked ? "salmon" : "none"} />
              </button>
              <h3>{name}</h3>
              <footer>
                <strong>{rub(price)}</strong>
                {cart.controls(id)}
              </footer>
            </article>
          );
        })}
      </div>
    </main>
  );
}
