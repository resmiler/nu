import re,json,sqlite3,math,os,httpx
from collections import Counter
import evidence
from flask import Flask,request,send_file,abort
from qdrant_client import QdrantClient,models
from snowballstemmer import stemmer
from rag import ROOT,embed
os.umask(0o077)
os.chdir(ROOT)
DATA=ROOT/'data' if not os.getenv('PRANA_TEST_DATA') else type(ROOT)(os.environ['PRANA_TEST_DATA'])
DATA.mkdir(exist_ok=True)
app=Flask(__name__)
db=sqlite3.connect(DATA/'base.db')
db.row_factory=sqlite3.Row
sql=db.execute
sql('create table if not exists docs(id integer primary key,name,text,arch,v)')
sql('create table if not exists runs(id integer primary key,t default current_timestamp,result)')
sql('create table if not exists config(id primary key,value)')
if not sql('select count(*) from docs').fetchone()[0]:
 for p in sorted((ROOT/'knowledge-base').glob('*.md')):
  sql('insert into docs(name,text,arch,v) values(?,?,0,1)',(p.name,p.read_text()))
 db.commit()
from routing import ARTICLE, assistant_question, search_query
if not sql('select 1 from docs where name=?',(ARTICLE,)).fetchone():
 sql('insert into docs(name,text,arch,v) values(?,?,0,1)',(ARTICLE,(ROOT/'knowledge-base'/ARTICLE).read_text()))
 db.commit()
calendar=sql("select * from docs where name='calendar.md' order by id desc limit 1").fetchone()
if calendar and calendar['v']==1 and not calendar['arch'] and calendar['text']==(ROOT/'knowledge-base/calendar.md').read_text():
 text=calendar['text'].replace('Проверьте общий календарь, период и фильтры.', 'Если на выбранные даты занятий нет, проверьте общий календарь, период и фильтры.').replace('1. Откройте','### Как сбросить фильтры\n1. Откройте').replace('2. Выберите','### Как выбрать неделю\n2. Выберите').replace('3. Откройте','### Где посмотреть свободные места\n3. Откройте')
 sql("insert into docs(name,text,arch,v) values('calendar.md',?,0,2)",(text,))
 db.commit()
q=QdrantClient(path=str(DATA/'q'))
stem=stemmer('russian')
def words(s):
 return [stem.stemWord(w) for w in re.findall(r'\w+',s.lower()) if w not in 'как что почему в на и с у я мне можно ли если по из где для не к а о за это мой пране'.split()]
def docs():
 return [dict(r) for r in sql('select * from docs order by id desc')]
def build():
 global chunks,counts,avg,phrases
 chunks=[]
 seen=set()
 points=[]
 for d in docs():
  name=d['name']
  if name in seen:continue
  seen.add(name)
  if d['arch']:continue
  body=re.sub(r'\A---\s*\n.*?\n---\s*\n','',d['text'],flags=re.S).split('## Для поддержки')[0].strip()
  title=body.splitlines()[0].strip('# ')
  parts=[body] if len(body)<1100 else re.split(r'(?m)(?=^## )',body)
  def add(s,section):
   try:vec,_=embed('passage: '+s)
   except ValueError:
    m=len(s)//2
    add(s[:m],section);add(s[m:],section);return
   item=dict(part=sum(x['doc']==d['id'] for x in chunks),source=name,version=d['v'],doc=d['id'],section=section,text=s,idx=len(chunks))
   chunks.append(item)
   points.append(models.PointStruct(id=item['idx'],vector=vec.tolist(),payload=item))
  for part in parts:
   if part.strip() and part.strip().strip('# ')!=title or len(parts)==1:
    add(part.strip() if len(parts)==1 else title+'\n'+part.strip(),part.strip().splitlines()[0].strip('# ')[:150])
 if q.collection_exists('kb'):q.delete_collection('kb')
 q.create_collection('kb',vectors_config=models.VectorParams(size=384,distance=models.Distance.COSINE))
 if points:q.upsert('kb',points)
 phrases=json.loads((ROOT/"local_terms.json").read_text())
 aliases=json.loads((ROOT/'synonyms.json').read_text())
 counts=[Counter(words(c['text']+' '+aliases.get(c['source'][:-3],''))) for c in chunks]
 avg=sum(sum(c.values()) for c in counts)/max(1,len(counts))
