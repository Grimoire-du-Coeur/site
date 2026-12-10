"""Garde les fiches /jeux/<œuvre>/ alignées sur data.js.

data.js est la source : pour chaque œuvre, le champ facultatif "videos"
(liste de {"id": <id YouTube>, "titre": <légende>}) produit le bloc
« En vidéo » de sa fiche, entre les marqueurs <!-- videos --> et <!-- /videos -->.

Le script vérifie aussi que chaque œuvre a sa fiche, que le titre de la fiche
correspond, qu'aucune section n'est vide et que les vignettes existent.

    python tools/fiches.py          met les fiches à jour
    python tools/fiches.py --check  signale ce qui n'est pas à jour (code 1)

Les vignettes sont dans www/images/videos/<id>.webp (480x360).
Lancez ensuite tools/finition.py, qui recalcule les ?v= des images.
"""
import html
import json
import re
import sys
from pathlib import Path

WWW = Path(__file__).resolve().parent.parent / "www"
DEBUT, FIN = "<!-- videos -->", "<!-- /videos -->"


def charger():
    raw = (WWW / "data.js").read_bytes().decode("utf-8")
    return json.loads(raw[raw.index("["):raw.rindex("]") + 1])


def bloc_videos(videos, nl):
    cartes = []
    for v in videos:
        i, t = v["id"], html.escape(v["titre"], quote=True)
        cartes.append(
            f'<a href="https://youtu.be/{i}" data-yt="{i}" target="_blank" rel="noopener noreferrer">'
            f'<div class="thumb"><img src="../../images/videos/{i}.webp" alt="{t}" loading="lazy" width="480" height="360"></div>'
            f'<span>{t}</span></a>')
    return (f"{DEBUT}{nl}          <h2>En vidéo</h2>{nl}"
            f'          <div class="videos">{"".join(cartes)}</div>{nl}          {FIN}')


def sans_version(s):
    return re.sub(r"\?v=[0-9a-f]+", "", s)


def traiter(e, ecrire, problemes):
    slug = e["folder_name"]
    p = WWW / "jeux" / slug / "index.html"
    if not p.exists():
        problemes.append(f"{slug} : pas de fiche")
        return False
    s = p.read_bytes().decode("utf-8")
    nl = "\r\n" if "\r\n" in s else "\n"

    h1 = re.search(r"<h1>(.*?)<", s)
    if not h1 or html.unescape(h1.group(1)).strip() != e["title"]:
        problemes.append(f"{slug} : titre de la fiche différent de data.js ({h1.group(1).strip() if h1 else 'aucun h1'})")

    for m in re.finditer(r"<h2>([^<]*)</h2>\s*(?=<h2>|</div>)", s):
        problemes.append(f"{slug} : section « {m.group(1)} » vide")

    videos = e.get("videos") or []
    for v in videos:
        if not (WWW / "images" / "videos" / f'{v["id"]}.webp').exists():
            problemes.append(f'{slug} : vignette manquante images/videos/{v["id"]}.webp')

    if DEBUT in s:
        a, b = s.index(DEBUT), s.index(FIN) + len(FIN)
        actuel = s[a:b]
        voulu = bloc_videos(videos, nl) if videos else ""
        if sans_version(actuel) == sans_version(voulu):
            return False
        neuf = s[:a] + voulu + s[b:] if videos else re.sub(r"[ \t]*" + re.escape(actuel) + r"\r?\n", "", s, count=1)
    elif videos:
        cible = s.find('<p class="work-src">')
        if cible < 0:
            cible = s.index("</div>", s.index('<div class="work-text">'))
            debut_ligne = s.rfind(nl, 0, cible) + len(nl)
            neuf = s[:debut_ligne] + "          " + bloc_videos(videos, nl) + nl + s[debut_ligne:]
        else:
            debut_ligne = s.rfind(nl, 0, cible) + len(nl)
            neuf = s[:debut_ligne] + "          " + bloc_videos(videos, nl) + nl + s[debut_ligne:]
    else:
        return False

    if ecrire:
        p.write_bytes(neuf.encode("utf-8"))
    else:
        problemes.append(f"{slug} : bloc vidéo pas à jour")
    return True


def main():
    check = "--check" in sys.argv
    problemes, changes = [], []
    for e in charger():
        if traiter(e, not check, problemes):
            changes.append(e["folder_name"])
    if not check and changes:
        print(f"{len(changes)} fiche(s) mise(s) à jour : " + ", ".join(changes))
    if problemes:
        print("\n".join(problemes))
        sys.exit(1)
    if check or not changes:
        print("Fiches à jour.")


if __name__ == "__main__":
    main()
