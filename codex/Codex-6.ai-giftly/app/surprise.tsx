import { useRef, useState, useEffect } from "react";
import { Dices, RotateCw, ShoppingBag, X } from "lucide-react";
import { gifts, rub, surprise } from "./data";

export function Surprise({ add }: { add: (id: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [gift, select] = useState(gifts[0]);
  const [rolling, spin] = useState(false);
  const previous = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!rolling) return;
    let tick = 0;
    const timer = setInterval(() => {
      if (++tick < 16) select(gifts[tick % gifts.length]);
      else {
        clearInterval(timer);
        finish();
      }
    }, 100);
    return () => clearInterval(timer);
  }, [rolling]);

  function finish() {
    const result = surprise(previous.current);
    previous.current = result.id;
    select(result);
    spin(false);
  }
  function start() {
    if (!dialog.current?.open) dialog.current?.showModal();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) finish();
    else spin(true);
  }
  return (
    <>
      <button className="surprise-button" onClick={start}>
        <Dices size={21} />
        Удиви меня!
      </button>
      <dialog
        ref={dialog}
        className="surprise"
        aria-label="Случайный подарок"
        onClose={() => spin(false)}
      >
        <button
          className="absolute right-4 top-4"
          aria-label="Закрыть подбор"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h2>{rolling ? "Выбираем…" : "Вот ваш подарок!"}</h2>
        <div className="relative">
          <img
            className="mx-auto my-4 rounded-3xl"
            width="240"
            height="213"
            src={"/" + gift.id + ".webp"}
            alt=""
          />
          {!rolling && (
            <div className="confetti" key={gift.id} aria-hidden="true">
              {Array.from({ length: 24 }, (_, i) => (
                <i
                  key={i}
                  style={{
                    left: ((i * 37) % 98) + "%",
                    background: ["#ff6565", "#7042eb", "#ffbe27", "#13bf9d"][
                      i % 4
                    ],
                    animationDelay: (i % 7) * 45 + "ms",
                  }}
                />
              ))}
            </div>
          )}
        </div>
        <div className="min-h-16" aria-live="polite">
          {rolling ? (
            "Ищем сюрприз для вас"
          ) : (
            <>
              <b className="text-xl">{gift.name}</b>
              <br />
              {rub(gift.price)}
            </>
          )}
        </div>
        <button
          className="primary"
          disabled={rolling}
          onClick={() => {
            add(gift.id);
            dialog.current?.close();
          }}
        >
          <ShoppingBag size={18} />В корзину
        </button>
        <button className="mx-auto mt-4" disabled={rolling} onClick={start}>
          <RotateCw size={16} />
          Попробовать ещё
        </button>
      </dialog>
    </>
  );
}
