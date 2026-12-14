#!/usr/bin/env python3
"""Tests de la garde d'accès de www/sync_discord_icon.php.

La garde : le CLI est autorisé ; en HTTP il faut l'en-tête X-Sync-Token égal à un
jeton d'au moins 32 caractères (après trim), pris dans la variable d'environnement
SYNC_DISCORD_TOKEN, sinon dans <parent du docroot>/.sync_discord_icon.token.php,
sinon dans <docroot>/.sync_discord_icon.token.php. Sinon : 403 + JSON
{"success":false,"message":"Accès refusé."}. ?token= n'est jamais accepté.

Le script copie le fichier dans un bac à sable temporaire (jamais le www/ du dépôt),
lance le serveur intégré de PHP avec le réseau désactivé et vérifie les réponses.

Usage : python tools/tests_sync_discord/test_garde.py [--exiger-php]
"""
import argparse
import os
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SOURCE = REPO / "www" / "sync_discord_icon.php"
NOM_FICHIER = "sync_discord_icon.php"
NOM_JETON = ".sync_discord_icon.token.php"
OPTIONS_PHP = ["-d", "allow_url_fopen=0", "-d", "disable_functions=curl_init"]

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


def port_libre():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def env_de_base():
    """Copie minimale de l'environnement, sans SYNC_DISCORD_TOKEN."""
    env = dict(os.environ)
    env.pop("SYNC_DISCORD_TOKEN", None)
    return env


