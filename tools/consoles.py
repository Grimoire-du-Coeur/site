"""Une page par console : « Persona et Shin Megami Tensei en français sur Switch », etc.

Tirée du catalogue (www/data.js). Chaque page liste les jeux jouables en français sur cette
console, officiels puis fan-trads, avec le prix du jour sur sa boutique (lu dans prix.json).
python tools/consoles.py          → écrit www/consoles/<console>/index.html (+ sitemap)
python tools/consoles.py --check  → échoue si une page n'est plus à jour
Ensuite : tools/entete.py puis tools/finition.py.
"""
import html
import json
import re
import sys
from pathlib import Path

import images_partage

WWW = Path(__file__).resolve().parent.parent / "www"
CHECK = "--check" in sys.argv
SITE = "https://personalegrimoireducoeur.fr/"

# slug, nom court (menu), nom dans la phrase, codes du catalogue, boutique de prix.json
CONSOLES = [
    ("switch", "Switch", "Nintendo Switch", {"NS", "NS2"}, "switch"),
    ("playstation", "PS4 et PS5", "PS4 et PS5", {"PS4", "PS5"}, "playstation"),
    ("pc", "PC", "PC", {"PC"}, "steam"),
    ("xbox", "Xbox", "Xbox One et Xbox Series", {"XB1", "XSX"}, "xbox"),
    ("psp", "PSP et Vita", "PSP et PS Vita", {"PSP", "PS Vita"}, None),
    ("retro", "Consoles rétro","les anciennes consoles (PS1, PS2, DS, 3DS, Wii, Super Nintendo…)",
     {"PSX", "PS2", "Super Nintendo", "Sega Game Gear", "Famicom", "Virtual Boy", "Game Boy Color", "Nintendo DS", "Nintendo 3DS", "Wii"}, None),
]
TITRE = {"retro": "les anciennes consoles", "psp": "PSP et PS Vita"}
# nom du fil d'Ariane (visible et JSON-LD) là où « Sur <console> » ne convient pas
FIL = {"retro": "Consoles rétro"}
LISIBLE = {"NS": "Switch", "NS2": "Switch 2", "XB1": "Xbox One", "XSX": "Xbox Series", "PSX": "PS1"}
STATUT = {"green": ("official", "Traduction officielle"), "yellow": ("done", "Fan-trad terminée"), "orange": ("wip", "Fan-trad en cours"), "blue": ("soon", "Français annoncé")}
PATCH = ("Pour une fan-trad, il faut votre propre copie du jeu et le patch du projet : le site ne fournit ni ISO ni ROM. "
         "Le <a href=\"../../patcher/\">patcher web</a> l'applique dans le navigateur.")
e_ = html.escape


def codes(e):
    return [p.strip() for p in e["platform"].split(",") if p.strip()]


