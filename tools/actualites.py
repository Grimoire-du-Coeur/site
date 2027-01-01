"""Fabrique la page Actualités, une page par article, le flux RSS, et place les derniers articles
sur l'accueil (bloc <!-- actus -->) et sur les fiches des jeux concernés.

Un article = un fichier tools/actualites/AAAA-MM-JJ-nom.html :
    titre: Le titre
    resume: Une ou deux phrases, affichées dans la liste et sur Google
    image: images/sorties/exemple.webp
    credit: ATLUS / SEGA
    sujet: Persona 4 Revival
    auteur: chenetulipe
    source: Nom du site | https://…      (une ligne par source, le lien est facultatif)
    fiches: persona-5-royal-fr, …        (facultatif : fiches /jeux/ où l'article est annoncé)
    brouillon: oui                       (facultatif : pas publié)
    ---
    <p>Le texte, en HTML simple.</p>

python tools/actualites.py              → écrit les pages publiées, retire les pages d'articles devenus brouillons
python tools/actualites.py --brouillons → avec les brouillons, pour les regarder en local (ne pas publier)
python tools/actualites.py --check      → échoue si les pages ne sont pas à jour
Ensuite : tools/finition.py puis tools/sitemap.py.
"""
import html
import json
import re
import sys
from pathlib import Path

import images_partage as partage
from fiches import poser

RACINE = Path(__file__).resolve().parent.parent
WWW = RACINE / "www"
SRC = RACINE / "tools" / "actualites"
DEST = WWW / "actualites"
SITE = "https://personalegrimoireducoeur.fr/"
MOIS = "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split()
JOURS, MOIS_EN = "Mon Tue Wed Thu Fri Sat Sun".split(), "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
e = lambda s: html.escape(s, quote=True)


def taille(f):
    """largeur et hauteur d'une image WebP"""
    b = f.read_bytes()[:40]
    if b[12:16] == b"VP8 ":
        return int.from_bytes(b[26:28], "little") & 0x3FFF, int.from_bytes(b[28:30], "little") & 0x3FFF
    if b[12:16] == b"VP8L":
        n = int.from_bytes(b[21:25], "little")
        return (n & 0x3FFF) + 1, (n >> 14 & 0x3FFF) + 1
    if b[12:16] == b"VP8X":
        return int.from_bytes(b[24:27], "little") + 1, int.from_bytes(b[27:30], "little") + 1
    sys.exit(f"{f.name} : il faut une image WebP")


def lire(f):
    m = re.fullmatch(r"(\d{4})-(\d\d)-(\d\d)-([a-z0-9-]+)", f.stem)
    if not m:
        sys.exit(f"{f.name} : le nom doit être AAAA-MM-JJ-nom-de-l-article.html")
    tete, sep, corps = f.read_text(encoding="utf-8").partition("\n---\n")
    a = {"sources": [], "corps": corps.strip(), "slug": m[4], "date": f"{m[1]}-{m[2]}-{m[3]}",
         "jour": f"{int(m[3])}{'er' if m[3] == '01' else ''} {MOIS[int(m[2]) - 1]} {m[1]}"}
    for ligne in tete.splitlines():
        cle, _, val = ligne.partition(":")
        cle, val = cle.strip(), val.strip()
        if cle == "source":
            nom, _, url = val.partition("|")
            a["sources"].append((nom.strip(), url.strip()))
        elif cle:
            a[cle] = val
    manque = [k for k in ("titre", "resume", "image", "credit", "sujet", "auteur") if not a.get(k)]
    if not sep or manque or not a["sources"]:
        sys.exit(f"{f.name} : il manque {', '.join(manque) or 'la ligne --- ou une source'}")
    if not (WWW / a["image"]).is_file():
        sys.exit(f"{f.name} : image introuvable, www/{a['image']}")
    a["l"], a["h"] = taille(WWW / a["image"])
    a["brouillon"] = a.get("brouillon", "").lower() == "oui"
    a["fiches"] = [s.strip() for s in a.get("fiches", "").split(",") if s.strip()]
    for s in a["fiches"]:
        if not (WWW / "jeux" / s / "index.html").is_file():
            sys.exit(f"{f.name} : fiche inconnue, {s}")
    return a


