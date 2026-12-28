import { encode } from './secrets.mjs'
import { createServer } from 'node:http'
import { Worker } from 'node:worker_threads'
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import {
  db,
  sql,
  one,
  insert,
  fields,
  day,
  now,
  schedule,
  check,
  hash,
  verify,
  context,
  tx,
  seed,
} from './db.mjs'
import { change, tick, personal, close } from './studio.mjs'
import { request, config, options, publicConfig, current, start, chat, summarize } from './ai.mjs'
const port = +(process.env.PORT || 5173)
function clock() {
  let old = sql('SELECT id FROM chats WHERE closed=0 AND updated<=?', Date.now() - 1800000)
  tx(tick)
  for (let c of old) summarize(c.id)
}
setInterval(clock, 15000).unref()
function lab(query) {
  check(
    /^\s*(select|with)\s/i.test(query) && !/[;]|randomblob|zeroblob|printf|format\s*\(/i.test(query),
    'Разрешён один SELECT без точки с запятой',
  )
  let tables = sql(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT IN ('settings','sessions')",
  ).map(({ name }) => {
    let cols = sql('PRAGMA table_info(' + name + ')')
      .map((c) => c.name)
      .filter((c) => c !== 'password')
    return [name, db.prepare('SELECT ' + cols + ' FROM ' + name).all(), cols]
  })
  return new Promise((resolve, reject) => {
    let w = new Worker(new URL('./lab.mjs', import.meta.url), { workerData: { query, tables } })
    let timeout = setTimeout(() => {
      w.terminate()
      reject(Error('Лимит времени запроса'))
    }, 1500)
    w.on('message', resolve)
    w.on('error', reject)
    w.on('exit', () => clearTimeout(timeout))
  })
}
export async function api(a, req, res) {
  const cookies = Object.fromEntries((req.headers.cookie || '').split('; ').map((s) => s.split('=')))
  let token = cookies.prana,
    slots = Object.entries(cookies)
      .filter(([k, v]) => /^p\d+$/.test(k) && v)
      .map(([k, v]) =>
        one(
          'SELECT u.id,u.name,u.role,u.email FROM users u JOIN sessions s ON s.user=u.id WHERE s.token=? AND s.expires>? AND u.id=?',
          v,
          Date.now(),
          +k.slice(1),
        ),
      )
      .filter(Boolean)
  const cookie = (k, v) =>
    res.appendHeader(
      'Set-Cookie',
      k + '=' + v + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + (v ? 2592000 : 0),
    )
  function enter(id) {
    let t = randomBytes(32).toString('hex')
    insertSession(t, id)
    cookie('p' + id, t)
    cookie('prana', t)
  }
  function insertSession(t, user) {
    sql('INSERT INTO sessions VALUES (?,?,?)', t, user, Date.now() + 2592000000)
  }
  let me = one(
    'SELECT ' + fields + ' FROM users WHERE id=(SELECT user FROM sessions WHERE token=? AND expires>?)',
    token || '',
    Date.now(),
  )
  if (a.op === 'login' || a.op === 'register') {
    let email = a.email.trim().toLowerCase()
    check(
      /^\S+@\S+\.\S+$/.test(email) && a.password?.length >= 8,
      'Введите email и пароль от 8 символов',
    )
    let u = one('SELECT id,password FROM users WHERE email=?', email)
    if (a.op === 'login') {
      check(u && verify(a.password, u.password), 'Неверный email или пароль')
      enter(u.id)
    } else {
      check(!u && a.name?.trim(), 'Проверьте имя. Возможно, email уже занят')
      enter(insert('users', { email, password: hash(a.password), name: a.name, role: 'client' }))
    }
    return
  }
  if (a.op === 'switch') {
    check(slots.some((u) => u.id === a.id))
    cookie('prana', cookies['p' + a.id])
    return
  }
  if (a.op === 'logout') {
    for (let u of slots)
      if (a.all || u.id === me?.id) {
        sql('DELETE FROM sessions WHERE token=?', cookies['p' + u.id])
        cookie('p' + u.id, '')
      }
    cookie('prana', a.all ? '' : cookies['p' + slots.find((s) => s.id !== me?.id)?.id] || '')
    return
  }
  if (!me) {
    check(a.op === 'state', 'Войдите снова')
    let id = insert('users', { name: 'Гость', role: 'guest' })
    token = randomBytes(32).toString('hex')
    insertSession(token, id)
    cookie('prana', token)
    me = one('SELECT ' + fields + ' FROM users WHERE id=?', id)
  }
  let admin = me.role === 'admin',
    user = admin && a.user ? +a.user : me.id,
    id = +a.id || 0
  if (a.op !== 'state') check(a.as === me.id, 'Аккаунт изменился. Обновите страницу.')
  switch (a.op) {
    case 'state': {
      let c = current(me.id)
      return {
        me,
        slots,
        today: day(),
        now: now(),
        ...personal(me.id),
        messages: c ? sql('SELECT * FROM messages WHERE chat=? ORDER BY id', c.id) : [],
        current: c?.id,
        teachers: sql('SELECT t.*,u.name FROM teachers t JOIN users u ON u.id=t.user'),
        rooms: sql('SELECT * FROM rooms'),
        styles: sql('SELECT * FROM styles'),
        classes: sql('SELECT * FROM classes'),
        plans: sql('SELECT * FROM plans'),
        lessons: sql(schedule + ' ORDER BY start'),
        inspect: config().inspect || admin,
        settings: admin ? publicConfig() : undefined,
        users: admin ? sql('SELECT ' + fields + " FROM users WHERE role!='guest'") : undefined,
      }
    }
    case 'person':
      check(admin)
      return personal(user)
    case 'roster':
      check(
        admin ||
          one(
            'SELECT l.id FROM lessons l JOIN teachers t ON t.id=l.teacher WHERE t.user=? AND l.id=?',
            me.id,
            id,
          ),
      )
      return sql(
        "SELECT b.id,b.attendance,b.status,u.name FROM bookings b JOIN users u ON u.id=b.user WHERE lesson=? AND b.status IN ('reserved','spent','wait')",
        id,
      )
    case 'messages':
      check(one('SELECT id FROM chats WHERE user=? AND id=?', user, id))
      return sql('SELECT * FROM messages WHERE chat=? ORDER BY id', id)
    case 'new':
    case 'end': {
      let c = current(me.id)
      if (c) {
        close(c.id)
        summarize(c.id)
      }
      if (a.op === 'new') start(me.id)
      return
    }
    case 'removeChat':
      check(one('SELECT id FROM chats WHERE user=? AND id=?', user, id))
      if (a.facts) sql('DELETE FROM memory WHERE user=? AND chat=?', user, id)
      sql('DELETE FROM chats WHERE user=? AND id=?', user, id)
      return
    case 'chat':
      return chat(me, a.text)
    case 'confirm': {
      let m = one('SELECT * FROM messages WHERE chat=? AND id=?', current(me.id)?.id || 0, id)
      check(m?.action, 'Подтверждение устарело')
      tx(() => {
        if (a.yes) change(me, JSON.parse(m.action))
        sql(
          'UPDATE messages SET action=NULL,content=? WHERE id=?',
          a.yes ? 'Готово · действие выполнено' : 'Действие отклонено',
          id,
        )
      })
      return
    }
    case 'voice':
      return (
        await request(config(), 'audio/transcriptions', null, {
          buf: Buffer.from(a.data, 'base64'),
          ext: a.ext === 'mp4' ? 'mp4' : 'webm',
        })
      ).text
    case 'settings':
    case 'proxy':
    case 'key': {
      check(admin)
      let c = options({ ...a, proxy: a.op === 'proxy' || a.proxy })
      if (a.op === 'settings') {
        sql('INSERT OR REPLACE INTO settings VALUES (1,?)', encode(c))
        return
      }
      return request(c, a.op === 'proxy' ? 'proxy' : 'models')
    }
    case 'lab':
      check(admin)
      return lab(a.query)
    case 'schema':
      check(admin)
      return sql(
        "SELECT name,sql FROM sqlite_master WHERE type='table' AND name NOT IN ('settings','sessions')",
      )
    case 'reset':
      check(admin && a.confirm === 'ПРАНА')
      db.exec('PRAGMA foreign_keys=OFF')
      try {
        tx(() => {
          for (let { name } of sql("SELECT name FROM sqlite_master WHERE type='table'"))
            db.exec('DROP TABLE ' + name)
          seed()
        })
      } finally {
        db.exec('PRAGMA foreign_keys=ON')
      }
      return
    default:
      return tx(() => change(me, a))
  }
}
if (import.meta.main)
  createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'",
    )
    try {
      check(['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host))
      if (req.method === 'GET') {
        let f = req.url === '/' ? 'index.html' : req.url.slice(1)
        check(/^[\w-]+\.(html|js|css|jpg|svg)$/.test(f))
        let b = readFileSync('public/' + f)
        res.setHeader(
          'Content-Type',
          {
            html: 'text/html',
            css: 'text/css',
            js: 'text/javascript',
            jpg: 'image/jpeg',
            svg: 'image/svg+xml',
          }[f.split('.')[1]],
        )
        return res.end(b)
      }
      check(
        req.method === 'POST' &&
          req.url === '/api' &&
          req.headers['content-type'] === 'application/json' &&
          (!req.headers.origin || req.headers.origin === 'http://' + req.headers.host),
      )
      let chunks = [],
        size = 0
      for await (let part of req) {
        size += part.length
        check(size < 30000000, 'Слишком большой файл')
        chunks.push(part)
      }
      let a = JSON.parse(Buffer.concat(chunks)),
        trace = [],
        t = performance.now()
      clock()
      let data = await context.run(trace, () => api(a, req, res))
      let show =
        config().inspect ||
        one(
          "SELECT id FROM users WHERE role='admin' AND id=(SELECT user FROM sessions WHERE token=?)",
          ((req.headers.cookie || '').match(/(?:^|; )prana=(\w+)/) || [])[1] || '',
        )
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ data, ms: Math.round(performance.now() - t), trace: show ? trace : [] }))
    } catch (e) {
      res.statusCode = 400
      res.end(
        JSON.stringify({
          error: e.message.includes('FOREIGN KEY')
            ? 'Есть связанные записи. Проверьте справочники.'
            : e.message.includes('UNIQUE')
              ? 'Такая запись уже есть'
              : e.message,
        }),
      )
    }
  }).listen(port, '127.0.0.1', () => console.log('Прана · http://127.0.0.1:' + port))
