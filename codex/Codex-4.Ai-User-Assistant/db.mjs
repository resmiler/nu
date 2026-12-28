import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { AsyncLocalStorage } from 'node:async_hooks'
process.env.TZ = 'Europe/Moscow'
export const db = new DatabaseSync(process.env.PRANA_DB || 'prana.sqlite'),
  context = new AsyncLocalStorage()
export function log(key, data) {
  context.getStore()?.push({ key, data })
}
export function sql(q, ...params) {
  if (!/password|sessions|settings/i.test(q)) log('SQL', { q, params })
  return db.prepare(q).all(...params)
}
export const one = (...a) => sql(...a)[0],
  insert = (table, data) =>
    one(
      'INSERT INTO ' +
        table +
        ' (' +
        Object.keys(data) +
        ') VALUES (' +
        Object.keys(data).map(() => '?') +
        ') RETURNING id',
      ...Object.values(data),
    ).id
export function tx(fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    let r = fn()
    db.exec('COMMIT')
    return r
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
export const day = (n = 0, d = new Date()) =>
    new Date(+d + 10800000 + n * 86400000).toISOString().slice(0, 10),
  now = () => new Date(Date.now() + 10800000).toISOString().slice(0, 16)
export function check(ok, msg = 'Нет доступа') {
  if (!ok) throw new Error(msg)
}
export function hash(p, s = randomBytes(16).toString('hex')) {
  return s + ':' + scryptSync(p, s, 32).toString('hex')
}
export function verify(p, h) {
  return timingSafeEqual(Buffer.from(hash(p, h.split(':')[0])), Buffer.from(h))
}
export const fields = 'id,name,email,role,phone,level,birthday'
export const schedule = `SELECT l.*, c.name,c.level,c.duration,c.photo,c.style,c.description,r.name hall,r.capacity,u.name coach,
(SELECT count(*) FROM bookings b WHERE b.lesson=l.id AND b.status IN ('reserved','spent')) taken
FROM lessons l JOIN rooms r ON r.id=l.room JOIN classes c ON c.id=l.class JOIN teachers t ON t.id=l.teacher JOIN users u ON u.id=t.user `
export const passes = (user) =>
  sql(
    "SELECT p.*,(SELECT count(*) FROM bookings WHERE pass=p.id AND status='reserved') reserved FROM passes p WHERE user=? ORDER BY ends",
    user,
  )
export function event(pass, event) {
  insert('ledger', { pass, at: now(), event })
}
export function sell(user, plan, starts) {
  let p = one('SELECT * FROM plans WHERE id=?', plan)
  check(p && validDay(starts), 'Проверьте тариф и дату')
  let id = insert('passes', {
    user,
    plan,
    name: p.name,
    quota: p.quota,
    starts,
    ends: day(p.days - 1, new Date(starts)),
  })
  event(id, 'Продажа · ' + p.price + ' ₽')
  return id
}
export const validDay = (s) =>
  /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && day(0, new Date(s)) === s
export function seed() {
  db.exec(readFileSync('schema.sql', 'utf8'))
  let names = [
    'Алексей Миронов',
    'Анна Соколова',
    'Михаил Орлов',
    'Елена Волкова',
    'Мария Белова',
    'Олег Романов',
    'София Лебедева',
    'Алина Смирнова',
    'Игорь Денисов',
    'Дарья Морозова',
    'Нина Павлова',
    'Ольга Захарова',
    'Иван Фролов',
    'Лев Зотов',
    'Лилия Лазарева',
    'Сергей Карпов',
    'Екатерина Мельник',
  ]
  names.forEach((name, i) => {
    let role = i === 0 ? 'admin' : i < 7 ? 'teacher' : 'client'
    let user = insert('users', {
      name,
      email: (i === 0 ? 'admin' : i < 7 ? 'teacher' + i : 'client' + (i - 6)) + '@prana.test',
      role,
      password: hash('Prana' + (1000 + i) + '!'),
    })
    if (role === 'teacher')
      insert('teachers', {
        user,
        bio: [
          'Хатха-йога и мягкие практики',
          'Динамические последовательности',
          'Дыхание и медитация',
          'Йога для начинающих',
          'Сила и баланс',
          'Восстановление и растяжка',
        ][i - 1],
      })
  })
  for (let [name, capacity] of [
    ['Солнце', 16],
    ['Луна', 10],
  ])
    insert('rooms', { name, capacity })
  for (let name of ['Хатха', 'Виньяса', 'Медитация', 'Аштанга', 'Айенгар', 'Инь', 'Кундалини', 'Нидра'])
    insert('styles', { name })
  ;[
    'Хатха-йога',
    'Виньяса-флоу',
    'Медитация',
    'Аштанга-йога',
    'Йога Айенгара',
    'Инь-йога',
    'Кундалини',
    'Йога-нидра',
    'Утренняя хатха',
    'Мягкая йога',
    'Дыхательная практика',
    'Вечерний поток',
  ].forEach((name, i) =>
    insert('classes', {
      name,
      style: (i % 8) + 1,
      level: ['Все уровни', 'Средний', 'Начальный', 'Продвинутый'][i % 4],
      duration: [60, 75, 45, 90][i % 4],
      photo: (i % 6) + 1,
      description: [
        'Спокойная практика с акцентом на дыхание и устойчивость.',
        'Плавные переходы между асанами в ритме дыхания.',
        'Практика внимания и расслабления.',
        'Динамический комплекс для развития силы и гибкости.',
        'Работа с опорами и точностью поз.',
        'Длительные мягкие растяжки и глубокий отдых.',
        'Движение, дыхание и концентрация.',
        'Глубокое расслабление лёжа на коврике.',
        'Пробуждение и мягкая разминка.',
        'Бережная работа с подвижностью.',
        'Наблюдение за дыханием.',
        'Плавные движения для завершения дня.',
      ][i],
    }),
  )
  for (let [name, quota, days, price] of [
    ['Пробное', 1, 7, 500],
    ['Разовое', 1, 14, 1200],
    ['Старт', 4, 30, 4000],
    ['Баланс', 8, 30, 7200],
    ['Практика', 12, 45, 9600],
    ['Безлимит', null, 30, 12000],
    ['Безлимит 90', null, 90, 30000],
  ])
    insert('plans', { name, quota, days, price })
  for (let u = 8; u <= 17; u++) {
    let pass = sell(u, u === 8 ? 5 : u === 17 ? 3 : 7, day(u === 17 ? -55 : u === 16 ? -87 : -14))
    insert('memory', {
      user: u,
      category: 'Предпочтения',
      fact:
        u === 8
          ? 'Люблю спокойные вечерние занятия и хатха-йогу.'
          : 'Предпочитаю заниматься в малых группах.',
    })
    let chat = insert('chats', {
      user: u,
      updated: Date.now() - 86400000,
      closed: 1,
      summary: 'Знакомство со студией',
    })
    insert('messages', { chat, role: 'user', content: 'Что взять с собой?', at: Date.now() - 86400000 })
    insert('messages', {
      chat,
      role: 'assistant',
      content: 'Возьмите удобную форму. Коврики есть в обоих залах.',
      at: Date.now() - 86399000,
    })
  }
  let base = now().slice(11) >= '18:30' ? 1 : 0
  for (let d = -14; d < 42; d++)
    ['08:00', '10:30', '14:00', '18:30', '20:00'].forEach((time, i) => {
      let special = [0, 1, 3].indexOf(d - base),
        k = special >= 0 && i === [3, 1, 2][special] ? special : ((d + 14) * 5 + i) % 12
      let start = day(d) + 'T' + time,
        lesson = insert('lessons', {
          start,
          class: k + 1,
          room: (k % 2) + 1,
          teacher: (k % 6) + 1,
          series: 'seed' + ((d + 14) % 7) + '-' + i,
        })
      let users = [9 + (lesson % 7), 9 + ((lesson + 2) % 7)]
      if ((special >= 0 && i === [3, 1, 2][special]) || (d < 0 && d >= -3 && i === 1)) users.push(8)
      for (let user of users) {
        let past = start <= now(),
          pass = user - 7
        insert('bookings', {
          user,
          lesson,
          pass,
          status: past ? 'spent' : 'reserved',
          attendance: past ? 'yes' : null,
        })
        if (past) sql('UPDATE passes SET used=used+1 WHERE id=?', pass)
      }
    })
}
if (!one("SELECT name FROM sqlite_master WHERE name='users'")) tx(seed)
