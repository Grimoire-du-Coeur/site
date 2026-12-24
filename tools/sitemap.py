"""Sitemap complet et bien formé : www/sitemap.xml liste chaque page indexable, une fois, avec sa date.

Pages indexables : tous les www/**/*.html, sauf .agents/, google*.html, 404.html, les fichiers _*.html (morceaux de page) et les pages « noindex ».
Chaque <loc> doit être l'URL canonique de sa page ; chaque <image:loc> doit pointer vers un fichier existant.
python tools/sitemap.py                  → met à jour les <lastmod> (date du jour si la page est modifiée
                                           ou nouvelle dans git, sinon date de son dernier commit) et
                                           ajoute les pages manquantes ; ne touche ni aux priorités,
                                           ni aux changefreq, ni aux images, ni à la mise en forme
python tools/sitemap.py --check          → erreurs de structure seulement (ni git, ni comparaison de dates)
python tools/sitemap.py --sitemap CHEMIN → travaille sur une autre copie du sitemap (pour tester)
Sortie : 0 si tout va bien, 1 s'il y a une erreur.
"""
import argparse
import datetime
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import unquote

RACINE = Path(__file__).resolve().parent.parent
WWW = RACINE / "www"
SITE = "https://personalegrimoireducoeur.fr/"
NS = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9", "i": "http://www.google.com/schemas/sitemap-image/1.1"}
RE_CANONICAL = re.compile(r'<link\b[^>]*\brel=["\']canonical["\'][^>]*>', re.I)
RE_HREF = re.compile(r'\bhref=["\']([^"\']*)["\']', re.I)
RE_ROBOTS = re.compile(r'<meta\b[^>]*\bname=["\']robots["\'][^>]*>', re.I)
RE_URL = re.compile(r"<url>.*?</url>", re.S)
RE_LOC = re.compile(r"([ \t]*)<loc>([^<]*)</loc>")
RE_LASTMOD = re.compile(r"<lastmod>[^<]*</lastmod>")


def lire(chemin):
    return chemin.read_text(encoding="utf-8", errors="replace")


# fiche courte dont le rel=canonical mène à la page complète : Google ne garde que celle-ci
ALIAS = {"jeux/persona-4-revival-fr/index.html"}


def pages_indexables():
    """{url: fichier} de toutes les pages à lister dans le sitemap."""
    pages = {}
    for f in sorted(WWW.rglob("*.html")):
        rel = f.relative_to(WWW)
        if ".agents" in rel.parts or f.name.startswith(("google", "_")) or f.name == "404.html" or rel.as_posix() in ALIAS:
            continue
        if any("noindex" in m.group(0).lower() for m in RE_ROBOTS.finditer(lire(f))):
            continue
        chemin = rel.as_posix()
        if f.name == "index.html":
            chemin = chemin[: -len("index.html")]
        pages[SITE + chemin] = f
    return pages


def canonique(fichier):
    m = RE_CANONICAL.search(lire(fichier))
    h = RE_HREF.search(m.group(0)) if m else None
    return h.group(1) if h else None


def fichier_de(url):
    """Fichier de www/ qui sert cette URL, ou None si l'URL n'est pas du site."""
    if not url.startswith(SITE):
        return None
    chemin = unquote(url[len(SITE):])
    if chemin == "" or chemin.endswith("/"):
        chemin += "index.html"
    return WWW / chemin


def verifier(texte, pages):
    """Liste des erreurs de structure (messages en français) ; {loc: [images]} si le XML se lit."""
    try:
        racine = ET.fromstring(texte.encode("utf-8"))
    except ET.ParseError as e:
        return [f"XML mal formé : {e}"], {}
    erreurs, vus = [], {}
    for u in racine.findall("s:url", NS):
        loc = (u.findtext("s:loc", "", NS) or "").strip()
        if not loc:
            erreurs.append("Une entrée <url> n'a pas de <loc>.")
            continue
        if loc in vus:
            erreurs.append(f"<loc> en double : {loc}")
        vus[loc] = [(i.text or "").strip() for i in u.iter("{%s}loc" % NS["i"])]
        f = fichier_de(loc)
        if f is None or not f.is_file():
            erreurs.append(f"<loc> sans fichier : {loc}")
            continue
        if loc not in pages:
            erreurs.append(f"<loc> d'une page qui ne doit pas être indexée (noindex, 404, google*.html…) : {loc}")
            continue
        canon = canonique(f)
        if canon is None:
            erreurs.append(f"Pas de rel=canonical dans {f.relative_to(RACINE).as_posix()} (sitemap : {loc})")
        elif canon != loc:
            erreurs.append(f"<loc> différent du rel=canonical de la page : {loc} ≠ {canon}")
        for img in vus[loc]:
            fi = fichier_de(img)
            if fi is None or not fi.is_file():
                erreurs.append(f"<image:loc> sans fichier (page {loc}) : {img}")
    for url, f in pages.items():
        if url not in vus:
            erreurs.append(f"Page absente du sitemap : {url} ({f.relative_to(RACINE).as_posix()})")
    return erreurs, vus


