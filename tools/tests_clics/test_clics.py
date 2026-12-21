#!/usr/bin/env python3
"""Tests du compteur de clics anonyme (www/clic.php et www/stats/index.php).

Partie A (statique, toujours exécutée) : liste fermée des clés, aucune donnée
personnelle dans le code, chemins des fichiers de chiffres hors de www/, règles de
déploiement, robots.txt, sitemap, aucun fichier .grimoire_* dans le dépôt.

Partie B (PHP) : si php est installé, les deux scripts sont copiés dans un bac à
sable temporaire (racine/www) servi par « php -S », puis testés en HTTP. Sans php,
elle est sautée (code 0), sauf avec --exiger-php (code 1).

Aucun mot de passe, hash ni jeton n'est écrit dans le dépôt ni affiché : le mot de
passe de test est tiré au hasard à chaque exécution et ne vit que dans le bac à sable.

Usage : python tools/tests_clics/test_clics.py [--exiger-php]
"""
import argparse
import fnmatch
import hashlib
import http.client
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
from datetime import datetime
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
WWW = REPO / "www"
CLIC = WWW / "clic.php"
STATS = WWW / "stats" / "index.php"
STATS_HTACCESS = WWW / "stats" / ".htaccess"
PAGES_JS = WWW / "pages.js"
PAGES_MIN = WWW / "pages.min.js"

INTERDITS = ["REMOTE_ADDR", "HTTP_USER_AGENT", "setcookie", "session_start", "localStorage",
             "X_FORWARDED_FOR", "CF_CONNECTING_IP", "error_log"]
# Le bloc du carrousel de pages.js : entre le commentaire qui ouvre le gestionnaire de clic
# des affiches et la ligne qui suit ce gestionnaire (pages.js utilise localStorage ailleurs).
MARQUE_DEBUT = "// un clic sur une affiche de côté la ramène au centre"
MARQUE_FIN = 'projs.addEventListener("dragstart"'
MOTIF_CLE = re.compile(r"^[a-z0-9-]+:(jaquette|titre|bouton|fiche)$")

echecs = 0
total = 0


def verifier(nom, condition, detail=""):
    """Affiche une ligne [OK]/[ECHEC] et compte les échecs."""
    global echecs, total
    total += 1
    if not condition:
        echecs += 1
    print("  [%s] %s%s" % ("OK" if condition else "ECHEC", nom, (" (%s)" % detail) if detail and not condition else ""))
    return condition


def lire(chemin):
    try:
        return Path(chemin).read_bytes().decode("utf-8")
    except OSError as e:
        verifier("lecture de %s" % chemin, False, str(e))
        return ""


# ---------------------------------------------------------------- partie A

def exclu_par_deployignore(chemin, motifs):
    base = chemin.rsplit("/", 1)[-1]
    for m in motifs:
        if m.endswith("/"):
            if chemin.startswith(m) or ("/" + m) in ("/" + chemin):
                return True
            continue
        m2 = m.lstrip("/")
        if fnmatch.fnmatchcase(chemin, m2) or fnmatch.fnmatchcase(base, m2):
            return True
    return False


