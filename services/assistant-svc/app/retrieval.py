from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


@dataclass
class KbDoc:
    id: str
    title: str
    content: str


def _tokenize(text: str) -> list[str]:
    return [tok for tok in "".join([c.lower() if c.isalnum() else " " for c in text]).split() if tok]


def load_kb(base: Path) -> list[KbDoc]:
    docs: list[KbDoc] = []
    for path in sorted(base.glob("*.md")):
        raw = path.read_text(encoding="utf-8")
        lines = raw.splitlines()
        doc_id = path.stem
        title = path.stem
        if lines and lines[0].strip() == "---":
            i = 1
            while i < len(lines) and lines[i].strip() != "---":
                line = lines[i]
                if ":" in line:
                    k, v = line.split(":", 1)
                    if k.strip() == "id":
                        doc_id = v.strip()
                    if k.strip() == "title":
                        title = v.strip()
                i += 1
            raw = "\n".join(lines[i + 1 :])
        docs.append(KbDoc(id=doc_id, title=title, content=raw))
    return docs


def search_kb(docs: list[KbDoc], query: str, limit: int = 3) -> list[dict]:
    q_tokens = _tokenize(query)
    if not q_tokens:
        return []
    scored = []
    for doc in docs:
        d_tokens = _tokenize(doc.content)
        if not d_tokens:
            continue
        score = 0.0
        for token in q_tokens:
            tf = d_tokens.count(token) / len(d_tokens)
            if tf > 0:
                score += 1 + tf
        if score > 0:
            scored.append((score, doc))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [{"id": doc.id, "title": doc.title, "score": round(score, 4), "snippet": doc.content[:300]} for score, doc in scored[:limit]]
