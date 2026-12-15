"""Vérifie que chaque lien interne, image, script et feuille de style de www/ mène à un fichier qui existe,
et que les ancres (#…) visées sur une autre page existent aussi.
python tools/verifier_liens.py  → liste les problèmes et échoue s'il y en a."""
import re
import sys
from pathlib import Path
from urllib.parse import unquote

WWW = Path(__file__).resolve().parent.parent / "www"
SITE = "https://personalegrimoireducoeur.fr/"
ref = re.compile(r'\b(?:href|src|data-src|data-mob|poster)="([^"]+)"')
srcset = re.compile(r'\b(?:imagesrcset|srcset|data-srcset)="([^"]+)"')
ids = {}


def page_ids(f):
    if f not in ids:
        s = f.read_text(encoding="utf-8", errors="replace")
        ids[f] = set(re.findall(r'\bid="([^"]+)"', s)) | set(re.findall(r'\bname="([^"]+)"', s))
    return ids[f]


def target(url, base):
    if url.startswith(SITE):
        url = "/" + url[len(SITE):]
    if url.startswith(("http:", "https:", "mailto:", "tel:", "data:", "javascript:", "//", "{", "$")) or "${" in url:
        return None, None
    path, _, anchor = url.partition("#")
    path = unquote(path.split("?")[0])
    if not path:
        return None, None  # ancre sur la même page : remplie par le JavaScript parfois, on ne juge pas
    t = (WWW / path.lstrip("/")) if path.startswith("/") else (base / path)
    if path.endswith("/") or t.is_dir():
        t = t / "index.html"
    return t.resolve(), anchor


problems = []
for f in sorted(WWW.rglob("*.html")):
    s = f.read_text(encoding="utf-8", errors="replace")
    s = re.sub(r"<script\b(?![^>]*\bsrc=).*?</script>", "", s, flags=re.S)  # le code JS n'est pas du HTML
    urls = ref.findall(s) + [p.strip().split()[0] for v in srcset.findall(s) for p in v.split(",") if p.strip()]
    for u in urls:
        t, anchor = target(u, f.parent)
        if t is None:
            continue
        rel = f.relative_to(WWW).as_posix()
        if not t.exists():
            problems.append(f"{rel} : fichier introuvable « {u} »")
        elif anchor and t.suffix == ".html" and anchor not in page_ids(t) and not (t == (WWW / "jeux" / "index.html").resolve() and (WWW / "jeux" / anchor).is_dir()):  # sur /jeux/, #slug ouvre la fiche en JavaScript
            problems.append(f"{rel} : ancre introuvable « {u} »")

for p in problems:
    print(p)
print(f"{len(problems)} problème(s)" if problems else "Tous les liens internes mènent quelque part.")
sys.exit(1 if problems else 0)