def page(tpl, slug, court, nom, codes_c, boutique, data, toutes):
    tout = [e for e in data if set(codes(e)) & codes_c]
    jeux = [e for e in tout if e["status"] != "blue"]
    bientot = [e for e in tout if e["status"] == "blue"]
    off = [e for e in jeux if e["status"] == "green"]
    fan = [e for e in jeux if e["status"] != "green"]
    titre = f"Persona et Shin Megami Tensei en français sur {TITRE.get(slug, court)}"
    fil = FIL.get(slug) or "Sur " + TITRE.get(slug, court)
    def fabrique(n):
        if not off:
            return f"{len(jeux)} jeux de l'univers Atlus se jouent en français sur {n}, tous grâce à des traductions de fans."
        if not fan:
            return f"{len(jeux)} jeux de l'univers Atlus sont sortis en français sur {n}, tous traduits officiellement."
        return (f"{len(jeux)} jeux de l'univers Atlus se jouent en français sur {n} : {len(off)} en version officielle, "
                f"{len(fan)} grâce à une traduction de fans.")
    phrase = fabrique(nom)
    # la méta description garde le nom court de la console (≈160 caractères), le chapeau visible le nom long
    court_desc = TITRE["retro"] if slug == "retro" else nom
    base = fabrique(court_desc)
    desc = base + " La liste complète, avec le prix du jour." if boutique else base + " La liste complète, avec les patchs."
    if len(desc) > 160:
        desc = base

    def item(e):
        s = e["folder_name"]
        cls, st = STATUT[e["status"]]
        plats = ", ".join(LISIBLE.get(c, c) for c in codes(e))
        prix = f'<span class="cons-price" data-prix-of="{s}" data-prix-store="{boutique}"></span>' if boutique and e["status"] == "green" else ""
        return (f'<li><a href="../../jeux/{s}/"><img src="../../{e_(e["coverUrl"])}" alt="" width="60" height="90" loading="lazy" decoding="async">'
                f'<span class="cons-t"><b>{e_(e["title"])}</b><small>{e_(plats)}</small><span class="status {cls}">{st}</span></span>{prix}</a></li>')

    def bloc(h, liste, note=""):
        if not liste:
            return ""
        return (f'        <h2>{h}</h2>\n' + (f'        <p class="cons-note">{note}</p>\n' if note else "") +
                '        <ul class="cons-list">\n' + "\n".join("          " + item(e) for e in liste) + "\n        </ul>\n")

    autres = "".join(
        f'<li><a href="../{s2}/"' + (' aria-current="page"' if s2 == slug else "") + f'>{c2}<span class="n">{n2}</span></a></li>'
        for s2, c2, n2 in toutes)
    main = (
        '  <main id="contenu">\n    <section class="band cons">\n      <div class="wrap">\n'
        f'        <h1>{e_(titre)}</h1>\n'
        f'        <p class="lead">{phrase}</p>\n'
        f'        <ul class="cons-nav" aria-label="Choisir une console">{autres}</ul>\n'
        + bloc("Traduits officiellement", off)
        + bloc("Traduits par des fans", fan, PATCH)
        + bloc("Bientôt en français", bientot)
        + '        <p class="cons-more">Les mangas, romans et animés sont dans <a href="../../jeux/">le catalogue complet</a>. '
          'Une réduction en cours ? Elle est aussi sur <a href="../../promos/">la page des promos</a>.</p>\n'
        '      </div>\n    </section>\n  </main>'
    )
    s = re.sub(r'[ \t]*<script type="application/ld\+json">.*?</script>\r?\n?', "", tpl, flags=re.S)
    url = f"{SITE}consoles/{slug}/"
    s = re.sub(r"<title>.*?</title>", f"<title>{e_(titre)} | Grimoire du Cœur</title>", s)
    for attr in ('name="description"', 'property="og:description"', 'name="twitter:description"'):
        s = re.sub(rf'(<meta {attr} content=")[^"]*', lambda m: m.group(1) + e_(desc, quote=True), s)
    for attr in ('property="og:title"', 'name="twitter:title"'):
        s = re.sub(rf'(<meta {attr} content=")[^"]*', lambda m: m.group(1) + e_(titre + " | Grimoire du Cœur", quote=True), s)
    s = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda m: m.group(1) + url, s)
    s = re.sub(r'(<meta property="og:url" content=")[^"]*', lambda m: m.group(1) + url, s)
    # Les styles propres au modèle sont retirés ; l'opt-in view-transition posé par tools/finition.py est conservé.
    s = re.sub(r"\s*<style>(?!@view-transition).*?</style>", "", s, flags=re.S)
    s = s.replace('"../', '"../../')
    s = re.sub(r'<nav class="crumbs".*?</nav>',
               f'<nav class="crumbs" aria-label="Fil d\'Ariane"><div class="wrap"><ol><li><a href="../../">Accueil</a></li>'
               f'<li><a href="../../jeux/">Jeux Atlus en français</a></li><li aria-current="page">{e_(fil)}</li></ol></div></nav>', s, flags=re.S)
    s = re.sub(r"  <main id=\"contenu\">.*?</main>", lambda m: main, s, flags=re.S)
    crumb = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Accueil", "item": SITE},
        {"@type": "ListItem", "position": 2, "name": "Jeux Atlus en français", "item": SITE + "jeux/"},
        {"@type": "ListItem", "position": 3, "name": fil, "item": url}]}
    liste = {"@context": "https://schema.org", "@type": "ItemList", "name": titre, "itemListElement": [
        {"@type": "ListItem", "position": i, "name": e["title"], "url": f'{SITE}jeux/{e["folder_name"]}/'}
        for i, e in enumerate(off + fan + bientot, 1)]}
    nl = "\r\n" if "\r\n" in tpl else "\n"
    ld = "".join(f'  <script type="application/ld+json">{json.dumps(o, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")}</script>{nl}'
                 for o in (crumb, liste))
    s = images_partage.poser_page(s, f"consoles/{slug}/")
    return s.replace("</head>", ld + "</head>", 1)


