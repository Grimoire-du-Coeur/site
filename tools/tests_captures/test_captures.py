#!/usr/bin/env python3
"""Tests hors ligne du bloc « En images » (<!-- captures -->) généré par tools/fiches.py.

Chaque scénario travaille sur une copie temporaire : les vraies fiches de Persona 4 Golden, de Metaphor: ReFantazio
et de Jack Bros.
sont copiées dans <tmp>/www/jeux/<slug>/index.html, les images sont de petits fichiers écrits à l'exécution
dans <tmp>/www/images/captures/ et m/, puis mod.WWW et mod.RACINE sont redirigés sur <tmp>.
Le vrai dépôt n'est jamais modifié (empreintes de data.js, des deux fiches et du dossier images/captures
comparées avant et après). Aucune image n'est ajoutée au dépôt. Ni ffmpeg ni Pillow.

Usage : python -B tools/tests_captures/test_captures.py [--module chemin/vers/fiches.py]
"""
import argparse
import contextlib
import copy
import hashlib
import html
import importlib.util
import io
import json
import re
import sys
import tempfile
import traceback
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent.parent
P4G = "persona-4-golden-fr"
JACK = "jack-bros-virtual-boy-fr"
METAPHOR = "metaphor-refantazio-fr"
SLUGS = (P4G, JACK, METAPHOR)
FICHES_REELLES = {s: REPO / "www" / "jeux" / s / "index.html" for s in SLUGS}
DATA_REEL = REPO / "www" / "data.js"
CAPTURES_REEL = REPO / "www" / "images" / "captures"
COMPARATIFS_REEL = REPO / "tools" / "comparatifs.json"

LEGENDE_SPECIALE = "L'été d'Inaba, Tom & Jerry « oui » \"vraiment\" <b>"
RE_LIEN = re.compile(r'<a href="\.\./\.\./images/captures/([a-z0-9-]+\.webp)(?:\?v=[0-9a-f]+)?">')
RE_IMG = re.compile(r'<img src="\.\./\.\./images/captures/m/([a-z0-9-]+\.webp)(?:\?v=[0-9a-f]+)?" alt="([^"]*)" '
                    r'loading="lazy" width="640" height="360">')


def exige(cond, msg):
    if not cond:
        raise AssertionError(msg)


def egal(obtenu, attendu, quoi):
    if obtenu != attendu:
        raise AssertionError(f"{quoi} : obtenu {obtenu!r}, attendu {attendu!r}")


# ---------- données réelles (lues avant toute redirection) ----------
class Reel:
    pass


def lire_reel(mod):
    r = Reel()
    mod.WWW, mod.RACINE = REPO / "www", REPO
    r.entrees = {e["folder_name"]: copy.deepcopy(e) for e in mod.charger() if e["folder_name"] in SLUGS}
    r.comparatifs = copy.deepcopy(mod.charger_comparatifs())
    r.groupes = json.loads(COMPARATIFS_REEL.read_text(encoding="utf-8")) if COMPARATIFS_REEL.exists() else {}
    # Les scénarios partent de fiches sans captures : le bloc réel, s'il existe, est ôté de la copie en mémoire.
    r.fiches = {s: re.sub(rb"[ \t]*<!-- captures -->.*?<!-- /captures -->\r?\n?", b"", p.read_bytes(), flags=re.S)
                for s, p in FICHES_REELLES.items()}
    for s in SLUGS:
        exige(s in r.entrees, f"{s} absent de data.js")
    exige(P4G in r.comparatifs, "préparation : pas de comparatif pour persona-4-golden-fr")
    return r


def empreintes():
    h = {"data.js": hashlib.sha1(DATA_REEL.read_bytes()).hexdigest()}
    for s, p in FICHES_REELLES.items():
        h[s] = hashlib.sha1(p.read_bytes()).hexdigest()
    h["captures"] = sorted(str(p.relative_to(CAPTURES_REEL)).replace("\\", "/") for p in CAPTURES_REEL.rglob("*"))
    return h


