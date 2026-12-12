"""Chiffres et statuts de l'accueil, tirés du catalogue (www/data.js).

L'accueil ne charge plus le catalogue (59 Ko de moins sur téléphone) : ce qu'il en montre
est écrit dans la page par ce script.
  - la phrase sous le titre (« 57 œuvres recensées, dont… ») ;
  - le statut de chaque projet maison (data-status-of) ;
  - la phrase et la liste des séries du bloc « Universo Atlus FR ».
python tools/accueil.py          → met l'accueil à jour
python tools/accueil.py --check  → échoue si l'accueil n'est plus à jour
"""
import json
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path

WWW = Path(__file__).resolve().parent.parent / "www"
PAGE = WWW / "index.html"
CHECK = "--check" in sys.argv
STATUT = {"green": ("official", "Traduction officielle"), "yellow": ("done", "Fan-trad terminée"), "orange": ("wip", "Fan-trad en cours")}


MUR = ["tokyo-mirage-sessions-fe-encore-fr", "etrian-odyssey-1-hd-fr", "catherine-full-body-fr", "soul-hackers-2-fr",
       "persona-2-innocent-sin-psp-fr", "shin-megami-tensei-iii-nocturne-hd-remaster-fr", "persona-4-golden-fr",
       "persona-5-royal-fr",  # au centre au chargement
       "persona-3-reload-fr", "metaphor-refantazio-fr", "shin-megami-tensei-v-vengeance-fr", "persona-5-tactica-fr",
       "persona-5-scramble-the-phantom-strikers-fr", "raidou-remastered-the-mystery-of-the-soulless-army-fr", "persona-q2-new-cinema-labyrinth-fr"]


def sid(nom):  # même règle que grimoire.js : « serie- » + nom sans accents ni signes
    t = unicodedata.normalize("NFD", nom.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return "serie-" + re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def main():
    src = (WWW / "data.js").read_text(encoding="utf-8")
    data = json.loads(src[src.index("["):src.rindex("]") + 1])
    par_slug = {e["folder_name"]: e for e in data}
    c = Counter(e["status"] for e in data)
    raw = PAGE.read_bytes().decode("utf-8")
    s = raw

    faits = (f"<b>{len(data)}</b> œuvres recensées, dont <b>{c['yellow']}</b> fan-trads terminées, "
             f"<b>{c['orange']}</b> en cours et <b>{c['green']}</b> traductions officielles.")
    s = re.sub(r'(<p class="facts" id="heroFacts">).*?(</p>)', lambda m: m.group(1) + faits + m.group(2), s, flags=re.S)

    def statut(m):
        e = par_slug.get(m.group(1))
        if not e:
            sys.exit(f"accueil : « {m.group(1)} » n'est pas dans le catalogue")
        cls, nom = STATUT[e["status"]]
        return f'<span class="status {cls}" data-status-of="{m.group(1)}">{nom}</span>'
    s = re.sub(r'<span class="status[^"]*" data-status-of="([^"]+)">[^<]*</span>', statut, s)

    phrase = (f"{len(data)} jeux, mangas, romans et animés de l'univers Atlus qu'on peut jouer, lire ou regarder en français, "
              "officiels ou traduits par des fans, avec une page pour chacun.")
    s = re.sub(r'(<span data-accueil="phrase-catalogue">).*?(</span>)', lambda m: m.group(1) + phrase + m.group(2), s, flags=re.S)

    series = Counter(e["series"] for e in data)
    ordre = sorted(series.items(), key=lambda kv: (-kv[1], kv[0]))
    items = "".join(f'<li><a href="jeux/#{sid(n)}">{n}<span class="n">{k}</span></a></li>' for n, k in ordre)
    s = re.sub(r'(<ul class="cat-series" data-accueil="series">).*?(</ul>)', lambda m: m.group(1) + items + m.group(2), s, flags=re.S)

    # mur de jaquettes : des œuvres connues de chaque série, chacune vers sa page
    mur = [m for m in MUR if m in par_slug]
    lis = "".join(f'<li><a href="jeux/{m}/"><img src="{par_slug[m]["coverUrl"]}" alt="{par_slug[m]["title"].replace(chr(34), "&quot;")}" width="200" height="300" loading="lazy" decoding="async"></a></li>' for m in mur)
    s = re.sub(r'(<ul class="cat-wall" data-accueil="mur"[^>]*>).*?(</ul>)', lambda m: m.group(1) + lis + m.group(2), s, flags=re.S)
    s = re.sub(r'(<a [^>]*data-accueil="bouton-catalogue">)[^<]*', lambda m: m.group(1) + f"Ouvrir le catalogue ({len(data)} œuvres)", s)

    sans_v = lambda t: re.sub(r"\?v=[0-9a-f]{8}", "", t)  # finition.py ajoute les empreintes après coup
    if sans_v(s) == sans_v(raw):
        print("Accueil à jour.")
        return
    if CHECK:
        sys.exit("Accueil à refaire avec « python tools/accueil.py ».")
    PAGE.write_bytes(s.encode("utf-8"))
    print("Accueil mis à jour.")


if __name__ == "__main__":
    main()