class Serveur:
    """Serveur PHP intégré ; à utiliser avec « with »."""

    def __init__(self, php, docroot, env):
        self.php = php
        self.docroot = docroot
        self.env = env
        self.proc = None
        self.port = None

    def __enter__(self):
        self.port = port_libre()
        self.proc = subprocess.Popen(
            [self.php] + OPTIONS_PHP + ["-S", "127.0.0.1:%d" % self.port, "-t", str(self.docroot)],
            env=self.env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        limite = time.time() + 10
        while time.time() < limite:
            if self.proc.poll() is not None:
                raise RuntimeError("le serveur PHP s'est arrêté (code %s)" % self.proc.returncode)
            try:
                with socket.create_connection(("127.0.0.1", self.port), timeout=0.5):
                    return self
            except OSError:
                time.sleep(0.1)
        raise RuntimeError("le serveur PHP n'écoute pas après 10 s")

    def __exit__(self, *exc):
        if self.proc is not None and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait()
        return False

    def get(self, chemin, entetes=None):
        """GET ; retourne (statut, corps en octets)."""
        req = urllib.request.Request("http://127.0.0.1:%d%s" % (self.port, chemin), headers=entetes or {})
        ouvreur = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        try:
            with ouvreur.open(req, timeout=20) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            try:
                return e.code, e.read()
            finally:
                e.close()


def ecrire_jeton(dossier, jeton):
    Path(dossier, NOM_JETON).write_text("<?php return '%s';\n" % jeton, encoding="utf-8", newline="\n")


def main():
    parser = argparse.ArgumentParser(description="Tests de la garde de sync_discord_icon.php")
    parser.add_argument("--exiger-php", action="store_true", help="échoue (code 1) si php est absent")
    args = parser.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    php = shutil.which("php")
    if not php:
        print("php n'est pas installé : tests NON exécutés")
        return 1 if args.exiger_php else 0
    if not SOURCE.is_file():
        print("[ECHEC] fichier introuvable : %s" % SOURCE)
        return 1

    jeton = secrets.token_hex(24)  # 48 caractères, jamais affiché
    mauvais = secrets.token_hex(24)  # même longueur, valeur différente

    with tempfile.TemporaryDirectory(prefix="garde_sync_discord_") as tmp:
        racine = Path(tmp) / "racine"
        docroot = racine / "www"
        images = docroot / "images"
        images.mkdir(parents=True)
        shutil.copyfile(SOURCE, docroot / NOM_FICHIER)
        url = "/" + NOM_FICHIER
        jeton_docroot = docroot / NOM_JETON
        jeton_parent = racine / NOM_JETON

        def nettoyer():
            for f in (jeton_docroot, jeton_parent):
                if f.exists():
                    f.unlink()

        try:
            # --- Cas 1 : ni variable ni fichier
            print("== Cas 1 : aucune configuration de jeton ==")
            nettoyer()
            with Serveur(php, docroot, env_de_base()) as s:
                st, corps_sans_config = s.get(url)
                verifier("sans en-tête : 403", st == 403, "statut %s" % st)
                st, corps = s.get(url, {"X-Sync-Token": "x"})
                verifier("en-tête 'x' : 403", st == 403, "statut %s" % st)
                verifier("corps contient \"success\":false", b'"success":false' in corps)

            # --- Cas 2 : jeton trop court / vide
            print("== Cas 2 : jeton d'environnement trop court ou vide ==")
            env = env_de_base()
            env["SYNC_DISCORD_TOKEN"] = "abc"
            with Serveur(php, docroot, env) as s:
                st, _ = s.get(url, {"X-Sync-Token": "abc"})
                verifier("env 'abc' + en-tête 'abc' : 403", st == 403, "statut %s" % st)
            env = env_de_base()
            env["SYNC_DISCORD_TOKEN"] = ""
            with Serveur(php, docroot, env) as s:
                st, _ = s.get(url)
                verifier("env vide, sans en-tête : 403", st == 403, "statut %s" % st)

            # --- Cas 3 : jeton valide dans l'environnement
            print("== Cas 3 : jeton valide dans l'environnement ==")
            env = env_de_base()
            env["SYNC_DISCORD_TOKEN"] = jeton
            with Serveur(php, docroot, env) as s:
                st, corps_refus = s.get(url)
                verifier("sans en-tête : 403", st == 403, "statut %s" % st)
                st, _ = s.get(url, {"X-Sync-Token": mauvais})
                verifier("mauvais en-tête de même longueur : 403", st == 403, "statut %s" % st)
                st, _ = s.get(url + "?token=" + jeton)
                verifier("jeton seulement dans ?token= : 403", st == 403, "statut %s" % st)
                st, _ = s.get(url, {"X-Sync-Token": jeton})
                verifier("bon en-tête : pas 403 (502 attendu, réseau coupé)", st != 403, "statut %s" % st)
            verifier("corps de refus identique entre les cas 1 et 3", corps_sans_config == corps_refus)

            # --- Cas 4 : fichier de jeton dans le docroot
            print("== Cas 4 : fichier de jeton dans le docroot ==")
            nettoyer()
            ecrire_jeton(docroot, jeton)
            with Serveur(php, docroot, env_de_base()) as s:
                st, _ = s.get(url, {"X-Sync-Token": mauvais})
                verifier("mauvais en-tête : 403", st == 403, "statut %s" % st)
                st, _ = s.get(url, {"X-Sync-Token": jeton})
                verifier("bon en-tête : pas 403", st != 403, "statut %s" % st)
                st, corps = s.get("/" + NOM_JETON)
                verifier("le fichier de jeton ne divulgue pas le jeton", jeton.encode() not in corps)

            # --- Cas 5 : fichier de jeton seulement dans le parent du docroot
            print("== Cas 5 : fichier de jeton dans le parent du docroot ==")
            nettoyer()
            ecrire_jeton(racine, jeton)
            with Serveur(php, docroot, env_de_base()) as s:
                st, _ = s.get(url, {"X-Sync-Token": jeton})
                verifier("bon en-tête : pas 403", st != 403, "statut %s" % st)

            # --- Cas 6 : CLI
            print("== Cas 6 : exécution en ligne de commande ==")
            nettoyer()
            try:
                r = subprocess.run([php] + OPTIONS_PHP + [str(docroot / NOM_FICHIER)], env=env_de_base(),
                                   stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=60)
                sortie = r.stdout.decode("utf-8", errors="replace")
                verifier("CLI autorisé (pas de « Accès refusé »)", "Accès refusé" not in sortie)
            except subprocess.TimeoutExpired:
                verifier("CLI autorisé (pas de « Accès refusé »)", False, "délai dépassé")

            # --- Cas 7 : aucun effet de bord
            print("== Cas 7 : effets de bord ==")
            verifier("images/ est resté vide", not any(images.iterdir()))
        except Exception as e:  # noqa
            verifier("exécution sans erreur", False, "exception : %r" % e)

    print("\nRésultat : %d vérification(s), %d échec(s)." % (total, echecs))
    return 1 if echecs else 0


if __name__ == "__main__":
    sys.exit(main())