def main():
    src = (WWW / "data.js").read_text(encoding="utf-8")
    data = json.loads(src[src.index("["):src.rindex("]") + 1])
    tpl = (WWW / "promos" / "index.html").read_bytes().decode("utf-8")
    toutes = [(s, c, sum(1 for e in data if set(codes(e)) & k and e["status"] != "blue")) for s, c, _, k, _ in CONSOLES]
    a_refaire = []
    for slug, court, nom, k, boutique in CONSOLES:
        f = WWW / "consoles" / slug / "index.html"
        neuf = page(tpl, slug, court, nom, k, boutique, data, toutes)
        if f.exists():
            # l'en-tête et les ?v= sont ensuite posés par entete.py et finition.py : on compare le <main> et tout le <head> (sans les ?v=)
            ancien = f.read_bytes().decode("utf-8")
            def cle(t):
                t = re.sub(r"\?v=[0-9a-f]+", "", t)
                return (re.search(r"<main.*?</main>", t, re.S).group(0), re.search(r"<head>.*?</head>", t, re.S).group(0))
            if cle(ancien) == cle(neuf):
                continue
        a_refaire.append(slug)
        if not CHECK:
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_bytes(neuf.encode("utf-8"))
    # liste "par console" du catalogue
    for rel in ("index.html", "jeux/index.html"):
        f = WWW / rel
        raw = f.read_bytes().decode("utf-8")
        def remplir(m):
            r = m.group(2)
            return m.group(1) + "".join(f'<li><a href="{r}consoles/{s}/">{c}<span class="n">{n}</span></a></li>' for s, c, n in toutes) + m.group(3)
        neuf = re.sub(r'(<ul class="cons-nav" data-cons-nav="([^"]*)"[^>]*>).*?(</ul>)', remplir, raw, flags=re.S)
        if neuf != raw:
            a_refaire.append(rel)
            if not CHECK:
                f.write_bytes(neuf.encode("utf-8"))
    # sitemap
    sm = WWW / "sitemap.xml"
    t = sm.read_bytes().decode("utf-8")
    manque = [s for s, *_ in CONSOLES if f"{SITE}consoles/{s}/" not in t]
    if manque and not CHECK:
        nl = "\r\n" if "\r\n" in t else "\n"
        ajout = "".join(f"  <url>{nl}    <loc>{SITE}consoles/{s}/</loc>{nl}    <changefreq>weekly</changefreq>{nl}  </url>{nl}" for s in manque)
        t = t.replace("</urlset>", ajout + "</urlset>")
        sm.write_bytes(t.encode("utf-8"))
    if CHECK:
        if a_refaire or manque:
            sys.exit("Pages consoles à refaire avec « python tools/consoles.py » : " + ", ".join(a_refaire + manque))
        print("Pages consoles à jour.")
    else:
        print(f"{len(a_refaire)} page(s) console écrite(s), {len(manque)} ajoutée(s) au sitemap.")


if __name__ == "__main__":
    main()
