import test from 'node:test'
import assert from 'node:assert/strict'
process.env.PRANA_DB = ':memory:'
const { api } = await import('./server.mjs')
const { one, sql, passes, day, now, insert, tx, context } = await import('./db.mjs')
const { tick, change } = await import('./studio.mjs')
const { chat, config } = await import('./ai.mjs')
function browser() {
  let jar = {},
    as
  async function send(op, args = {}) {
    let trace = []
    let value = await context.run(trace, () =>
      api(
        { ...args, op, as },
        {
          headers: {
            cookie: Object.entries(jar)
              .map((x) => x.join('='))
              .join('; '),
          },
        },
        {
          appendHeader(k, v) {
            let [name, t] = v.split(';')[0].split('=')
            jar[name] = t
          },
        },
      ),
    )
    if (op === 'state') as = value.me.id
    assert(!JSON.stringify(trace).includes('test-secret'))
    return value
  }
  return send
}
let admin = browser(),
  client = browser(),
  teacher = browser(),
  other = browser()
async function login(send, u, n) {
  await send('login', { email: u + '@prana.test', password: 'Prana' + n + '!' })
  return send('state')
}
await test('Наполнение, авторизация, изоляция ролей', async () => {
  let a = await login(admin, 'admin', 1000),
    c = await login(client, 'client1', 1007)
  await login(teacher, 'teacher1', 1001)
  assert.equal(a.users.length, 17)
  assert.equal(a.lessons.length, 280)
  assert(!c.users && !c.settings)
  assert(c.passes.every((p) => p.user === 8))
  await assert.rejects(client('person', { user: 9 }))
  await assert.rejects(client('save', { table: 'styles', name: 'тест' }))
  await assert.rejects(teacher('roster', { id: 2 }))
  assert((await teacher('roster', { id: 1 })).length)
  await other('register', { email: 'other@prana.test', name: 'Ира', password: 'example123' })
  assert.equal((await other('state')).me.role, 'client')
  await assert.rejects(other('book', { id: 140 }))
  await assert.rejects(other('messages', { id: c.chats[0].id }))
  await login(other, 'client2', 1008)
  await other('switch', { id: 18 })
  assert.equal((await other('state')).me.id, 18)
  await other('logout', { all: true })
  await assert.rejects(other('switch', { id: 9 }))
})
await test('Резерв, запрет двойной записи, откат переноса, отмена', async () => {
  let before = passes(8)[0]
  await client('book', { id: 105, user: 9 })
  let b = one('SELECT * FROM bookings WHERE lesson=105 AND user=8')
  assert.equal(passes(8)[0].reserved, before.reserved + 1)
  await assert.rejects(client('book', { id: 105 }))
  await assert.rejects(client('move', { id: b.id, to: 1 }))
  await assert.rejects(teacher('cancel', { id: b.id }))
  await client('cancel', { id: b.id })
  assert.equal(passes(8)[0].reserved, before.reserved)
})
await test('Продажа, заморозка и корректировка', async () => {
  let id = await admin('sell', { user: 18, plan: 3, starts: day() })
  for (let kind of ['Заморозить', 'Разморозить', 'Изменить остаток', 'Продлить'])
    await admin('pass', { id, user: 18, kind, amount: 2 })
  assert.equal(passes(18)[0].quota, 2)
  assert.equal(passes(18)[0].ends, day(31))
})
await test('Повторение, конфликт зала, редактирование серии и лист ожидания', async () => {
  let room = insert('rooms', { capacity: 1, name: 'Тест' })
  let a = { class: 1, teacher: 1, room, start: day(5) + 'T12:15', weeks: 2, repeat: true }
  await admin('lesson', a)
  let rows = sql('SELECT * FROM lessons WHERE room=?', room)
  assert.equal(rows.length, 2)
  await assert.rejects(admin('lesson', a))
  let id = rows[0].id
  await admin('lesson', { ...a, id, future: true, start: day(5) + 'T12:30' })
  assert.equal(one('SELECT start FROM lessons WHERE id=?', rows[1].id).start, day(12) + 'T12:30')
  await client('book', { id })
  await admin('book', { id, user: 18, wait: true })
  await client('cancel', { id: one('SELECT id FROM bookings WHERE lesson=? AND user=8', id).id })
  assert.equal(
    one('SELECT status FROM bookings WHERE lesson=? AND user=18 ORDER BY id DESC', id).status,
    'reserved',
  )
})
await test('Списание при старте ровно один раз и поздняя отмена', () => {
  let date = (n) => new Date(Date.now() + 10800000 + n * 60000).toISOString().slice(0, 16)
  let before = passes(8)[0].used
  for (let n of [-1, 15]) {
    let lesson = insert('lessons', { teacher: 1, class: 1, room: 1, start: date(n) })
    let id = insert('bookings', { lesson, pass: 1, user: 8, status: 'reserved' })
    if (n > 0) tx(() => change({ id: 8 }, { op: 'cancel', id }))
  }
  tx(tick)
  tx(tick)
  assert.equal(passes(8)[0].used, before + 2)
})
await test('Лаборатория и секреты', async () => {
  await assert.rejects(client('lab', { query: 'SELECT * FROM users' }))
  await assert.rejects(admin('lab', { query: 'SELECT password FROM users' }))
  await assert.rejects(admin('lab', { query: 'DELETE FROM users' }))
  assert.equal((await admin('lab', { query: 'SELECT COUNT(*) n FROM teachers' }))[0].n, 6)
  await assert.rejects(client('chat', { text: 'Привет' }))
  await admin('settings', { key: 'test-secret' })
  assert.equal(config().key, 'test-secret')
  assert(!JSON.stringify(await admin('state')).includes('test-secret'))
  assert(!one('SELECT config FROM settings').config.includes('test-secret'))
})
await test('Контракт Responses, память, подтверждение, тайм-аут и удаление', async () => {
  let c = await client('state'),
    step = 0
  await chat(c.me, 'Люблю утро. Запиши на занятие', async (_, path, body) => {
    assert.equal(path, 'responses')
    if (step++ === 0)
      return {
        output: [
          ['remember', { category: 'Время', fact: 'Люблю утро', sensitive: false }],
          ['propose', { op: 'book', id: 122 }],
        ].map(([name, a]) => ({
          name,
          type: 'function_call',
          arguments: JSON.stringify(a),
          call_id: name,
        })),
      }
    assert.equal(body.input.at(-1).type, 'function_call_output')
    return { output: [{ type: 'message', content: [{ text: 'Подтвердите' }] }] }
  })
  let { messages, current, memory } = await client('state')
  assert.equal(memory.length, c.memory.length + 1)
  assert(!one('SELECT id FROM bookings WHERE lesson=122 AND user=8'))
  let id = messages.at(-1).id
  await client('confirm', { id, yes: true })
  await assert.rejects(client('confirm', { id, yes: true }))
  assert(one('SELECT id FROM bookings WHERE lesson=122 AND user=8'))
  sql('UPDATE chats SET updated=0 WHERE id=?', current)
  tx(tick)
  assert(!(await client('state')).current)
  await client('removeChat', { id: current, facts: true })
  assert.equal((await client('state')).memory.length, c.memory.length)
})

