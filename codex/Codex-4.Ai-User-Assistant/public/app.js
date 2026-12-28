const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)],
  modal = $('dialog'),
  app = $('#app')
const h = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const paths = {
  lotus:
    'M12 21C4 20 2 16 1 10c6 0 10 5 11 11Zm0 0c8-1 10-5 11-11-6 0-10 5-11 11ZM9 13C7 9 10 5 12 2c2 3 5 7 3 11M5 10 4 6l5 3m10 1 1-4-5 3',
  cal: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  down: 'm6 9 6 6 6-6',
  arrow: 'M3 12h17m-6-6 6 6-6 6',
  code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2',
  plus: 'M12 4v16M4 12h16',
  close: 'M5 5l14 14M5 19 19 5',
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0m-7 7v4',
  send: 'M12 20V4m-7 7 7-7 7 7',
  card: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M2 10h20M6 15h3',
  spark: 'M10 3Q9 11 2 12q7 1 8 9 1-8 8-9-7-1-8-9Zm9-2v6m-3-3h6m-3 13v4m-2-2h4',
  pin: 'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13ZM9 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  clock: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 7v5l3 2',
  stop: 'M5 5h14v14H5z',
  more: 'M4 12h.5m7.5 0h.5m7.5 0h.5',
  people:
    'M5 21v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M7 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M18 4q5 3 0 6m1 5q3 1 3 5',
  check: 'm4 12 5 5L20 6',
  expand: 'M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6',
  edit: 'm4 16 13-13 4 4-13 13-5 1zM14 6l4 4',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
}
const icon = (k, size = 19) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="${k === 'more' ? 3 : k === 'lotus' ? 1.3 : 1.7}"><path d="${paths[k]}"/></svg>`
let d,
  page = 'Главная',
  actions = [],
  history = [],
  admin,
  guest,
  teacher,
  tab = 'Пользователи',
  mode = 'Неделя',
  date,
  filters = {},
  draft = '',
  busy = false,
  rec,
  timer,
  selected
function bind(fn) {
  return actions.push(fn) - 1
}
function btn(label, fn, cls = '', title = '') {
  return `<button type="button" data-i="${bind(fn)}" class="${cls}" title="${h(title)}">${label}</button>`
}
const ib = (i, t, fn) => btn(icon(i), fn, 'icon', t),
  row = (...x) => '<div class="row">' + x.join('') + '</div>',
  line = (...x) => '<div class="line">' + x.join('') + '</div>',
  mut = (s) => '<small>' + s + '</small>',
  head = (s, b = '') => line('<h2>' + s + '</h2>', b)
let timeout
function toast(s) {
  $('#toast').textContent = s
  $('#toast').hidden = false
  clearTimeout(timeout)
  timeout = setTimeout(() => ($('#toast').hidden = true), 4300)
}
function report(e) {
  console.error(e)
  if (modal.open) {
    $('.error').textContent = e.message
    $('.error').scrollIntoView({ block: 'nearest' })
  } else toast(e.message)
}
document.addEventListener('click', async (e) => {
  let b = e.target.closest('[data-i]')
  if (!b) return
  try {
    b.disabled = true
    await actions[b.dataset.i](e, b)
  } catch (e) {
    report(e)
  } finally {
    b.disabled = false
  }
})
document.addEventListener('submit', async (e) => {
  e.preventDefault()
  let f = e.target,
    b = f.querySelector('[type=submit]')
  if (!f.dataset.f || !b || b.disabled) return
  try {
    b.disabled = true
    await actions[f.dataset.f](Object.fromEntries(new FormData(f)), f)
  } catch (e) {
    report(e)
  } finally {
    b.disabled = false
  }
})
async function api(op, args = {}) {
  let body = { ...args, op, as: d?.me.id },
    r = await fetch('/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    v = await r.json()
  if (
    body.as === d?.me.id &&
    !['login', 'register', 'switch', 'logout', 'reset'].includes(op) &&
    d?.inspect !== false
  ) {
    let { key, password, data, ...safe } = body
    history.unshift({ op, ms: v.ms, request: safe, response: v.data || v.error, trace: v.trace || [] })
    history.length = Math.min(history.length, 24)
  }
  if (v.error) throw Error(v.error)
  if (op !== 'state' && body.as !== d?.me.id) throw Error('Аккаунт изменился')
  return v.data
}
async function refresh() {
  let state = await api('state')
  if (d && d.me.id !== state.me.id) {
    stop()
    history = history[0]?.response?.me?.id === state.me.id ? [history[0]] : []
    $('aside').innerHTML = ''
    modal.innerHTML = ''
    draft = ''
    page = 'Главная'
    modal.close()
    $('aside').hidden = true
    filters = {}
    date = null
  }
  d = state
  admin = d.me.role === 'admin'
  guest = d.me.role === 'guest'
  teacher = d.teachers.find((t) => t.user === d.me.id)
  date ||= d.today
  render()
}
async function save(op, a = {}, msg = 'Сохранено', after) {
  await api(op, a)
  modal.close()
  await refresh()
  if (msg) toast(msg)
  if (after) await after()
}
function go(p) {
  if (rec) stop()
  modal.close()
  if (p !== page) {
    filters = p === 'Расписание' && page === 'Студия' ? filters : {}
    date = d.today
  }
  page = p
  render()
  scrollTo(0, 0)
}
const input = (k, label, v = '', type = 'text', extra = 'required') =>
  `<label>${label}<input name="${k}" type="${type}" value="${h(v)}" ${extra}></label>`
const select = (k, label, opts, v, extra = '') =>
  `<label>${label}<select name="${k}" ${extra}>${opts
    .map((x) => {
      let [val, s] = Array.isArray(x) ? x : [x, x]
      return (
        '<option value="' +
        h(val) +
        '" ' +
        (String(val) === String(v) ? 'selected' : '') +
        '>' +
        h(s) +
        '</option>'
      )
    })
    .join('')}</select></label>`
const area = (k, label, v) => `<label>${label}<textarea name="${k}" required>${h(v)}</textarea></label>`
const check = (k, label, v) =>
  `<label class="check"><input name="${k}" type="checkbox" ${v ? 'checked' : ''}>${label}</label>`
function form(content, fn, label = 'Сохранить') {
  return `<form data-f="${bind(fn)}">${content}<button type="submit" class="primary">${label}</button></form>`
}
function pop(title, body, wide = false) {
  modal.className = wide ? 'wide' : ''
  modal.innerHTML =
    head(
      title,
      row(
        debug(),
        ib('close', 'Закрыть', () => modal.close()),
      ),
    ) +
    body +
    '<div class="error"></div>'
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
function ask(title, s, fn, label = 'Подтвердить') {
  pop(
    title,
    '<p>' +
      s +
      '</p>' +
      row(
        btn(label, fn, 'primary'),
        btn('Назад', () => modal.close(), 'outline'),
      ),
  )
}
const fmt = (s, opts = { day: 'numeric', month: 'long' }) =>
  new Date(s).toLocaleDateString('ru-RU', { ...opts, timeZone: 'Europe/Moscow' })
const shift = (s, n) => new Date(Date.parse(s) + 86400000 * n).toISOString().slice(0, 10)
const relative = (s) =>
  s === d.today
    ? 'Сегодня'
    : s === shift(d.today, 1)
      ? 'Завтра'
      : fmt(s, { weekday: 'short' }).toUpperCase()
const status = {
  wait: 'Лист ожидания',
  reserved: 'Записаны',
  spent: 'Списано',
  late: 'Поздняя отмена',
  cancelled: 'Отменено',
}
const roles = { guest: 'Гость', client: 'Клиент', admin: 'Администратор', teacher: 'Преподаватель' }
const levels = ['Начальный', 'Средний', 'Продвинутый', 'Все уровни']
const lookup = (k) => d[k].map((x) => [x.id, x.name])
const mine = (l, p = d) =>
  p.bookings.find((b) => b.lesson === l.id && ['reserved', 'wait', 'spent'].includes(b.status))
const lesson = (id) => d.lessons.find((l) => l.id === id)
const debug = () => (d.inspect ? ib('code', 'Учебный инспектор', () => inspect()) : '')
function render() {
  if (!modal.open && $('aside').hidden) actions = []
  let me = d.me,
    nav = [
      'Главная',
      'Расписание',
      teacher ? 'Мои группы' : 'Мои записи',
      'Абонементы',
      'Студия',
      ...(admin ? ['Управление'] : []),
    ]
  app.innerHTML =
    `<header><div class="wrap bar">${btn(icon('lotus', 41) + 'Прана', () => go('Главная'), 'brand')}<nav>${nav.map((n) => btn(n, () => go(n), page === n ? 'active' : '')).join('')}</nav>${row(
      debug(),
      guest
        ? btn('Войти', () => auth(), 'primary')
        : btn(
            '<span class="avatar">' +
              h(
                me.name
                  .split(' ')
                  .map((x) => x[0])
                  .join('')
                  .slice(0, 2),
              ) +
              '</span><span class="who">' +
              h(me.name.split(' ')[0]) +
              '</span>' +
              icon('down', 15),
            account,
            'account',
          ),
    )}</div></header><main class="wrap">${page === 'Главная' ? home() : page === 'Ассистент' ? chatBox() : page === 'Абонементы' ? memberships() : page === 'Студия' ? studio() : page === 'Управление' ? manage() : calendar()}</main>` +
    (!['Главная', 'Ассистент'].includes(page)
      ? btn(icon('spark', 23) + ' Ассистент', () => go('Ассистент'), 'primary floating')
      : '')
  if ($('#talk')) {
    $('#talk').onsubmit = send
    $('#draft').oninput = (e) => (draft = e.target.value)
    $('#stream').scrollTop = d.messages.length ? 999999 : 0
    if (rec) showRecording()
  }
  if ($('#filters'))
    $('#filters').onchange = () => {
      filters = Object.fromEntries(new FormData($('#filters')))
      render()
    }
  if ($('#pick'))
    $('#pick').onchange = (e) => {
      if (e.target.value) {
        date = e.target.value
        render()
      }
    }
}
function home() {
  let list = d.lessons.filter((l) => l.start > d.now && (teacher ? l.teacher === teacher.id : mine(l))),
    own = list.length
  if (!own) list = d.lessons.filter((l) => l.start > d.now)
  let p = d.passes.find((p) => p.status === 'active' && p.ends >= d.today && p.starts <= d.today)
  return `<div class="dashboard"><div class="stack"><section class="hero"><div>${row(icon('cal', 17), '<span>' + fmt(d.today, { weekday: 'long', day: 'numeric', month: 'long' }) + '</span>')}<h1>${guest ? 'Студия «Прана»' : 'Здравствуйте, ' + h(d.me.name.split(' ')[0]) + '!'}</h1>${btn('К расписанию ' + icon('arrow'), () => go('Расписание'), 'primary')}</div></section>
 <section class="panel upcoming">${head(
   own ? 'Ближайшие занятия' : 'Сегодня и дальше',
   btn(
     (own && !teacher ? 'Все записи' : 'Расписание') + icon('arrow', 16),
     () => go(own ? (teacher ? 'Мои группы' : 'Мои записи') : 'Расписание'),
     'text',
   ),
 )}${
   list
     .slice(0, 3)
     .map((l) => lessonRow(l))
     .join('') || 'Занятий пока нет'
 }</section>
 ${
   p
     ? passCard(p, true)
     : '<section class="panel tint">' +
       head(
         teacher ? 'Группы' : admin ? 'Управление студией' : 'Абонементы',
         btn(
           'Открыть ' + icon('arrow'),
           () => go(teacher ? 'Мои группы' : admin ? 'Управление' : 'Абонементы'),
           'text',
         ),
       ) +
       mut(
         teacher
           ? 'Состав групп и посещаемость'
           : admin
             ? 'Клиенты, занятия и настройки OpenAI'
             : 'От пробного занятия до безлимита',
       ) +
       '</section>'
 }</div>${chatBox()}</div>`
}
function lessonRow(l, p = d) {
  let dt = l.start.slice(0, 10),
    b = mine(l, p)
  return btn(
    `<img src="${l.photo}.jpg" alt=""><div class="grow"><strong>${h(l.name)}</strong>${mut(h(l.coach))}</div><div class="when"><b>${relative(dt)}, ${fmt(dt, { day: 'numeric', month: 'short' })}</b>${mut(l.start.slice(11) + ' · ' + l.duration + ' мин')}</div><div class="hall">${icon('pin', 16)} ${h(l.hall)}</div>${b?.status === 'wait' ? 'Ожидание' : ''}${icon('right', 17)}`,
    () => details(l, p),
    'lesson',
  )
}
function passCard(p, small = false, user = d.me.id) {
  let n = p.quota - p.used - p.reserved,
    state =
      p.status === 'void'
        ? 'Аннулирован'
        : p.status === 'frozen'
          ? 'Заморожен'
          : p.ends < d.today
            ? 'Истёк'
            : p.starts > d.today
              ? 'Будущий'
              : 'Активен'
  return `<section class="pass panel">${head(small ? 'Мой абонемент' : h(p.name), small ? btn('Подробнее ' + icon('arrow', 16), () => go('Абонементы'), 'text') : btn('Операции', () => operations(p, user), 'text'))}
 ${line(row('<strong>' + h(small ? p.name + ' · ' : '') + (p.quota == null ? 'Безлимит' : p.quota + ' занятий') + '</strong>', '<span class="badge">' + state + '</span>'), mut('до ' + fmt(p.ends)))}
 ${p.quota ? '<div class="meter">' + Array.from({ length: Math.min(30, p.quota) }, (_, i) => '<i class="' + (i < n ? 'free' : i < n + p.reserved ? 'held' : '') + '"></i>').join('') + '</div>' : ''}
 ${line(mut((p.quota ? 'Доступно ' + n + ' · ' : '') + 'В резерве ' + p.reserved + ' · Списано ' + p.used), mut(Math.max(0, Math.round((Date.parse(p.ends) - Date.parse(d.today)) / 86400000) + 1) + ' дн.'))}</section>`
}
function memberships() {
  return (
    '<h1>Абонементы</h1><div class="grid">' +
    d.passes.map((p) => passCard(p)).join('') +
    '</div><h2>Тарифы студии</h2><div class="grid">' +
    d.plans
      .map(
        (p) =>
          '<section class="panel">' +
          head(h(p.name), p.price.toLocaleString('ru') + ' ₽') +
          mut((p.quota ? p.quota + ' зан.' : 'Безлимит') + ' · ' + p.days + ' дн.') +
          '</section>',
      )
      .join('') +
    '</div><p>Для покупки обратитесь к администратору студии.</p>'
  )
}
function studio() {
  return (
    '<h1>Практики студии</h1><div class="grid">' +
    d.classes
      .map(
        (c) =>
          '<section class="panel"><img class="cover" src="' +
          c.photo +
          '.jpg">' +
          head(h(c.name)) +
          mut(
            h(d.styles.find((s) => s.id === c.style).name) +
              ' · ' +
              h(c.level) +
              ' · ' +
              c.duration +
              ' мин',
          ) +
          '<p>' +
          h(c.description) +
          '</p>' +
          btn(
            'Найти занятия ' + icon('arrow'),
            () => {
              filters = { class: c.id }
              mode = 'Список'
              date = d.today
              go('Расписание')
            },
            'text',
          ) +
          '</section>',
      )
      .join('') +
    '</div><h2>Преподаватели</h2><div class="grid">' +
    d.teachers
      .map((t) => '<section class="panel">' + head(h(t.name)) + mut(h(t.bio)) + '</section>')
      .join('') +
    '</div>'
  )
}
function chatBox() {
  let quick = [
    ['cal', 'Что есть сегодня?'],
    ['lotus', 'Подбери занятие для меня'],
    ['card', 'Сколько занятий осталось?'],
    ['clock', 'Когда моя следующая практика?'],
  ]
  return `<section class="panel chat"><div class="chatbar">${line(
    row('<span class="spark">' + icon('spark', 23) + '</span>', '<strong>ИИ-ассистент</strong>'),
    row(
      ib('history', 'История диалогов', () => archive()),
      ib('plus', 'Новый диалог', () => save('new', {}, 'Новый диалог')),
      ib('more', 'Меню диалога', chatMenu),
    ),
  )}</div>
 <div id="stream">${d.messages.length || busy ? messages(d.messages, true) + (busy ? '<p>Прана отвечает…</p>' : '') : `<div class="hello"><img src="hills.jpg" alt=""><h2>Чем могу помочь?</h2><p>Подберу практику, запишу на занятие<br>или расскажу об абонементе.</p></div><div class="quick">${quick.map(([i, s]) => btn(icon(i, 18) + s, () => post(s), 'outline')).join('')}</div>`}</div>
 <form id="talk"><input id="draft" placeholder="Напишите сообщение…" autocomplete="off" value="${h(draft)}">${ib('mic', 'Записать голосовое сообщение', record)}<button class="send" type="submit" aria-label="Отправить">${icon('send', 21)}</button></form></section>`
}
function chatMenu() {
  pop(
    'Диалог',
    menu([
      ['Новый диалог', () => save('new')],
      ['Завершить диалог', () => save('end', {}, 'Диалог завершён')],
      ['История диалогов', () => archive()],
      ['Память ассистента', () => (guest ? auth() : memory())],
      [
        page === 'Главная' ? 'Развернуть' : 'На главную',
        () => go(page === 'Главная' ? 'Ассистент' : 'Главная'),
      ],
      ...(admin
        ? [
            [
              'Настройки OpenAI',
              () => {
                tab = 'Настройки'
                go('Управление')
              },
            ],
          ]
        : []),
    ]),
  )
}
function messages(ms, live) {
  return ms
    .map((m) => {
      let a = m.action && JSON.parse(m.action),
        l = a && lesson(a.op === 'book' ? a.id : a.to || d.bookings.find((b) => b.id === a.id)?.lesson)
      return (
        '<div class="bubble ' +
        m.role +
        '">' +
        h(m.content) +
        (a
          ? '<p>' +
            h(
              {
                book: a.wait ? 'Встать в очередь' : 'Записаться',
                move: 'Перенести',
                cancel: 'Отменить',
                fact: 'Запомнить',
                lesson: 'Занятие',
                sell: 'Продажа',
              }[a.op],
            ) +
            ' · ' +
            h(
              a.fact ||
                [
                  l?.name,
                  l?.start,
                  ...(!l ? [JSON.stringify(a)] : []),
                  d.users?.find((u) => u.id === a.user)?.name,
                ]
                  .filter(Boolean)
                  .join(' '),
            ) +
            '</p>' +
            (['cancel', 'move'].includes(a.op)
              ? mut('Если до начала меньше трёх часов, занятие спишется.')
              : '') +
            (live
              ? row(
                  ...[true, false].map((yes) =>
                    btn(
                      yes ? 'Подтвердить' : 'Отклонить',
                      () => save('confirm', { id: m.id, yes }, ''),
                      yes ? 'primary' : 'outline',
                    ),
                  ),
                )
              : '')
          : '') +
        '</div>'
      )
    })
    .join('')
}
function archive(p = d) {
  pop(
    'История диалогов',
    p.chats
      .map((c) =>
        line(
          btn(
            h(c.summary || 'Текущий диалог') + ' · ' + fmt(c.updated),
            async () =>
              pop(
                'Диалог',
                messages(await api('messages', { id: c.id, user: p.profile.id })) || 'Нет сообщений',
              ),
            'text',
          ),
          ib('trash', 'Удалить диалог', () =>
            pop(
              'Удалить диалог?',
              form(
                check('facts', 'Удалить также извлечённые из него факты'),
                (a) =>
                  save(
                    'removeChat',
                    { id: c.id, user: p.profile.id, facts: !!a.facts },
                    'Диалог удалён',
                  ),
                'Удалить',
              ),
            ),
          ),
        ),
      )
      .join('') || 'Здесь пока пусто',
  )
}
async function send(e) {
  e.stopPropagation()
  e.preventDefault()
  await post(draft)
}
async function post(text) {
  if (busy || !text.trim() || rec) return
  let uid = d.me.id
  busy = true
  draft = ''
  d.messages.push({ role: 'user', content: text })
  render()
  try {
    await api('chat', { text })
  } catch (e) {
    if (uid === d.me.id) {
      draft = text
      toast(e.message)
    }
  } finally {
    busy = false
    await refresh()
  }
}
async function record() {
  if (rec || busy) return
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
    throw Error('В этом браузере микрофон недоступен')
  let uid = d.me.id,
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  if (uid !== d.me.id || !$('#talk') || rec) {
    stream.getTracks().forEach((t) => t.stop())
    return
  }
  try {
    let media = new MediaRecorder(stream),
      ctx = new AudioContext(),
      meter = ctx.createAnalyser(),
      parts = []
    ctx.createMediaStreamSource(stream).connect(meter)
    meter.fftSize = 256
    rec = { media, meter, started: Date.now() }
    media.ondataavailable = (e) => parts.push(e.data)
    media.onstop = async () => {
      let intent = rec.intent
      rec = null
      clearInterval(timer)
      stream.getTracks().forEach((t) => t.stop())
      ctx.close()
      render()
      if (!intent || uid !== d.me.id) return
      try {
        toast('Расшифровываю запись…')
        let data = await new Promise((resolve) => {
          let r = new FileReader()
          r.onload = () => resolve(r.result.split(',')[1])
          r.readAsDataURL(new Blob(parts))
        })
        let s = await api('voice', { data, ext: media.mimeType.includes('mp4') ? 'mp4' : 'webm' })
        if (uid !== d.me.id) return
        draft = (draft + ' ' + s).trim()
        render()
        toast('Голос распознан')
        if (intent === 'send') await post(draft)
      } catch (e) {
        report(e)
      }
    }
    media.start()
    showRecording()
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop())
    throw e
  }
}
function stop(intent) {
  if (rec?.media.state === 'recording') {
    rec.intent = intent
    rec.media.stop()
  }
}
function showRecording() {
  $('#talk').innerHTML =
    ib('close', 'Отменить запись', () => stop()) +
    '<span id="duration"></span><canvas width="180" height="36"></canvas>' +
    ib('stop', 'Остановить и вставить текст', () => stop('draft')) +
    btn(icon('send'), () => stop('send'), 'send', 'Расшифровать и отправить')
  clearInterval(timer)
  timer = setInterval(() => {
    let n = Math.floor((Date.now() - rec.started) / 1000)
    if (n >= 180) stop('draft')
    if (!$('canvas')) return
    $('#duration').textContent = '● ' + Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
    let c = $('canvas').getContext('2d'),
      a = new Uint8Array(128)
    rec.meter.getByteFrequencyData(a)
    c.clearRect(0, 0, 180, 36)
    c.fillStyle = '#557761'
    for (let i = 0; i < 36; i++) {
      let y = 2 + a[i] / 8
      c.fillRect(i * 5, 18 - y / 2, 3, y)
    }
  }, 70)
}
function menu(items) {
  return items.map(([s, fn]) => btn(s + icon('right', 16), fn, 'menu')).join('')
}
function auth(reg = false) {
  pop(
    reg ? 'Регистрация' : 'Вход в Прану',
    form(
      (reg ? input('name', 'Имя и фамилия') : '') +
        input('email', 'Email', '', 'email') +
        input('password', 'Пароль', '', 'password', 'required minlength="8"'),
      (a) => save(reg ? 'register' : 'login', a, 'Добро пожаловать'),
      reg ? 'Создать аккаунт' : 'Войти',
    ) +
      btn(reg ? 'Есть аккаунт' : 'Зарегистрироваться', () => auth(!reg), 'text') +
      menu(d.slots.map((u) => [h(u.name), () => save('switch', { id: u.id })])),
  )
}
function account() {
  pop(
    h(d.me.name),
    mut(roles[d.me.role] + ' · ' + h(d.me.email)) +
      menu([
        ['Мой профиль', () => profile()],
        ['Память ассистента', () => memory()],
        ['История диалогов', () => archive()],
        ...d.slots
          .filter((u) => u.id !== d.me.id)
          .map((u) => [
            'Войти как ' + h(u.name) + ' · ' + roles[u.role],
            () => save('switch', { id: u.id }, 'Аккаунт переключён'),
          ]),
        ['Добавить аккаунт', () => auth()],
        ['Выйти', () => save('logout', {}, 'Вы вышли')],
        ['Выйти из всех аккаунтов', () => save('logout', { all: true }, 'Вы вышли')],
      ]),
  )
}
function profile(p = d) {
  let u = p.profile
  pop(
    'Профиль',
    form(
      input('name', 'Имя', u.name) +
        input('phone', 'Телефон', u.phone, 'tel', '') +
        input('birthday', 'Дата рождения', u.birthday, 'date', '') +
        select('level', 'Уровень', levels, u.level),
      (a) => save('profile', { ...a, user: u.id }),
    ),
  )
}
function memory(p = d) {
  let user = p.profile.id,
    back = async () => memory(user === d.me.id ? d : await api('person', { user }))
  function edit(m = {}) {
    pop(
      'Факт',
      form(input('category', 'Категория', m.category) + area('fact', 'Информация', m.fact), (a) =>
        save('fact', { ...a, id: m.id, user }, 'Сохранено', back),
      ),
    )
  }
  pop(
    'Память ассистента',
    mut('Эти сведения используются для персонализации новых диалогов.') +
      p.memory
        .map((m) =>
          line(
            '<p>' + mut(h(m.category)) + h(m.fact) + '</p>',
            row(
              ib('edit', 'Изменить', () => edit(m)),
              ib('trash', 'Удалить', () =>
                ask('Удалить факт?', h(m.fact), () =>
                  save('forget', { user, id: m.id }, 'Удалено', back),
                ),
              ),
            ),
          ),
        )
        .join('') +
      btn('+ Добавить факт', () => edit(), 'primary'),
  )
}
function calendar() {
  let month = mode === 'Месяц',
    week = mode === 'Неделя',
    list = mode === 'Список',
    first = month ? date.slice(0, 8) + '01' : date
  let start = week || month ? shift(first, -((new Date(first).getDay() + 6) % 7)) : first
  let move = (n) => {
    date = month ? shift(first, n > 0 ? 32 : -1).slice(0, 8) + '01' : shift(date, n * (week ? 7 : 1))
    render()
  }
  let lessons = d.lessons.filter(
    (l) =>
      (page === 'Расписание' || (teacher ? l.teacher === teacher.id : mine(l))) &&
      Object.entries(filters).every(([k, v]) => !v || l[k] == v),
  )
  let body = ''
  if (month || week) {
    body =
      '<div class="overflow"><div class="week ' +
      (month ? 'month' : '') +
      '">' +
      Array.from({ length: week ? 7 : 42 }, (_, i) => {
        let dt = shift(start, i),
          ls = lessons.filter((l) => l.start.startsWith(dt))
        return (
          '<div class="day ' +
          (dt === d.today ? 'today' : '') +
          '">' +
          btn(
            fmt(dt, { weekday: 'short', day: 'numeric', month: 'short' }),
            () => {
              date = dt
              mode = 'День'
              render()
            },
            'text',
          ) +
          ls
            .slice(0, month ? 2 : 99)
            .map((l) =>
              btn(
                '<b>' +
                  l.start.slice(11) +
                  '</b> ' +
                  h(l.name) +
                  (week ? mut(h(l.coach) + ' · ' + h(l.hall)) : ''),
                () => details(l),
                'slot ' + (mine(l) ? 'booked' : ''),
              ),
            )
            .join('') +
          (month && ls.length > 2
            ? btn(
                'Ещё ' + (ls.length - 2),
                () => {
                  date = dt
                  mode = 'День'
                  render()
                },
                'text',
              )
            : '') +
          '</div>'
        )
      }).join('') +
      '</div></div>'
  } else
    body =
      lessons
        .filter((l) => (list ? l.start >= (date === d.today ? d.now : date) : l.start.startsWith(date)))
        .map((l) => lessonRow(l))
        .join('') || '<p>На выбранные даты занятий нет.</p>'
  return (
    line('<h1>' + page + '</h1>', admin ? btn('+ Занятие', () => editLesson(), 'primary') : '') +
    '<section class="panel">' +
    line(
      row(
        ib('left', 'Назад', () => move(-1)),
        '<input type="date" id="pick" value="' + date + '">',
        ib('right', 'Вперёд', () => move(1)),
        btn(
          'Сегодня',
          () => {
            date = d.today
            render()
          },
          'text',
        ),
      ),
      row(
        ...['День', 'Неделя', 'Месяц', 'Список'].map((m) =>
          btn(
            m,
            () => {
              mode = m
              render()
            },
            mode === m ? 'primary' : 'outline',
          ),
        ),
      ),
    ) +
    '<form id="filters">' +
    [
      ['style', 'Направления', 'styles'],
      ['class', 'Классы', 'classes'],
      ['teacher', 'Преподаватели', 'teachers'],
      ['room', 'Залы', 'rooms'],
      ['level', 'Уровни'],
    ]
      .map(([k, s, t]) => select(k, '', [['', s], ...(t ? lookup(t) : levels)], filters[k]))
      .join('') +
    btn(
      'Сбросить',
      () => {
        filters = {}
        render()
      },
      'text',
    ) +
    '</form>' +
    body +
    '</section>'
  )
}
const labelLesson = (l) => l.start.replace('T', ' · ') + ' · ' + l.name + ' · ' + l.coach
function futureOptions() {
  return d.lessons.filter((l) => l.start > d.now).map((l) => [l.id, labelLesson(l)])
}
function details(l, p = d) {
  let b = mine(l, p),
    future = l.start > d.now,
    user = p.profile.id,
    full = l.taken >= l.capacity,
    late = Date.parse(l.start + '+03:00') - Date.now() < 10800000 && b?.status === 'reserved'
  let s =
    '<img class="cover" src="' +
    l.photo +
    '.jpg"><p>' +
    fmt(l.start.slice(0, 10), { weekday: 'long', month: 'long', day: 'numeric' }) +
    ' · ' +
    l.start.slice(11) +
    ' · ' +
    l.duration +
    ' мин</p>' +
    mut(h(l.coach) + ' · Зал «' + h(l.hall) + '» · ' + h(l.level)) +
    '<p>' +
    h(l.description) +
    '</p><p>Мест свободно ' +
    (l.capacity - l.taken) +
    ' из ' +
    l.capacity +
    '</p>'
  if (user !== d.me.id) s += '<p>Клиент · ' + h(p.profile.name) + '</p>'
  if (b) s += mut(status[b.status])
  if (future) {
    if (guest) s += btn('Войти для записи', () => auth(), 'primary')
    else if (!b)
      s += btn(
        full ? 'В лист ожидания' : 'Записаться',
        () => save('book', { user, id: l.id, wait: full }, full ? 'Вы в очереди' : 'Запись оформлена'),
        'primary',
      )
    else
      s +=
        '<p>' +
        (late
          ? 'До начала менее трёх часов. Отмена и перенос со списанием.'
          : 'Отмена без списания не позднее чем за 3 часа.') +
        '</p>' +
        row(
          btn(
            'Отменить запись',
            () =>
              ask('Отменить запись?', late ? 'Занятие будет списано.' : 'Без списания занятия.', () =>
                save('cancel', { id: b.id, user }, 'Запись отменена'),
              ),
            'outline',
          ),
          btn(
            'Перенести',
            () =>
              pop(
                'Перенос',
                form(
                  (late ? 'Старое занятие будет списано.' : '') +
                    select(
                      'to',
                      'Новое занятие',
                      futureOptions().filter(([i]) => i !== l.id),
                    ),
                  (a) => save('move', { user, id: b.id, to: +a.to }, 'Запись перенесена'),
                  'Перенести',
                ),
              ),
            'outline',
          ),
        )
  }
  if (admin || teacher?.id === l.teacher) s += btn('Состав группы', () => roster(l), 'text')
  if (admin && future) s += btn('Изменить занятие', () => editLesson(l), 'text')
  pop(h(l.name), s)
}
async function roster(l) {
  let group = await api('roster', { id: l.id })
  pop(
    'Состав группы',
    mut(h(labelLesson(l))) +
      group
        .map((b) =>
          line(
            h(b.name),
            b.status !== 'spent'
              ? mut(status[b.status])
              : row(
                  ...['yes', 'no'].map((value) =>
                    btn(
                      value === 'yes' ? 'Был' : 'Не был',
                      () => save('attendance', { id: b.id, value }, 'Отмечено', () => roster(l)),
                      b.attendance === value ? 'primary' : 'outline',
                    ),
                  ),
                ),
          ),
        )
        .join('') +
      (group.length ? '' : '<p>Записей нет</p>'),
  )
}
function editLesson(l = {}) {
  let series = l.series ? check('future', 'Изменить всю будущую серию', false) : ''
  let repeat =
    check('repeat', 'Повторять каждую неделю', true) +
    input('weeks', 'Количество недель', 6, 'number', 'min=1 max=52') +
    mut('Дни недели. Если ничего не выбрано, повторяется день начала.') +
    row(...['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((n, i) => check('d' + ((i + 1) % 7), n)))
  pop(
    l.id ? 'Редактировать занятие' : 'Новое занятие',
    form(
      select('class', 'Класс', lookup('classes'), l.class) +
        select('teacher', 'Преподаватель', lookup('teachers'), l.teacher) +
        select('room', 'Зал', lookup('rooms'), l.room) +
        input('start', 'Начало по Москве', l.start || shift(d.today, 1) + 'T12:00', 'datetime-local') +
        (l.id ? series : repeat),
      (a) => save('lesson', { ...a, id: l.id, days: [0, 1, 2, 3, 4, 5, 6].filter((i) => a['d' + i]) }),
    ) +
      (l.id
        ? btn(
            'Удалить занятие',
            () =>
              pop(
                'Отмена студией',
                form(
                  'Брони будут сняты без списания.' + series,
                  (a) => save('delete', { table: 'lessons', id: l.id, ...a }, 'Удалено'),
                  'Подтвердить удаление',
                ),
              ),
            'text',
          )
        : ''),
  )
}
const tables = {
  users: 'Пользователи',
  teachers: 'Преподаватели',
  rooms: 'Залы',
  styles: 'Направления',
  classes: 'Классы',
  plans: 'Тарифы',
}
function manage() {
  let table = Object.keys(tables).find((k) => tables[k] === tab)
  return (
    '<h1>Управление</h1><div class="tabs">' +
    [...Object.values(tables), 'Настройки', 'Лаборатория']
      .map((t) =>
        btn(
          t,
          () => {
            tab = t
            render()
          },
          tab === t ? 'primary' : 'outline',
        ),
      )
      .join('') +
    '</div><section class="panel">' +
    (tab === 'Настройки'
      ? settings()
      : tab === 'Лаборатория'
        ? lab()
        : head(tab, table === 'users' ? '' : btn('+ Добавить', () => edit(table), 'primary')) +
          menu(
            d[table].map((x) => [
              h(x.name) +
                mut(
                  h(
                    x.email
                      ? roles[x.role] + ' · ' + x.email
                      : x.capacity
                        ? x.capacity + ' мест'
                        : x.bio || x.level || '',
                  ),
                ),
              () => (table === 'users' ? person(x.id) : edit(table, x)),
            ]),
          )) +
    '</section>'
  )
}
function edit(table, x = {}) {
  let body = input('name', table === 'teachers' ? 'Имя' : 'Название', x.name)
  if (table === 'teachers')
    body +=
      area('bio', 'Специализация', x.bio) +
      (x.id
        ? ''
        : input('email', 'Email', '', 'email') +
          input('password', 'Пароль', '', 'password', 'minlength=8 required'))
  if (table === 'rooms') body += input('capacity', 'Вместимость', x.capacity, 'number')
  if (table === 'plans')
    body +=
      input('price', 'Цена ₽', x.price, 'number') +
      input('days', 'Срок в днях', x.days, 'number') +
      input('quota', 'Занятий · пусто для безлимита', x.quota, 'number', 'min=1')
  if (table === 'classes')
    body +=
      select('style', 'Направление', lookup('styles'), x.style) +
      select('level', 'Уровень', levels, x.level) +
      input('duration', 'Длительность в минутах', x.duration || 60, 'number') +
      area('description', 'Описание', x.description) +
      select('photo', 'Фото', [1, 2, 3, 4, 5, 6], x.photo)
  pop(
    tables[table],
    form(body, (a) => save('save', { table, id: x.id, ...a })) +
      (x.id
        ? btn(
            'Удалить',
            () => ask('Удалить?', h(x.name), () => save('delete', { table, id: x.id }, 'Удалено')),
            'text',
          )
        : ''),
  )
}
async function person(user) {
  let p = await api('person', { user })
  pop(
    h(p.profile.name),
    mut(h(p.profile.email)) +
      menu([
        ['Профиль', () => profile(p)],
        ['Память', () => memory(p)],
        ['Диалоги', () => archive(p)],
        [
          'Продать абонемент',
          () =>
            pop(
              'Продажа',
              form(
                select(
                  'plan',
                  'Тариф',
                  d.plans.map((x) => [x.id, x.name + ' · ' + x.price + ' ₽']),
                ) + input('starts', 'Действует с', d.today, 'date'),
                (a) => save('sell', { user, ...a }, 'Продано', () => person(user)),
                'Оформить',
              ),
            ),
        ],
        [
          'Записать на занятие',
          () =>
            pop(
              'Запись клиента',
              form(
                select('id', h(p.profile.name), futureOptions()),
                (a) => details(lesson(+a.id), p),
                'Выбрать',
              ),
            ),
        ],
      ]) +
      p.passes.map((x) => passCard(x, false, user)).join('') +
      '<h2>Записи</h2>' +
      p.bookings
        .map((b) =>
          btn(
            h(labelLesson(lesson(b.lesson))) + ' · ' + status[b.status],
            () => details(lesson(b.lesson), p),
            'menu',
          ),
        )
        .join(''),
    true,
  )
}
async function operations(p, user) {
  let data = user === d.me.id ? d : await api('person', { user })
  pop(
    h(p.name),
    mut(p.starts + ' — ' + p.ends) +
      (admin && p.status !== 'void'
        ? form(
            select('kind', 'Операция', [
              p.status === 'frozen' ? 'Разморозить' : 'Заморозить',
              'Продлить',
              ...(p.quota != null ? ['Изменить остаток'] : []),
              'Аннулировать',
            ]) + input('amount', 'Дни продления или новый доступный остаток', 1, 'number', 'min=0'),
            (a) =>
              ask('Подтверждение', h(a.kind) + ' · ' + h(p.name), () =>
                save('pass', { ...a, user, id: p.id }),
              ),
            'Продолжить',
          )
        : '') +
      '<h2>История операций</h2>' +
      data.ledger
        .filter((x) => x.pass === p.id)
        .map((x) => '<p>' + h(x.event) + mut(x.at.replace('T', ' ')) + '</p>')
        .join(''),
  )
}
function settings() {
  let c = d.settings
  const values = (f) => {
    let a = Object.fromEntries(new FormData(f))
    return { ...a, proxy: !!a.proxy, inspect: !!a.inspect }
  }
  const test = (k, s) =>
    row(
      btn(
        s,
        async (e, b) => {
          let result = $('#' + k)
          result.textContent = 'Проверка…'
          try {
            result.textContent = await api(k, values(b.form))
          } catch (e) {
            result.textContent = e.message
          }
        },
        'outline',
      ),
      '<span id="' + k + '"></span>',
    )
  return (
    head('OpenAI') +
    form(
      input(
        'key',
        'API-ключ · ' + (c.configured ? 'сохранён' : 'не задан'),
        '',
        'password',
        'autocomplete="new-password" placeholder="Оставьте пустым, чтобы сохранить текущий"',
      ) +
        test('key', 'Проверить ключ') +
        check('clear', 'Удалить сохранённый ключ') +
        select(
          'model',
          'Модель',
          [
            ['gpt-6-luna', 'GPT-6 Luna'],
            ['gpt-6.2-sol', 'GPT-6.2 Sol'],
            ['gpt-6.3-astra', 'GPT-6.3 Astra'],
          ],
          c.model,
        ) +
        select(
          'audio',
          'Транскрипция',
          ['gpt-transcribe', 'gpt-4o-mini-transcribe', 'whisper-1'],
          c.audio,
        ) +
        area('prompt', 'Системный промпт', c.prompt) +
        check('proxy', 'Использовать SOCKS5 без авторизации', c.proxy) +
        row(input('host', 'Адрес', c.host), input('port', 'Порт', c.port, 'number')) +
        test('proxy', 'Проверить SOCKS5') +
        check('inspect', 'Учебный режим для всех', c.inspect),
      (_, f) => save('settings', values(f)),
    )
  )
}
const json = (x) => '<pre>' + h(JSON.stringify(x, null, 2)) + '</pre>'
function lab() {
  return (
    head('Лаборатория', debug()) +
    mut('Изолированная копия без секретов · до 200 строк') +
    form(
      area('query', 'SQLite', 'SELECT * FROM lessons ORDER BY start LIMIT 10'),
      async (a) => {
        $('#result').innerHTML = json(await api('lab', a))
      },
      'Выполнить SELECT',
    ) +
    btn(
      'Таблицы и связи',
      async () => {
        $('#result').innerHTML = (await api('schema'))
          .map(
            (x) =>
              btn(
                h(x.name),
                () => {
                  $('[name=query]').value = 'SELECT * FROM ' + x.name
                  $('[name=query]').focus()
                },
                'outline',
              ) +
              '<pre>' +
              h(x.sql) +
              '</pre>',
          )
          .join('')
      },
      'text',
    ) +
    '<div id="result"></div>' +
    btn(
      'Восстановить демоданные',
      () =>
        pop(
          'Сброс базы',
          form(
            'Все изменения, пользователи и настройки будут удалены.' + input('confirm', 'Введите ПРАНА'),
            (a) => save('reset', a, 'База восстановлена'),
            'Сбросить',
          ),
        ),
      'text',
    )
  )
}
function inspect(i = history[0]?.op === 'state' && history[1]?.op === 'chat' ? 1 : 0, k = 'Обзор') {
  let x = history[i],
    panel = $('aside')
  if (!x) return toast('Пока нет запросов')
  if (modal.open) modal.close()
  panel.hidden = false
  let items = x.trace.filter((t) => t.key === k).map((t) => t.data)
  let stats = x.trace.filter((t) => t.data.usage).map((t) => t.data.usage)
  panel.innerHTML =
    head(
      'Инспектор',
      ib('close', 'Закрыть', () => (panel.hidden = true)),
    ) +
    select(
      'trace',
      'Запрос',
      history.map((r, j) => [j, 'POST /api · ' + r.op + ' · ' + (r.ms ?? 'ошибка') + ' мс']),
      i,
    ) +
    '<div class="tabs">' +
    ['Обзор', 'SQL', 'JSON', 'API', 'AI', 'Tools', 'Memory', 'Performance']
      .map((s) => btn(s, () => inspect(i, s), s === k ? 'primary' : 'outline'))
      .join('') +
    '</div>' +
    (k === 'Обзор'
      ? '<p>Браузер → POST /api → ' +
        h(x.op) +
        ' → SQLite</p>' +
        x.trace
          .map((t) => mut(t.key + ' · ' + h(t.data.q || t.data.tool || t.data.model || 'данные')))
          .join('')
      : k === 'JSON'
        ? json(x.response)
        : k === 'API'
          ? json({ method: 'POST', path: '/api', body: x.request, response: x.response })
          : k === 'Performance'
            ? mut('Стоимость в USD ориентировочная, без скидки за кэшированные токены.') +
              json({ ms: x.ms, usage: stats })
            : items.length
              ? items.map(json).join('')
              : mut('Нет событий этого типа'))
  $('[name=trace]').onchange = (e) => inspect(+e.target.value, k)
}
refresh().catch(report)
setInterval(() => {
  if (
    !busy &&
    !rec &&
    !modal.open &&
    ['Главная', 'Ассистент'].includes(page) &&
    d?.current &&
    d.chats.find((c) => c.id === d.current)?.updated < Date.now() - 1800000
  )
    refresh().catch(report)
}, 15000)
