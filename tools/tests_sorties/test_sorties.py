#!/usr/bin/env python3
"""Tests hors ligne de tools/sorties.py : quelle version le site met en avant.

Chaque scénario copie les pages lues par main() dans un dossier temporaire, y écrit une liste de versions
fabriquée ici, lance main() en mode --hors-ligne (tout accès réseau fait échouer le test) puis relit les éléments
exacts de la page (data-release, a#f-patch, a#f-hdfr, JSON-LD, ol.releases, frise des notes).

Invariant central : la version affichée est celle du lien .xdelta ; le pack HD suit sa propre version.

Usage : python -B tools/tests_sorties/test_sorties.py [--module chemin/vers/sorties.py]
"""
import argparse
import contextlib
import hashlib
import html
import importlib.util
import io
import re
import shutil
import sys
import tempfile
import traceback
import urllib.request
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent.parent
REEL_WWW = RACINE / "www"
REEL_JSON = RACINE / "tools" / "sorties.json"
PAGES = ["p2is/index.html", "p2is/patch-notes.html", "index.html", "changelog.html", "data.js", "prix.json"]
DEPOT = "https://github.com/Grimoire-du-Coeur/P2-IS-FR-PSP/releases/download"
MO = 1048576


# ---------- fabrication des données ----------
def rel(tag, date, xdelta=None, hd=None, nom=None, notes=""):
    fichiers = []
    if xdelta is not None:
        n = f"P2IS_FR_{tag}.xdelta"
        fichiers.append({"nom": n, "url": f"{DEPOT}/{tag}/{n}", "taille": xdelta * MO, "dl": 5})
    if hd:
        n = hd if isinstance(hd, str) else f"P2IS-HD-FR-{tag}.zip"
        fichiers.append({"nom": n, "url": f"{DEPOT}/{tag}/{n}", "taille": 900 * MO, "dl": 3})
    return {"tag": tag, "nom": nom or f"{tag} – Patch FR (Résumé {tag})", "date": date,
            "url": f"https://github.com/Grimoire-du-Coeur/P2-IS-FR-PSP/releases/tag/{tag}", "notes": notes, "fichiers": fichiers}


def base():
    return [rel("v1.2", "2026-12-17T10:00:00Z", xdelta=30, hd=True),
            rel("v1.1", "2026-12-01T10:00:00Z", xdelta=25, hd=True)]


# ---------- lecture exacte de la page ----------
def texte(s, attr_val):
    m = re.search(rf'<[^>]*data-release="{attr_val}"[^>]*>([^<]*)', s)
    return html.unescape(m.group(1)).strip() if m else None


def href(s, ident):
    m = re.search(rf'<a\b[^>]*\bid="{ident}"[^>]*>', s)
    h = re.search(r'\bhref="([^"]*)"', m.group(0)) if m else None
    return h.group(1) if h else None


def jsonld_version(s):
    m = re.search(r'"softwareVersion":\s*"([^"]*)"', s)
    return m.group(1) if m else None


def releases_lis(s):
    m = re.search(r'<ol class="releases">(.*?)</ol>', s, re.S)
    return re.findall(r"<li\b[^>]*>.*?</li>", m.group(1), re.S) if m else []


def li_version(li):
    m = re.search(r'<a href="patch-notes\.html#[^"]*">([^<]*)</a>', li)
    return m.group(1) if m else None


def li_paragraphs(li):
    return [html.unescape(re.sub(r"<[^>]+>", "", p)).strip() for p in re.findall(r"<p>(.*?)</p>", li, re.S)]


def notes_a_li(s, ident):
    return f'<li id="{ident}">' in s


def exige(cond, msg):
    if not cond:
        raise AssertionError(msg)


def egal(obtenu, attendu, quoi):
    if obtenu != attendu:
        raise AssertionError(f"{quoi} : obtenu {obtenu!r}, attendu {attendu!r}")