def tete(page, titre, desc, url, image, noindex, fil, extra=""):
    """remplace titre, description, adresse, image et fil d'Ariane dans l'en-tête de la page modèle"""
    t, d = e(titre), e(desc)
    page = re.sub(r"<title>.*?</title>", lambda m: f"<title>{t}</title>", page, count=1)
    for attr, val in (('name="description"', d), ('property="og:title"', t), ('property="og:description"', d), ('property="og:url"', url),
                      ('name="twitter:title"', t), ('name="twitter:description"', d),
                      ('name="robots"', "noindex" if noindex else "index, follow, max-image-preview:large")):
        page = re.sub(rf'(<meta {re.escape(attr)} content=")[^"]*', lambda m: m[1] + val, page, count=1)
    page = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda m: m[1] + url, page, count=1)
    page = partage.poser_page(page, "actualites/") if not image else partage.poser(page, partage.nom_article(url.rstrip("/").rsplit("/", 1)[1]), titre.rsplit(" | ", 1)[0])
    ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": SITE + c} for i, (n, c) in enumerate(fil)]}
    bloc = f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False, separators=(",", ":"))}</script>' + extra
    return re.sub(r'<script type="application/ld\+json">.*?</script>(?:\s*<script type="application/ld\+json">.*?</script>)*',
                  lambda m: bloc, page, count=1, flags=re.S)


def vignette(image):
    """image réduite à 800 px pour les listes d'articles (demande Pillow la première fois)"""
    petite = image.removesuffix(".webp") + "-800.webp"
    if not (WWW / petite).is_file():
        if "--check" in sys.argv:
            sys.exit(f"www/{petite} manque : lancer python tools/actualites.py")
        from PIL import Image
        im = Image.open(WWW / image).convert("RGB")
        im.resize((800, round(im.height * 800 / im.width)), Image.LANCZOS).save(WWW / petite, quality=78, method=6)
    return petite


def carte(a, r):
    petite = vignette(a["image"])
    l, h = taille(WWW / petite)
    return (f'<li class="actu"><a href="{r}actualites/{a["slug"]}/"><img src="{r}{petite}" alt="" width="{l}" height="{h}" loading="lazy">'
            f'<span class="actu-txt"><span class="actu-meta">{e(a["sujet"])}<time datetime="{a["date"]}">{a["jour"]}</time></span>'
            f'<b>{e(a["titre"])}{" (brouillon)" if a["brouillon"] else ""}</b><span>{e(a["resume"])}</span></span></a></li>')


def bloc_accueil(arts):
    if not arts:
        return "<!-- actus --><!-- /actus -->"
    return ('<!-- actus -->\n    <section class="accueil-actus" aria-labelledby="actusTitle">\n      <div class="wrap">\n'
            '        <h2 id="actusTitle">Actualités</h2>\n        <ul class="actus">' + "".join(carte(a, "") for a in arts[:3]) + "</ul>\n"
            '        <div class="actions"><a class="btn btn-line" href="actualites/">Toutes les actualités</a></div>\n'
            "      </div>\n    </section>\n    <!-- /actus -->")


def bloc_fiche(arts, nl):
    lis = "".join(f'<li><a href="../../actualites/{a["slug"]}/">{e(a["titre"])}</a> <time datetime="{a["date"]}">{a["jour"]}</time></li>' for a in arts[:3])
    return f'<!-- actus -->{nl}          <h2>Dans l\'actualité</h2>{nl}          <ul class="work-actus">{lis}</ul>{nl}          <!-- /actus -->'


def fin_texte(s):
    """fin de la colonne de texte, juste avant les blocs dépliables (fiches sans captures ni vidéos)"""
    i = s.find('<div class="work-text work-suite">')
    return s.rfind("</div>", 0, i) if i >= 0 else -1


