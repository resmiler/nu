import { useEffect, useState, useRef } from "react";
import { ShoppingBag, X, Trash2 } from "lucide-react";
import { gifts, rub } from "./data";
export function useCart() {
  const [items, set] = useState<number[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, show] = useState(0);
  useEffect(() => set(JSON.parse(localStorage.cart || "[]")), []);
  function save(next: number[]) {
    set(next);
    localStorage.cart = JSON.stringify(next);
  }
  function change(id: number, d: number) {
    const next = [...items];
    next[id] = Math.max(0, (items[id] || 0) + d);
    save(next);
  }
  function add(id: number) {
    change(id, 1);
  }
  function controls(id: number) {
    return items[id] ? (
      <div className="flex items-center gap-2">
        <button aria-label="Уменьшить" onClick={() => change(id, -1)}>
          −
        </button>
        {items[id]}
        <button aria-label="Увеличить" onClick={() => add(id)}>
          +
        </button>
      </div>
    ) : (
      <button
        aria-label={"В корзину " + gifts[id].name}
        onClick={() => add(id)}
      >
        <ShoppingBag size={19} />
      </button>
    );
  }
  const rows = gifts.filter((g) => items[g.id]);
  const panel = (
    <>
      <button
        className="bag"
        onClick={() => {
          show(0);
          dialog.current?.showModal();
        }}
      >
        <ShoppingBag />
        <span>Корзина</span>
        {items.reduce((s, n) => s + (n || 0), 0)}
      </button>
      <dialog ref={dialog}>
        <button
          className="float-right"
          aria-label="Закрыть"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h2>{["Корзина", "Оформление", "Спасибо!"][step]}</h2>
        {step === 2 ? (
          <p>Учебный заказ оформлен. Оплаты и доставки не будет.</p>
        ) : !rows.length ? (
          <p>Корзина пока пуста</p>
        ) : (
          <>
            {!step &&
              rows.map(({ id, name, price }) => (
                <footer key={id} className="my-5 flex-wrap">
                  <img
                    width="58"
                    className="rounded-xl"
                    src={"/" + id + ".webp"}
                    alt=""
                  />
                  <div className="flex-1">
                    {name}
                    <br />
                    {rub(price * items[id])}
                  </div>
                  {controls(id)}
                  <button
                    aria-label="Удалить"
                    onClick={() => change(id, -items[id])}
                  >
                    <Trash2 size={16} />
                  </button>
                </footer>
              ))}
            <p>
              Итого{" "}
              <strong>
                {rub(rows.reduce((s, g) => s + g.price * items[g.id], 0))}
              </strong>
            </p>
            {step ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  save([]);
                  show(2);
                }}
              >
                Демо без оплаты. Используйте вымышленные данные.
                {["Имя", "Адрес доставки"].map((x) => (
                  <input
                    key={x}
                    required
                    pattern=".*\S.*"
                    className="border rounded-xl p-3 my-2"
                    placeholder={x}
                  />
                ))}
                <button className="primary">Подтвердить заказ</button>
                <button type="button" className="mt-3" onClick={() => show(0)}>
                  Назад
                </button>
              </form>
            ) : (
              <button className="primary" onClick={() => show(1)}>
                Оформить заказ
              </button>
            )}
          </>
        )}
      </dialog>
    </>
  );
  return { panel, controls, add, items };
}
