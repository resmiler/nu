import argparse
import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

import numpy as np
import onnxruntime as ort
import yaml
from tokenizers import Tokenizer

ROOT = Path(__file__).resolve().parent
INDEX = ROOT / "index"


@lru_cache(None)
def encoder():
    tok = Tokenizer.from_file(str(ROOT / "model/tokenizer.json"))
    tok.no_truncation()
    tok.no_padding()
    session = ort.InferenceSession(str(ROOT / "model/model.onnx"), providers=["CPUExecutionProvider"])
    return tok, session


def embed(text):
    tok, session = encoder()
    ids = np.array([tok.encode(text).ids], dtype=np.int64)
    if ids.size > 512:
        raise ValueError(f"Слишком длинный текст ({ids.size} токенов)")
    inputs = dict(input_ids=ids, attention_mask=np.ones_like(ids), token_type_ids=np.zeros_like(ids))
    states = session.run(None, {i.name: inputs[i.name] for i in session.get_inputs()})[0]
    vector = states[0].mean(axis=0)
    return vector / np.linalg.norm(vector), ids.size


def documents(staff):
    seen = set()
    for path in sorted((ROOT / "knowledge-base").glob("*.md")):
        raw = unicodedata.normalize("NFC", path.read_text(encoding="utf-8-sig"))
        _, header, body = raw.split("---\n", 2)
        meta = yaml.safe_load(header)
        title, *parts = re.split(r"^## ", body.strip(), flags=re.M)
        sections = [part.strip().split("\n", 1) for part in parts]
        if (title.strip() != "# " + meta["title"] or meta["id"] in seen or
                [s[0] for s in sections] != ["Частый вопрос", "Ответ пользователю",
                                            "Порядок действий", "Для поддержки"]):
            raise ValueError(path)
        seen.add(meta["id"])
        question, answer, steps, note = [re.sub(r"\n{3,}", "\n\n", s[1].strip()) for s in sections]
        if not all((question, answer, steps, note)):
            raise ValueError(path)
        content = "\n\n".join([meta["title"], question, answer, steps])
        if staff:
            content += "\n\nДля поддержки\n" + note
        yield dict(meta, source=path.name, text=content, audience="staff" if staff else "public")


def build():
    INDEX.mkdir(exist_ok=True)
    for staff in (False, True):
        docs = list(documents(staff))
        vectors = []
        for doc in docs:
            vector, doc["tokens"] = embed("passage: " + doc["text"])
            vectors.append(vector)
        base = INDEX / docs[0]["audience"]
        np.save(base.with_suffix(".npy"), np.stack(vectors))
        base.with_suffix(".jsonl").write_text(
            "".join(json.dumps(d, ensure_ascii=False) + "\n" for d in docs), encoding="utf8")
        print(base.name, len(docs), vector.shape, max(d["tokens"] for d in docs))


def search(question, k=3, *, staff=False, role=None):
    if not question.strip() or k < 1:
        return []
    base = INDEX / ("staff" if staff else "public")
    docs = [json.loads(s) for s in base.with_suffix(".jsonl").read_text(encoding="utf8").splitlines()]
    scores = np.load(base.with_suffix(".npy")) @ embed("query: " + question.strip())[0]
    return [dict(docs[i], score=float(scores[i])) for i in np.argsort(-scores)
            if role is None or docs[i]["role"] in (role, "пользователь")][:k]


def context(question, **options):
    return "\n\n".join(f"[{d['source']}] {d['text']}" for d in search(question, **options))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("question", nargs="?")
    parser.add_argument("--build", action="store_true")
    parser.add_argument("--staff", action="store_true")
    parser.add_argument("--role")
    parser.add_argument("-k", type=int, default=3)
    args = parser.parse_args()
    if args.build:
        build()
    if args.question:
        print(context(args.question, k=args.k, staff=args.staff, role=args.role))