# ---------- banc ----------
class Banc:
    def __init__(self, mod, reel, crlf=False):
        self.mod, self.reel = mod, reel
        self.t = tempfile.TemporaryDirectory()
        self.tmp = Path(self.t.name)
        self.ancien = (mod.WWW, mod.RACINE)
        for s in SLUGS:
            octets = reel.fiches[s]
            if crlf:
                octets = octets.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
            p = self.fiche(s)
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(octets)
        self.initial = {s: self.fiche(s).read_bytes() for s in SLUGS}
        (self.tmp / "www" / "images" / "captures" / "m").mkdir(parents=True)
        (self.tmp / "www" / "images" / "videos").mkdir(parents=True)
        for e in reel.entrees.values():  # vignettes de vidéos factices (le contrôle des vidéos n'est pas l'objet du test)
            for v in e.get("videos") or []:
                (self.tmp / "www" / "images" / "videos" / f'{v["id"]}.webp').write_bytes(b"RIFF-test-video")
        mod.WWW, mod.RACINE = self.tmp / "www", self.tmp

    def close(self):
        self.mod.WWW, self.mod.RACINE = self.ancien
        self.t.cleanup()

    def fiche(self, slug):
        return self.tmp / "www" / "jeux" / slug / "index.html"

    def octets(self, slug):
        return self.fiche(slug).read_bytes()

    def texte(self, slug):
        return self.octets(slug).decode("utf-8")

    def images(self, *noms, complet=True, mini=True):
        for n in noms:
            if complet:
                (self.tmp / "www" / "images" / "captures" / n).write_bytes(b"RIFF-test-complet-" + n.encode())
            if mini:
                (self.tmp / "www" / "images" / "captures" / "m" / n).write_bytes(b"RIFF-test-mini-" + n.encode())

    def entree(self, slug, captures="absent"):
        e = copy.deepcopy(self.reel.entrees[slug])
        e.pop("captures", None)
        if captures != "absent":
            e["captures"] = captures
        return e

    def lancer(self, slug, captures="absent", ecrire=True, entree=None):
        e = entree if entree is not None else self.entree(slug, captures)
        problemes = []
        change = self.mod.traiter(e, copy.deepcopy(self.reel.comparatifs), ecrire, problemes)
        return change, problemes


def cap(slug, n, legende):
    return {"fichier": f"{slug}-{n:02d}.webp", "legende": legende}


def deux_captures(slug):
    return [cap(slug, 1, LEGENDE_SPECIALE), cap(slug, 2, "Écran titre")]


def nb(s, motif):
    return len(re.findall(re.escape(motif), s))


# ---------- scénarios ----------
def sc1(mod, reel):
    for slug in SLUGS:
        for captures in ("absent", []):
            b = Banc(mod, reel)
            try:
                change, pb = b.lancer(slug, captures)
                egal(change, False, f"{slug} {captures!r} : change")
                egal(pb, [], f"{slug} {captures!r} : problèmes")
                egal(b.octets(slug), b.initial[slug], f"{slug} {captures!r} : octets")
                s = b.texte(slug)
                exige("<!-- captures -->" not in s, "<!-- captures --> présent")
                exige("En images" not in s, "« En images » présent")
                change, pb = b.lancer(slug, captures, ecrire=False)
                egal((change, pb), (False, []), f"{slug} {captures!r} : check")
            finally:
                b.close()


def verifie_bloc(s, slug, captures):
    egal(nb(s, "<!-- captures -->"), 1, "nombre de <!-- captures -->")
    egal(nb(s, "<!-- /captures -->"), 1, "nombre de <!-- /captures -->")
    egal(nb(s, "<h2>En images</h2>"), 1, "nombre de <h2>En images</h2>")
    liens = RE_LIEN.findall(s)
    egal(liens, [c["fichier"] for c in captures], "liens <a href=…captures/…webp>")
    imgs = RE_IMG.findall(s)
    egal([f for f, _ in imgs], [c["fichier"] for c in captures], "<img> sous captures/m/")
    bloc = s[s.index("<!-- captures -->"):s.index("<!-- /captures -->")]
    egal(len(re.findall(r"<img ", bloc)), len(captures), "nombre de <img> dans le bloc")
    for (f, alt), c in zip(imgs, captures):
        egal(alt, html.escape(c["legende"], quote=True), f"alt de {f}")
        exige(f'<span>{html.escape(c["legende"], quote=True)}</span>' in bloc, f"légende de {f} absente du <span>")


def sc2(mod, reel):
    for slug in SLUGS:
        b = Banc(mod, reel)
        try:
            captures = deux_captures(slug)
            b.images(*[c["fichier"] for c in captures])
            change, pb = b.lancer(slug, captures)
            egal(pb, [], f"{slug} problèmes")
            egal(change, True, f"{slug} change")
            s = b.texte(slug)
            verifie_bloc(s, slug, captures)
            exige("&amp;" in s and "&#x27;" in s and "&quot;" in s and "&lt;b&gt;" in s, "échappement HTML absent")
            exige("« oui »" in s, "guillemets français altérés")
            un = b.octets(slug)
            change, pb = b.lancer(slug, captures)
            egal((change, pb), (False, []), f"{slug} second passage")
            egal(b.octets(slug), un, f"{slug} second passage : octets")
            change, pb = b.lancer(slug, captures, ecrire=False)
            egal((change, pb), (False, []), f"{slug} check")
        finally:
            b.close()