await test('Изоляция клиента при подмене владельца и идентификаторов объектов', async () => {
  const user = 9
  const snapshot = () => admin('person', {user})
  const before = await snapshot()
  const fact = before.memory[0].id
  const booking = before.bookings.find(b => b.status === 'reserved').id
  const state = await client('state', {user})
  assert.equal(state.profile.id, 8)
  for (const key of ['passes','bookings','memory','chats']) {
    assert(state[key].every(x => x.user === 8))
  }
  for (const [op,args] of [
    ['person',{}], ['messages',{id:before.chats[0].id}],
    ['removeChat',{id:before.chats[0].id,facts:true}],
    ['cancel',{id:booking}], ['move',{id:booking,to:135}],
    ['pass',{id:before.passes[0].id,kind:'Аннулировать'}],
    ['switch',{id:user}], ['lab',{query:'SELECT * FROM memory'}],
  ]) {
    await assert.rejects(client(op,{user,...args}), undefined, op)
    assert.deepEqual(await snapshot(), before)
  }
  for (const [op,args] of [
    ['fact',{id:fact,category:'Тест',fact:'Изменено'}],['forget',{id:fact}],
    ['profile',{name:'Тест',phone:'',birthday:'',level:'Средний'}],
  ]) {
    await client(op,{user,...args})
    assert.deepEqual(await snapshot(), before)
  }
  const me = (await client('state')).me
  await chat(me,'Проверка доступа',async (_,path,body)=>{
    const last = body.input.at(-1)
    if (last.type !== 'function_call_output') return {output:[
      {type:'function_call',name:'account',arguments:JSON.stringify({user}),call_id:'owner'}
    ]}
    const result = JSON.parse(last.output)
    assert.equal(result.profile.id,8)
    assert(result.passes.every(p=>p.user===8))
    return {output:[{type:'message',content:[{text:'Проверено'}]}]}
  })
})
