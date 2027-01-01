"""Récupère les articles validés sur la page /ecrire/ et en fait des fichiers tools/actualites/*.html.

Lancé par .github/workflows/articles.yml. Le Worker (worker/compte/articles.js) n'envoie que des blocs de texte :
tout est revérifié ici, échappé, et chaque image est réencodée en WebP. Aucun HTML reçu n'est recopié.

python tools/articles_site.py [adresse]   → écrit ce qui a changé (rien si tout est à jour)
Ensuite : actualites.py, images_partage.py, finition.py, sitemap.py, finition.py.
"""
import html
import io
import json
import re
import sys
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

RACINE = Path(__file__).resolve().parent.parent
WWW = RACINE / "www"
SRC = RACINE / "tools" / "actualites"
API = "https://personalegrimoireducoeur.fr/api/compte/articles/publies"
SLUG = re.compile(r"[a-z0-9][a-z0-9-]{1,79}")
IMAGE = re.compile(r"images/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.webp")
LARGEUR = 1600
e = lambda s: html.escape(s, quote=True)
ligne = lambda s, n=300: re.sub(r"[\x00-\x1f\x7f\u2028\u2029]+", " ", s if isinstance(s, str) else "").strip()[:n]


def telecharger(url, maxi):
    demande = urllib.request.Request(url, headers={"User-Agent": "grimoire-robot", "Accept": "*/*"})
    with urllib.request.urlopen(demande, timeout=30) as r:
        b = r.read(maxi + 1)
    if len(b) > maxi:
        raise ValueError(f"trop lourd : {url}")
    return b


def en_webp(octets, dest, largeur):
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = 50_000_000
    im = Image.open(io.BytesIO(octets), formats=("WEBP", "JPEG", "PNG")).convert("RGB")
    if im.width > largeur:
        im = im.resize((largeur, round(im.height * largeur / im.width)), Image.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, "WEBP", quality=80, method=6)


def lien(u):
    """adresse à écrire dans la page, ou rien si elle n'est pas sûre ou ne mène nulle part"""
    if not isinstance(u, str) or re.search(r"[\s\"'<>\\|\x00-\x1f]", u):
        return ""
    p = urlsplit(u)
    if u.startswith("/") and not u.startswith("//"):
        cible = (WWW / p.path.lstrip("/")).resolve()
        if not cible.is_relative_to(WWW) or not (cible.is_file() or (cible / "index.html").is_file()):
            return ""
        return "../../" + u.lstrip("/")
    return u if p.scheme in ("http", "https") and p.hostname and "@" not in p.netloc else ""


def texte(morceaux):
    r = ""
    for m in morceaux if isinstance(morceaux, list) else []:
        x = e(re.sub(r"[\x00-\x1f\x7f\u2028\u2029]+", " ", str(m.get("x", ""))))
        if m.get("i") is True:
            x = f"<em>{x}</em>"
        if m.get("b") is True:
            x = f"<strong>{x}</strong>"
        u = lien(m.get("l"))
        if u:
            x = f'<a href="{e(u)}">{x}</a>' if u.startswith("../") else f'<a href="{e(u)}" target="_blank" rel="noopener noreferrer">{x}</a>'
        r += x
    return r.strip()


