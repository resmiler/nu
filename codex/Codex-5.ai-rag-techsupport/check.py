import json
import numpy as np
from rag import INDEX, search

cases = """account Как сменить профиль в браузере?
attendance Я преподаватель, где отмечать пришедших учеников?
balance Сколько тренировок у меня осталось?
book Хочу попасть на йогу, как записаться?
calendar В расписании ничего не видно
cancel Если отменю за два часа, потеряю занятие?
confirm Бот предложил тренировку, как завершить бронирование?
freeze Хочу приостановить действие абонемента
history Как стереть переписку вместе с фактами?
memory Как поменять то, что бот запомнил обо мне?
move Можно сдвинуть бронь на завтра?
offline Чат завис и молчит
pass-error Почему мой действующий абонемент не подходит для записи?
purchase Как приобрести пакет посещений?
register Как завести учётную запись?
series Хочу создать повторяющиеся тренировки по пятницам
studio-cancel Тренер заболел, как администратору отменить урок для всех?
voice Можно надиктовать вопрос голосом?
waitlist Если мест нет, как встать в очередь?""".splitlines()
for staff in (False, True):
    name = "staff" if staff else "public"
    docs = [json.loads(line) for line in (INDEX / (name + ".jsonl")).read_text().splitlines()]
    vectors = np.load(INDEX / (name + ".npy"))
    assert vectors.shape == (len(docs), 384)
    assert np.allclose(np.linalg.norm(vectors, axis=1), 1)
    assert all(("Для поддержки" in d["text"]) == staff for d in docs)
    ranks = []
    for line in cases:
        key, question = line.split(" ", 1)
        hits = search(question, len(docs), staff=staff)
        rank = [h["source"] for h in hits].index(key + ".md") + 1
        ranks.append(rank)
        if rank > 1:
            print(key, rank, hits[0]["source"])
    print(name, len(cases), "top1", ranks.count(1), "top3", sum(r <= 3 for r in ranks))
