#!/usr/bin/env python3
"""Tests hors ligne de tools/liens_externes.py : le collecteur d'adresses inclut les liens de boutiques de prix.json.

Le module est chargé avec WWW pointant vers un dossier temporaire fabriqué ici ; tout accès réseau fait échouer le test.

Usage : python -B tools/tests_liens/test_liens_externes.py [--module chemin/vers/liens_externes.py]
"""
import argparse
import importlib.util
import json
import sys
import tempfile
import traceback
import urllib.request
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent.parent

STEAM = "https://store.steampowered.com/app/1687950/Persona_5_Royal/"
XBOX_ID = "https://www.xbox.com/fr-FR/games/store/p/9NZDHXL9SJJ8"
PAGE = "https://example.net/page"
MANGA = "https://www.mangacollec.com/volume/123"
LIEN_HTML = "https://exemple-externe.test/article"


def exige(cond, msg):
    if not cond:
        raise AssertionError(msg)


def egal(obtenu, attendu, quoi):
    if obtenu != attendu:
        raise AssertionError(f"{quoi} : obtenu {obtenu!r}, attendu {attendu!r}")


def fabrique(tmp, prix):
    """prix : None (absent), str (contenu brut) ou objet JSON."""
    (tmp / "index.html").write_text(
        f'<html><body><a href="{LIEN_HTML}">x</a> <a href="https://personalegrimoireducoeur.fr/x">y</a> '
        f'<a href="http://localhost:8000/z">z</a></body></html>', encoding="utf-8")
    jeux = [{"folder_name": "persona-5-royal-fr", "title": "Persona 5 Royal", "stores": [
        {"icon": "steam", "url": STEAM},
        {"icon": "mangacollec", "url": MANGA}]}]
    (tmp / "data.js").write_text("const GAMES = " + json.dumps(jeux) + ";\n", encoding="utf-8")
    f = tmp / "prix.json"
    if f.exists():
        f.unlink()
    if prix is None:
        return
    if not isinstance(prix, str):
        prix = json.dumps(prix)
    f.write_text(prix, encoding="utf-8")


PRIX_OK = {"date": "d", "maj": "m", "jeux": {
    "persona-5-royal-fr": {"steam": {"prix": "1", "url": STEAM},
                           "xbox": {"prix": "2", "url": XBOX_ID},
                           "switch": {"prix": "3", "url": "https://personalegrimoireducoeur.fr/boutique"},
                           "playstation": {"prix": "4", "url": "http://localhost/ps"}}}}


def avec_module(mod, prix, fn):
    with tempfile.TemporaryDirectory() as t:
        tmp = Path(t)
        fabrique(tmp, prix)
        ancien = (mod.WWW, urllib.request.urlopen, getattr(mod, "urlopen", None))

        def pas_de_reseau(*a, **k):
            raise AssertionError("accès réseau tenté")
        mod.WWW = tmp
        urllib.request.urlopen = pas_de_reseau
        if hasattr(mod, "urlopen"):
            mod.urlopen = pas_de_reseau
        try:
            return fn()
        finally:
            mod.WWW, urllib.request.urlopen = ancien[0], ancien[1]
            if ancien[2] is not None:
                mod.urlopen = ancien[2]


def t_collecteur(mod):
    liens = avec_module(mod, PRIX_OK, mod.extraire)
    exige(XBOX_ID in liens, "URL Xbox de prix.json absente de extraire()")
    egal(liens[XBOX_ID], {"prix.json (persona-5-royal-fr, xbox)"}, "labels de l'URL Xbox")
    egal(liens[STEAM], {"data.js (catalogue)", "prix.json (persona-5-royal-fr, steam)"}, "labels de l'URL partagée")
    exige(LIEN_HTML in liens, "lien du HTML absent")
    exige(not any("personalegrimoireducoeur.fr" in u or "localhost" in u for u in liens),
          "hôte du site ou IGNORES présent")
    exige(not any(("switch" in l) or ("playstation" in l) for ls in liens.values() for l in ls),
          "URLs exclues réapparues avec un label prix.json")


def t_prix_absent(mod):
    liens = avec_module(mod, None, mod.extraire)
    exige(LIEN_HTML in liens, "lien du HTML absent sans prix.json")
    exige(XBOX_ID not in liens, "URL Xbox inattendue sans prix.json")
    egal(avec_module(mod, None, mod.liens_prix), {}, "liens_prix() sans fichier")


