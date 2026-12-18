#!/usr/bin/env python3
"""Tests hors ligne de tools/p1_sortie.py : publication de la sortie du patch Persona 1 sur www/p1/index.html.

Chaque scénario copie la page dans un dossier temporaire (converti en CRLF, comme une page éditée sous Windows),
redirige mod.WWW dessus, remplace urllib.request.urlopen par un faux (JSON fabriqué, ou erreur) puis lance main().
Le vrai www, tools/p1_sortie_blocs.html et tools/sorties.json ne sont jamais modifiés (empreintes comparées).

Usage : python -B tools/tests_p1_sortie/test_p1_sortie.py [--module chemin/vers/p1_sortie.py]
"""
import argparse
import contextlib
import copy
import hashlib
import importlib.util
import io
import json
import re
import sys
import tempfile
import traceback
import urllib.request
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent.parent
REEL_PAGE = RACINE / "www" / "p1" / "index.html"
REEL_BLOCS = RACINE / "tools" / "p1_sortie_blocs.html"
REEL_JSON = RACINE / "tools" / "sorties.json"
FIXTURE = Path(__file__).resolve().parent / "sorties_exemple.json"
URL_XDELTA = "https://github.com/Grimoire-du-Coeur/P1-FR-PSP/releases/download/v1.0/P1_FR_v1.0.xdelta"
DEPOT_DL = "https://github.com/Grimoire-du-Coeur/P1-FR-PSP/releases/download"


def exige(cond, msg):
    if not cond:
        raise AssertionError(msg)


def egal(obtenu, attendu, quoi):
    if obtenu != attendu:
        raise AssertionError(f"{quoi} : obtenu {obtenu!r}, attendu {attendu!r}")


def fixture():
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


def sans_crc(liste):
    liste = copy.deepcopy(liste)
    for v in liste:
        v["body"] = "\n".join(l for l in v["body"].split("\n") if "CRC32" not in l)
    return liste


def release(tag, date, corps="", assets=None, draft=False):
    if assets is None:
        n = f"P1_FR_{tag}.xdelta"
        assets = [{"name": n, "browser_download_url": f"{DEPOT_DL}/{tag}/{n}", "size": 5700000}]
    return {"tag_name": tag, "name": tag, "draft": draft, "prerelease": False, "published_at": date,
            "html_url": f"https://github.com/Grimoire-du-Coeur/P1-FR-PSP/releases/tag/{tag}", "body": corps,
            "assets": assets}


def reponse(donnees):
    return io.BytesIO(json.dumps(donnees).encode("utf-8"))


# ---------- exécution ----------
class Banc:
    """Dossier temporaire avec une copie CRLF de la page ; mod.WWW pointe dessus."""

    def __init__(self, mod, page_lf=None):
        self.mod = mod
        self.t = tempfile.TemporaryDirectory()
        self.tmp = Path(self.t.name)
        self.source = (page_lf if page_lf is not None else REEL_PAGE.read_bytes().decode("utf-8")).replace("\r\n", "\n")
        self.chemin = self.tmp / "www" / "p1" / "index.html"
        self.chemin.parent.mkdir(parents=True)
        self.chemin.write_bytes(self.source.replace("\n", "\r\n").encode("utf-8"))
        self.initial = self.chemin.read_bytes()

    def close(self):
        self.t.cleanup()

    def page(self):
        return self.chemin.read_bytes()

    def texte(self):
        return self.page().decode("utf-8")

    def lancer(self, argv, reseau):
        """reseau : liste JSON à servir, ou exception à lever. Retourne (code, sortie)."""
        mod = self.mod
        ancien = (mod.WWW, urllib.request.urlopen)

        def faux(*a, **k):
            if isinstance(reseau, BaseException):
                raise reseau
            return reponse(reseau)
        mod.WWW = self.tmp / "www"
        urllib.request.urlopen = faux
        tampon = io.StringIO()
        try:
            with contextlib.redirect_stdout(tampon):
                code = mod.main(argv)
        finally:
            mod.WWW, urllib.request.urlopen = ancien
            sys.stdout.flush()
        return code, tampon.getvalue()


def banc(mod, **kw):
    return Banc(mod, **kw)


def publier(mod, liste, page_lf=None, argv=("--publier",)):
    b = banc(mod, page_lf=page_lf)
    code, sortie = b.lancer(list(argv), liste)
    return b, code, sortie


# ---------- lecture de la page ----------
def href_id(s, ident):
    m = re.search(rf'<a\b[^>]*\bid="{ident}"[^>]*>', s)
    h = re.search(r'\bhref="([^"]*)"', m.group(0)) if m else None
    return h.group(1) if h else None