def sc3(mod, reel):
    # Jack Bros : captures avant les vidéos
    b = Banc(mod, reel)
    try:
        captures = deux_captures(JACK)
        b.images(*[c["fichier"] for c in captures])
        exige("<!-- videos -->" in b.texte(JACK), "préparation : la fiche Jack Bros n'a pas de bloc vidéos")
        _, pb = b.lancer(JACK, captures)
        egal(pb, [], "problèmes")
        s = b.texte(JACK)
        exige(s.index("<!-- /captures -->") < s.index("<!-- videos -->"), "captures pas avant <!-- videos -->")
        exige(s.index('<div class="work-text">') < s.index("<!-- captures -->"), "captures hors de .work-text")
    finally:
        b.close()
    # Persona 4 Golden : comparatif puis captures, dans .work-text avant l'encadré
    b = Banc(mod, reel)
    try:
        captures = deux_captures(P4G)
        b.images(*[c["fichier"] for c in captures])
        _, pb = b.lancer(P4G, captures)
        egal(pb, [], "problèmes P4G")
        s = b.texte(P4G)
        exige(s.index("<!-- /captures -->") < s.index("<!-- comparatif -->"), "captures pas avant comparatif")
        exige(s.index('<div class="work-text">') < s.index("<!-- captures -->"), "captures hors de .work-text")
        exige(len(re.findall(r"<h2>", s[s.index('<div class="work-text">'):s.index("<!-- captures -->")])) == 1,
              "captures pas juste après la première section")
        # fiche sans son bloc comparatif : il revient avant les captures
        sans = re.sub(r"[ \t]*<!-- comparatif -->.*?<!-- /comparatif -->\r?\n", "", b.initial[P4G].decode("utf-8"), flags=re.S)
        exige("<!-- comparatif -->" not in sans and sans != b.initial[P4G].decode("utf-8"), "préparation : comparatif non retiré")
        b.fiche(P4G).write_bytes(sans.encode("utf-8"))
        _, pb = b.lancer(P4G, captures)
        egal(pb, [], "problèmes (comparatif retiré)")
        s = b.texte(P4G)
        egal(nb(s, "<!-- comparatif -->"), 1, "comparatif revenu une fois")
        egal(nb(s, "<!-- captures -->"), 1, "captures une fois")
        exige(s.index("<!-- /captures -->") < s.index("<!-- comparatif -->") < s.index("<h2>Jouer en français"), "comparatif pas rétabli à sa place")
    finally:
        b.close()


def sc4(mod, reel):
    slug = P4G
    c = [cap(slug, 1, "Une capture")]
    f = c[0]["fichier"]
    b = Banc(mod, reel)
    try:
        b.images(f, complet=False)  # seule la miniature existe
        for ecrire in (False, True):
            _, pb = b.lancer(slug, c, ecrire=ecrire)
            exige(f"{slug} : image manquante images/captures/{f}" in pb, f"image pleine manquante non signalée : {pb}")
            exige(not any(f"images/captures/m/{f}" in p for p in pb), f"miniature signalée à tort : {pb}")
    finally:
        b.close()
    b = Banc(mod, reel)
    try:
        b.images(f, mini=False)  # seule l'image pleine existe
        for ecrire in (False, True):
            _, pb = b.lancer(slug, c, ecrire=ecrire)
            exige(f"{slug} : image manquante images/captures/m/{f}" in pb, f"miniature manquante non signalée : {pb}")
            exige(f"{slug} : image manquante images/captures/{f}" not in pb, f"image pleine signalée à tort : {pb}")
        b.images(f)  # tout est présent : plus de problème
        _, pb = b.lancer(slug, c, ecrire=True)
        egal(pb, [], "problèmes une fois les deux images présentes")
    finally:
        b.close()


