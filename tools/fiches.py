"""Garde les fiches /jeux/<œuvre>/ alignées sur leurs données.

Sources :
- www/data.js : pour chaque œuvre, le champ facultatif "videos"
  (liste de {"id": <id YouTube>, "titre": <légende>}) produit le bloc « En vidéo ».
  Le champ facultatif "captures" (liste de {"fichier": <nom>.webp, "legende": <texte>,
  "credit": {"nom": <auteur>, "lien": <page d'origine>}}, crédit absent pour nos images)
  produit le bloc « En images », placé après la première section du texte,
  juste avant « En vidéo ».
  Une boutique Steam, PlayStation, Xbox, Switch ou Switch 2 dans "stores" ajoute
  l'emplacement du tableau des prix, rempli par le navigateur à partir de
  www/prix.json (mis à jour chaque jour par tools/prix.py).
- tools/comparatifs.json : les tableaux « Quelle version choisir ? ».

Chaque bloc vit entre deux marqueurs (<!-- captures --> … <!-- /captures -->, <!-- videos --> … <!-- /videos -->, etc.) :
le script les crée, les met à jour ou les retire.
Le niveau /jeux/ du fil d'Ariane, visible et JSON-LD, porte le libellé du catalogue.

Le script vérifie aussi que chaque œuvre a sa fiche, que le titre de la fiche
correspond, qu'aucune section n'est vide et que les vignettes et les captures existent.

    python tools/fiches.py          met les fiches à jour
    python tools/fiches.py --check  signale ce qui n'est pas à jour (code 1)

Les vignettes vidéo sont dans www/images/videos/<id>.webp (480x360).
Les captures sont dans www/images/captures/<fichier>.webp (1280x720) et leur
version pour la grille dans www/images/captures/m/<fichier>.webp (640x360).
Le jeu doit y être en français. Toute image qui n'est pas de nous porte le champ
"credit" et figure dans www/mentions-legales.html ; aucune capture de Steam.
Lancez ensuite tools/finition.py, qui recalcule les ?v= des images.
"""
import html
import json
import re
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
WWW = RACINE / "www"


def charger():
    raw = (WWW / "data.js").read_bytes().decode("utf-8")
    return json.loads(raw[raw.index("["):raw.rindex("]") + 1])


def charger_comparatifs():
    f = RACINE / "tools" / "comparatifs.json"
    if not f.exists():
        return {}
    groupes = json.loads(f.read_text(encoding="utf-8"))
    par_fiche = {}
    for cle, g in groupes.items():
        if cle.startswith("_"):
            continue
        for slug in g["fiches"]:
            par_fiche[slug] = g["versions"]
    return par_fiche


def esc(t):
    return html.escape(str(t), quote=True)


CATALOGUE = "Jeux Atlus en français"  # libellé de /jeux/ dans les fils d'Ariane


def fil_ariane(s, slug, problemes):
    """Pose le libellé du catalogue sur le niveau /jeux/ du fil d'Ariane
    (visible, dans <nav class="crumbs"> seulement, et JSON-LD)."""
    manque = False
    label = esc(CATALOGUE)
    nav = re.search(r'<nav class="crumbs".*?</nav>', s, re.S)
    if not nav:
        manque = True
    else:
        lien = r'(<li><a href="\.\./\.\./jeux/">)[^<]*(</a></li>)'
        bloc, n = re.subn(lien, lambda m: m.group(1) + label + m.group(2), nav.group(0), count=1)
        if not n:
            manque = True
        else:
            s = s[:nav.start()] + bloc + s[nav.end():]

    pos2 = r'("position": 2, "name": ")[^"]*(", "item": "https://personalegrimoireducoeur\.fr/jeux/")'
    vu = False

    def script(m):
        nonlocal vu
        if '"BreadcrumbList"' not in m.group(0):
            return m.group(0)
        out, n = re.subn(pos2, lambda k: k.group(1) + CATALOGUE + k.group(2), m.group(0), count=1)
        vu = vu or bool(n)
        return out
    s = re.sub(r'<script type="application/ld\+json">.*?</script>', script, s, flags=re.S)
    if manque or not vu:
        problemes.append(f"{slug} : fil d'Ariane sans niveau /jeux/")
    return s