def champ(s, nom):
    m = re.search(rf'data-p1-sortie="{nom}"[^>]*>(.*?)</span>', s, re.S)
    return re.sub(r"<[^>]+>", "", m.group(1)).strip() if m else None


def section(s, debut, fin="</section>"):
    i = s.index(debut)
    return s[i:s.index(fin, i) + len(fin)]


def verifie_valeurs_v1(s):
    egal(href_id(s, "f-patch"), URL_XDELTA, "href a#f-patch")
    egal(champ(s, "version"), "v1.0", "data-p1-sortie version")
    egal(champ(s, "date"), "15 janvier 2027", "data-p1-sortie date")
    egal(champ(s, "taille"), "5,4 Mo", "data-p1-sortie taille")
    exige("pas encore sorti" not in s, "« pas encore sorti » encore dans la page")
    for i in ("installer", "telecharger", "avancement", "captures", "equipe", "f-patch", "f-patcher", "f-ppsspp", "f-hd"):
        egal(len(re.findall(rf'\bid="{i}"', s)), 1, f'nombre de id="{i}"')
    exige("{{" not in s, "{{ restant")
    exige("data-release=" not in s, "data-release= présent")
    hrefs = re.findall(r'<a\b[^>]*class="btn btn-heart"[^>]*>', s)
    egal(len(hrefs), 2, 'nombre de class="btn btn-heart"')
    for h in hrefs:
        m = re.search(r'\bhref="([^"]*)"', h)
        exige(m and m.group(1) in (URL_XDELTA, "#telecharger"), f"href btn-heart inattendu : {h}")
    exige(not re.search(r'href="[^"]*\.(iso|cso)"', s, re.I), "lien .iso/.cso")


def verifie_hors_zones(src, neuf):
    """Tout ce qui n'est pas remplacé reste identique à la source (textes en LF)."""
    # en-tête : seules 6 lignes (title, og/twitter title, 3 descriptions) peuvent changer
    fin = "</head>"
    tete_s, tete_n = src[:src.index(fin)].split("\n"), neuf[:neuf.index(fin)].split("\n")
    egal(len(tete_n), len(tete_s), "nombre de lignes de <head>")
    diff = [(a, b) for a, b in zip(tete_s, tete_n) if a != b]
    egal(len(diff), 6, "lignes de <head> modifiées")
    motif = re.compile(r'^\s*(<title>|<meta (name|property)="(og:title|twitter:title|description|og:description|twitter:description)")')
    for a, b in diff:
        exige(motif.match(a), f"ligne de <head> modifiée hors repères : {a[:80]!r}")
    # de </head> au héros (en-tête de page)
    egal(neuf[neuf.index(fin):neuf.index('<p class="lead">')],
         src[src.index(fin):src.index('<p class="lead">')], "en-tête de page jusqu'au héros")
    # après le héros jusqu'au kit
    def apres_hero(t):
        i = t.index('<section class="page-hero"')
        j = t.index("</section>", i)
        return t[j:t.index('<section class="kit" id="installer">')]
    egal(apres_hero(neuf), apres_hero(src), "entre le héros et le kit")
    # entre kit et avancement, puis après avancement
    def entre(t):
        i = t.index("</section>", t.index('<section class="kit" id="installer">')) + len("</section>")
        return t[i:t.index('<section class="band" id="avancement">')]
    egal(entre(neuf), entre(src), "entre le kit et l'avancement")
    def apres_av(t):
        i = t.index("</section>", t.index('<section class="band" id="avancement">'))
        return t[i:]
    egal(apres_av(neuf), apres_av(src), "après l'avancement (autre section, captures, équipe, pied de page)")
    egal(section(neuf, '<section class="band" id="captures">'), section(src, '<section class="band" id="captures">'), "section captures")
    egal(section(neuf, '<section class="band" id="equipe">'), section(src, '<section class="band" id="equipe">'), "section equipe")
    egal(neuf[neuf.index("<footer"):], src[src.index("<footer"):], "pied de page")


def verifie_crlf(brut):
    exige(b"\r\n" in brut, "page sans CRLF")
    exige(not re.search(rb"(?<!\r)\n", brut), "\\n nu dans une page CRLF")


def lecture_publication(mod, liste, page_lf=None):
    b, code, sortie = publier(mod, liste, page_lf)
    try:
        egal(code, 0, f"code de sortie (sortie : {sortie.strip()[:200]})")
        return b.texte(), b.page(), b.source
    finally:
        b.close()