def t_prix_invalide(mod):
    for brut in ("{pas du json", json.dumps({"jeux": [1, 2]}), json.dumps([1]), json.dumps({"jeux": {"a": 5}})):
        liens = avec_module(mod, brut, mod.extraire)
        exige(LIEN_HTML in liens, f"lien du HTML absent avec prix.json {brut!r}")
        exige(XBOX_ID not in liens, f"URL Xbox inattendue avec prix.json {brut!r}")
        egal(avec_module(mod, brut, mod.liens_prix), {}, f"liens_prix() avec {brut!r}")


def t_boutiques(mod):
    b = avec_module(mod, PRIX_OK, mod.liens_boutiques)
    exige(STEAM in b and XBOX_ID in b, "URLs de boutiques manquantes")
    exige(MANGA not in b, "mangacollec compté comme boutique")
    b2 = avec_module(mod, None, mod.liens_boutiques)
    exige(STEAM in b2 and MANGA not in b2, "liens_boutiques() sans prix.json : data.js seul attendu")


def t_hors_fiche(mod):
    h = mod.hors_fiche
    egal(h(STEAM, STEAM), False, "même URL Steam")
    egal(h(STEAM, "https://store.steampowered.com/agecheck/app/1687950/"), False, "age check Steam")
    egal(h(STEAM, "https://store.steampowered.com/"), True, "accueil Steam")
    egal(h(XBOX_ID, "https://www.xbox.com/fr-fr/games/store/p/9nzdhxl9sjj8"), False, "ID Xbox en minuscules")
    egal(h(XBOX_ID, "https://www.xbox.com/fr-FR/games/store/p/9NZDHXL9SJJ8/"), False, "barre finale")
    egal(h(XBOX_ID, "https://www.xbox.com/fr-FR/"), True, "accueil Xbox")


def t_connexion(mod):
    ancien = mod.requete
    try:
        for err, attendu in (("Remote end closed connection without response", "manuel"),
                             ("[Errno 104] Connection reset by peer", "manuel"), ("timed out", "manuel"),
                             ("[Errno -2] Name or service not known", "mort")):
            mod.requete = lambda url, methode, err=err: (None, err, None)
            egal(mod.tester(PAGE)[0], attendu, f"erreur {err!r}")
    finally:
        mod.requete = ancien


def t_rapport(mod):
    prix = [STEAM, XBOX_ID]
    texte = mod.rapport(5, [(XBOX_ID, "HTTP 404", {"p"})], [(STEAM, "HTTP 403", {"p"})],
                        [("https://a.test/x", "redirigé vers https://a.test/", {"p"})], prix)
    exige("Boutiques (prix.json) : 2 liens testés, 1 morts, 0 redirigés hors de la fiche, 1 à vérifier à la main."
          in texte.splitlines(), "ligne Boutiques (prix.json) absente ou inexacte")
    exige("## Boutiques : liens redirigés hors de la fiche" in texte.splitlines(), "section des redirigés absente")
    vide = mod.rapport(2, [], [], [], prix)
    exige("Boutiques (prix.json) : 2 liens testés, 0 morts, 0 redirigés hors de la fiche, 0 à vérifier à la main."
          in vide.splitlines(), "ligne Boutiques vide inexacte")


SCENARIOS = [
    ("A  extraire() contient prix.json, labels unis, hôtes exclus", t_collecteur),
    ("B  prix.json absent : pas de plantage, lien HTML conservé", t_prix_absent),
    ("C  prix.json invalide : pas de plantage, lien HTML conservé", t_prix_invalide),
    ("D  liens_boutiques() : boutiques oui, mangacollec non", t_boutiques),
    ("E  hors_fiche() : cas Steam, Xbox, accueils", t_hors_fiche),
    ("F  rapport() : ligne Boutiques (prix.json) et section", t_rapport),
    ("G  connexion coupée ou lente : à vérifier, pas mort", t_connexion),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--module", default=str(RACINE / "tools" / "liens_externes.py"))
    args = ap.parse_args()
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location("liens_externes_sous_test", args.module)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    echecs = 0
    for nom, fn in SCENARIOS:
        try:
            import contextlib
            import io
            with contextlib.redirect_stderr(io.StringIO()):
                fn(mod)
            print(f"OK   {nom}")
        except BaseException as ex:
            if isinstance(ex, KeyboardInterrupt):
                raise
            echecs += 1
            detail = str(ex) if isinstance(ex, AssertionError) else "".join(traceback.format_exception_only(type(ex), ex)).strip()
            print(f"FAIL {nom} : {detail}")
    print("ÉCHEC" if echecs else "Tout est bon.", f"({echecs} échec(s))" if echecs else "")
    sys.exit(1 if echecs else 0)


if __name__ == "__main__":
    main()
