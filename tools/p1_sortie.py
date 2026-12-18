"""Publie la sortie du patch Persona 1 (PSP) sur la page www/p1/index.html.

Tant qu'aucune version n'est publiée sur GitHub avec un fichier .xdelta, la page « pas encore sorti » reste telle quelle.
Quand elle existe, les blocs de tools/p1_sortie_blocs.html remplacent le contenu d'attente et la version, la date,
la taille, le lien et (si les notes les donnent) les CRC32 sont repris de la version.

python tools/p1_sortie.py                → regarde GitHub, dit ce qu'il y a, ne change rien
python tools/p1_sortie.py --publier      → écrit www/p1/index.html (seulement s'il existe une version)
python tools/p1_sortie.py --apercu DOSSIER → aperçu complet de la page publiée, hors du dépôt, sans réseau,
                                            à partir de la version d'exemple (tools/tests_p1_sortie)
"""
import argparse
import datetime as dt
import html
import json
import os
import re
import shutil
import sys
import urllib.request
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
WWW = RACINE / "www"
PAGE = "p1/index.html"
BLOCS = RACINE / "tools" / "p1_sortie_blocs.html"
EXEMPLE = RACINE / "tools" / "tests_p1_sortie" / "sorties_exemple.json"
DEPOT = "Grimoire-du-Coeur/P1-FR-PSP"
MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]
NOMS_BLOCS = ("titre", "description", "hero", "installer", "avancement")


class Injoignable(Exception):
    """GitHub ne répond pas ou répond autre chose qu'une liste."""


class Erreur(Exception):
    """Donnée ou page inattendue : rien n'est écrit."""


# ---------- GitHub ----------
def lire_github():
    req = urllib.request.Request(f"https://api.github.com/repos/{DEPOT}/releases?per_page=100",
                                 headers={"Accept": "application/vnd.github+json", "User-Agent": "grimoire-sorties"})
    jeton = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if jeton:
        req.add_header("Authorization", f"Bearer {jeton}")
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            brut = json.load(r)
    except Exception as ex:
        raise Injoignable(str(ex)) from ex
    if not isinstance(brut, list):
        raise Injoignable("réponse inattendue (ce n'est pas une liste)")
    return brut


def libelle(tag):
    return re.sub(r"^v\.?", "v", tag).replace("-beta", " bêta")


def date_fr(iso):
    d = dt.datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return f"{d.day} {MOIS[d.month - 1]} {d.year}"


def taille_fr(o):
    if o >= 10 * 1048576:
        return f"{round(o / 1048576)} Mo"
    if o >= 1048576:
        return f"{o / 1048576:.1f}".replace(".", ",") + " Mo"
    return f"{max(1, round(o / 1024))} Ko"


def choisir(brut):
    """Dernière version non brouillon qui a un .xdelta ; None s'il n'y en a pas."""
    def xdeltas(v):
        return [a for a in (v.get("assets") or []) if re.search(r"\.xdelta$", a.get("name", ""), re.I)]
    ok = [v for v in brut if isinstance(v, dict) and not v.get("draft") and xdeltas(v)]
    if not ok:
        return None
    v = sorted(ok, key=lambda v: v.get("published_at") or "", reverse=True)[0]
    xs = xdeltas(v)
    if len(xs) > 1:
        raise Erreur("plusieurs fichiers .xdelta dans la version " + str(v.get("tag_name")) + " : "
                     + ", ".join(a["name"] for a in xs))
    a = xs[0]
    r = {"tag": v["tag_name"], "date": v["published_at"], "url": v["html_url"], "notes": v.get("body") or "",
         "nom_fichier": a["name"], "lien": a["browser_download_url"], "taille": a["size"]}
    if not r["lien"].startswith(f"https://github.com/{DEPOT}/releases/download/"):
        raise Erreur("lien du fichier inattendu : " + r["lien"])
    if not r["url"].startswith(f"https://github.com/{DEPOT}/releases/"):
        raise Erreur("adresse de la version inattendue : " + r["url"])
    return r