# ---------- scénarios ----------
def sc1(mod):
    base = fixture()
    cas = [[], [v for v in base if v.get("draft")], [v for v in base if not any(a["name"].endswith(".xdelta") for a in v["assets"])]]
    for i, liste in enumerate(cas):
        for argv, attendu in (([], 0), (["--publier"], 1)):
            b = banc(mod)
            try:
                code, sortie = b.lancer(argv, liste)
                egal(code, attendu, f"cas {i + 1} {argv} code")
                exige("Aucune sortie" in sortie, f"cas {i + 1} {argv} : message sans « Aucune sortie » : {sortie!r}")
                egal(b.page(), b.initial, f"cas {i + 1} {argv} page")
            finally:
                b.close()


def sc2(mod):
    for argv in ([], ["--publier"]):
        b = banc(mod)
        try:
            code, sortie = b.lancer(argv, OSError("pas de réseau"))
            egal(code, 1, f"{argv} code")
            exige("injoignable" in sortie, f"{argv} : « injoignable » absent : {sortie!r}")
            egal(b.page(), b.initial, f"{argv} page")
        finally:
            b.close()


def sc3(mod):
    b = banc(mod)
    try:
        code, sortie = b.lancer([], fixture())
        egal(code, 0, f"code (sortie : {sortie!r})")
        egal(b.page(), b.initial, "page")
    finally:
        b.close()


def sc4(mod):
    s, brut, src = lecture_publication(mod, fixture())
    neuf = s.replace("\r\n", "\n")
    verifie_valeurs_v1(s)
    verifie_crlf(brut)
    exige(neuf != src, "page inchangée")
    for nom, motif in (("title", r"<title>(.*?)</title>"), ("description", r'<meta name="description" content="([^"]*)"'),
                       ("og:description", r'<meta property="og:description" content="([^"]*)"'),
                       ("twitter:description", r'<meta name="twitter:description" content="([^"]*)"')):
        exige(re.search(motif, neuf).group(1) != re.search(motif, src).group(1), f"{nom} inchangé")
    # CRC : AAAAAAAA à l'étape 1 (avant le patcher), BBBBBBBB à l'étape 2
    kit = section(neuf, '<section class="kit" id="installer">')
    etapes = re.findall(r"<li>.*?</li>", kit, re.S)
    exige(len(etapes) >= 2, "moins de deux étapes dans le kit")
    exige(re.search(r"<p>[^<]*CRC32[^<]*<code>AAAAAAAA</code>[^<]*</p>", etapes[0]), "CRC source absent de l'étape 1")
    exige("BBBBBBBB" not in etapes[0], "BBBBBBBB dans l'étape 1")
    exige(re.search(r"<p>[^<]*CRC32[^<]*<code>BBBBBBBB</code>[^<]*</p>", etapes[1]), "CRC patché absent de l'étape 2")
    exige("AAAAAAAA" not in etapes[1], "AAAAAAAA dans l'étape 2")
    exige(neuf.index("AAAAAAAA") < neuf.index('id="f-patcher"') or neuf.index("AAAAAAAA") < neuf.index("le patcher</a>"),
          "CRC source pas avant le patcher")
    egal(len(re.findall("CRC32", neuf)), 2, "occurrences de CRC32")
    verifie_hors_zones(src, neuf)


def sc5(mod):
    s, brut, src = lecture_publication(mod, sans_crc(fixture()))
    neuf = s.replace("\r\n", "\n")
    verifie_valeurs_v1(s)
    verifie_crlf(brut)
    exige("CRC32" not in neuf, "CRC32 dans la page sans CRC")
    exige(not re.search(r"<p>\s*</p>", neuf), "<p></p> vide")
    verifie_hors_zones(src, neuf)


def sc6(mod):
    def avec(corps):
        v = release("v1.0", "2027-01-15T10:00:00Z", corps)
        return [v]
    # deux valeurs source différentes : paragraphe source omis, résultat gardé
    corps = ("* ISO d'origine, CRC32 `AAAAAAAA`.\n* ISO d'origine, CRC32 `CCCCCCCC`.\n* Fichier patché, CRC32 `BBBBBBBB`.")
    s, _, _ = lecture_publication(mod, avec(corps))
    exige("AAAAAAAA" not in s and "CCCCCCCC" not in s, "CRC source ambigu publié")
    exige("<code>BBBBBBBB</code>" in s, "CRC patché non ambigu absent")
    # ligne sans « d'origine » ni « patché » : omise
    corps = "* Fichier quelconque, CRC32 `AAAAAAAA`.\n* Fichier patché, CRC32 `BBBBBBBB`."
    s, _, _ = lecture_publication(mod, avec(corps))
    exige("AAAAAAAA" not in s, "CRC de ligne non classée publié")
    exige("<code>BBBBBBBB</code>" in s, "CRC patché absent")
    # deux valeurs patchées différentes
    corps = "* ISO d'origine, CRC32 `AAAAAAAA`.\n* patché, CRC32 `BBBBBBBB`.\n* patché, CRC32 `DDDDDDDD`."
    s, _, _ = lecture_publication(mod, avec(corps))
    exige("BBBBBBBB" not in s and "DDDDDDDD" not in s, "CRC patché ambigu publié")
    exige("<code>AAAAAAAA</code>" in s, "CRC source absent")
    exige(not re.search(r"<p>\s*</p>", s), "<p></p> vide")