def bloc_videos(videos, nl):
    cartes = []
    for v in videos:
        i, t = v["id"], esc(v["titre"])
        cartes.append(
            f'<a href="https://youtu.be/{i}" data-yt="{i}" target="_blank" rel="noopener noreferrer">'
            f'<div class="thumb"><img src="../../images/videos/{i}.webp" alt="" loading="lazy" width="480" height="360"></div>'
            f'<span>{t}</span></a>')
    return (f"<!-- videos -->{nl}          <h2>En vidéo</h2>{nl}"
            f'          <div class="videos">{"".join(cartes)}</div>{nl}          <!-- /videos -->')


NOM_CAPTURE = re.compile(r"[a-z0-9][a-z0-9-]*\.webp")


def captures_valables(slug, captures, problemes):
    """Captures bien formées ; signale nom invalide, légende absente, image manquante."""
    bonnes = []
    for c in captures:
        f = c.get("fichier") if isinstance(c, dict) else None
        if not isinstance(f, str) or not NOM_CAPTURE.fullmatch(f):
            problemes.append(f"{slug} : capture au nom de fichier invalide ({f!r})")
            continue
        l = c.get("legende")
        if not isinstance(l, str) or not l.strip():
            problemes.append(f"{slug} : capture sans légende ({f})")
            continue
        for rel in (f"images/captures/{f}", f"images/captures/m/{f}"):
            if not (WWW / rel).is_file():
                problemes.append(f"{slug} : image manquante {rel}")
        bonne = {"fichier": f, "legende": l.strip()}
        if "credit" in c:
            k = c["credit"]
            nom, lien = (k.get("nom"), k.get("lien")) if isinstance(k, dict) else (None, None)
            if not isinstance(nom, str) or not nom.strip() or not isinstance(lien, str) or not lien.startswith("https://"):
                problemes.append(f"{slug} : crédit de capture incomplet ({f})")
                continue
            bonne["credit"] = {"nom": nom.strip(), "lien": lien}
        bonnes.append(bonne)
    return bonnes


def bloc_captures(captures, nl):
    cartes = []
    for c in captures:
        f, l = c["fichier"], esc(c["legende"])
        k = c.get("credit")
        credit = (f'<small>Image : <a href="{esc(k["lien"])}" target="_blank" rel="noopener noreferrer">'
                  f'{esc(k["nom"])}</a></small>') if k else ""
        cartes.append(
            f'<div><a href="../../images/captures/{f}">'
            f'<img src="../../images/captures/m/{f}" alt="{l}" loading="lazy" width="640" height="360">'
            f'<span>{l}</span></a>{credit}</div>')
    return (f"<!-- captures -->{nl}          <h2>En images</h2>{nl}"
            f'          <div class="captures">{"".join(cartes)}</div>{nl}          <!-- /captures -->')


FR = {True: ("oui", "En français"), False: ("non", "Pas en français"), "patch": ("patch", "Patch de fans"), "encours": ("encours", "Patch FR en cours")}


def bloc_comparatif(slug, versions, nl):
    lignes = []
    for v in versions:
        cle, libelle = FR[v["francais"]]
        nom = esc(v["nom"])
        if v.get("fiche") == slug:
            nom = f"<strong>{nom}</strong> <span class=\"vs-here\">(cette page)</span>"
        elif v.get("fiche"):
            nom = f'<a href="../{v["fiche"]}/">{nom}</a>'
        lignes.append(
            f'<li class="vs-{cle}"><div class="vs-name">{nom}</div>'
            f'<div class="vs-plat">{esc(v["consoles"])}</div>'
            f'<div class="vs-fr"><span>{libelle}</span></div>'
            f'<p class="vs-note">{esc(v["note"])}</p></li>')
    return (f"<!-- comparatif -->{nl}          <h2>Quelle version choisir ?</h2>{nl}"
            f'          <ul class="versus">{"".join(lignes)}</ul>{nl}          <!-- /comparatif -->')


def bloc_prix(slug, nl):
    return f'<!-- prix --><div class="work-price" data-prix="{slug}" hidden></div><!-- /prix -->'


def sans_version(s):
    return re.sub(r"\?v=[0-9a-f]+", "", s)