def git(*args):
    """Sortie de git depuis la racine du dépôt, ou None si git est indisponible ou échoue."""
    try:
        r = subprocess.run(["git", *args], cwd=RACINE, capture_output=True, text=True, encoding="utf-8")
    except (OSError, ValueError):
        return None
    return r.stdout.strip() if r.returncode == 0 else None


def date_de(fichier):
    """Date de dernière modification d'une page (AAAA-MM-JJ), ou None sans git."""
    rel = fichier.relative_to(RACINE).as_posix()
    etat = git("status", "--porcelain", "--", rel)
    if etat is None:
        return None
    if etat:
        return datetime.date.today().isoformat()
    return git("log", "-1", "--format=%cs", "--", rel) or None


def mettre_a_jour(texte, pages, vus):
    """Retourne (nouveau texte, nombre de dates posées ou changées, pages ajoutées)."""
    nl = "\r\n" if "\r\n" in texte else "\n"
    dates = {}
    for url in set(vus) | set(pages):
        dates[url] = date_de(pages[url] if url in pages else fichier_de(url))
    changes = 0

    def bloc(m):
        nonlocal changes
        b = m.group(0)
        lm = RE_LOC.search(b)
        if not lm:
            return b
        d = dates.get(lm.group(2).strip())
        if not d:
            return b
        ligne = f"<lastmod>{d}</lastmod>"
        if RE_LASTMOD.search(b):
            nouveau = RE_LASTMOD.sub(ligne, b, count=1)
        else:
            fin = lm.end()
            nouveau = b[:fin] + nl + lm.group(1) + ligne + b[fin:]
        if nouveau != b:
            changes += 1
        return nouveau

    texte = RE_URL.sub(bloc, texte)
    manquantes = [u for u in pages if u not in vus]
    if manquantes:
        m = RE_LOC.search(texte)
        in2 = m.group(1) if m else "    "
        in1 = in2[: len(in2) // 2] if m else "  "
        lignes = []
        for u in manquantes:
            lignes += [f"{in1}<url>", f"{in2}<loc>{u}</loc>"]
            if dates.get(u):
                lignes.append(f"{in2}<lastmod>{dates[u]}</lastmod>")
            lignes.append(f"{in1}</url>")
        fin = texte.rindex("</urlset>")
        debut = texte.rfind(nl, 0, fin) + len(nl)  # début de la ligne de </urlset>
        texte = texte[:debut] + nl.join(lignes) + nl + texte[debut:]
    return texte, changes, manquantes


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Vérifie et met à jour www/sitemap.xml.")
    ap.add_argument("--check", action="store_true", help="erreurs de structure seulement, sans git ni dates")
    ap.add_argument("--sitemap", default=str(WWW / "sitemap.xml"), help="sitemap à lire (par défaut www/sitemap.xml)")
    args = ap.parse_args()
    chemin = Path(args.sitemap)
    if not chemin.is_file():
        print(f"Sitemap introuvable : {chemin}")
        return 1
    brut = chemin.read_bytes()
    texte = brut.decode("utf-8")
    pages = pages_indexables()
    erreurs, vus = verifier(texte, pages)
    if args.check:
        for e in erreurs:
            print("ERREUR", e)
        if erreurs:
            print(f"\n{len(erreurs)} erreur(s) dans le sitemap.")
            return 1
        print(f"OK : {len(vus)} URL dans le sitemap, toutes les pages indexables y sont.")
        return 0
    # Mode normal : les pages absentes sont ajoutées plus bas, les autres erreurs bloquent.
    bloquantes = [e for e in erreurs if not e.startswith("Page absente du sitemap")]
    for e in bloquantes:
        print("ERREUR", e)
    if bloquantes:
        print(f"\n{len(bloquantes)} erreur(s) à corriger à la main avant de mettre à jour les dates.")
        return 1
    nouveau, changes, ajoutees = mettre_a_jour(texte, pages, vus)
    for u in ajoutees:
        print("Ajoutée :", u)
    try:
        ET.fromstring(nouveau.encode("utf-8"))
    except ET.ParseError as e:
        print(f"ERREUR Le résultat n'est plus du XML valide : {e}")
        return 1
    if nouveau != texte:
        chemin.write_bytes(nouveau.encode("utf-8"))
        print(f"{chemin.name} mis à jour : {changes} <lastmod> posé(s) ou changé(s), {len(ajoutees)} page(s) ajoutée(s).")
    else:
        print(f"{chemin.name} déjà à jour.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
