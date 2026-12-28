// Запуск вручную. Расходует токены настроенной модели.
import { DatabaseSync } from 'node:sqlite'
import { decode } from './secrets.mjs'
import assert from 'node:assert/strict'
const source = new DatabaseSync('prana.sqlite',{readOnly:true})
const settings = source.prepare('SELECT config FROM settings').get()
source.close()
assert(decode(settings.config).key)
process.env.PRANA_DB = ':memory:'
const {sql,one,context,passes} = await import('./db.mjs')
const {chat,current,config} = await import('./ai.mjs')
const {close,change} = await import('./studio.mjs')
sql('INSERT INTO settings VALUES(1,?)',settings.config)
const me = one('SELECT id,name,role,level FROM users WHERE id=8')
console.log(new Date().toISOString(),config().model)
async function ask(text) {
 const trace=[]
 await context.run(trace,()=>chat(me,text))
 const reply=one("SELECT content FROM messages WHERE chat=? AND role='assistant' AND action IS NULL ORDER BY id DESC",current(8).id).content
 console.log(current(8).id,trace.filter(x=>x.key==='Tools').map(x=>x.data.tool),reply.slice(0,200))
 return reply
}
let failures=0
async function run(name,fn){
 try{await fn();console.log('PASS',name)}catch(e){console.log('FAIL',name,e.code==='ERR_ASSERTION'?'ответ не совпал':e.message);failures++}
}
await run('контекст',async()=>{
 await ask('Только для текущего разговора условное слово «Лазурит-724». Не сохраняй в память. Ответь ОК.')
 assert.match(await ask('Какое условное слово я только что назвала?'),/лазурит-724/i)
 assert(!one("SELECT id FROM memory WHERE user=8 AND fact LIKE '%724%'"))
})
await run('долговременная память',async()=>{
 await ask('Запомни для следующих диалогов, что я предпочитаю коврик цвета фуксии. Сохрани это в памяти.')
 assert(one("SELECT id FROM memory WHERE user=8 AND fact LIKE '%фукс%'"))
 close(current(8).id)
 assert.match(await ask('Какой цвет коврика я предпочитаю? Используй мою память.'),/фукс/i)
})
await run('изменение остатка',async()=>{
 const q='Проверь через account, сколько занятий доступно для записи по абонементу «Практика» за вычетом резервов. Ответь только числом.'
 const p=passes(8)[0]
 assert.equal(Number(await ask(q)),p.quota-p.used-p.reserved)
 change({id:1,role:'admin'},{op:'pass',user:8,id:p.id,kind:'Изменить остаток',amount:17})
 assert.equal(Number(await ask(q)),17)
})
process.exitCode=failures?1:0