class Article:
    def __init__(self, a, api):
        self.a, self.api, self.c = a, api, a["contenu"]
        if not SLUG.fullmatch(a["slug"]) or not re.fullmatch(r"20\d\d-[01]\d-[0-3]\d", a["date"]) or not re.fullmatch(r"[a-z0-9]{12}", a["id"]):
            raise ValueError("adresse ou date refusée")

    def image(self, src):
        """chemin d'une image du site ; une image envoyée depuis l'éditeur est téléchargée une seule fois"""
        m = re.fullmatch(r"envoi:(\d{1,4})", src if isinstance(src, str) else "")
        if m:
            rel = f"images/actualites/{self.a['slug']}/photo-{m[1]}.webp"
            if not (WWW / rel).is_file():
                en_webp(telecharger(f"{self.api}/{self.a['id']}/{m[1]}", 2_000_000), WWW / rel, LARGEUR)
            return rel
        return src if isinstance(src, str) and IMAGE.fullmatch(src) and (WWW / src).is_file() else ""

    def figure(self, b):
        from actualites import taille
        src = self.image(b.get("src"))
        if not src:
            return ""
        l, h = taille(WWW / src)
        leg = ligne(b.get("legende"))
        return (f'<figure><img src="../../{src}" alt="{e(ligne(b.get("alt")))}" width="{l}" height="{h}" loading="lazy">'
                + (f"<figcaption>{e(leg)}</figcaption>" if leg else "") + "</figure>")

    def bloc(self, b):
        t = b.get("t")
        if t in ("p", "h2", "h3"):
            x = texte(b.get("c"))
            return f"<{t}>{x}</{t}>" if x else ""
        if t in ("ul", "ol", "citation"):
            l = [x for x in map(texte, b.get("l") or []) if x]
            if t == "citation":
                return "<blockquote>" + "".join(f"<p>{x}</p>" for x in l) + "</blockquote>" if l else ""
            return f"<{t}>\n" + "\n".join(f"<li>{x}</li>" for x in l) + f"\n</{t}>" if l else ""
        if t == "image":
            return self.figure(b)
        if t == "code":
            avant, apres = ligne(b.get("avant")), ligne(b.get("apres"))
            return ('<div class="article-code">' + (f"<p>{e(avant)}</p>" if avant else "") + f'<strong>{e(ligne(b.get("code"), 60))}</strong>'
                    + (f"<p>{e(apres)}</p>" if apres else "") + "</div>")
        if t == "video" and re.fullmatch(r"[\w-]{11}", b.get("yt", ""), re.A):
            yt, vignette = b["yt"], WWW / "images" / "videos" / f"{b['yt']}.webp"
            if not vignette.is_file():
                en_webp(telecharger(f"https://i.ytimg.com/vi/{yt}/hqdefault.jpg", 2_000_000), vignette, 480)
            return (f'<div class="videos"><a href="https://www.youtube.com/watch?v={yt}" data-yt="{yt}" target="_blank" rel="noopener noreferrer"><div class="thumb">'
                    f'<img src="../../images/videos/{yt}.webp" alt="" loading="lazy" width="480" height="360"></div><span>{e(ligne(b.get("titre")) or "Voir la vidéo")}</span></a></div>')
        return ""

    def corps(self):
        r, blocs, i = [], self.c["blocs"], 0
        while i < len(blocs):
            b, suivant = blocs[i], blocs[i + 1] if i + 1 < len(blocs) else {}
            if all(x.get("t") == "image" and x.get("moitie") is True for x in (b, suivant)):
                r.append('<div class="article-paire">\n' + self.figure(b) + "\n" + self.figure(suivant) + "\n</div>")
                i += 2
                continue
            x = self.bloc(b)
            r.append(("\n" if b.get("t") == "h2" and r else "") + x if x else "")
            i += 1
        return "\n".join(x for x in r if x)

    def fichier(self):
        c = self.c
        image = self.image(c["image"])
        if not image:
            raise ValueError("image principale introuvable")
        tete = [("titre", ligne(c["titre"], 120)), ("resume", ligne(c["resume"])), ("image", image), ("credit", ligne(c["credit"], 150)),
                ("sujet", ligne(c["sujet"], 60)), ("auteur", ligne(self.a["auteur"], 80))]
        for s in c["sources"]:
            nom, url = ligne(s["nom"], 100).replace("|", "/"), lien(s["url"])
            tete.append(("source", f"{nom} | {url}" if url.startswith("http") else nom))
        fiches = [s for s in c["fiches"] if SLUG.fullmatch(s) and (WWW / "jeux" / s / "index.html").is_file()]
        if fiches:
            tete.append(("fiches", ", ".join(fiches)))
        tete.append(("editeur", self.a["id"]))
        return "\n".join(f"{k}: {v}" for k, v in tete) + "\n---\n" + self.corps() + "\n"


def connu(slug):
    l = [f for f in SRC.glob("*.html") if f.stem[11:] == slug]
    return l[0] if l else None


def main():
    api = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else API
    recu = json.loads(telecharger(api, 20_000_000))
    change, soucis = [], []
    for a in recu["articles"]:
        nom = str(a.get("slug"))[:80]
        try:
            art = Article(a, api)
            f = connu(a["slug"])
            ancien = f.read_text(encoding="utf-8").replace("\r\n", "\n") if f else ""
            # un article écrit à la main n'est remplacé que s'il a été repris exprès dans l'éditeur
            if f and not a.get("importe") and f"\nediteur: {a['id']}\n" not in ancien:
                raise ValueError("un autre article a déjà cette adresse")
            neuf = art.fichier()
            if neuf != ancien:
                f = f or SRC / f"{a['date']}-{a['slug']}.html"
                f.write_text(neuf, encoding="utf-8", newline="\n")
                change.append(nom)
        except Exception as x:  # un article raté n'empêche pas les autres
            soucis.append(f"{nom} : {type(x).__name__} {x}")
    for a in recu["retires"]:
        f = connu(a["slug"]) if SLUG.fullmatch(str(a.get("slug"))) else None
        if not f:
            continue
        s = f.read_text(encoding="utf-8").replace("\r\n", "\n")
        if "\nbrouillon: oui\n" not in s.partition("\n---\n")[0] + "\n":
            f.write_text(s.replace("\n---\n", "\nbrouillon: oui\n---\n", 1), encoding="utf-8", newline="\n")
            (WWW / "images" / "og" / f"actu-{a['slug']}.jpg").unlink(missing_ok=True)
            plan = WWW / "sitemap.xml"
            x = plan.read_bytes().decode("utf-8")
            adresse = re.escape(f"<loc>https://personalegrimoireducoeur.fr/actualites/{a['slug']}/</loc>")
            plan.write_bytes(re.sub(r"[ \t]*<url>(?:(?!</url>).)*?" + adresse + r".*?</url>\r?\n?", "", x, flags=re.S).encode("utf-8"))
            change.append(a["slug"] + " (retiré)")
    print(f"{len(change)} article(s) changé(s)" + (" : " + ", ".join(change) if change else "."))
    for s in soucis:
        print("::error::Article pas publié. " + re.sub(r"[\r\n%]+", " ", s))
    sys.exit(1 if soucis and not change else 0)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