# ---------- CRC32 dans les notes ----------
def crc(notes):
    """(CRC32 de l'ISO d'origine, CRC32 de l'ISO patchée) lus dans les notes, None si absent ou ambigu."""
    source, resultat = set(), set()
    for ligne in (notes or "").replace("\r\n", "\n").split("\n"):
        m = re.search(r"CRC32[\s*`:(]*([0-9A-Fa-f]{8})\b", ligne)
        if not m:
            continue
        v = m.group(1).upper()
        if "d'origine" in ligne or "non modifiée" in ligne:
            source.add(v)
        elif "patché" in ligne:
            resultat.add(v)
    return (next(iter(source)) if len(source) == 1 else None,
            next(iter(resultat)) if len(resultat) == 1 else None)


def valeurs(s):
    e = html.escape
    src, res = crc(s["notes"])
    return {
        "VERSION": e(libelle(s["tag"])),
        "DATE": e(date_fr(s["date"])),
        "TAILLE": e(taille_fr(s["taille"])),
        "LIEN": e(s["lien"]),
        "URL_SORTIE": e(s["url"]),
        "CRC_SOURCE": f"<p>Pour vérifier votre copie : le CRC32 de l'ISO d'origine est <code>{e(src)}</code>.</p>" if src else "",
        "CRC_RESULTAT": f"<p>Une fois patchée, l'ISO a pour CRC32 <code>{e(res)}</code>.</p>" if res else "",
    }


# ---------- blocs et page ----------
def blocs():
    texte = BLOCS.read_bytes().decode("utf-8").replace("\r\n", "\n")
    morceaux = re.split(r"^<!--@ *([A-Za-z0-9_]+) *-->[ \t]*\n?", texte, flags=re.M)
    d = {}
    for i in range(1, len(morceaux) - 1, 2):
        t = morceaux[i + 1]
        d[morceaux[i]] = t[:-1] if t.endswith("\n") else t
    manque = [n for n in NOMS_BLOCS if n not in d]
    if manque:
        raise Erreur("blocs manquants dans " + BLOCS.name + " : " + ", ".join(manque))
    return d


def remplir(bloc, vals):
    for nom in ("CRC_SOURCE", "CRC_RESULTAT"):
        if not vals[nom]:
            bloc = re.sub(rf"^[ \t]*\{{\{{{nom}\}}\}}[ \t]*\n|\n[ \t]*\{{\{{{nom}\}}\}}[ \t]*$|^[ \t]*\{{\{{{nom}\}}\}}[ \t]*$",
                          "", bloc, flags=re.M)
    for nom, v in vals.items():
        bloc = bloc.replace("{{" + nom + "}}", v)
    return bloc


def _sub(motif, rempl, texte, nom):
    neuf, n = re.subn(motif, lambda m: rempl(m), texte, flags=re.DOTALL)
    if n != 1:
        raise Erreur(f"repère introuvable ou en double : {nom} ({n} trouvé(s))")
    return neuf


def composer(page, s):
    page = page.replace("\r\n", "\n")
    b = blocs()
    vals = valeurs(s)
    f = {n: remplir(b[n], vals) for n in NOMS_BLOCS}
    texte = lambda n: html.escape(html.unescape(f[n].strip()), quote=True)
    page = _sub(r"<title>.*?</title>", lambda m: f"<title>{texte('titre')}</title>", page, "title")
    for nom, motif in (("og:title", r'(<meta property="og:title" content=")[^"]*(")'),
                       ("twitter:title", r'(<meta name="twitter:title" content=")[^"]*(")')):
        page = _sub(motif, lambda m: m.group(1) + texte("titre") + m.group(2), page, nom)
    for nom, motif in (("description", r'(<meta name="description" content=")[^"]*(")'),
                       ("og:description", r'(<meta property="og:description" content=")[^"]*(")'),
                       ("twitter:description", r'(<meta name="twitter:description" content=")[^"]*(")')):
        page = _sub(motif, lambda m: m.group(1) + texte("description") + m.group(2), page, nom)
    # héros : seulement dans la section page-hero
    deb = [m.start() for m in re.finditer(r'<section class="page-hero"', page)]
    if len(deb) != 1:
        raise Erreur(f"repère introuvable ou en double : page-hero ({len(deb)} trouvé(s))")
    fin = page.find("</section>", deb[0])
    if fin < 0:
        raise Erreur("repère introuvable ou en double : fin de page-hero")
    fin += len("</section>")
    hero = _sub(r'<p class="lead">.*?</p>\s*<div class="actions">.*?</div>',
                lambda m: f["hero"].lstrip(), page[deb[0]:fin], "hero")
    page = page[:deb[0]] + hero + page[fin:]
    page = _sub(r'<section class="kit" id="installer">.*?</section>', lambda m: f["installer"].lstrip(), page, "installer")
    page = _sub(r'<section class="band" id="avancement">.*?</section>', lambda m: f["avancement"].lstrip(), page, "avancement")
    if "{{" in page:
        raise Erreur("repère {{…}} non rempli dans la page")
    if "data-release=" in page:
        raise Erreur("la page contient data-release= (réservé aux pages du patch Persona 2)")
    return page