def retrieve(s):
 s=search_query(s)
 vec,_=embed('query: '+s)
 a=[(p.id,p.score) for p in q.query_points('kb',query=vec.tolist(),limit=7).points]
 terms=set(words(s))
 n=len(counts)
 weights={w:math.log((n+1)/(sum(w in c for c in counts)+.5)) for w in terms}
 b=[]
 for i,c in enumerate(counts):
  score=sum(weights[w]*2.5*c[w]/(c[w]+1.5*(.25+.75*sum(c.values())/(avg or 1))) for w in terms)
  if score:b.append((i,score))
 b=sorted(b,key=lambda x:-x[1])[:7]
 rr=Counter()
 for channel in (a,b):
  for rank,(i,_) in enumerate(channel,1):rr[i]+=1/(60+rank)
 def show(items):return [dict(chunks[i],score=round(float(v),6)) for i,v in items]
 chosen=rr.most_common(3)
 if a and a[0][0] not in dict(chosen):chosen[-1]=(a[0][0],rr[a[0][0]])
 return dict(vector=show(a),bm25=show(b),context=show(chosen),pinned=chosen!=rr.most_common(3))
def config():
 r=sql('select value from config').fetchone()
 return json.loads(r[0]) if r else dict(key='',proxy='',model='gpt-4o-mini')
def call(c,path='',body=None):
 with httpx.Client(proxy=c['proxy'] or None,trust_env=False,timeout=30) as client:
  if not path:
   if not c['proxy']:raise ValueError('Укажите SOCKS5')
   return client.get('https://api.openai.com/').status_code
  r=client.request('POST' if body else 'GET','https://api.openai.com/v1/'+path,headers={'Authorization':'Bearer '+c['key']},json=body)
  r.raise_for_status()
  return r.json()
NO='В документации нет подтверждённой информации.'
def answer(s,r=None,local=False):
 if r is None:r=retrieve(s)
 c=config()
 if local:c['key']=''
 ctx=r['context']
 if search_query(s)!=s:r['searchQuery']=search_query(s)
 r.update(question=s,answer=NO,sources=[],mode=c['model'] if c['key'] else 'Выдержка')
 codes=re.findall(r'\b[A-Za-z]+[-_]?\d+\b',s)
 if not ctx:
  r['reason']='Нет активных фрагментов в базе.'
  return r
 if any(all(code.lower() not in x['text'].lower() for x in ctx) for code in codes):
  r['reason']='В найденных материалах нет указанного кода ошибки.'
  r['mode']='Проверка кода без вызова модели'
  return r
 if assistant_question(s):
  article=next((x for x in chunks if x['source']==ARTICLE),None)
  if article:
   text=article['text'].split('## Ответ пользователю')[-1].split('## Порядок действий')[0].strip()
   r.update(mode='Направление к AI-ассистенту · без вызова модели',answer=text,sources=[article['doc']],route=True)
  return r
 if c['key']:
  evidence.generate(call,c,r)
 else:
  terms=set(words(search_query(s)))-set(words('могу помощью куда есть теперь случайно поставил вижу кто хочу мне можно ли пожалуйста шанс'))
  def local_match(x):
   phrases_found=[p for p in phrases.get(x['source'][:-3],[]) if p in s.lower()]
   matches=terms.intersection(counts[x['idx']]).union(terms.intersection(words(' '.join(phrases_found))))
   return len(matches)+2*bool(phrases_found),len(matches)
  x=max(ctx,key=lambda x:(local_match(x),x['idx']==r['vector'][0]['idx']))
  if r['bm25'] and r['vector'][0]['idx']==r['bm25'][0]['idx'] and local_match(x)[0]==local_match(x)[1]:
   x=r['vector'][0]
  matched=local_match(x)[1]
  coverage=matched/max(1,len(terms))
  r.update(coverage=round(coverage*100,1),candidate=x['doc'])
  qualifiers=re.findall(r'\b(?:через|по|без|с помощью)\s+([а-яёa-z-]+)',s.lower())
  missing=any(not set(words(term)).intersection(counts[x['idx']]) for term in qualifiers if words(term) and not re.fullmatch('понедельникам|вторникам|средам|четвергам|пятницам|субботам|воскресеньям',term))
  if missing:
   r['reason']='В статье не подтверждено указанное условие или способ действия.'
   return r
  if not r['bm25'] or r['vector'][0]['score']<=.78 or coverage<.5 or (matched<2 and coverage<1) or x['source']==ARTICLE:
   r['reason']='Для локальной выдержки недостаточно совпадений или сходства. Выбранный фрагмент покрывает %.0f%% слов вопроса.'%(coverage*100)
   return r
  r.update(answer=x['text'].split('## Ответ пользователю')[-1].strip(),sources=[x['doc']])
 return r