def placer(arts, ecrire):
    """accueil et fiches : renvoie les pages qui ont changé"""
    faits = []
    p = WWW / "index.html"
    s = p.read_bytes().decode("utf-8")
    nl = "\r\n" if "\r\n" in s else "\n"
    voulu = bloc_accueil(arts).replace("\n", nl)
    neuf, n = re.subn(r"<!-- actus -->.*?<!-- /actus -->",
                      lambda m: m[0] if sans_empreintes(m[0]) == sans_empreintes(voulu) else voulu, s, flags=re.S)
    if n != 1:
        sys.exit("actualites : le bloc <!-- actus --> manque dans www/index.html")
    pages = [(p, s, neuf)]
    for p in sorted((WWW / "jeux").glob("*/index.html")):
        s = p.read_bytes().decode("utf-8")
        nl = "\r\n" if "\r\n" in s else "\n"
        siens = [a for a in arts if p.parent.name in a["fiches"]]
        neuf = poser(s, "actus", bloc_fiche(siens, nl) if siens else "",
                     ["<!-- comparatif -->", "<!-- captures -->", "<!-- videos -->", '<p class="work-src">', fin_texte], nl)
        pages.append((p, s, neuf))
    for p, s, neuf in pages:
        if neuf != s:
            faits.append(p.relative_to(WWW).as_posix())
            if ecrire:
                p.write_bytes(neuf.encode("utf-8"))
    return faits


def sans_empreintes(s):
    return re.sub(r"\?v=[0-9a-f]{8}", "", s)


