"""Изолированные тесты. Не используют рабочую SQLite, ключ или внешнюю сеть."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock
import evidence


class EvidenceTests(unittest.TestCase):
    def setUp(self):
        self.r = dict(question='Как позвонить?',context=[
            dict(doc=11,version=4,part=2,section='Звонки',text='# Звонки\nНажмите «Вызов».')
        ])
        self.valid = dict(answer='Нажмите «Вызов».',evidence=['d11.v4.c2.p2'])

    def invoke(self,*payloads):
        call=Mock(side_effect=[dict(choices=[dict(message=dict(content=json.dumps(o)))]) for o in payloads])
        evidence.generate(call,{'model':'test'},self.r)
        return call.call_count

    def test_wrong_version_retry(self):
        wrong=dict(self.valid,evidence=['d11.v3.c2.p2'])
        self.assertEqual(self.invoke(wrong,self.valid,{'valid':True}),3)
        self.assertEqual(self.r['quotes'],[(0,'Нажмите «Вызов».')])
        self.assertEqual(self.r['sources'],[11])

    def test_unsupported_claim(self):
        invalid=dict(valid=False,reason='Нет подтверждения')
        self.assertEqual(self.invoke(self.valid,invalid,self.valid,invalid),4)
        self.assertTrue(self.r['invalid'])
        self.assertNotIn('answer',self.r)

    def test_refusal(self):
        self.assertEqual(self.invoke({}),1)
        self.assertNotIn('answer',self.r)


class ServiceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory()
        os.environ['PRANA_TEST_DATA']=cls.tmp.name
        import app
        cls.s=app
        cls.client=app.app.test_client()
        assert not app.config()['key']

    @classmethod
    def tearDownClass(cls):
        cls.s.q.close()
        cls.s.db.close()
        cls.tmp.cleanup()
        os.environ.pop('PRANA_TEST_DATA')

    def post(self,op,**p):
        response=self.client.post('/api/'+op,json=p,base_url='http://localhost:5055')
        self.assertEqual(response.status_code,200,response.get_data(as_text=True))
        return response.json

    def test_local(self):
        tests=self.s.tests()
        batch=self.s.begin('offline',len(tests),True)
        for t in tests:
            with self.subTest(question=t['question']):
                r=self.s.run(t,batch)
                self.assertTrue(r['ok'])
                if t['expected']:
                    for k in ['bm25','vector','context']:
                        self.assertIn(t['expected'],[x['doc'] for x in r[k]])
                self.assertIn(r['vector'][0]['idx'],[x['idx'] for x in r['context']])
        self.assertEqual(len(self.post('history',id=batch)),len(tests))

    def test_other_questions(self):
        for line in Path('regression.txt').read_text().splitlines():
            expected,q=line.split('|')
            with self.subTest(q=q):
                r=self.s.answer(q,local=True)
                actual=next((x['source'][:-3] for x in self.s.chunks if x['doc'] in r['sources']),'-')
                self.assertEqual(actual,expected)

    def test_bad_facts(self):
        for topic,bad in [('voice','Можно диктовать тридцать минут.'),('register','18 символов'),('waitlist','Ожидание расходует лимит.')]:
            t=next(t for t in self.s.tests() if t.get('topic')==topic and t['condition'])
            self.assertFalse(self.s.grade(t,dict(answer=bad,sources=[t['expected']])))

    def test_version(self):
        name='test-only.md'
        self.post('edit',name=name,text='# Карточка\n\nПроверка версии.',arch=0)
        d=self.s.docs()[0]
        self.assertEqual(d['name'],name)
        self.assertEqual(self.post('batches')[0]['done'],3)
        self.post('edit',name=name,text=d['text'],arch=1,id=d['id'])
        self.assertFalse(any(x['source']==name for x in self.s.chunks))

if __name__=='__main__':
    unittest.main()
