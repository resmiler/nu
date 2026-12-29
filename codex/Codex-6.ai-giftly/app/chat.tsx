import { useState, useRef, useEffect } from "react";
import { Sparkles, X, Send } from "lucide-react";
import { gifts, rub } from "./data";
import type { useCart } from "./cart";
type Message = {
  role: string;
  content: string;
  ids?: number[];
  demo?: boolean;
};
export function Chat({ cart }: { cart: ReturnType<typeof useCart> }) {
  const [open, set] = useState(false),
    [busy, wait] = useState(false),
    [log, update] = useState<Message[]>([]),
    [q, type] = useState("");
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [log, open, busy]);
  async function send(content: string) {
    if (!content.trim() || busy) return;
    const next = [...log, { role: "user", content }];
    update(next);
    wait(true);
    type("");
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          next.slice(-11).map(({ role, content }) => ({ role, content })),
        ),
      });
      if (!r.ok) throw Error();
      const { reply, ids, demo } = await r.json();
      update([...next, { role: "assistant", content: reply, ids, demo }]);
    } catch {
      update([
        ...next,
        {
          role: "assistant",
          content:
            "Не удалось получить ответ. Проверьте подключение и настройки OpenAI, затем повторите вопрос.",
        },
      ]);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button className="primary" onClick={() => set(true)}>
        <Sparkles size={20} />
        Подобрать подарок
      </button>
      <div className="chat">
        {!open ? (
          <button className="primary shadow-xl" onClick={() => set(true)}>
            <Sparkles />
            Помощник
          </button>
        ) : (
          <aside>
            <footer>
              <b>✨ Помощник Giftly</b>
              <button aria-label="Закрыть чат" onClick={() => set(false)}>
                <X size={18} />
              </button>
            </footer>
            <div
              ref={feed}
              aria-live="polite"
              className="overflow-auto grow py-3"
            >
              <p>Привет! Кому выбираем подарок и по какому поводу?</p>
              {!log.length &&
                [
                  "Для мамы до 2 000 ₽",
                  "Ребёнку на день рождения",
                  "Для уютного вечера",
                ].map((x) => (
                  <button
                    className="rounded-full border border-violet-200 p-2 mb-2"
                    key={x}
                    onClick={() => send(x)}
                  >
                    {x}
                  </button>
                ))}
              {log.map((m, i) => (
                <div key={i}>
                  <p className={m.role}>
                    {m.demo && (
                      <b className="block text-violet-700">
                        Демо без ключа OpenAI
                      </b>
                    )}
                    {m.content}
                  </p>
                  {m.ids?.map((id) => (
                    <footer className="mb-2" key={id}>
                      <img
                        width="48"
                        className="rounded-lg"
                        src={"/" + id + ".webp"}
                        alt=""
                      />
                      <div className="flex-1">
                        {gifts[id].name}
                        <br />
                        {rub(gifts[id].price)}
                      </div>
                      {cart.controls(id)}
                    </footer>
                  ))}
                </div>
              ))}
              {busy && "Подбираю подарок…"}
            </div>
            <form
              className="flex gap-2 border-t border-gray-200 pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                send(q);
              }}
            >
              <input
                autoFocus
                placeholder="Ваше сообщение"
                maxLength={600}
                value={q}
                onChange={(e) => type(e.target.value)}
              />
              <button
                className="primary"
                aria-label="Отправить"
                disabled={busy}
              >
                <Send size={18} />
              </button>
            </form>
          </aside>
        )}
      </div>
    </>
  );
}
