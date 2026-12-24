"""Vérifie qu'une œuvre a le même statut partout : le catalogue (data.js) fait foi,
et on compare avec sa page (/jeux/<œuvre>/), la liste /jeux/ et les vignettes « Dans la même série ».
Les blocs de l'accueil lisent déjà leur statut dans data.js (data-status-of) : rien à vérifier là.
python tools/verifier_statuts.py  → liste les écarts et échoue s'il y en a."""
import json
import re
import sys
from pathlib import Path

WWW = Path(__file__).resolve().parent.parent / "www"
CLS = {"green": "official", "yellow": "done", "orange": "wip", "blue": "soon"}
NOM = {"official": "Traduction officielle", "done": "Fan-trad terminée", "wip": "Fan-trad en cours", "soon": "Français annoncé"}

src = (WWW / "data.js").read_text(encoding="utf-8")
data = json.loads(src[src.index("["):src.rindex("]") + 1])
attendu = {}
for it in data:
    slug = it.get("folder_name")
    if slug:
        attendu[slug] = CLS.get(it.get("status"), "official")

problemes = []


def compare(ou, slug, trouve):
    if slug not in attendu:
        return
    if trouve != attendu[slug]:
        problemes.append(f"{ou} : « {slug} » est en « {NOM.get(trouve, trouve)} », "
                         f"le catalogue dit « {NOM[attendu[slug]]} »")


# 1. la page de chaque œuvre : le statut sous le titre, et les vignettes des œuvres voisines
lien = re.compile(r'<a href="\.\./([^"/]+)/"[^>]*>.*?<span class="status (\w+)"', re.S)
for slug in attendu:
    page = WWW / "jeux" / slug / "index.html"
    if not page.exists():
        problemes.append(f"jeux/{slug}/ : la page de l'œuvre n'existe pas")
        continue
    s = page.read_text(encoding="utf-8")
    m = re.search(r'<div class="work-head">.*?<p class="status (\w+)"', s, re.S)
    if m:
        compare(f"jeux/{slug}/", slug, m.group(1))
    else:
        problemes.append(f"jeux/{slug}/ : statut introuvable sous le titre")
    grille = s[s.find('class="work-grid"'):] if 'class="work-grid"' in s else ""
    for autre, cls in lien.findall(grille):
        compare(f"jeux/{slug}/ (même série)", autre, cls)

# 2. la liste /jeux/
s = (WWW / "jeux" / "index.html").read_text(encoding="utf-8")
vus = set()
for slug, cls in re.findall(r'<li><a href="([a-z0-9-]+)/">.*?<span class="status (\w+)"', s, re.S):
    vus.add(slug)
    compare("jeux/ (liste)", slug, cls)
for slug in sorted(set(attendu) - vus):
    problemes.append(f"jeux/ (liste) : « {slug} » manque")

for p in problemes:
    print(p)
print(f"{len(problemes)} écart(s)" if problemes else f"Les statuts des {len(attendu)} œuvres concordent partout.")
sys.exit(1 if problemes else 0)
