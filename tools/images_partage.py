"""Images de partage : ce que Discord, X ou WhatsApp affichent quand on colle un lien du site.

Une image par page, 1200 x 630 : fond noir, le titre à gauche, l'illustration à droite qui se fond dans le noir.
Le visuel doit toujours montrer le sujet de la page :
  - jeu : l'image de fond de la fiche, titre et statut de data.js ;
  - manga, roman, animé (la fiche emprunte le fond d'un jeu) : leur propre jaquette ;
  - liste de jeux (consoles, catalogue, promos…) : un mur des jaquettes de cette liste ;
  - page pratique : le logo du site ;
  - accueil, actualités, sorties : une grande illustration, le titre en bas.
Sorties : www/images/og/<nom>.jpg, et les balises og:image / twitter:image de chaque page.
tools/images_partage.json garde l'empreinte de ce qui a servi à dessiner chaque image.

python tools/images_partage.py          → redessine ce qui a changé et met les balises à jour (demande Pillow, fonttools, brotli)
python tools/images_partage.py --tout   → redessine tout
python tools/images_partage.py --check  → échoue si une image ou une balise n'est pas à jour (sans dépendance)
Avant : tools/actualites.py. Ensuite : tools/finition.py.
"""
import hashlib
import html
import io
import json
import re
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
WWW = RACINE / "www"
OG = WWW / "images" / "og"
TRACE = Path(__file__).with_suffix(".json")
SITE = "https://personalegrimoireducoeur.fr/"
MODELE = 2  # à augmenter si le dessin change : tout est refait
STATUT = {"green": ("#5fd08a", "Traduction officielle en français"), "yellow": ("#f0b93a", "Traduction de fans terminée"),
          "orange": ("#ff8a3d", "Traduction de fans en cours"), "blue": ("#8fc1ff", "Textes en français annoncés")}
GRIS = "#b9b7c0"
H, S = "images/heroes/", "images/series/"

# Dessins : ("grand", image, cadrage), ("art", image, cadrage), ("mur", [images]), ("gens", [images]), ("logo",)
# cadrage : milieu du sujet en % de la largeur et de la hauteur de l'image, puis agrandissement facultatif
LOGO = ("logo",)
def jaquettes(*slugs):
    return ("mur", [f"covers/{s}.webp" for s in slugs])
NOS_JEUX = jaquettes("persona-2-innocent-sin-psp-fr", "persona-1-psp-fr", "jack-bros-virtual-boy-fr", "shin-megami-tensei-ii-psx-fr",
                     "persona-q2-new-cinema-labyrinth-fr", "shin-megami-tensei-synchronicity-prologue-pc-fr")
P3R = ("grand", S + "persona-p3r.webp", "0 0")
CONSOLE = {"pc": {"PC"}, "playstation": {"PS4", "PS5"}, "switch": {"NS", "NS2"}, "xbox": {"XB1", "XSX"}, "psp": {"PSP", "PS Vita"},
           "retro": {"PSX", "PS2", "Super Nintendo", "Sega Game Gear", "Famicom", "Virtual Boy", "Game Boy Color", "Nintendo DS", "Nintendo 3DS", "Wii"}}