build()
from cases import fixtures,rules,negative
from time import monotonic
sql('create table if not exists batches(id integer primary key,t default current_timestamp,info)')
if 'batch' not in [x['name'] for x in sql('pragma table_info(runs)')]:
 sql('alter table runs add column batch integer')
 # Границы ранее исследованных прогонов именно этой базы.
 old=sql('select count(*) from runs').fetchone()[0]
 limits=[61,122,183,186,189,253] if old>=253 and sql('select t from runs where id=1').fetchone()[0]=='2026-12-28 15:19:56' else []
 start=1
 for end in limits+[old]:
  if start>end:continue
  row=sql('select t,result from runs where id between ? and ? order by id limit 1',(start,end)).fetchone()
  if not row:continue
  info=dict(model=json.loads(row['result']).get('mode','Архив'),size=end-start+1,version='Архив',label='История')
  bid=sql('insert into batches(t,info) values(?,?)',(row['t'],json.dumps(info))).lastrowid
  sql('update runs set batch=? where id between ? and ?',(bid,start,end))
  start=end+1
db.commit()

def tests(target=None):
 rows=[]
 seen=set()
 for x in chunks:
  id=x['doc']
  if id in seen or target and target!=id:continue
  seen.add(id)
  text=x['text']
  title=text.splitlines()[0].strip('# ')
  lines=[l for l in text.splitlines()[1:] if l.strip() and not l.startswith('#')]
  name=x['source'][:-3]
  known=x['source'] in fixtures and (x['version']==1 or name=='account' and 'Войти как' in text or name=='calendar' and 'Сбросить' in text)
  second,third,_=fixtures[x['source']] if known else ('','','')
  for j,s in enumerate([title,second or 'Подскажите по теме «'+title+'»',third or 'Что говорится про '+(lines or [title])[0][:90].rstrip('?')+'?']):
   fact,pattern=rules[name][2 if j==2 else 0:4 if j==2 else 2] if known else ('','')
   rows.append(dict(question=s,expected=id,key='',fact=fact,pattern=pattern,topic=name,condition=j==2))
 if not target:
  rows.extend(dict(question=s,expected=None,key='') for s in negative)
 return rows

def snapshot():
 return {x['source']:x['version'] for x in chunks}

def begin(label,size,local=False):
 c=config()
 info=dict(model=c['model'] if c['key'] and not local else 'Выдержка',size=size,label=label,version=evidence.VERSION,
           documents=snapshot(),params='E5 + BM25 · 7 + 7 · RRF 60 · топ-3 с лидером E5',local=local or not c['key'])
 bid=sql('insert into batches(info) values(?)',(json.dumps(info,ensure_ascii=False),)).lastrowid
 db.commit()
 return bid

