"""Finition du site, à lancer après chaque retouche de www/ (python tools/finition.py).

Depuis fin novembre 2026 les pages sont modifiées directement dans www/ (le générateur
build_site.py n'est plus à jour). Ce script fait les étapes qui restaient à la main :
  1. data.min.js refait depuis data.js (le catalogue que l'on modifie) ;
  2. site.min.css, grimoire.min.js, pages.min.js refaits depuis les sources ;
  3. empreintes ?v=… recalculées partout (Cloudflare garde les fichiers un an :
     un fichier modifié doit changer d'adresse pour s'afficher tout de suite) ;
  4. nom du cache du service worker mis à jour.

python tools/finition.py --check  ne modifie rien et échoue si une étape a été oubliée
(c'est ce que lancent les vérifications automatiques des pull requests).
Il faut : pip install rcssmin rjsmin
"""
import hashlib
import json
import re
import sys
from pathlib import Path

import rcssmin
import rjsmin

WWW = Path(__file__).resolve().parent.parent / "www"
SITE = "https://personalegrimoireducoeur.fr/"
ASSET_EXT = {"css", "js", "webp", "png", "jpg", "jpeg", "svg", "gif", "ico", "woff2", "webmanifest", "wasm", "mp4", "webm"}
CHECK = "--check" in sys.argv
changed = []
_hashes = {}


def read(path):
    return path.read_bytes().decode("utf-8")


def fingerprint(path):
    key = path.resolve()
    if key not in _hashes:
        # contenu attendu s'il a été refait pendant ce passage
        data = _pending.get(key)
        _hashes[key] = hashlib.sha1(data if data is not None else path.read_bytes()).hexdigest()[:8]
    return _hashes[key]


_pending = {}


def put(path, text):
    """retient le nouveau contenu ; tout est écrit à la fin, seulement s'il a changé"""
    _pending[path.resolve()] = text.encode("utf-8")
    _hashes.pop(path.resolve(), None)


def versioned(url, base):
    clean = url.split("#")[0].split("?")[0]
    if not clean or clean.startswith(("data:", "mailto:", "javascript:", "//", "#")):
        return url
    if clean.startswith("http"):
        if not clean.startswith(SITE):
            return url
        target = WWW / clean[len(SITE):]
    elif clean.startswith("/"):
        target = WWW / clean.lstrip("/")
    else:
        target = base / clean
    if clean.rsplit(".", 1)[-1].lower() not in ASSET_EXT or not target.is_file():
        return url
    return f"{clean}?v={fingerprint(target)}"


def current(path):
    key = path.resolve()
    return _pending[key].decode("utf-8") if key in _pending else read(path)


# 1. catalogue
src = read(WWW / "data.js")
data = json.loads(src[src.index("["):src.rindex("]") + 1])
put(WWW / "data.min.js", "const megatenData=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")

# 2. fichiers compactés
css = "\n".join(read(WWW / n) for n in ("grimoire.css", "pages.css"))
put(WWW / "site.min.css", rcssmin.cssmin(css))
for n in ("grimoire", "pages"):
    put(WWW / f"{n}.min.js", rjsmin.jsmin(read(WWW / f"{n}.js")))

# 3. empreintes : d'abord les fichiers cités, puis ceux qui les citent
attr = re.compile(r'\b(src|href|data-src|content|poster)="([^"]+)"')
srcset = re.compile(r'\bsrcset="([^"]+)"')
cssurl = re.compile(r'url\((["\']?)([^)"\']+)\1\)')
jsstr = re.compile(r'(["\'`])((?:\.\./)*(?:images|covers|fonts)/[^"\'`?]+\.(?:webp|png|jpe?g|svg|gif))(?:\?v=[0-9a-f]{8})?\1')

for f in sorted(WWW.glob("*.css")):
    put(f, cssurl.sub(lambda m: f"url({m.group(1)}{versioned(m.group(2), f.parent)}{m.group(1)})", current(f)))
for f in sorted(WWW.rglob("*.webmanifest")):
    man = json.loads(current(f))
    for ic in man.get("icons", []):
        ic["src"] = versioned(ic["src"], f.parent)
    put(f, json.dumps(man, ensure_ascii=False))
for f in (WWW / "data.min.js", WWW / "grimoire.min.js", WWW / "pages.min.js"):
    put(f, jsstr.sub(lambda m: f"{m.group(1)}{versioned(m.group(2), WWW)}{m.group(1)}", current(f)))
for f in sorted(WWW.rglob("*.html")):
    d = f.parent
    s = current(f)
    s = attr.sub(lambda m: f'{m.group(1)}="{versioned(m.group(2), d)}"', s)
    s = srcset.sub(lambda m: 'srcset="' + ", ".join(
        " ".join([versioned(p.split()[0], d)] + p.split()[1:]) for p in m.group(1).split(",")) + '"', s)
    s = cssurl.sub(lambda m: f"url({m.group(1)}{versioned(m.group(2), d)}{m.group(1)})", s)
    put(f, s)

# 4. service worker : fichiers du patcher mis en cache, et nom du cache tiré de leurs empreintes
sw = WWW / "sw.js"
s = current(sw)
s = re.sub(r'"(/[^"?]+\.(?:css|js|woff2|svg|wasm))\?v=[0-9a-f]{8}"', lambda m: '"' + versioned(m.group(1), WWW) + '"', s)
pages = "|".join(fingerprint(WWW / n) for n in ("site.min.css", "grimoire.min.js", "pages.min.js", "data.min.js"))
base = re.sub(r'const CACHE = "[^"]*"', "", s)
s = re.sub(r'const CACHE = "[^"]*"', 'const CACHE = "grimoire-' + hashlib.sha1((base + pages).encode()).hexdigest()[:8] + '"', s, count=1)
put(sw, s)

for key, data in _pending.items():
    if not key.exists() or key.read_bytes() != data:
        changed.append(key.relative_to(WWW.resolve()).as_posix())
        if not CHECK:
            key.write_bytes(data)
changed.sort()
if CHECK:
    if changed:
        print("À refaire avec « python tools/finition.py » :", *changed, sep="\n  ")
        sys.exit(1)
    print("Finition à jour.")
else:
    print(f"{len(changed)} fichier(s) mis à jour" + (" :\n  " + "\n  ".join(changed) if changed else "."))