def main():
    check, brouillons = "--check" in sys.argv, "--brouillons" in sys.argv
    tous = sorted((lire(f) for f in SRC.glob("*.html")), key=lambda a: (a["date"], a["slug"]), reverse=True)
    arts = [a for a in tous if brouillons or not a["brouillon"]]
    modele = (WWW / "promos" / "index.html").read_bytes().decode("utf-8").replace("\r\n", "\n")
    modele = modele.replace(' aria-current="page">Promos</a>', ">Promos</a>")
    modele = re.sub(r"\n  <style>\n.*?</style>", "", modele, count=1, flags=re.S)
    flux = '  <link rel="alternate" type="application/rss+xml" title="Les actualités du Grimoire du Cœur" href="../actualites/flux.xml">\n</head>'
    modele = modele.replace("</head>", flux, 1)
    corps = lambda p, h: re.sub(r"  <nav class=\"crumbs\".*?</main>", lambda m: h, p, count=1, flags=re.S)
    ariane = lambda items: '  <nav class="crumbs" aria-label="Fil d\'Ariane"><div class="wrap"><ol>' + items + "</ol></div></nav>\n"
    sorties = {}

    liste = "\n          ".join(carte(a, "../") for a in arts)
    vide = '<p class="actus-vide">Le premier article arrive bientôt.</p>'
    sorties["index.html"] = corps(
        tete(modele, "Actualités Persona, Shin Megami Tensei et Atlus | Grimoire du Cœur",
             "Les nouvelles de Persona, Shin Megami Tensei et des jeux Atlus, avec une réponse à la question qui compte : est-ce que ce sera en français ?",
             SITE + "actualites/", None, not any(not a["brouillon"] for a in arts), [("Accueil", ""), ("Actualités", "actualites/")]),
        ariane('<li><a href="../">Accueil</a></li><li aria-current="page">Actualités</li>') + f'''  <main id="contenu">
    <section class="band">
      <div class="wrap">
        <h1>Actualités</h1>
        <p class="lead promos-lead">Les nouvelles de Persona, de Shin Megami Tensei et des autres jeux Atlus : ce qui est annoncé, ce qui sort, et si ce sera en français. Les dates sont réunies dans <a href="../prochaines-sorties/">Prochaines sorties</a>.</p>
        {'<ul class="actus">' + chr(10) + "          " + liste + chr(10) + "        </ul>" if arts else vide}
        <p class="actus-flux">Pour ne rien rater, rejoignez le <a href="https://discord.gg/personafr" target="_blank" rel="noopener noreferrer">Discord du Grimoire</a>.</p>
      </div>
    </section>
  </main>''')

    for i, a in enumerate(arts):
        url = f'actualites/{a["slug"]}/'
        ld = {"@context": "https://schema.org", "@type": "NewsArticle", "headline": a["titre"], "description": a["resume"], "datePublished": a["date"],
              "image": SITE + a["image"], "author": [{"@type": "Person", "name": n} for n in a["auteur"].split(" et ")],
              "publisher": {"@type": "Organization", "name": "Le Grimoire du Cœur"}, "mainEntityOfPage": SITE + url}
        page = tete(modele, f'{a["titre"]} | Grimoire du Cœur', a["resume"], SITE + url, a["image"], a["brouillon"],
                    [("Accueil", ""), ("Actualités", "actualites/"), (a["titre"], url)],
                    f'\n  <script type="application/ld+json">{json.dumps(ld, ensure_ascii=False, separators=(",", ":"))}</script>')
        page = re.sub(r'(["\s(])\.\./', r"\1../../", page.replace('data-root="../"', 'data-root="../../"').replace('href="../"', 'href="../../"'))
        page = page.replace("../../../", "../../")
        src = ", ".join(f'<a href="{e(u)}" target="_blank" rel="noopener noreferrer">{e(n)}</a>' if u else e(n) for n, u in a["sources"])
        autres = [b for b in arts if b is not a][:3]
        suite = ('\n      <section class="wrap actu-suite"><h2>À lire aussi</h2><ul class="actus">' + "".join(carte(b, "../../") for b in autres) + "</ul></section>") if autres else ""
        sorties[f'{a["slug"]}/index.html'] = corps(page, ariane(
            '<li><a href="../../">Accueil</a></li><li><a href="../">Actualités</a></li><li aria-current="page">' + e(a["sujet"]) + "</li>") + f'''  <main id="contenu">
    <section class="band">
      <article class="wrap article"{f" data-fiches=" + chr(34) + ",".join(a["fiches"]) + chr(34) if a["fiches"] else ""}>
        <p class="actu-meta">{e(a["sujet"])}<time datetime="{a["date"]}">{a["jour"]}</time></p>
        <h1>{e(a["titre"])}</h1>
        <p class="lead">{e(a["resume"])}</p>
        <figure><img src="../../{a["image"]}" alt="" width="{a["l"]}" height="{a["h"]}" fetchpriority="high"><figcaption>Image : {e(a["credit"])}</figcaption></figure>
        <div class="prose">
{a["corps"]}
        </div>
        <p class="work-src">Par <a href="../../partenaires.html">{e(a["auteur"])}</a>. Sources : {src}</p>
      </article>{suite}
    </section>
  </main>''')

    def rfc(d):
        import datetime
        j = datetime.date.fromisoformat(d)
        return f"{JOURS[j.weekday()]}, {j.day:02d} {MOIS_EN[j.month - 1]} {j.year} 08:00:00 GMT"

    items = "".join(f'\n    <item><title>{e(a["titre"])}</title><link>{SITE}actualites/{a["slug"]}/</link><guid>{SITE}actualites/{a["slug"]}/</guid>'
                    f'<pubDate>{rfc(a["date"])}</pubDate><description>{e(a["resume"])}</description></item>' for a in arts)
    sorties["flux.xml"] = (f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n  <channel>\n    <title>Le Grimoire du Cœur : actualités</title>\n'
                           f'    <link>{SITE}actualites/</link>\n    <description>Persona, Shin Megami Tensei et jeux Atlus, vus de France.</description>\n    <language>fr</language>{items}\n  </channel>\n</rss>\n')

    a_refaire = []
    for rel, texte in sorties.items():
        f = DEST / rel
        ancien = f.read_bytes().decode("utf-8").replace("\r\n", "\n") if f.is_file() else ""
        if sans_empreintes(ancien) != sans_empreintes(texte):
            a_refaire.append(rel)
            if not check:
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_bytes(texte.encode("utf-8"))
    # seulement les brouillons connus : jamais un dossier que ce script ne connaît pas
    for a in tous:
        f = DEST / a["slug"] / "index.html"
        if a not in arts and f.is_file():
            a_refaire.append(f'{a["slug"]} (brouillon à retirer)')
            if not check:
                f.unlink()
                f.parent.rmdir()
    a_refaire += placer(arts, not check)
    if check and a_refaire:
        print("À refaire avec « python tools/actualites.py » :", *a_refaire, sep="\n  ")
        sys.exit(1)
    print("Actualités à jour." if not a_refaire else f"{len(a_refaire)} fichier(s) écrit(s) ou retiré(s).")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
