"""Vérifie que chaque lien interne, image, script et feuille de style de www/ mène à un fichier qui existe,
et que les ancres (#…) visées sur une autre page existent aussi.
Vérifie aussi qu'aucune redirection inconditionnelle (RewriteRule sans RewriteCond avant elle) de www/.htaccess
n'attrape une page www/*.html de la racine qui existe.
python tools/verifier_liens.py  → liste les problèmes et échoue s'il y en a.
python tools/verifier_liens.py --htaccess CHEMIN  → lit un autre .htaccess (sert à prouver le contrôle sur une ancienne version)."""
import re
import sys
from pathlib import Path
from urllib.parse import unquote

WWW = Path(__file__).resolve().parent.parent / "www"
SITE = "https://personalegrimoireducoeur.fr/"
HTACCESS = WWW / ".htaccess"
if "--htaccess" in sys.argv:
    HTACCESS = Path(sys.argv[sys.argv.index("--htaccess") + 1])
ref = re.compile(r'\b(?:href|src|data-src|data-mob|poster|data-fond)="([^"]+)"')
srcset = re.compile(r'\b(?:imagesrcset|srcset|data-srcset)="([^"]+)"')
ids = {}


def page_ids(f):
    if f not in ids:
        s = f.read_text(encoding="utf-8", errors="replace")
        ids[f] = set(re.findall(r'\bid="([^"]+)"', s)) | set(re.findall(r'\bname="([^"]+)"', s))
    return ids[f]


def target(url, base):
    if url.startswith(SITE):
        url = "/" + url[len(SITE):]
    if url.startswith("/api/"):  # un Worker Cloudflare répond, pas un fichier du site
        return None, None
    if url.startswith(("http:", "https:", "mailto:", "tel:", "data:", "javascript:", "//", "{", "$")) or "${" in url:
        return None, None
    path, _, anchor = url.partition("#")
    path = unquote(path.split("?")[0])
    if not path:
        return None, None  # ancre sur la même page : remplie par le JavaScript parfois, on ne juge pas
    t = (WWW / path.lstrip("/")) if path.startswith("/") else (base / path)
    if path.endswith("/") or t.is_dir():
        t = t / "index.html"
    return t.resolve(), anchor


problems = []
for f in sorted(WWW.rglob("*.html")):
    s = f.read_text(encoding="utf-8", errors="replace")
    s = re.sub(r"<script\b(?![^>]*\bsrc=).*?</script>", "", s, flags=re.S)  # le code JS n'est pas du HTML
    urls = ref.findall(s) + [p.strip().split()[0] for v in srcset.findall(s) for p in v.split(",") if p.strip()]
    for u in urls:
        t, anchor = target(u, f.parent)
        if t is None:
            continue
        rel = f.relative_to(WWW).as_posix()
        if not t.exists():
            problems.append(f"{rel} : fichier introuvable « {u} »")
        elif anchor and t.suffix == ".html" and anchor not in page_ids(t) and not (t == (WWW / "jeux" / "index.html").resolve() and (WWW / "jeux" / anchor).is_dir()):  # sur /jeux/, #slug ouvre la fiche en JavaScript
            problems.append(f"{rel} : ancre introuvable « {u} »")

# Une redirection inconditionnelle ne doit pas attraper une page de la racine qui existe.
# Un RewriteCond ne vaut que pour la RewriteRule suivante : on saute cette règle-là.
if not HTACCESS.exists():
    problems.append(f"{HTACCESS} : fichier .htaccess introuvable")
else:
    regle = re.compile(r"^\s*RewriteRule\s+(\S+)\s+\S+(?:\s+\[([^\]]*)\])?")
    conditionnee = False
    regles = []
    for n, ligne in enumerate(HTACCESS.read_text(encoding="utf-8").splitlines(), 1):
        if ligne.strip().startswith("RewriteCond"):
            conditionnee = True
            continue
        m = regle.match(ligne)
        if not m:
            continue
        if conditionnee:
            conditionnee = False
            continue
        regles.append((n, m.group(1), m.group(2) or ""))
    pages = sorted(WWW.glob("*.html"))
    for n, motif, drapeaux in regles:
        try:
            rx = re.compile(motif, re.I if "NC" in drapeaux.split(",") else 0)
        except re.error as e:
            problems.append(f".htaccess ligne {n} : motif illisible « {motif} » ({e})")
            continue
        for page in pages:
            if rx.search(page.name):
                problems.append(f".htaccess ligne {n} : la redirection « {motif} » attrape la page {page.name}, qui existe")

for p in problems:
    print(p)
print(f"{len(problems)} problème(s)" if problems else "Tous les liens internes mènent quelque part.")
sys.exit(1 if problems else 0)