def partie_a():
    print("== Partie A : contrôles statiques ==")
    clic = lire(CLIC)
    stats = lire(STATS)
    index = lire(WWW / "index.html")

    # Liste fermée : data-clic de index.html == tableau de clic.php
    dans_html = set(re.findall(r'data-clic="([^"]*)"', index))
    m = re.search(r"\$LISTE\s*=\s*array\((.*?)\);", clic, re.S)
    liste = re.findall(r"'([^']*)'", m.group(1)) if m else []
    verifier("clic.php contient un tableau $LISTE", bool(m))
    verifier("index.html : exactement 16 valeurs data-clic distinctes", len(dans_html) == 16, "%d" % len(dans_html))
    verifier("liste de clic.php : 16 clés sans doublon", len(liste) == 16 and len(set(liste)) == 16, "%d" % len(liste))
    verifier("data-clic de index.html == liste de clic.php", dans_html == set(liste))
    verifier("chaque clé respecte ^[a-z0-9-]+:(jaquette|titre|bouton|fiche)$",
             all(MOTIF_CLE.match(c) for c in dans_html | set(liste)))

    # Aucune autre page HTML ne porte data-clic
    autres = []
    for p in WWW.rglob("*.html"):
        if p.resolve() == (WWW / "index.html").resolve():
            continue
        if "data-clic" in p.read_bytes().decode("utf-8", errors="replace"):
            autres.append(str(p.relative_to(WWW)))
    verifier("aucune autre page www/**/*.html ne contient data-clic", not autres, ", ".join(autres))

    # Rien de personnel dans le code
    js = lire(PAGES_JS)
    i = js.find(MARQUE_DEBUT)
    j = js.find(MARQUE_FIN, i + 1) if i >= 0 else -1
    verifier("pages.js : repères du bloc carrousel trouvés", 0 <= i < j)
    bloc = js[i:j] if 0 <= i < j else ""
    verifier("pages.js : le bloc carrousel envoie bien la balise", 'sendBeacon("clic.php"' in bloc)
    for nom, texte in (("clic.php", clic), ("stats/index.php", stats), ("bloc carrousel de pages.js", bloc)):
        trouves = [t for t in INTERDITS if t in texte]
        verifier("%s : aucun terme d'identification" % nom, bool(texte) and not trouves, ", ".join(trouves))

    # Présentation de stats : polices du site, rien d'extérieur, pas de fond clair, CSS sans apostrophe
    css_site = lire(WWW / "grimoire.css")
    empreintes = re.findall(r"fonts/[a-z0-9-]+\.woff2\?v=[0-9a-f]{8}", stats)
    absentes = [e for e in empreintes if e not in css_site]
    verifier("stats/index.php : >= 3 polices ?v= identiques à grimoire.css",
             len(empreintes) >= 3 and not absentes, "%d trouvées, absentes de grimoire.css : %s" % (len(empreintes), ", ".join(absentes)))
    debut_style = stats.find("<style>")
    fin_style = stats.find("</style>", debut_style + 1) if debut_style >= 0 else -1
    zone_style = stats[debut_style:fin_style] if 0 <= debut_style < fin_style else ""
    exterieur = [t for t in ("http://", "https://", "//") if t in zone_style] + \
                [t for t in ("<script", "<link") if t in stats]
    verifier("stats/index.php : aucune ressource extérieure (style, script, link)",
             bool(zone_style) and not exterieur, ", ".join(exterieur))
    clairs = [c for c in ("#fafafa", "#eee", "#bbb", "background:#fff") if c in stats]
    verifier("stats/index.php : aucune couleur claire (#fafafa, #eee, #bbb, background:#fff)", not clairs, ", ".join(clairs))
    fautives = []
    for ligne in zone_style.split("\n")[1:]:
        lit = re.match(r"^\s*(?:\.\s*)?'(.*)'(?:\s*\.\s*\"\\n\")?\s*;?\s*$", ligne)
        if "</style>" in ligne:
            break
        if lit and "'" in lit.group(1):
            fautives.append(ligne.strip()[:40])
    verifier("stats/index.php : aucune apostrophe dans le CSS", bool(zone_style) and not fautives, " | ".join(fautives))

    # Chemins des fichiers hors de www/
    verifier("clic.php : dirname(__DIR__) . '/.grimoire_clics.json'",
             "dirname(__DIR__) . '/.grimoire_clics.json'" in clic)
    verifier("stats/index.php : dirname(dirname(__DIR__))", "dirname(dirname(__DIR__))" in stats)
    verifier("stats/index.php : jamais __DIR__ . '/.grimoire", "__DIR__ . '/.grimoire" not in stats)

    # Balise dans les deux versions de pages.js
    verifier('pages.js contient sendBeacon("clic.php"', 'sendBeacon("clic.php"' in js)
    verifier('pages.min.js contient sendBeacon("clic.php"', 'sendBeacon("clic.php"' in lire(PAGES_MIN))

    # Déploiement
    motifs = []
    for ligne in lire(REPO / ".deployignore").splitlines():
        ligne = ligne.strip()
        if ligne and not ligne.startswith("#"):
            motifs.append(ligne)
    for f in ("clic.php", "stats/index.php", "stats/.htaccess"):
        verifier(".deployignore n'exclut pas %s" % f, not exclu_par_deployignore(f, motifs))
    for f in (".grimoire_clics.json", ".grimoire_stats.pass.php"):
        verifier(".deployignore exclut %s" % f, exclu_par_deployignore(f, motifs))
    verifier("stats/.htaccess existe", STATS_HTACCESS.is_file())
    verifier(".gitignore contient .grimoire_*",
             ".grimoire_*" in [l.strip() for l in lire(REPO / ".gitignore").splitlines()])

    # robots.txt
    brut = (WWW / "robots.txt").read_bytes()
    texte = brut.decode("utf-8")
    verifier("robots.txt : fins de ligne toutes en CRLF", b"\n" in brut and brut.count(b"\n") == brut.count(b"\r\n")
             and not re.search(rb"\r(?!\n)", brut))
    groupes = []
    for ligne in texte.splitlines():
        if re.match(r"(?i)user-agent\s*:", ligne):
            groupes.append([])
        if groupes:
            groupes[-1].append(ligne.strip())
    verifier("robots.txt : au moins un groupe User-agent", len(groupes) > 0)
    manquants = [g[0] for g in groupes if "Disallow: /stats/" not in g]
    verifier("robots.txt : Disallow: /stats/ dans chaque groupe", not manquants, ", ".join(manquants))

    # sitemap
    sm = lire(WWW / "sitemap.xml")
    verifier("sitemap.xml : ni /stats ni clic.php", "/stats" not in sm and "clic.php" not in sm)

    # Aucun fichier .grimoire_* dans le dépôt
    trouves = []
    for dossier, sous, fichiers in os.walk(REPO):
        sous[:] = [d for d in sous if d != ".git"]
        for nom in sous + fichiers:
            if nom.startswith(".grimoire_"):
                trouves.append(str(Path(dossier, nom).relative_to(REPO)))
    verifier("aucun fichier .grimoire_* dans le dépôt", not trouves, ", ".join(trouves))