# page (sans index.html) : (nom de l'image, titre, sous-titre, dessin). Un dessin None est tiré du catalogue.
ACCUEIL = ("le-grimoire-du-coeur", "Le Grimoire du Cœur", "Persona et Shin Megami Tensei en français", P3R)
PAGES = {
    "": ACCUEIL, "404.html": ACCUEIL, "mentions-legales.html": ACCUEIL, "signaler/": ACCUEIL,
    "kit-presse.html": ACCUEIL, "ecrire/": ACCUEIL,
    "actualites/": ("actualites", "Actualités", "Les nouvelles de Persona et des jeux Atlus", ("grand", H + "persona-5-the-phantom-x-fr.webp", "58 40")),
    "prochaines-sorties/": ("prochaines-sorties", "Prochaines sorties", "Les dates, et si ce sera en français",
                            jaquettes("persona-4-revival-fr", "persona-6-fr")),
    "persona-4-revival/": ("persona-4-revival", "Persona 4 Revival", "Date, prix, éditions : tout sur la version française", ("art", H + "persona-4-revival-fr.webp", "72")),
    "par-ou-commencer/": ("par-ou-commencer", "Par où commencer ?", "Trois questions pour choisir son premier jeu",
                          jaquettes("persona-3-reload-fr", "persona-4-golden-fr", "persona-5-royal-fr", "metaphor-refantazio-fr", "shin-megami-tensei-v-vengeance-fr", "persona-2-innocent-sin-psp-fr")),
    "dans-quel-ordre/": ("dans-quel-ordre", "Dans quel ordre jouer ?", "Les Persona et les Shin Megami Tensei",
                         jaquettes("persona-1-psp-fr", "persona-2-innocent-sin-psp-fr", "persona-2-eternal-punishment-psp-fr", "persona-3-reload-fr", "persona-4-golden-fr", "persona-5-royal-fr",
                                   "shin-megami-tensei-1-psx-fr", "shin-megami-tensei-ii-psx-fr", "shin-megami-tensei-iii-nocturne-hd-remaster-fr", "shin-megami-tensei-iv-fr", "shin-megami-tensei-v-vengeance-fr")),
    "ma-collection/": ("ma-collection", "Ma collection", "Finis, en cours, pour plus tard",
                       jaquettes("persona-3-reload-fr", "persona-5-royal-fr", "persona-2-innocent-sin-psp-fr", "metaphor-refantazio-fr", "persona-4-golden-fr", "catherine-full-body-fr")),
    "jeux/": ("catalogue", "Les jeux Atlus en français", "Jeux, mangas, romans et animés", None),
    "promos/": ("promos", "Promos du moment", "Les jeux Atlus en français, moins chers",
                jaquettes("persona-5-royal-fr", "persona-3-reload-fr", "persona-4-golden-fr", "metaphor-refantazio-fr", "soul-hackers-2-fr", "persona-5-tactica-fr", "shin-megami-tensei-v-vengeance-fr", "persona-5-scramble-the-phantom-strikers-fr")),
    "patcher/": ("patcher", "Patcher en ligne", "Appliquer un patch sans rien installer", LOGO),
    "faq.html": ("faq", "Questions fréquentes", "Installer un patch, choisir un jeu", LOGO),
    "videos.html": ("videos", "Vidéos", "Nos traductions, vues par les créateurs", "images/videos"),
    "partenaires.html": ("partenaires", "Partenaires", "L'équipe et les créateurs", "images/partners"),
    "changelog.html": ("changelog", "Changelog", "Ce qui change sur le site", LOGO),
    "credits.html": ("credits", "Crédits des versions françaises", "Celles et ceux qui traduisent", NOS_JEUX),
    "guide-ppsspp/": ("guide-ppsspp", "Jouer en français avec PPSSPP", "Le guide pour PC et Android", ("art", S + "persona-2-boxart.webp", "52 32 1.15")),
    "iqc-covers/": ("covers-fr", "Covers FR dans Persona", "Les chansons de l'ICCF, dans le jeu", "images/iqc-covers/thumbs"),
    "consoles/pc/": ("console-pc", "En français sur PC", "Persona, Shin Megami Tensei et jeux Atlus", None),
    "consoles/playstation/": ("console-playstation", "En français sur PlayStation", "Persona, Shin Megami Tensei et jeux Atlus", None),
    "consoles/switch/": ("console-switch", "En français sur Switch", "Persona, Shin Megami Tensei et jeux Atlus", None),
    "consoles/xbox/": ("console-xbox", "En français sur Xbox", "Persona, Shin Megami Tensei et jeux Atlus", None),
    "consoles/psp/": ("console-psp", "En français sur PSP et PS Vita", "Persona et jeux Atlus", None),
    "consoles/retro/": ("console-retro", "En français sur consoles rétro", "Megami Tensei et jeux Atlus", None),
    "en/": ("home-en", "Le Grimoire du Cœur", "French translations of Atlus games", P3R),
    "en/patcher/": ("patcher-en", "Online patcher", "Apply a patch without installing anything", LOGO),
}
# pages de nos traductions : la même image que la fiche du jeu
COMME = {"p1/": "persona-1-psp-fr", "p2is/": "persona-2-innocent-sin-psp-fr", "p2is/patch-notes.html": "persona-2-innocent-sin-psp-fr",
         "smt2/": "shin-megami-tensei-ii-psx-fr", "jack-bros/": "jack-bros-virtual-boy-fr", "synchronicity/": "shin-megami-tensei-synchronicity-prologue-pc-fr"}