# ---------- exécution d'un scénario ----------
def lancer(mod, liste):
    """Retourne (index p2is, patch-notes) après main() hors ligne sur la liste fabriquée."""
    with tempfile.TemporaryDirectory() as t:
        tmp = Path(t)
        for p in PAGES:
            dest = tmp / "www" / p
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(REEL_WWW / p, dest)
        cache = tmp / "sorties.json"
        import json
        cache.write_text(json.dumps(liste, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        ancien = (mod.WWW, mod.CACHE, sys.argv, urllib.request.urlopen)

        def pas_de_reseau(*a, **k):
            raise AssertionError("accès réseau tenté")
        mod.WWW, mod.CACHE, sys.argv = tmp / "www", cache, ["sorties.py", "--hors-ligne"]
        urllib.request.urlopen = pas_de_reseau
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                mod.main()
        finally:
            mod.WWW, mod.CACHE, sys.argv, urllib.request.urlopen = ancien
        lire = lambda p: (tmp / "www" / p).read_bytes().decode("utf-8")
        return lire("p2is/index.html"), lire("p2is/patch-notes.html")


def verifie_patch(idx, tag, date_fr, taille_mo, ident_li=None):
    """Label, lien .xdelta, taille, date et JSON-LD tous sur la même version."""
    egal(texte(idx, "version"), tag, 'data-release="version"')
    egal(href(idx, "f-patch"), f"{DEPOT}/{tag}/P2IS_FR_{tag}.xdelta", "href a#f-patch")
    egal(texte(idx, "size"), f"{taille_mo} Mo", 'data-release="size"')
    egal(texte(idx, "date"), date_fr, 'data-release="date"')
    egal(jsonld_version(idx), tag, "softwareVersion")


def scenario_a(mod, liste):
    idx, _ = lancer(mod, liste)
    verifie_patch(idx, "v1.3", "20 décembre 2026", 40)
    egal(href(idx, "f-hdfr"), f"{DEPOT}/v1.3/P2IS-HD-FR-v1.3.zip", "href a#f-hdfr")
    if hasattr(mod, "choisir"):
        lis = releases_lis(idx)
        exige(lis, "ol.releases vide")
        egal(li_version(lis[0]), "v1.3", "premier li de ol.releases")
        egal(len(re.findall(r'class="rel-latest"', "".join(releases_lis(idx)))), 1, "nombre de a.rel-latest")
        exige('class="rel-latest"' in lis[0], "a.rel-latest absent du premier li")


def scenario_hd_seul(tag):
    def f(mod):
        liste = [rel(tag, "2026-12-20T10:00:00Z", hd=True)] + base()
        idx, notes = lancer(mod, liste)
        verifie_patch(idx, "v1.2", "17 décembre 2026", 30)
        egal(href(idx, "f-hdfr"), f"{DEPOT}/{tag}/P2IS-HD-FR-{tag}.zip", "href a#f-hdfr")
        exige(all(li_version(li) != tag.replace("-", " ") and f"#{tag.replace('.', '-')}" not in li
                  for li in releases_lis(idx)), f"{tag} présent dans ol.releases")
        exige(not notes_a_li(notes, tag.replace(".", "-")), f'<li id="{tag.replace(".", "-")}"> présent dans patch-notes')
    return f


def scenario_c(mod):
    liste = [rel("v1.3", "2026-12-20T10:00:00Z", xdelta=40)] + base()
    idx, _ = lancer(mod, liste)
    verifie_patch(idx, "v1.3", "20 décembre 2026", 40)
    egal(href(idx, "f-hdfr"), f"{DEPOT}/v1.2/P2IS-HD-FR-v1.2.zip", "href a#f-hdfr")


def scenario_e(nom, notes, attendu):
    def f(mod):
        liste = [rel("v1.3", "2026-12-20T10:00:00Z", xdelta=40, hd=True, nom=nom, notes=notes)] + base()
        idx, _ = lancer(mod, liste)
        premier = releases_lis(idx)[0]
        ps = li_paragraphs(premier)
        if attendu is None:
            egal(ps, [], "paragraphes du premier li")
            exige(not any("Patch FR" in p for li in releases_lis(idx) for p in li_paragraphs(li)),
                  "« Patch FR » dans un ol.releases > li p")
        else:
            egal(ps, [attendu], "résumé du premier li")
    return f


def md_nu(t):
    t = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", t)
    t = t.replace("`", "").replace("**", "").replace("*", "")
    return re.sub(r"\s+", " ", t).strip()


def falsifier_resumes(mod):
    import json
    donnees = json.loads(REEL_JSON.read_text(encoding="utf-8"))
    exige(donnees, "tools/sorties.json vide")
    for v in donnees:
        t = re.sub(r"\s+", " ", mod.titre(v)).strip()
        if t.endswith("…"):
            t = t[:-1].rstrip()
        exige(t in md_nu(v["nom"] + " " + v.get("notes", "")),
              f"résumé {t!r} de {v['tag']} absent des données de la version")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--module", default=str(RACINE / "tools" / "sorties.py"))
    args = ap.parse_args()
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location("sorties_sous_test", args.module)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    avant = hashlib.sha256(REEL_JSON.read_bytes()).hexdigest()
    a = [rel("v1.3", "2026-12-20T10:00:00Z", xdelta=40, hd=True)] + base()
    nouveau = hasattr(mod, "choisir")
    scenarios = [
        ("A  version normale : label, lien, taille, date, HD, liste", lambda m: scenario_a(m, a)),
        ("B1 HD seul plus récent (tag v1.3) : label = lien du patch", scenario_hd_seul("v1.3")),
        ("B2 HD seul plus récent (tag Pack-HD-2026-12) : idem", scenario_hd_seul("Pack-HD-2026-12")),
        ("C  patch seul plus récent : HD reste sur v1.2", scenario_c),
        ("D  liste inversée (plus ancien d'abord) = A", lambda m: scenario_a(m, list(reversed(a)))),
    ]
    resumes = [
        ("E1 (V1 - X) -> X", scenario_e("v1.3 – Patch FR (V1 - Profils, écran)", "", "Profils, écran"), nouveau),
        ("E2 (X) -> X", scenario_e("v1.3 – Patch FR (Correctifs)", "", "Correctifs"), nouveau),
        ("E3 (Bêta) + notes -> première phrase",
         scenario_e("v1.3 – Patch FR (Bêta)", "## Description :\n**Phrase une.** Suite", "Phrase une."), nouveau),
        ("E4 sans parenthèses ni notes -> pas de <p>", scenario_e("v1.3 – Patch FR", "", None), nouveau),
        ("E5 résumés de sorties.json présents dans nom + notes", falsifier_resumes, nouveau),
    ]
    echecs = 0
    for nom, fn, *reste in scenarios + resumes:
        if reste and not reste[0]:
            print(f"SKIP {nom} (comportement absent du module)")
            continue
        try:
            fn(mod)
            print(f"OK   {nom}")
        except BaseException as ex:
            if isinstance(ex, KeyboardInterrupt):
                raise
            echecs += 1
            detail = str(ex) if isinstance(ex, AssertionError) else "".join(traceback.format_exception_only(type(ex), ex)).strip()
            print(f"FAIL {nom} : {detail}")
    apres = hashlib.sha256(REEL_JSON.read_bytes()).hexdigest()
    if avant != apres:
        echecs += 1
        print("FAIL tools/sorties.json a changé pendant les tests")
    else:
        print("OK   tools/sorties.json intact")
    print("ÉCHEC" if echecs else "Tout est bon.", f"({echecs} échec(s))" if echecs else "")
    sys.exit(1 if echecs else 0)


if __name__ == "__main__":
    main()