# ---------------------------------------------------------------- partie B

def port_libre():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Serveur:
    """Serveur PHP intégré, arrêté par son PID ; à utiliser avec « with »."""

    def __init__(self, php, docroot):
        self.php = php
        self.docroot = docroot
        self.proc = None
        self.port = None
        self.set_cookie = []  # tout en-tête Set-Cookie vu, pour le contrôle 9

    def __enter__(self):
        self.port = port_libre()
        env = dict(os.environ)
        if os.name != "nt":
            env["PHP_CLI_SERVER_WORKERS"] = "4"  # requêtes réellement parallèles : exerce flock
        self.proc = subprocess.Popen(
            # opcache coupé : sinon un runner lent met en cache le fichier de hash réécrit par les tests
            [self.php, "-d", "opcache.enable=0", "-S", "127.0.0.1:%d" % self.port, "-t", str(self.docroot)],
            env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        limite = time.time() + 10
        while time.time() < limite:
            if self.proc.poll() is not None:
                raise RuntimeError("le serveur PHP s'est arrêté (code %s)" % self.proc.returncode)
            try:
                with socket.create_connection(("127.0.0.1", self.port), timeout=0.5):
                    return self
            except OSError:
                time.sleep(0.1)
        self.arreter()
        raise RuntimeError("le serveur PHP n'écoute pas après 10 s")

    def arreter(self):
        if self.proc is not None and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait()

    def __exit__(self, *exc):
        self.arreter()
        return False

    def requete(self, methode, chemin, corps=None, entetes=None):
        """Retourne (statut, en-têtes en minuscules, corps en octets)."""
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=30)
        try:
            h = dict(entetes or {})
            if corps is not None and "Content-Type" not in h:
                h["Content-Type"] = "text/plain;charset=UTF-8"
            c.request(methode, chemin, body=corps, headers=h)
            r = c.getresponse()
            data = r.read()
            ents = {}
            for k, v in r.getheaders():
                ents[k.lower()] = v
                if k.lower() == "set-cookie":
                    self.set_cookie.append(v)
            return r.status, ents, data
        finally:
            c.close()


def lister(dossier):
    """Liste récursive (chemin, empreinte du contenu) d'un dossier."""
    res = []
    for p in sorted(Path(dossier).rglob("*")):
        rel = p.relative_to(dossier).as_posix()
        res.append((rel, hashlib.sha256(p.read_bytes()).hexdigest() if p.is_file() else "dir"))
    return res