def sc7(mod):
    b, code, _ = publier(mod, fixture())
    try:
        egal(code, 0, "premier passage")
        un = b.page()
        code, sortie = b.lancer(["--publier"], fixture())
        egal(code, 0, "second passage")
        egal(b.page(), un, "second passage : octets")
        exige("à jour" in sortie, f"message « déjà à jour » absent : {sortie!r}")
        v11 = fixture() + [release("v1.1", "2027-04-02T10:00:00Z", "* ISO d'origine, CRC32 `11111111`.\n* patché, CRC32 `22222222`.")]
        code, _ = b.lancer(["--publier"], v11)
        egal(code, 0, "passage v1.1")
        s = b.texte()
        egal(champ(s, "version"), "v1.1", "version rafraîchie")
        egal(champ(s, "date"), "2 avril 2027", "date rafraîchie")
        egal(href_id(s, "f-patch"), f"{DEPOT_DL}/v1.1/P1_FR_v1.1.xdelta", "lien rafraîchi")
        exige("<code>11111111</code>" in s and "<code>22222222</code>" in s, "CRC v1.1 absents")
        exige("AAAAAAAA" not in s, "CRC v1.0 resté")
        egal(len(re.findall(r'id="installer"', s)), 1, 'nombre de id="installer"')
        verifie_crlf(b.page())
    finally:
        b.close()


def sc8(mod):
    base = fixture()
    # brouillon plus récent et version sans .xdelta plus récente : ignorés (la v1.0 est choisie)
    b, code, _ = publier(mod, base)
    try:
        egal(code, 0, "code")
        verifie_valeurs_v1(b.texte())
    finally:
        b.close()
    # deux .xdelta dans la version retenue
    deux = copy.deepcopy(base)
    v10 = [v for v in deux if v["tag_name"] == "v1.0"][0]
    v10["assets"].append({"name": "P1_FR_v1.0_bis.xdelta",
                          "browser_download_url": f"{DEPOT_DL}/v1.0/P1_FR_v1.0_bis.xdelta", "size": 100})
    b, code, sortie = publier(mod, deux)
    try:
        egal(code, 2, f"deux .xdelta : code (sortie {sortie!r})")
        egal(b.page(), b.initial, "deux .xdelta : page")
    finally:
        b.close()
    # .xdelta hors du dépôt P1
    dehors = copy.deepcopy(base)
    for v in dehors:
        if v["tag_name"] == "v1.0":
            v["assets"][0]["browser_download_url"] = "https://github.com/autre/depot/releases/download/v1.0/P1_FR_v1.0.xdelta"
    b, code, sortie = publier(mod, dehors)
    try:
        egal(code, 2, f"lien hors dépôt : code (sortie {sortie!r})")
        egal(b.page(), b.initial, "lien hors dépôt : page")
    finally:
        b.close()


def sc9(mod):
    src = REEL_PAGE.read_bytes().decode("utf-8").replace("\r\n", "\n")
    sans = src.replace('id="avancement"', 'id="avancement-x"')
    exige(sans != src, "préparation : id=\"avancement\" introuvable dans la page réelle")
    kit = section(src, '<section class="kit" id="installer">')
    doublon = src.replace(kit, kit + "\n" + kit)
    for nom, page in (("id=avancement retiré", sans), ("kit dupliqué", doublon)):
        b, code, sortie = publier(mod, fixture(), page_lf=page)
        try:
            egal(code, 2, f"{nom} : code (sortie {sortie!r})")
            egal(b.page(), b.initial, f"{nom} : page")
        finally:
            b.close()


def sc10(mod):
    egal(mod.taille_fr(33855635), "32 Mo", "33855635")
    egal(mod.taille_fr(2702649), "2,6 Mo", "2702649")
    egal(mod.taille_fr(400000), "391 Ko", "400000")


