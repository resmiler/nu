import fetch from "node-fetch";
import { SocksProxyAgent } from "socks-proxy-agent";
import { gifts } from "../../data";
export const maxDuration = 45;
export async function POST(req: Request) {
  const messages = await req.json().catch(() => null);
  if (
    !Array.isArray(messages) ||
    !messages.length ||
    messages.length > 12 ||
    messages.some(
      (m) =>
        !["user", "assistant"].includes(m?.role) ||
        typeof m.content !== "string" ||
        m.content.length > 1500,
    )
  )
    return new Response(null, { status: 400 });
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    const q = messages
      .filter((m) => m.role === "user")
      .map((m) => m.content)
      .join(" ")
      .toLowerCase();
    const budget = Number(
      q
        .replace(/(\d)\s+(?=\d)/g, "$1")
        .match(/(?:до|бюджет|за)\s*(\d+)/g)
        ?.at(-1)
        ?.match(/\d+/)?.[0] || Infinity,
    );
    const choices = /музык/.test(q)
      ? [6]
      : /фото/.test(q)
        ? [2]
        : /дет|реб[её]н/.test(q)
          ? [1, 10]
          : /слад|шокол/.test(q)
            ? [5]
            : /уют|дом/.test(q)
              ? [9, 3, 0, 7]
              : [0, 5, 8, 11];
    const ids = choices.filter((i) => gifts[i].price <= budget).slice(0, 3);
    return Response.json({
      demo: true,
      reply: ids.length
        ? "Вот несколько вариантов. Какие у получателя увлечения и какой бюджет?"
        : "Подходящих вариантов нет. Попробуем другой бюджет?",
      ids,
    });
  }
  try {
    const res = await fetch("https://api.openai.com/v1/responses", {
      agent:
        process.env.VERCEL === "1" || !process.env.OPENAI_SOCKS_PROXY
          ? undefined
          : new SocksProxyAgent(process.env.OPENAI_SOCKS_PROXY, {
              timeout: 10000,
            }),
      redirect: "error",
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(39000),
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-6-luna",
        store: false,
        max_output_tokens: 1200,
        input: messages.map(({ role, content }) => ({ role, content })),
        instructions:
          "Ты консультант Giftly. По-русски кратко уточняй интересы, повод и бюджет по необходимости. Рекомендуй до трёх подходящих подарков только из каталога, объясняй выбор, учитывай бюджет в рублях. ids — номера рекомендованных товаров или []. Не оформляй заказы. Каталог " +
          JSON.stringify(gifts),
        text: {
          format: {
            type: "json_schema",
            name: "choice",
            strict: true,
            schema: {
              type: "object",
              properties: {
                reply: { type: "string" },
                ids: { type: "array", items: { type: "integer" } },
              },
              required: ["reply", "ids"],
              additionalProperties: false,
            },
          },
        },
      }),
    });
    if (!res.ok) throw Error();
    const data = (await res.json()) as {
      output: { type: string; content: { text: string }[] }[];
    };
    const answer = JSON.parse(
      data.output.find((o: { type: string }) => o.type === "message")
        ?.content[0].text ?? "",
    );
    return Response.json({
      reply: answer.reply.slice(0, 1500),
      ids: answer.ids
        .filter((i: number) => Number.isInteger(i) && gifts[i])
        .slice(0, 3),
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