def ecrire(chemin, texte, nl):
    chemin.write_bytes(texte.replace("\n", nl).encode("utf-8"))


def _nl(chemin):
    return "\r\n" if b"\r\n" in chemin.read_bytes() else "\n"


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Publie la sortie du patch Persona 1 sur le site.")
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--apercu", metavar="DIR", help="aperçu de la page publiée dans DIR (hors du dépôt), sans réseau")
    g.add_argument("--publier", action="store_true", help="écrit www/p1/index.html")
    a = ap.parse_args(argv)
    try:
        if a.apercu:
            dossier = Path(a.apercu).resolve()
            if dossier == RACINE or RACINE in dossier.parents:
                print(f"L'aperçu doit être hors du dépôt ({RACINE}) : {dossier} refusé, rien n'est écrit.")
                return 2
            try:
                brut = json.loads(EXEMPLE.read_bytes().decode("utf-8"))
            except (OSError, ValueError) as ex:
                raise Erreur(f"version d'exemple illisible ({EXEMPLE}) : {ex}")
            s = choisir(brut)
            if not s:
                raise Erreur("la version d'exemple n'a pas de fichier .xdelta")
            src = WWW / PAGE
            neuf = composer(src.read_bytes().decode("utf-8"), s)
            nl = _nl(src)
            shutil.copytree(WWW, dossier, dirs_exist_ok=True)
            ecrire(dossier / PAGE, neuf, nl)
            print(f"Aperçu écrit dans {dossier} (version d'exemple {libelle(s['tag'])}).")
            print(f"Pour le voir : python -m http.server -d \"{dossier}\" puis ouvrir /p1/")
            return 0
        s = choisir(lire_github())
        if not s:
            print("Aucune sortie de Persona 1 sur GitHub (aucune version publiée avec un fichier .xdelta) : rien n'est changé."
                  + (" Rien n'est publié : rien n'est écrit." if a.publier else ""))
            return 1 if a.publier else 0
        if not a.publier:
            print(f"Version : {libelle(s['tag'])}\nDate : {date_fr(s['date'])}\nFichier : {s['nom_fichier']}\n"
                  f"Taille : {taille_fr(s['taille'])}\nRien n'est changé : relancer avec --publier.")
            return 0
        chemin = WWW / PAGE
        nl = _nl(chemin)
        ancien = chemin.read_bytes().decode("utf-8").replace("\r\n", "\n")
        neuf = composer(ancien, s)
        if neuf == ancien:
            print(f"{PAGE} déjà à jour ({libelle(s['tag'])}).")
        else:
            ecrire(chemin, neuf, nl)
            print(f"{PAGE} écrit ({libelle(s['tag'])}).")
        print("À faire ensuite : python tools/finition.py, python tools/sitemap.py, et revoir les README (--check).")
        return 0
    except Injoignable as ex:
        print(f"GitHub injoignable ({ex}) : rien n'est changé.")
        return 1
    except Erreur as ex:
        print(f"Erreur : {ex}. Rien n'est écrit.")
        return 2


if __name__ == "__main__":
    sys.exit(main())