def grade(t,r):
 if r.get('invalid'):return False
 if not t['expected']:return r['answer']==NO
 if t['expected'] not in r['sources']:return False
 a=' '.join(r['answer'].lower().replace('ё','е').split())
 if t.get('pattern'):
  bad={'voice':r'\b(?!3\b)\d+ минут|тридцать минут|без ограничений',
       'register':r'\b(?!8\b)\d+ символ',
       'cancel':r'15:00.{0,30}(?:уже платно|не бесплат|уже спишется)',
       'waitlist':r'ожидание (?:расходует|уменьшает|тратит)',
       'purchase':r'реальные деньги списываются',
       'balance':r'доступно (?:еще )?(?!3\b)\d+'}
  contradiction=t['condition'] and re.search(bad.get(t['topic'],r'(?!)'),a)
  r['factOK']=bool(re.search(t['pattern'],a) and not contradiction)
  return r['factOK']
 return True

def run(t,bid):
 trace={}
 start=monotonic()
 info=json.loads(sql('select info from batches where id=?',(bid,)).fetchone()[0])
 if info.get('documents')!=snapshot():raise ValueError('База изменилась. Начните новый прогон.')
 try:
  if not info.get('local') and config()['model']!=info['model']:raise ValueError('Модель изменилась')
  trace=retrieve(t['question'])
  r=answer(t['question'],trace,info.get('local'))
  ok=grade(t,r)
  result={**t,**r,'ok':ok}
 except Exception as e:
  result={**t,**trace,'ok':False,'error':type(e).__name__}
  if isinstance(e,httpx.HTTPStatusError):result['status']=e.response.status_code
 result['elapsed']=round(monotonic()-start,2)
 sql('insert into runs(result,batch) values(?,?)',(json.dumps(result,ensure_ascii=False),bid))
 db.commit()
 return result
