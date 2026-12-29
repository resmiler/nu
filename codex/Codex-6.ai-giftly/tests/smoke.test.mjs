import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import next from "next";
import { gifts } from "../app/data.ts";

// Keep tests offline even when the developer has a local .env.
process.env.OPENAI_API_KEY = "";
const app = next({ dev: false });
let server, url;
before(async () => {
  await app.prepare();
  server = createServer(app.getRequestHandler()).listen(0, "127.0.0.1");
  await once(server, "listening");
  url = "http://127.0.0.1:" + server.address().port;
});
after(async () => {
  server?.close();
  await app.close();
});

function chat(messages) {
  return fetch(url + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(messages),
  });
}

test("Главная страница показывает каталог", async () => {
  const response = await fetch(url);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Каталог подарков/);
  assert.match(html, /Удиви меня!/);
});

test("Чат отклоняет пустой диалог", async () => {
  assert.equal((await chat([])).status, 400);
});

test("Чат учитывает бюджет в запросе о шоколаде", async () => {
  for (const [budget, expected] of [["1 500", true], ["500", false]]) {
    const response = await chat([{ role: "user", content: "Шоколад до " + budget }]);
    assert.equal(response.status, 200);
    const { demo, ids } = await response.json();
    assert.equal(demo, true);
    assert.equal(ids.length > 0, expected);
    for (const id of ids) {
      assert.match(gifts[id].name, /шоколад/i);
      assert.ok(gifts[id].price <= Number(budget.replace(" ", "")));
    }
  }
});