# fiches : milieu du sujet dans l'image de fond (en % de la largeur), et agrandissement facultatif. Sans ligne ici : 50.
CADRES = {"catherine-classic-fr": "82", "catherine-full-body-fr": "35", "etrian-odyssey-1-hd-fr": "60", "etrian-odyssey-2-hd-fr": "52",
          "etrian-odyssey-3-hd-fr": "60", "jack-bros-virtual-boy-fr": "72", "megami-tensei-gaiden-last-bible-fr": "0", "megami-tensei-gaiden-last-bible-ii-fr": "100 50 1.5",
          "megami-tensei-gaiden-last-bible-special-fr": "62", "metaphor-refantazio-fr": "74", "persona-1-psp-fr": "43", "persona-2-eternal-punishment-psp-fr": "58",
          "persona-2-innocent-sin-psp-fr": "47", "persona-3-dancing-moon-night-fr": "60", "persona-3-reload-fr": "52", "persona-4-golden-fr": "62",
          "persona-4-revival-fr": "72", "persona-5-dancing-star-night-fr": "90", "persona-5-royal-fr": "50", "persona-5-scramble-the-phantom-strikers-fr": "58",
          "persona-5-tactica-fr": "70", "persona-5-the-phantom-x-fr": "46", "raidou-remastered-the-mystery-of-the-soulless-army-fr": "74",
          "shin-megami-tensei-1-psx-fr": "62", "shin-megami-tensei-if-fr": "85", "shin-megami-tensei-ii-psx-fr": "55", "shin-megami-tensei-iii-nocturne-hd-remaster-fr": "20",
          "shin-megami-tensei-iv-fr": "70", "shin-megami-tensei-lucifers-call-fr": "68", "shin-megami-tensei-synchronicity-prologue-pc-fr": "68",
          "shin-megami-tensei-v-vengeance-fr": "76", "soul-hackers-2-fr": "50", "tokyo-mirage-sessions-fe-encore-fr": "56", "trauma-center-new-blood-wii-fr": "72",
          "trauma-center-second-opinion-wii-fr": "66", "trauma-center-under-the-knife-ds-fr": "32"}
# articles : visuel de partage quand l'image de l'article porte déjà du texte
ARTICLES = {"p5x-persona-4-revival-elizabeth": ("art", "images/actualites/p5x-1-5-anniversaire/elizabeth.webp", "72 45 1.15"),
            "persona-super-live-2027": ("art", "images/actualites/persona-super-live-2027/affiche.webp", "100 60 1.5")}


def nom_article(slug):
    return "actu-" + slug


def poser(page, nom, alt):
    """met les balises de partage de la page (og et twitter) sur images/og/<nom>.jpg"""
    adresse, a = f"{SITE}images/og/{nom}.jpg", html.escape(alt, quote=True)
    nl = "\r\n" if "\r\n" in page else "\n"
    m = re.search(r'<meta (?:property="og:image"|name="twitter:image") content="' + re.escape(adresse) + r'(\?v=[0-9a-f]{8})', page)
    adresse += m[1] if m else ""  # l'empreinte posée par finition.py reste
    page = re.sub(r'[ \t]*<meta (?:property="og:image(?::\w+)?"|name="twitter:image(?::alt)?")[^>]*>\r?\n', "", page)
    og = (f'  <meta property="og:image" content="{adresse}">{nl}  <meta property="og:image:type" content="image/jpeg">{nl}'
          f'  <meta property="og:image:width" content="1200">{nl}  <meta property="og:image:height" content="630">{nl}'
          f'  <meta property="og:image:alt" content="{a}">{nl}  <meta name="twitter:image" content="{adresse}">{nl}'
          f'  <meta name="twitter:image:alt" content="{a}">{nl}')
    neuf, n = re.subn(r'(?m)^[ \t]*<meta name="twitter:card"', lambda m: og + m[0], page, count=1)
    if n != 1:
        raise ValueError("balise twitter:card introuvable")
    return neuf


