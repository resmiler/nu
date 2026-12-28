import {
  sql,
  one,
  insert,
  check,
  day,
  now,
  validDay,
  schedule,
  passes,
  sell,
  event,
  fields,
  hash,
  log,
  context,
} from './db.mjs'
export function personal(user) {
  let data = {
    profile: one('SELECT ' + fields + ' FROM users WHERE id=?', user),
    passes: passes(user),
    ledger: sql(
      'SELECT * FROM ledger WHERE pass IN (SELECT id FROM passes WHERE user=?) ORDER BY id DESC',
      user,
    ),
    bookings: sql('SELECT * FROM bookings WHERE user=? ORDER BY id DESC', user),
    memory: sql('SELECT * FROM memory WHERE user=?', user),
    chats: sql('SELECT * FROM chats WHERE user=? ORDER BY updated DESC', user),
  }
  log('Memory', data.memory)
  return data
}
const time = (l) => Date.parse(l.start),
  overlap = (a, b) => time(a) < time(b) + 60000 * b.duration && time(b) < time(a) + 60000 * a.duration
const usable = (p, l) =>
  p.status === 'active' && p.starts <= l.start.slice(0, 10) && p.ends >= l.start.slice(0, 10)
function reserve(user, id, waiting = false) {
  let l = one(schedule + ' WHERE l.id=?', id)
  check(l && l.start > now(), 'Занятие уже началось или удалено')
  let others = sql(
    schedule +
      " JOIN bookings b ON b.lesson=l.id WHERE b.user=? AND b.status IN ('reserved','spent','wait')",
    user,
  )
  check(!others.some((x) => overlap(l, x)), 'Уже есть запись на это время')
  let p = passes(user).find((p) => usable(p, l) && (p.quota == null || p.used + p.reserved < p.quota))
  check(p, 'Нет подходящего абонемента со свободными занятиями')
  let full = l.taken >= l.capacity
  check(
    full === waiting,
    full ? 'Мест больше нет. Доступен лист ожидания' : 'Место освободилось, обновите расписание',
  )
  insert('bookings', { user, lesson: id, pass: p.id, status: full ? 'wait' : 'reserved' })
  event(p.id, (full ? 'Лист ожидания' : 'Резерв') + ' · ' + l.name + ' ' + l.start)
}
function promote(id) {
  for (let b of sql("SELECT * FROM bookings WHERE lesson=? AND status='wait' ORDER BY id", id)) {
    if (one(schedule + ' WHERE l.id=?', id).taken >= one(schedule + ' WHERE l.id=?', id).capacity) break
    sql("UPDATE bookings SET status='cancelled' WHERE id=?", b.id)
    try {
      reserve(b.user, id)
    } catch (e) {
      if (e.code) throw e
    }
  }
}
function spend(b, status) {
  sql('UPDATE bookings SET status=? WHERE id=?', status, b.id)
  sql('UPDATE passes SET used=used+1 WHERE id=?', b.pass)
  event(b.pass, (status === 'late' ? 'Поздняя отмена' : 'Списание') + ' · занятие №' + b.lesson)
}
export function tick() {
  for (let b of sql(
    "SELECT b.* FROM bookings b JOIN lessons l ON b.lesson=l.id WHERE l.start<=? AND b.status='reserved'",
    now(),
  ))
    spend(b, 'spent')
  sql(
    "UPDATE bookings SET status='cancelled' WHERE status='wait' AND lesson IN (SELECT id FROM lessons WHERE start<=?)",
    now(),
  )
  for (let c of sql('SELECT id FROM chats WHERE closed=0 AND updated<=?', Date.now() - 1800000))
    close(c.id)
}
export function close(id) {
  let turns = sql("SELECT content FROM messages WHERE chat=? AND role='user' ORDER BY id", id)
  sql(
    'UPDATE chats SET closed=1,summary=? WHERE id=?',
    turns
      .map((t) => t.content.slice(0, 80))
      .slice(-3)
      .join(' · ') || 'Пустой диалог',
    id,
  )
}
function validate() {
  let ls = sql(schedule + ' ORDER BY start'),
    active = sql(
      "SELECT b.*,p.starts,p.ends,p.status state FROM bookings b JOIN passes p ON p.id=b.pass WHERE b.status IN ('reserved','wait','spent')",
    )
  let groups = new Map()
  for (let b of active) {
    let s = groups.get(b.lesson) || new Set()
    s.add(b.user)
    groups.set(b.lesson, s)
  }
  ls.forEach((l, i) => {
    check(l.taken <= l.capacity, 'Группа превышает вместимость зала')
    for (let j = i + 1; j < ls.length && overlap(l, ls[j]); j++) {
      let other = ls[j]
      check(
        other.room !== l.room && other.teacher !== l.teacher,
        'Зал или преподаватель занят · ' + other.start,
      )
      for (let u of groups.get(l.id) || [])
        check(!groups.get(other.id)?.has(u), 'Пересечение записей клиента')
    }
    for (let b of active.filter((b) => b.lesson === l.id && b.status === 'reserved'))
      check(usable({ ...b, status: b.state }, l), 'У клиента истекает абонемент до занятия')
  })
}
function number(x, max = 1000000) {
  check(Number.isInteger(+x) && +x > 0 && +x <= max, 'Проверьте числовые поля')
  return +x
}
export function change(me, a) {
  const admin = me.role === 'admin',
    user = admin && a.user ? +a.user : me.id,
    id = +a.id || 0
  check(me.id && me.role !== 'guest')
  switch (a.op) {
    case 'book':
      return reserve(user, id, !!a.wait)
    case 'move':
    case 'cancel': {
      let b = one(
        "SELECT b.*,l.start FROM bookings b JOIN lessons l ON l.id=b.lesson WHERE b.id=? AND b.user=? AND b.status IN ('reserved','wait')",
        id,
        user,
      )
      check(b && b.start > now(), 'Запись уже закрыта')
      if (b.status === 'reserved' && time(b) - Date.now() < 10800000) spend(b, 'late')
      else {
        sql("UPDATE bookings SET status='cancelled' WHERE id=?", id)
        event(b.pass, 'Отмена · ' + b.start)
      }
      if (a.op === 'move') {
        check(+a.to !== b.lesson, 'Выберите другое занятие')
        reserve(user, +a.to)
      }
      context.exit(() => promote(b.lesson))
      return
    }
    case 'profile':
      check(a.name?.trim(), 'Укажите имя')
      sql(
        'UPDATE users SET name=?,phone=?,birthday=?,level=? WHERE id=?',
        a.name,
        a.phone,
        a.birthday,
        a.level,
        user,
      )
      return
    case 'fact':
      check(a.fact?.trim() && a.category?.trim(), 'Заполните факт и категорию')
      if (id)
        sql('UPDATE memory SET fact=?,category=? WHERE id=? AND user=?', a.fact, a.category, id, user)
      else
        insert('memory', {
          user,
          category: a.category,
          fact: a.fact,
          chat: a.chat
            ? one('SELECT id FROM chats WHERE user=? AND id=?', user, +a.chat)?.id || null
            : null,
        })
      return
    case 'forget':
      sql('DELETE FROM memory WHERE id=? AND user=?', id, user)
      return
    case 'attendance':
      check(['yes', 'no'].includes(a.value))
      check(
        one(
          "SELECT b.id FROM bookings b JOIN lessons l ON l.id=b.lesson JOIN teachers t ON t.id=l.teacher WHERE b.status='spent' AND b.id=? AND (? OR t.user=?)",
          id,
          +admin,
          me.id,
        ),
      )
      sql('UPDATE bookings SET attendance=? WHERE id=?', a.value, id)
      return
  }
  check(admin)
  if (a.op === 'sell') return sell(user, +a.plan, a.starts)
  if (a.op === 'pass') {
    let p = passes(user).find((x) => x.id === id)
    check(p && p.status !== 'void', 'Абонемент аннулирован')
    let note = a.kind
    switch (a.kind) {
      case 'Заморозить':
      case 'Аннулировать':
        check(
          !p.reserved && !one("SELECT id FROM bookings WHERE pass=? AND status='wait'", id),
          'Сначала отмените будущие записи и ожидание',
        )
        check(
          (p.ends >= day() && p.status === 'active') || a.kind === 'Аннулировать',
          'Заморозка недоступна',
        )
        sql(
          'UPDATE passes SET status=?,frozen=? WHERE id=?',
          a.kind === 'Заморозить' ? 'frozen' : 'void',
          day(),
          id,
        )
        break
      case 'Разморозить':
        check(p.status === 'frozen')
        sql(
          "UPDATE passes SET status='active',ends=date(ends, '+' || (CAST(julianday(?)-julianday(frozen) AS INTEGER)) || ' days') WHERE id=?",
          day(),
          id,
        )
        break
      case 'Продлить':
        note += ' +' + number(a.amount, 3650) + ' дн.'
        sql('UPDATE passes SET ends=? WHERE id=?', day(+a.amount, new Date(p.ends)), id)
        break
      case 'Изменить остаток':
        check(
          p.quota != null && Number.isInteger(+a.amount) && +a.amount >= 0 && +a.amount <= 100000,
          'Проверьте остаток',
        )
        sql('UPDATE passes SET quota=? WHERE id=?', p.used + p.reserved + +a.amount, id)
        note += ' → ' + a.amount
        break
      default:
        check(false)
    }
    event(id, note)
    return
  }
  if (a.op === 'lesson') {
    let { start } = a
    check(
      validDay(start?.slice(0, 10)) && /^.{10}T([01]\d|2[0-3]):[0-5]\d$/.test(start) && start > now(),
      'Укажите будущее время',
    )
    let data = { class: +a.class, room: +a.room, teacher: +a.teacher }
    if (id) {
      let old = one('SELECT * FROM lessons WHERE id=? AND start>?', id, now())
      check(old, 'Можно менять только будущие занятия')
      let rows =
        a.future && old.series
          ? sql('SELECT * FROM lessons WHERE series=? AND start>=?', old.series, old.start)
          : [old]
      for (let l of rows)
        sql(
          'UPDATE lessons SET class=?,room=?,teacher=?,start=?,series=? WHERE id=?',
          ...Object.values(data),
          day(Math.round((time(l) - time(old)) / 86400000), new Date(start)) + start.slice(10),
          a.future ? l.series : null,
          l.id,
        )
    } else {
      let series = a.repeat ? crypto.randomUUID() : null,
        n = series ? number(a.weeks, 52) * 7 : 1
      for (let i = 0; i < n; i++) {
        let date = day(i, new Date(start))
        if (!series || (!a.days?.length && i % 7 === 0) || a.days?.includes(new Date(date).getDay()))
          insert('lessons', { ...data, start: date + start.slice(10), series })
      }
    }
    validate()
    context.exit(() => {
      for (let r of sql("SELECT DISTINCT lesson FROM bookings WHERE status='wait'")) promote(r.lesson)
    })
    return
  }
  let table = a.table,
    keys = new Map([
      ['rooms', ['name', 'capacity']],
      ['styles', ['name']],
      ['classes', ['name', 'style', 'level', 'duration', 'description', 'photo']],
      ['plans', ['name', 'days', 'quota', 'price']],
      ['teachers', ['bio']],
    ]).get(table)
  check(keys || table === 'lessons')
  if (a.op === 'delete') {
    if (table === 'lessons') {
      let l = one('SELECT * FROM lessons WHERE id=? AND start>?', id, now())
      check(l)
      for (let x of a.future && l.series
        ? sql('SELECT id FROM lessons WHERE series=? AND start>=?', l.series, l.start)
        : [l]) {
        check(
          !one("SELECT id FROM bookings WHERE lesson=? AND status='late'", x.id),
          'Есть списания за позднюю отмену',
        )
        for (let b of sql("SELECT * FROM bookings WHERE lesson=? AND status='reserved'", x.id))
          event(b.pass, 'Отмена студией · №' + x.id)
        sql('DELETE FROM bookings WHERE lesson=?', x.id)
        sql('DELETE FROM lessons WHERE id=?', x.id)
      }
    } else {
      if (table === 'teachers')
        sql("UPDATE users SET role='client' WHERE id=(SELECT user FROM teachers WHERE id=?)", id)
      sql('DELETE FROM ' + table + ' WHERE id=?', id)
    }
    return
  }
  check(a.op === 'save' && keys && a.name?.trim(), 'Укажите название')
  let data = Object.fromEntries(
    keys.map((k) => [
      k,
      ['capacity', 'days', 'price', 'style', 'duration', 'photo', 'quota'].includes(k)
        ? k === 'quota' && !a[k]
          ? null
          : number(a[k], k === 'duration' ? 480 : k === 'photo' ? 6 : 1000000)
        : a[k],
    ]),
  )
  if (table === 'teachers') {
    if (id) sql('UPDATE users SET name=? WHERE id=(SELECT user FROM teachers WHERE id=?)', a.name, id)
    else {
      check(a.password?.length >= 8 && a.email?.includes('@'), 'Введите email и пароль от 8 символов')
      data.user = insert('users', {
        role: 'teacher',
        name: a.name,
        email: a.email.toLowerCase(),
        password: hash(a.password),
      })
    }
  }
  if (id)
    sql(
      'UPDATE ' + table + ' SET ' + keys.map((k) => k + '=?') + ' WHERE id=?',
      ...Object.values(data),
      id,
    )
  else insert(table, data)
  validate()
  if (table === 'rooms')
    context.exit(() => {
      for (let r of sql("SELECT DISTINCT lesson FROM bookings WHERE status='wait'")) promote(r.lesson)
    })
}