def sc11(mod):
    b = banc(mod)
    try:
        with tempfile.TemporaryDirectory() as t:
            sortie_dir = Path(t) / "out"
            code, sortie = b.lancer(["--apercu", str(sortie_dir)], OSError("réseau interdit pour l'aperçu"))
            egal(code, 0, f"aperçu : code (sortie {sortie!r})")
            p = sortie_dir / "p1" / "index.html"
            exige(p.is_file(), "out/p1/index.html absent")
            verifie_valeurs_v1(p.read_bytes().decode("utf-8"))
            egal(b.page(), b.initial, "page temporaire après aperçu")
        dedans = mod.RACINE / "tools" / "_apercu_test_ne_pas_creer"
        exige(not dedans.exists(), "préparation : le dossier de test existe déjà")
        try:
            code, sortie = b.lancer(["--apercu", str(dedans)], OSError("réseau interdit"))
            egal(code, 2, f"aperçu dans le dépôt : code (sortie {sortie!r})")
            exige(not dedans.exists(), "le dossier d'aperçu dans le dépôt a été créé")
        finally:
            if dedans.exists():
                import shutil
                shutil.rmtree(dedans, ignore_errors=True)
        egal(b.page(), b.initial, "page temporaire après aperçu refusé")
    finally:
        b.close()


def sc12(mod):
    texte = Path(mod.BLOCS).read_bytes().decode("utf-8")
    nu = re.sub(r"\{\{[^}]*\}\}", "", texte)
    interdits = [
        ("numéro de version", r"v\d+(\.\d+)+"),
        ("date", r"\b\d{1,2}(er)? (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\b"),
        ("année", r"20\d\d"),
        ("CRC (8 hexa)", r"\b[0-9A-Fa-f]{8}\b"),
        ("CRC32", r"CRC32"),
        ("data-release", r"data-release"),
        ("?v=", r"\?v="),
        ("releases/download/", r"releases/download/"),
    ]
    for nom, motif in interdits:
        m = re.search(motif, nu)
        exige(not m, f"{nom} en dur dans les blocs : {m.group(0)!r}" if m else "")
    tailles = [m.group(0) for m in re.finditer(r"\b\d+([,.]\d+)?\s*(Mo|Ko|octets)\b", nu)]
    egal(tailles, ["207 Mo"], "tailles en dur (seule « 207 Mo » du pack HD est permise)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--module", default=str(RACINE / "tools" / "p1_sortie.py"))
    args = ap.parse_args()
    sys.dont_write_bytecode = True
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    spec = importlib.util.spec_from_file_location("p1_sortie_sous_test", args.module)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    suivis = [REEL_PAGE, REEL_BLOCS, REEL_JSON]
    avant = {p: hashlib.sha256(p.read_bytes()).hexdigest() for p in suivis}
    scenarios = [
        ("1  aucune sortie (liste vide, brouillons, sans .xdelta) : rien n'est changé", sc1),
        ("2  GitHub injoignable : code 1, rien n'est changé", sc2),
        ("3  version trouvée sans --publier : rien n'est changé", sc3),
        ("4  publication avec CRC : valeurs, CRC, ancres, CRLF, hors zones identiques", sc4),
        ("5  publication sans CRC : aucun CRC32, aucun <p> vide", sc5),
        ("6  CRC ambigu ou non classé : paragraphe omis", sc6),
        ("7  idempotence et mise à jour v1.1", sc7),
        ("8  sélection : brouillon, sans .xdelta, deux .xdelta, lien hors dépôt", sc8),
        ("9  repères cassés : code 2, rien n'est changé", sc9),
        ("10 taille_fr", sc10),
        ("11 aperçu hors ligne et hors du dépôt", sc11),
        ("12 falsificateur : aucune valeur de version en dur dans les blocs", sc12),
    ]
    echecs = 0
    for nom, fn in scenarios:
        try:
            fn(mod)
            print(f"OK   {nom}")
        except BaseException as ex:
            if isinstance(ex, KeyboardInterrupt):
                raise
            echecs += 1
            detail = str(ex) if isinstance(ex, AssertionError) else "".join(traceback.format_exception(type(ex), ex, ex.__traceback__)[-3:]).strip()
            print(f"FAIL {nom} : {detail}")
    for p in suivis:
        if hashlib.sha256(p.read_bytes()).hexdigest() != avant[p]:
            echecs += 1
            print(f"FAIL {p.relative_to(RACINE)} a changé pendant les tests")
        else:
            print(f"OK   {p.relative_to(RACINE)} intact")
    print("ÉCHEC" if echecs else "Tout est bon.", f"({echecs} échec(s))" if echecs else "")
    sys.exit(1 if echecs else 0)


if __name__ == "__main__":
    main()
