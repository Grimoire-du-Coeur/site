"""Repro : stats/index.php sert un fichier de hash perime quand opcache est actif.

Scenario de test_clics.py (contrôle « fichier de hash invalide : 403 »), avec une
pause entre l'ecriture du hash valide et sa reecriture (un runner lent suffit).
Necessite php (opcache.enable_cli=1). Code 1 si le bug est reproduit.
Usage : python tools/tests_clics/repro_opcache_hash.py [--pause 2.5]
"""
import argparse
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import test_clics as t  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pause", type=float, default=2.5)
    a = ap.parse_args()
    php = shutil.which("php")
    mdp = "mdp-de-test"
    h = subprocess.run([php, "-r", "echo password_hash('%s', PASSWORD_DEFAULT);" % mdp],
                       stdout=subprocess.PIPE).stdout.decode().strip()
    form = {"Content-Type": "application/x-www-form-urlencoded"}
    corps = urllib.parse.urlencode({"mdp": mdp}).encode()
    with tempfile.TemporaryDirectory() as tmp:
        racine = Path(tmp) / "racine"
        (racine / "www" / "stats").mkdir(parents=True)
        shutil.copyfile(t.STATS, racine / "www" / "stats" / "index.php")
        fh = racine / ".grimoire_stats.pass.php"
        with t.Serveur(php, racine / "www") as s:
            fh.write_text("<?php return '%s';\n" % h, newline="\n")
            time.sleep(a.pause)  # age du fichier > file_update_protection (2 s)
            st1 = s.requete("POST", "/stats/index.php", corps, form)[0]  # compile et met en cache
            fh.write_text("<?php return 'abc';\n", newline="\n")
            st2 = s.requete("POST", "/stats/index.php", corps, form)[0]
    print("hash valide : %s (attendu 200) ; hash invalide : %s (attendu 403)" % (st1, st2))
    return 0 if st2 == 403 else 1


if __name__ == "__main__":
    sys.exit(main())