def poser_page(page, chemin):
    """balises d'une page de la table PAGES (utilisé par consoles.py et actualites.py)"""
    nom, titre, sous, *_ = PAGES[chemin]
    return poser(page, nom, f"{titre} : {sous}")


def toutes():
    """nom de l'image -> dessin (titre, sous-titre, couleur, genre, sources, cadrage), et page -> (nom, texte de remplacement)"""
    dessins, pages = {}, {}
    src = (WWW / "data.js").read_text(encoding="utf-8")
    data = json.loads(src[src.index("["):src.rindex("]") + 1])
    cover = lambda e: e["coverUrl"].split("?")[0]
    for chemin, (nom, titre, sous, dessin) in PAGES.items():
        if dessin is None:  # les jaquettes de la page, jeux jouables seulement
            codes = CONSOLE.get(chemin.split("/")[1])
            liste = [e for e in data if e["status"] != "blue" and (not codes or codes & {c.strip() for c in e["platform"].split(",")})]
            if codes:  # les jeux présents sur le moins de consoles d'abord : chaque page garde ses propres jaquettes
                liste.sort(key=lambda e: e["platform"].count(","))
            dessin = ("mur", [cover(e) for e in liste][:9 if codes else 16])
        elif isinstance(dessin, str):  # toutes les images d'un dossier
            dessin = ("gens" if "partners" in dessin else "mur", sorted(f.relative_to(WWW).as_posix() for f in (WWW / dessin).glob("*.webp")))
        genre, sources, cadre = (*dessin, "", "")[:3] if len(dessin) < 3 else dessin
        dessins[nom] = (titre, sous, GRIS, genre, [sources] if isinstance(sources, str) and sources else list(sources), cadre)
        pages[chemin] = (nom, f"{titre} : {sous}")
    for e in data:
        slug = e["folder_name"]
        couleur, sous = STATUT[e["status"]]
        fond = f"{H}{slug}.webp"
        genre, source = ("art", fond) if (WWW / fond).is_file() else ("jaquette", cover(e))
        dessins[slug] = (e["title"], sous, couleur, genre, [source], CADRES.get(slug, "50"))
        pages[f"jeux/{slug}/"] = (slug, f'{e["title"]} : {sous.lower()}')
    for chemin, slug in COMME.items():
        pages[chemin] = (slug, f"{dessins[slug][0]} : {dessins[slug][1].lower()}")
    from actualites import SRC, lire
    for f in SRC.glob("*.html"):
        a = lire(f)
        if not a["brouillon"]:
            genre, source, cadre = ARTICLES.get(a["slug"], ("art", a["image"], "50 40"))
            dessins[nom_article(a["slug"])] = (a["titre"], "", GRIS, genre, [source], cadre)
            pages[f'actualites/{a["slug"]}/'] = (nom_article(a["slug"]), a["titre"])
    return dessins, pages


def empreinte(d):
    h = hashlib.sha256(json.dumps([MODELE, *d], ensure_ascii=False).encode())
    for source in d[4]:
        h.update((WWW / source).read_bytes())
    return h.hexdigest()[:16]


def police(cle, corps):
    from fontTools.ttLib import TTFont
    from PIL import ImageFont
    if not hasattr(police, "faites"):
        police.faites = {}
        for c, f in (("titre", "zen-old-mincho-900-latin"), ("texte", "zen-kaku-gothic-new-700-latin")):
            t = TTFont(WWW / "fonts" / f"{f}.woff2")
            t.flavor = None
            b = io.BytesIO()
            t.save(b)
            police.faites[c] = b.getvalue()
    return ImageFont.truetype(io.BytesIO(police.faites[cle]), corps)