def sc5(mod, reel):
    slug = P4G
    invalides = [
        {"fichier": f"{slug}-a.webp"},
        {"fichier": f"{slug}-b.webp", "legende": "   "},
        {"fichier": f"{slug}-c.webp", "legende": ""},
        {"fichier": "../x.webp", "legende": "Évasion"},
        {"fichier": "x.png", "legende": "Mauvais format"},
    ]
    b = Banc(mod, reel)
    try:
        b.images(f"{slug}-a.webp", f"{slug}-b.webp", f"{slug}-c.webp", "x.png")
        for ecrire in (False, True):
            change, pb = b.lancer(slug, invalides, ecrire=ecrire)
            egal(change, False, f"tout invalide ecrire={ecrire} : change")
            egal(len(pb), len(invalides), f"tout invalide ecrire={ecrire} : nombre de problèmes ({pb})")
            exige(any("sans légende" in p and f"{slug}-a.webp" in p for p in pb), "légende absente non signalée")
            exige(sum("sans légende" in p for p in pb) == 3, "légendes vides non signalées")
            exige(any("nom de fichier invalide" in p and "../x.webp" in p for p in pb), "../x.webp non signalé")
            exige(any("nom de fichier invalide" in p and "x.png" in p for p in pb), "x.png non signalé")
            s = b.texte(slug)
            exige("<!-- captures -->" not in s and "En images" not in s, "bloc ou titre alors que tout est invalide")
            egal(b.octets(slug), b.initial[slug], "fiche modifiée")
        # un mélange : seule la valable donne une carte, aucun alt vide
        b.images(f"{slug}-ok.webp")
        change, pb = b.lancer(slug, invalides + [{"fichier": f"{slug}-ok.webp", "legende": "Valable"}])
        egal(len(pb), len(invalides), f"mélange : problèmes ({pb})")
        s = b.texte(slug)
        verifie_bloc(s, slug, [{"fichier": f"{slug}-ok.webp", "legende": "Valable"}])
        exige('alt=""' not in s[s.index("<!-- captures -->"):s.index("<!-- /captures -->")], 'alt="" dans le bloc')
    finally:
        b.close()


def sc6(mod, reel):
    for slug in SLUGS:
        b = Banc(mod, reel)
        try:
            captures = deux_captures(slug)
            b.images(*[c["fichier"] for c in captures])
            b.lancer(slug, captures)
            exige(b.octets(slug) != b.initial[slug], "préparation : le bloc n'a pas été ajouté")
            for retrait in ("absent", []):
                b.fiche(slug).write_bytes(b.octets(slug))
                change, pb = b.lancer(slug, retrait)
                egal(pb, [], f"{slug} retrait {retrait!r} : problèmes")
                egal(b.octets(slug), b.initial[slug], f"{slug} retrait {retrait!r} : fiche différente de l'original")
                b.lancer(slug, captures)  # remet le bloc pour le tour suivant
        finally:
            b.close()


def sc7(mod, reel):
    slug = JACK
    b = Banc(mod, reel)
    try:
        captures = deux_captures(slug)
        b.images(*[c["fichier"] for c in captures])
        b.lancer(slug, captures)
        s = b.texte(slug)
        a, z = s.index("<!-- captures -->"), s.index("<!-- /captures -->")
        bloc = s[a:z]
        vers = re.sub(r'(captures/(?:m/)?[a-z0-9-]+\.webp)"', r'\1?v=abc12345"', bloc)
        egal(nb(vers, "?v=abc12345"), 4, "URL versionnées")
        b.fiche(slug).write_bytes((s[:a] + vers + s[z:]).encode("utf-8"))
        versionne = b.octets(slug)
        for ecrire in (False, True):
            change, pb = b.lancer(slug, captures, ecrire=ecrire)
            egal((change, pb), (False, []), f"?v= ecrire={ecrire}")
            egal(b.octets(slug), versionne, f"?v= ecrire={ecrire} : octets")
    finally:
        b.close()


def sc8(mod, reel):
    for slug in SLUGS:
        b = Banc(mod, reel, crlf=True)
        try:
            exige(b"\r\n" in b.initial[slug] and not re.search(rb"(?<!\r)\n", b.initial[slug]), "préparation : copie non CRLF")
            captures = deux_captures(slug)
            b.images(*[c["fichier"] for c in captures])
            egal(b.lancer(slug, [])[0], False, "copie CRLF sans captures : change")
            _, pb = b.lancer(slug, captures)
            egal(pb, [], "problèmes")
            brut = b.octets(slug)
            exige(not re.search(rb"(?<!\r)\n", brut), f"{slug} : \\n nu dans la copie CRLF")
            bloc = brut[brut.index(b"<!-- captures -->"):brut.index(b"<!-- /captures -->")]
            exige(b"\r\n" in bloc, "bloc sans CRLF")
            verifie_bloc(brut.decode("utf-8").replace("\r\n", "\n"), slug, captures)
            egal(b.lancer(slug, captures, ecrire=False), (False, []), "check CRLF")
        finally:
            b.close()