@app.get('/')
def home():return send_file('index.html')
@app.post('/api/<op>')
def api(op):
 if request.host not in ('localhost:5055','127.0.0.1:5055') or not request.is_json:abort(403)
 p=request.json
 try:
  c=config()
  if op=='state':return dict(docs=docs(),model=c['model'],key=bool(c['key']),proxy=c['proxy'] if p.get('settings') else bool(c['proxy']),tests=tests(),size=len(chunks))
  if op=='batches':return [dict(json.loads(r['info']),id=r['id'],time=r['t'],done=r['done']) for r in sql('select *, (select count(*) from runs where batch=batches.id) done from batches order by id desc')]
  if op=='begin':return dict(id=begin(p['label'],p['size'],p.get('local',False)))
  if op=='history':return [dict(json.loads(r['result']),time=r['t']) for r in sql('select * from runs where batch=? order by id',(p['id'],))]
  if op=='ask':return answer(p['question'])
  if op=='test':
   test=next((t for t in tests() if t['question']==p['test']['question'] and t['expected']==p['test']['expected']),None)
   if not test:return dict(error='Набор вопросов изменился. Обновите страницу.'),409
   return run(test,p['id'])
  if op in ('save','proxy','key','model'):
   for field in ('key','proxy','model'):
    if p.get('clear'+field):c[field]=''
    elif p.get(field):c[field]=p[field].strip()
   if op=='model' and not p.get('model','').strip():return dict(error='Введите название модели.'),400
   if op in ('key','model') and not c['key']:return dict(error='Введите ключ API OpenAI.'),400
   if op=='proxy' and not c['proxy']:return dict(error='Введите адрес SOCKS5 и порт.'),400
   if c['proxy']:
    try:
     url=httpx.URL(c['proxy'])
     if url.scheme!='socks5' or not url.host or not url.port or url.port>65535 or url.path!='/' or url.query or url.fragment or ' ' in url.host:
      raise ValueError()
    except (ValueError,httpx.InvalidURL):
     return dict(error='Проверьте адрес прокси. Пример — socks5://127.0.0.1:1080. Порт должен быть от 1 до 65535.'),400
   if op=='save':
    sql('insert or replace into config values(1,?)',(json.dumps(c),));db.commit()
    return dict(message='Настройки сохранены.')
   try:
    if op=='proxy':
     call(c)
     return dict(message='Прокси работает. Получен ответ от api.openai.com через SOCKS5.')
    if op=='model':
     messages=[dict(role='system',content='Return a JSON object.'),dict(role='user',content='Return exactly {"ok":true}')]
     result=call(c,'chat/completions',dict(model=c['model'],messages=messages,response_format=dict(type='json_object')))
     try:
      content=json.loads(result['choices'][0]['message']['content'])
      if not isinstance(content,dict) or content.get('ok') is not True:raise ValueError()
     except (KeyError,IndexError,ValueError,TypeError):
      return dict(error='Модель не вернула ожидаемый JSON. Проверьте поддержку формата ответа чата.'),400
     return dict(message=f"Модель {c['model']} ответила. Формат JSON проверен.")
    call(c,'models')
    return dict(message='Ключ принят. Список моделей OpenAI доступен.')
   except httpx.HTTPStatusError as e:
    code=e.response.status_code
    message={401:'OpenAI отклонил ключ. Проверьте, что он скопирован полностью и не отозван.',403:'OpenAI запретил доступ. Проверьте права ключа и регион подключения.',429:'Превышен лимит OpenAI. Проверьте квоту или повторите позже.'}.get(code,'OpenAI вернул ошибку. Повторите проверку позже.')
    if op=='model':
     message={404:'Модель не найдена или недоступна для этого ключа. Проверьте название и права проекта.',400:'Проверьте название модели и поддержку Chat Completions с ответом в JSON.',403:'Доступ к модели запрещён. Проверьте права проекта и регион подключения.'}.get(code,message)
    return dict(error=f'{message} (HTTP {code})'),400
   except httpx.TimeoutException:
    return dict(error='Время ожидания истекло. Проверьте доступность сети и настройки прокси.'),400
   except httpx.ProxyError:
    return dict(error='SOCKS5 отклонил подключение. Проверьте логин, пароль и разрешения прокси.'),400
   except httpx.LocalProtocolError:
    return dict(error='Проверьте ключ API на пробелы и переносы строк.'),400
   except Exception:
    return dict(error='Не удалось подключиться к OpenAI через SOCKS5. Проверьте адрес, порт и данные входа прокси.' if c['proxy'] else 'Не удалось связаться с OpenAI. Проверьте сеть и доступность API.'),400
  if op in ('edit','build'):
   if op=='edit':
    name=p['name'].strip()
    if not name or not p['text'].strip():raise ValueError('Заполните название и текст')
    old=sql('select * from docs where name=? order by id desc limit 1',(name,)).fetchone()
    if (old['id'] if old else None)!=p.get('id'):raise ValueError('Конфликт версии или имени')
    id=sql('insert into docs(name,text,arch,v) values(?,?,?,?)',(name,p['text'],p['arch'],old['v']+1 if old else 1)).lastrowid
   build();db.commit()
   if op=='edit':
    suite=tests(id)
    if suite:
     bid=begin('После изменения '+name,len(suite))
     for t in suite:run(t,bid)
   return dict(message='Индекс обновлён')
  abort(404)
 except Exception as e:
  db.rollback()
  if op in ('edit','build'):build()
  return dict(error=str(e) if type(e)==ValueError and op in ('edit','ask') else type(e).__name__+(' '+str(e.response.status_code) if isinstance(e,httpx.HTTPStatusError) else '')),400
if __name__=='__main__':app.run(port=5055,threaded=False)