def recadrer(art, l, h, cadre):
    """le morceau l x h de l'image, centré sur le sujet"""
    from PIL import Image
    x, y, zoom = (*[float(v) for v in cadre.split()], *(50, 50, 1)[len(cadre.split()):])
    w0, h0 = art.size
    r = l / h
    cw, ch = (h0 * r, h0) if w0 / h0 > r else (w0, w0 / r)
    cw, ch = cw / zoom, ch / zoom
    gx, gy = min(max(w0 * x / 100 - cw / 2, 0), w0 - cw), min(max(h0 * y / 100 - ch / 2, 0), h0 - ch)
    return art.resize((l, h), Image.LANCZOS, box=(gx, gy, gx + cw, gy + ch))


def fondu(taille, debut, fin, vertical=False, maxi=255):
    """masque : noir jusqu'à debut, puis l'image apparaît en douceur jusqu'à fin"""
    from PIL import Image
    n = taille[1] if vertical else taille[0]
    v = [min(max((i - debut) / (fin - debut), 0), 1) for i in range(n)]
    m = Image.new("L", (1, n) if vertical else (n, 1))
    m.putdata([round(maxi * a * a * (3 - 2 * a)) for a in v])
    return m.resize(taille)


def mur(images, carre):
    """jaquettes (ou vignettes, ou portraits) en colonnes décalées, un peu penchées"""
    from PIL import Image
    large = not carre and images[0].width > images[0].height
    if large:  # vignettes de vidéos : on retire les bandes noires du 4:3
        images = [recadrer(i, 1280, 720, "50 50") for i in images]
    l, h, n = (400, 225, 3) if large else (196, 196, 5) if carre else (226, 339, 5)
    ecart, lignes = 14, 1300 // (h + 14) + 2
    grand = Image.new("RGB", (n * (l + ecart), 1300), "#000")
    # d'une colonne à l'autre, on avance assez pour éloigner deux jaquettes identiques
    n_im = len(images)
    loin = lambda v: min(v % n_im, -v % n_im)
    pas = max(range(1, n_im + 1), key=lambda p: (min(loin(p), 2), min(loin(p + 1), loin(p - 1), 1), min(loin(2 * p), 1), -p))
    for c in range(n):
        for i in range(lignes):
            im = images[(c * pas + i) % len(images)]
            grand.paste(recadrer(im, l, h, "50 50"), (c * (l + ecart), i * (h + ecart) - (h // 2 if c % 2 else 0)))
    grand = grand.rotate(-8, Image.BICUBIC, expand=False)
    x, y = (grand.width - 760) // 2, (grand.height - 630) // 2
    return grand.crop((x, y, x + 760, y + 630))


def couper(texte, corps, place, cle="titre"):
    """le texte en lignes les plus égales possible, sans dépasser la place ; None si un mot est trop long"""
    lignes = _lignes(texte, police(cle, corps), place)
    while lignes and len(lignes) > 1:  # on resserre tant que le nombre de lignes ne change pas : pas de mot seul à la fin
        place -= 8
        suite = _lignes(texte, police(cle, corps), place)
        if not suite or len(suite) > len(lignes):
            break
        lignes = suite
    return lignes


def _lignes(titre, p, place):
    lignes = []
    titre = re.sub(r" (?=(?:\d+|[IVX]+)\b)", "\u00a0", titre)  # « Persona 4 », « Tensei II » : jamais coupés
    for mot in titre.split(" "):
        if mot in (":", "?", "!") and lignes:
            lignes[-1] += "\u00a0" + mot
        elif lignes and p.getlength(lignes[-1] + " " + mot) <= place:
            lignes[-1] += " " + mot
        else:
            lignes.append(mot)
    return lignes if max(p.getlength(v) for v in lignes) <= place else None


def dessiner(nom, d):
    from PIL import Image, ImageDraw
    titre, sous, couleur, genre, sources, cadre = d
    L, HT, MARGE = 1200, 630, 64
    img = Image.new("RGB", (L, HT), "#000")
    arts = [Image.open(WWW / s).convert("RGB") for s in sources]
    logo = Image.open(WWW / "favicon" / "android-chrome-512x512.png").convert("RGBA")
    if genre == "grand":
        art = recadrer(arts[0], L, 500, cadre)
        m = fondu((L, 500), 130, 500, vertical=True)
        img.paste(art, (0, 0), m.point(lambda v: 255 - v))
    elif genre == "logo":
        img.paste(logo.convert("RGB").resize((HT, HT), Image.LANCZOS), (L - HT, 0), fondu((HT, HT), 0, 300))
    elif genre == "jaquette":
        flou = recadrer(arts[0], 40, 32, "50 40").resize((760, HT), Image.BICUBIC)
        img.paste(flou, (L - 760, 0), fondu((760, HT), 0, 600, maxi=95))
        img.paste(recadrer(arts[0], 340, 510, "50 50"), (L - 340 - 72, 60))
    elif genre in ("mur", "gens"):
        img.paste(mur(arts, genre == "gens"), (L - 760, 0), fondu((760, HT), 60, 420))
    else:
        img.paste(recadrer(arts[0], 740, HT, cadre), (L - 740, 0), fondu((740, HT), 20, 380))
    dr = ImageDraw.Draw(img)
    if genre != "grand":
        x = MARGE
        if genre != "logo":
            img.paste(logo.resize((52, 52), Image.LANCZOS), (MARGE, 56), logo.resize((52, 52), Image.LANCZOS))
            x += 68
        dr.text((x, 82), "Le Grimoire du Cœur", font=police("titre", 30), fill="#fff", anchor="lm")
    place, essais = (L - 2 * MARGE, range(112, 60, -2)) if genre == "grand" else (560, range(86, 40, -2))
    maxi = 1 if genre == "grand" else 3
    for corps in essais:
        lignes = couper(titre, corps, place)
        if lignes and (len(lignes) <= maxi or corps <= 58 and len(lignes) <= 4):
            break
    corps_sous = 34
    lignes_sous = []
    if sous:
        lignes_sous = couper(sous, corps_sous, place, "texte")
    y = HT - 62 - 44 * len(lignes_sous) - (16 if sous else 0) - round(corps * 1.1) * len(lignes)
    for ligne in lignes:
        dr.text((MARGE, y + corps * .55), ligne, font=police("titre", corps), fill="#fff", anchor="lm")
        y += round(corps * 1.1)
    y += 16
    for ligne in lignes_sous:
        dr.text((MARGE, y + 22), ligne, font=police("texte", corps_sous), fill=couleur, anchor="lm")
        y += 44
    OG.mkdir(parents=True, exist_ok=True)
    img.save(OG / f"{nom}.jpg", quality=84, optimize=True, progressive=True)


def main():
    check, tout = "--check" in sys.argv, "--tout" in sys.argv
    dessins, pages = toutes()
    trace = json.loads(TRACE.read_text(encoding="utf-8")) if TRACE.is_file() else {}
    soucis, neuves = [], 0
    for nom, d in dessins.items():
        e = empreinte(d)
        if tout or trace.get(nom) != e or not (OG / f"{nom}.jpg").is_file():
            if check:
                soucis.append(f"images/og/{nom}.jpg")
            else:
                dessiner(nom, d)
                trace[nom], neuves = e, neuves + 1
    faites = 0
    for f in sorted(WWW.rglob("*.html")):
        rel = re.sub(r"(^|/)index\.html$", r"\1", f.relative_to(WWW).as_posix())
        s = f.read_bytes().decode("utf-8")
        if 'property="og:image"' not in s:
            continue
        if rel not in pages:
            soucis.append(f"{rel} : page à ajouter dans PAGES (tools/images_partage.py)")
            continue
        neuf = poser(s, *pages[rel])
        if neuf != s:
            faites += 1
            if check:
                soucis.append(f"{rel} : balises de partage")
            else:
                f.write_bytes(neuf.encode("utf-8"))
    for f in sorted(OG.glob("*.jpg")):
        if f.stem not in dessins:
            soucis.append(f"images/og/{f.name} ne sert plus : à supprimer")
    if not check:
        trace = {k: trace[k] for k in sorted(dessins)}
        TRACE.write_text(json.dumps(trace, indent=1) + "\n", encoding="utf-8", newline="\n")
        print(f"{neuves} image(s) dessinée(s), {faites} page(s) mise(s) à jour.")
    if soucis:
        print(("À refaire avec « python tools/images_partage.py » :\n  " if check else "À régler :\n  ") + "\n  ".join(soucis))
        sys.exit(1)
    if check:
        print("Images de partage à jour.")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