def sc9(mod, reel):
    slug = P4G
    b = Banc(mod, reel)
    ancien_argv = sys.argv
    try:
        captures = deux_captures(slug)
        entree = b.entree(slug, captures)
        (b.tmp / "www" / "data.js").write_text("const GAMES = " + json.dumps([entree], ensure_ascii=False) + ";\n", encoding="utf-8")
        (b.tmp / "tools").mkdir()
        groupes = {}
        for cle, g in reel.groupes.items():
            if cle.startswith("_") or slug not in g.get("fiches", []):
                continue
            g = copy.deepcopy(g)
            g["fiches"] = [slug]
            groupes[cle] = g
        (b.tmp / "tools" / "comparatifs.json").write_text(json.dumps(groupes, ensure_ascii=False), encoding="utf-8")
        exige(groupes, "préparation : aucun groupe de comparatif pour la fiche")

        def main_check():
            sys.argv = ["fiches.py", "--check"]
            tampon = io.StringIO()
            try:
                with contextlib.redirect_stdout(tampon):
                    mod.main()
            except SystemExit as ex:
                return ex.code, tampon.getvalue()
            return None, tampon.getvalue()

        code, sortie = main_check()
        egal(code, 1, f"main --check avec image manquante (sortie {sortie!r})")
        exige(f"images/captures/{captures[0]['fichier']}" in sortie, f"chemin manquant absent de la sortie : {sortie!r}")
        # une fois les images posées et la fiche générée, le contrôle passe
        b.images(*[c["fichier"] for c in captures])
        _, pb = b.lancer(slug, entree=entree)
        egal(pb, [], "génération")
        code, sortie = main_check()
        egal(code, None, f"main --check à jour (sortie {sortie!r})")
        exige("à jour" in sortie, f"« à jour » absent : {sortie!r}")
    finally:
        sys.argv = ancien_argv
        b.close()


def sc11(mod, reel):
    video = {"id": "testvideo01", "titre": "Bande-annonce de test"}
    for slug in (P4G, METAPHOR):
        captures = deux_captures(slug)
        noms = [c["fichier"] for c in captures]

        def banc():
            b = Banc(mod, reel)
            b.images(*noms)
            (b.tmp / "www" / "images" / "videos" / f'{video["id"]}.webp').write_bytes(b"RIFF-test-video")
            return b

        def entree(b, captures_=None, videos=None):
            e = b.entree(slug, "absent" if captures_ is None else captures_)
            e.pop("videos", None)
            if videos is not None:
                e["videos"] = copy.deepcopy(videos)
            return e

        b = banc()
        try:
            exige("<!-- videos -->" not in b.texte(slug) and "<!-- captures -->" not in b.texte(slug),
                  f"{slug} : préparation, la fiche d'origine a déjà un bloc")
            # 1. captures seules
            _, pb = b.lancer(slug, entree=entree(b, captures))
            egal(pb, [], f"{slug} étape 1 : problèmes")
            verifie_bloc(b.texte(slug), slug, captures)
            # 2. la vidéo arrive plus tard
            _, pb = b.lancer(slug, entree=entree(b, captures, [video]))
            egal(pb, [], f"{slug} étape 2 : problèmes")
            s = b.texte(slug)
            exige(re.search(r"<!-- /captures -->\s*<!-- videos -->", s), f"{slug} : <!-- videos --> pas juste après <!-- /captures -->")
            egal(nb(s, "<!-- captures -->"), 1, f"{slug} : nombre de <!-- captures -->")
            egal(nb(s, "<!-- /captures -->"), 1, f"{slug} : nombre de <!-- /captures -->")
            egal(nb(s, "<!-- videos -->"), 1, f"{slug} : nombre de <!-- videos -->")
            verifie_bloc(s, slug, captures)
            deux = b.octets(slug)
            b2 = banc()
            try:
                _, pb2 = b2.lancer(slug, entree=entree(b2, captures, [video]))
                egal(pb2, [], f"{slug} un seul passage : problèmes")
                exige(b2.octets(slug) == deux, f"{slug} : captures puis vidéo différent d'un seul passage")
            finally:
                b2.close()
            egal(b.lancer(slug, entree=entree(b, captures, [video]), ecrire=False), (False, []), f"{slug} check étape 2")
            # 3. retrait : la vidéo, puis les captures
            _, pb = b.lancer(slug, entree=entree(b, captures))
            egal(pb, [], f"{slug} retrait vidéo : problèmes")
            verifie_bloc(b.texte(slug), slug, captures)
            exige("<!-- videos -->" not in b.texte(slug), f"{slug} : bloc vidéos resté")
            _, pb = b.lancer(slug, entree=entree(b))
            egal(pb, [], f"{slug} retrait captures : problèmes")
            exige(b.octets(slug) == b.initial[slug], f"{slug} : fiche différente de l'original après retrait")
            egal(b.lancer(slug, entree=entree(b), ecrire=False), (False, []), f"{slug} check final")
        finally:
            b.close()