def compteur(fichier):
    try:
        return json.loads(Path(fichier).read_bytes().decode("utf-8"))
    except (OSError, ValueError):
        return None


def valeur(fichier, mois, cle):
    d = compteur(fichier)
    try:
        return d[mois][cle]
    except (TypeError, KeyError):
        return 0


def partie_b(php):
    print("== Partie B : PHP (php -S) ==")
    nom_compteur = ".grimoire_clics.json"
    nom_hash = ".grimoire_stats.pass.php"
    cle, cle2 = "pq2:titre", "smt2:bouton"
    mois = datetime.now(__import__("zoneinfo").ZoneInfo("Europe/Paris")).strftime("%Y-%m")

    with tempfile.TemporaryDirectory(prefix="clics_php_") as tmp:
        racine = Path(tmp) / "racine"
        www = racine / "www"
        (www / "stats").mkdir(parents=True)
        shutil.copyfile(CLIC, www / "clic.php")
        shutil.copyfile(STATS, www / "stats" / "index.php")
        shutil.copyfile(STATS_HTACCESS, www / "stats" / ".htaccess")
        fichier = racine / nom_compteur
        avant_www = lister(www)
        corps_stats = []   # (statut, en-têtes, corps) de chaque réponse de stats
        mdp = secrets.token_urlsafe(24)
        hash_pass = ""

        try:
            with Serveur(php, www) as s:
                # 4. GET -> 400 et aucun fichier (avant tout POST)
                print("-- 4. GET refusé, aucun fichier créé")
                st, _, _ = s.requete("GET", "/clic.php")
                verifier("GET /clic.php : 400", st == 400, "statut %s" % st)
                verifier("GET ne crée aucun fichier de compteur", not fichier.exists())

                # 1. POST valide
                print("-- 1. POST valide")
                st, _, corps = s.requete("POST", "/clic.php", cle.encode())
                verifier("POST clé valide : 204", st == 204, "statut %s" % st)
                verifier("corps vide", corps == b"")
                verifier("fichier == {mois: {clé: 1}}", compteur(fichier) == {mois: {cle: 1}}, repr(compteur(fichier)))
                st, _, _ = s.requete("POST", "/clic.php", cle.encode())
                verifier("second POST : 204 et compteur 2", st == 204 and compteur(fichier) == {mois: {cle: 2}})
                st, _, _ = s.requete("POST", "/clic.php", cle2.encode())
                verifier("autre clé : son propre compteur",
                         st == 204 and compteur(fichier) == {mois: {cle: 2, cle2: 1}}, repr(compteur(fichier)))

                # 2. Forme du fichier (FALSIFIER)
                print("-- 2. Forme du fichier")
                d = compteur(fichier)
                forme = (isinstance(d, dict) and len(d) == 1 and all(re.match(r"^\d{4}-\d{2}$", k) for k in d)
                         and all(isinstance(v, dict) and all(isinstance(n, int) and not isinstance(n, bool)
                                                              and isinstance(k, str) for k, n in v.items())
                                 for v in d.values()))
                verifier("un seul niveau de mois AAAA-MM, valeurs {clé: entier} seulement", forme, repr(d))

                # 3. Corps refusés
                print("-- 3. Corps refusés")
                ref = fichier.read_bytes()
                for nom, corps in (("clé inconnue", b"pq2:inconnu"), ("corps vide", b""),
                                   ("corps de 10 ko", b"x" * 10240),
                                   ("clé + injection", (cle + ";../x'\"<script>").encode())):
                    st, _, _ = s.requete("POST", "/clic.php", corps)
                    verifier("%s : 400" % nom, st == 400, "statut %s" % st)
                verifier("fichier inchangé après les refus", fichier.read_bytes() == ref)

                # 5. Origine
                print("-- 5. Origine des requêtes")
                n0 = valeur(fichier, mois, cle)
                st1, _, _ = s.requete("POST", "/clic.php", cle.encode(), {"Sec-Fetch-Site": "cross-site"})
                verifier("Sec-Fetch-Site: cross-site : 403", st1 == 403, "statut %s" % st1)
                st2, _, _ = s.requete("POST", "/clic.php", cle.encode(), {"Origin": "https://evil.example"})
                verifier("Origin étrangère : 403", st2 == 403, "statut %s" % st2)
                verifier("compteur inchangé après les 403", valeur(fichier, mois, cle) == n0)
                st3, _, _ = s.requete("POST", "/clic.php", cle.encode(), {"Origin": "http://127.0.0.1:%d" % s.port})
                verifier("Origin identique à l'hôte : 204", st3 == 204, "statut %s" % st3)
                st4, _, _ = s.requete("POST", "/clic.php", cle.encode(), {"Sec-Fetch-Site": "same-origin"})
                verifier("Sec-Fetch-Site: same-origin : 204", st4 == 204, "statut %s" % st4)
                verifier("compteur +2 (seulement les deux 204)", valeur(fichier, mois, cle) == n0 + 2)

                # 7. Parallélisme
                print("-- 7. 20 POST en parallèle")
                n0 = valeur(fichier, mois, cle)
                statuts = []
                verrou = threading.Lock()

                def tir():
                    try:
                        r = s.requete("POST", "/clic.php", cle.encode())[0]
                    except Exception as e:  # noqa
                        r = repr(e)
                    with verrou:
                        statuts.append(r)

                fils = [threading.Thread(target=tir) for _ in range(20)]
                for t in fils:
                    t.start()
                for t in fils:
                    t.join()
                verifier("20 réponses 204", statuts.count(204) == 20, repr(statuts))
                verifier("compteur +20 exactement", valeur(fichier, mois, cle) == n0 + 20,
                         "%s -> %s" % (n0, valeur(fichier, mois, cle)))

                # 6 (première moitié). Contenu de racine/
                verifier("racine/ ne contient que www et le fichier de compteur",
                         {p.name for p in racine.iterdir()} == {"www", nom_compteur},
                         repr(sorted(p.name for p in racine.iterdir())))

                # 10. stats sans fichier de hash
                print("-- 10. stats sans fichier de hash")
                chemin_stats = "/stats/"
                st, ents, corps = s.requete("GET", chemin_stats)
                if st == 404:
                    print("  (note : /stats/ ne résout pas sous php -S, essai de /stats/index.php)")
                    chemin_stats = "/stats/index.php"
                    st, ents, corps = s.requete("GET", chemin_stats)
                corps_stats.append((st, ents, corps))
                verifier("GET stats sans hash : 403", st == 403, "statut %s" % st)
                verifier("corps contient « non configurée »", "non configurée" in corps.decode("utf-8", "replace"))
                st, ents, corps = s.requete("POST", chemin_stats, urllib.parse.urlencode({"mdp": "x"}).encode(),
                                            {"Content-Type": "application/x-www-form-urlencoded"})
                corps_stats.append((st, ents, corps))
                verifier("POST stats sans hash : 403", st == 403, "statut %s" % st)
                verifier("corps du POST contient « non configurée »", "non configurée" in corps.decode("utf-8", "replace"))

                # 11. stats avec un hash généré à l'instant
                print("-- 11. stats avec mot de passe")
                env = dict(os.environ)
                env["GRIMOIRE_MDP_TEST"] = mdp  # par l'environnement : jamais sur la ligne de commande
                r = subprocess.run([php, "-r", "echo password_hash(getenv('GRIMOIRE_MDP_TEST'), PASSWORD_DEFAULT);"],
                                   env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=60)
                hash_pass = r.stdout.decode("utf-8", "replace").strip()
                verifier("hash du mot de passe de test généré", r.returncode == 0 and hash_pass.startswith("$"))
                (racine / nom_hash).write_text("<?php return '%s';\n" % hash_pass, encoding="utf-8", newline="\n")
                form = {"Content-Type": "application/x-www-form-urlencoded"}

                st, ents, corps = s.requete("GET", chemin_stats)
                corps_stats.append((st, ents, corps))
                t = corps.decode("utf-8", "replace")
                verifier("GET : 200 avec formulaire", st == 200 and "<form" in t and 'type="password"' in t, "statut %s" % st)
                verifier("GET : aucun chiffre ni clé affichés", cle not in t and "<table" not in t)

                st, ents, corps = s.requete("POST", chemin_stats,
                                            urllib.parse.urlencode({"mdp": mdp + "x"}).encode(), form)
                corps_stats.append((st, ents, corps))
                t = corps.decode("utf-8", "replace")
                verifier("mauvais mot de passe : 403, pas de tableau", st == 403 and "<table" not in t and cle not in t,
                         "statut %s" % st)

                st, ents, corps = s.requete("POST", chemin_stats, urllib.parse.urlencode({"mdp": mdp}).encode(), form)
                corps_stats.append((st, ents, corps))
                t = corps.decode("utf-8", "replace")
                n_cle = valeur(fichier, mois, cle)
                ligne = re.search(r"<td>%s</td>(.*?)</tr>" % re.escape(cle), t, re.S)
                verifier("bon mot de passe : 200 avec la clé et son compte",
                         st == 200 and ligne is not None and re.search(r">\s*%d\s*<" % n_cle, ligne.group(1)) is not None,
                         "statut %s, compte attendu %s" % (st, n_cle))

                verifier("le hash n'apparaît dans aucune réponse de stats",
                         bool(hash_pass) and all(hash_pass.encode() not in c for _, _, c in corps_stats))
                verifier("le mot de passe n'apparaît dans aucune réponse de stats",
                         all(mdp.encode() not in c for _, _, c in corps_stats))

                # 12. En-têtes des réponses de stats
                print("-- 12. En-têtes de stats")
                verifier("X-Robots-Tag noindex sur toute réponse de stats",
                         all("noindex" in e.get("x-robots-tag", "") for _, e, _ in corps_stats))
                verifier("Cache-Control: no-store sur toute réponse de stats",
                         all("no-store" in e.get("cache-control", "") for _, e, _ in corps_stats))

                (racine / nom_hash).write_text("<?php return 'abc';\n", encoding="utf-8", newline="\n")
                st, ents, corps = s.requete("POST", chemin_stats, urllib.parse.urlencode({"mdp": mdp}).encode(), form)
                corps_stats.append((st, ents, corps))
                verifier("fichier de hash invalide : 403", st == 403, "statut %s" % st)
                (racine / nom_hash).unlink()

                # 8. Compteur corrompu
                print("-- 8. Compteur corrompu")
                illisible = b"{ceci n'est pas du json"
                fichier.write_bytes(illisible)
                st, _, _ = s.requete("POST", "/clic.php", cle.encode())
                verifier("POST sur compteur corrompu : 204", st == 204, "statut %s" % st)
                verifier("octets du compteur inchangés", fichier.read_bytes() == illisible)

                # 9. Aucun cookie
                print("-- 9. Cookies")
                verifier("aucun en-tête Set-Cookie sur clic.php ni stats", not s.set_cookie, repr(s.set_cookie))

                # 6. Aucun écrit sous www/
                print("-- 6. Rien d'écrit sous www/")
                verifier("liste récursive de www/ identique avant/après", lister(www) == avant_www)
                verifier("racine/ ne contient que www et le fichier de compteur",
                         {p.name for p in racine.iterdir()} == {"www", nom_compteur},
                         repr(sorted(p.name for p in racine.iterdir())))
        except Exception as e:  # noqa
            verifier("exécution sans erreur", False, "exception : %r" % e)


def main():
    parser = argparse.ArgumentParser(description="Tests du compteur de clics")
    parser.add_argument("--exiger-php", action="store_true", help="échoue (code 1) si php est absent")
    args = parser.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    partie_a()
    echecs_a = echecs

    php = shutil.which("php")
    if php is None:
        if echecs_a:
            print("php n'est pas installé : tests PHP NON exécutés (partie statique : %d ECHEC)" % echecs_a)
        else:
            print("php n'est pas installé : tests PHP NON exécutés (partie statique : OK)")
        print("\nRésultat : %d vérification(s), %d échec(s)." % (total, echecs))
        return 1 if (echecs or args.exiger_php) else 0

    partie_b(php)
    print("\nRésultat : %d vérification(s), %d échec(s)." % (total, echecs))
    return 1 if echecs else 0


if __name__ == "__main__":
    sys.exit(main())