def poser(s, nom, voulu, avant, nl):
    """Place (ou met à jour, ou retire) le bloc <!-- nom -->. `avant` : liste
    d'ancres, la première trouvée reçoit le bloc juste avant sa ligne."""
    debut, fin = f"<!-- {nom} -->", f"<!-- /{nom} -->"
    if debut in s:
        a, b = s.index(debut), s.index(fin) + len(fin)
        if sans_version(s[a:b]) == sans_version(voulu):
            return s
        if voulu:
            return s[:a] + voulu + s[b:]
        return re.sub(r"[ \t]*" + re.escape(s[a:b]) + r"\r?\n?", "", s, count=1)
    if not voulu:
        return s
    for ancre in avant:
        i = ancre(s) if callable(ancre) else s.find(ancre)
        if i >= 0:
            ligne = s.rfind(nl, 0, i) + len(nl)
            retrait = re.match(r"[ \t]*", s[ligne:]).group(0)
            return s[:ligne] + retrait + voulu + nl + s[ligne:]
    raise ValueError(f"aucune ancre pour le bloc {nom}")


def traiter(e, comparatifs, ecrire, problemes):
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

    def fin_texte(t):
        # le </div> qui ferme la colonne de texte, juste avant l'encadré
        a = t.find('<aside class="work-side">')
        return t.rfind("</div>", 0, a) if a >= 0 else -1

    def apres_debut(t):
        # la fin de la première section : les images aèrent le texte dès le haut
        a = t.find("</h2>", t.find('<div class="work-text">'))
        m = re.compile(r'<h[23]>|<!-- |<div class="work-plis">|<p class="work-src">').search(t, a)
        return min(m.start() if m else len(t), fin_texte(t)) if a >= 0 else -1

    def apres_images(t):
        # « Quelle version choisir ? » suit la section qui vient après les images
        i = max(t.find("<!-- /captures -->"), t.find("<!-- /videos -->"))
        if i < 0:
            return -1
        m = re.compile(r'<h2>Jouer en français|<div class="work-plis">|<p class="work-src">').search(t, i)
        return min(m.start() if m else len(t), fin_texte(t))
    neuf = s
    neuf = poser(neuf, "videos", bloc_videos(videos, nl) if videos else "",
                 [apres_debut, fin_texte], nl)
    captures = captures_valables(slug, e.get("captures") or [], problemes)
    # Les captures doivent toujours précéder directement les vidéos, quel que
    # soit l'ordre d'ajout : un bloc déjà posé ailleurs est retiré puis replacé.
    if ("<!-- captures -->" in neuf and "<!-- videos -->" in neuf
            and not re.search(r"<!-- /captures -->\s*<!-- videos -->", neuf)):
        neuf = poser(neuf, "captures", "", [], nl)
    neuf = poser(neuf, "captures", bloc_captures(captures, nl) if captures else "",
                 ["<!-- videos -->", apres_debut, fin_texte], nl)
    vs = comparatifs.get(slug)
    neuf = poser(neuf, "comparatif", bloc_comparatif(slug, vs, nl) if vs else "",
                 [apres_images, '<div class="work-plis">', '<p class="work-src">', fin_texte], nl)
    vendu = any(st.get("icon") in ("steam", "playstation", "xbox", "switch", "switch2") for st in e.get("stores") or [])
    neuf = poser(neuf, "prix", bloc_prix(slug, nl) if vendu else "",
                 ['<p class="work-report">'], nl)

    neuf = fil_ariane(neuf, slug, problemes)

    if neuf == s:
        return False
    if ecrire:
        p.write_bytes(neuf.encode("utf-8"))
    else:
        problemes.append(f"{slug} : blocs générés pas à jour (captures, vidéos, comparatif, prix ou fil d'Ariane)")
    return True


def main():
    check = "--check" in sys.argv
    problemes, changes = [], []
    comparatifs = charger_comparatifs()
    slugs = {e["folder_name"] for e in charger()}
    for s in comparatifs:
        if s not in slugs:
            problemes.append(f"comparatifs.json : fiche inconnue {s}")
    for e in charger():
        if traiter(e, comparatifs, not check, problemes):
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