def sc12(mod, reel):
    credit = {"nom": "Tom & Jerry (YouTube)", "lien": "https://www.youtube.com/watch?v=abc&t=12s"}
    b = Banc(mod, reel)
    try:
        captures = deux_captures(P4G)
        captures[0]["credit"] = credit
        b.images(*[c["fichier"] for c in captures])
        egal(b.lancer(P4G, captures), (True, []), "crédit valide")
        s = b.texte(P4G)
        verifie_bloc(s, P4G, captures)
        egal(nb(s, "<small>Image : "), 1, "nombre de crédits")
        exige('<small>Image : <a href="https://www.youtube.com/watch?v=abc&amp;t=12s" target="_blank" '
              'rel="noopener noreferrer">Tom &amp; Jerry (YouTube)</a></small>' in s, "crédit mal écrit ou mal échappé")
        for faux in (None, "Tom", {}, {"nom": "Tom"}, {"nom": " ", "lien": credit["lien"]},
                     {"nom": "Tom", "lien": "javascript:alert(1)"}):
            captures[0]["credit"] = faux
            _, pb = b.lancer(P4G, captures, ecrire=False)
            exige(f"{P4G} : crédit de capture incomplet ({captures[0]['fichier']})" in pb, f"crédit {faux!r} non signalé : {pb}")
    finally:
        b.close()


def sc10(mod, reel, avant):
    egal(empreintes(), avant, "le dépôt a changé (data.js, fiches ou images/captures)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--module", default=str(REPO / "tools" / "fiches.py"))
    args = ap.parse_args()
    sys.dont_write_bytecode = True
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    spec = importlib.util.spec_from_file_location("fiches_sous_test", args.module)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    avant = empreintes()
    reel = lire_reel(mod)
    scenarios = [
        ("1  sans clé captures, puis liste vide : rien ne change", sc1),
        ("2  deux captures : un bloc, deux liens, alt/loading/width/height, idempotent", sc2),
        ("3  ordre : avant les vidéos (Jack Bros), avant le comparatif (P4G), comparatif rétabli", sc3),
        ("4  image pleine ou miniature manquante : chemin signalé en --check", sc4),
        ("5  légende absente ou vide, nom invalide : signalé, aucune carte à alt vide, aucun bloc vide", sc5),
        ("6  retrait des captures : fiche identique à l'original", sc6),
        ("7  ?v= ajouté aux URL : aucun changement ni problème", sc7),
        ("8  copie CRLF : bloc en CRLF, aucun \\n nu", sc8),
        ("9  main() --check sur un arbre réduit : code 1 si image manquante", sc9),
        ("11 captures puis vidéo ajoutée plus tard : captures juste avant les vidéos, comme en un passage ; retrait : fiche d'origine", sc11),
        ("12 crédit : lien et nom échappés, crédit incomplet signalé", sc12),
    ]
    echecs = 0
    for nom, fn in scenarios:
        try:
            fn(mod, reel)
            print(f"OK   {nom}")
        except BaseException as ex:
            if isinstance(ex, KeyboardInterrupt):
                raise
            echecs += 1
            detail = str(ex) if isinstance(ex, AssertionError) else "".join(traceback.format_exception(type(ex), ex, ex.__traceback__)[-3:]).strip()
            print(f"FAIL {nom} : {detail}")
    try:
        sc10(mod, reel, avant)
        print("OK   10 garde : data.js, fiches réelles et images/captures intacts")
    except AssertionError as ex:
        echecs += 1
        print(f"FAIL 10 garde : {ex}")
    print("ÉCHEC" if echecs else "Tout est bon.", f"({echecs} échec(s))" if echecs else "")
    sys.exit(1 if echecs else 0)


if __name__ == "__main__":
    main()
