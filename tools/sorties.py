"""Dernières nouvelles du site, tenues à jour toutes seules.

1. Lit les versions du patch Persona 2 publiées sur GitHub.
   Le patch est la version la plus récente qui a un fichier .xdelta ; le pack HD est la plus récente qui a un
   HD*.zip. Une version qui n'a que le pack HD n'est pas une version du patch : elle n'apparaît ni dans
   ol.releases ni dans la frise des notes de version, elle ne fait que déplacer le lien HD.
2. Reporte la dernière dans le HTML (ce que lisent Google et les IA, sans attendre le JavaScript) :
   page du patch (version, date, taille, lien, données structurées), liens .xdelta et pack HD du site.
3. Ajoute aux notes de version (p2is/patch-notes.html) les versions qui n'y sont pas encore.
4. Écrit le bandeau de nouveautés de l'accueil : dernière version du patch, dernière version du site
   (changelog.html), plus grosse promo du moment (prix.json).

Lancé quatre fois par jour par le robot des prix (.github/workflows/prix.yml).
python tools/sorties.py            → GitHub puis mise à jour des pages
python tools/sorties.py --hors-ligne → sans GitHub, avec la dernière liste gardée (tools/sorties.json)
"""
import datetime as dt
import html
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
WWW = RACINE / "www"
CACHE = RACINE / "tools" / "sorties.json"
DEPOT = "Grimoire-du-Coeur/P2-IS-FR-PSP"
MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]
BOUTIQUES = {"steam": "Steam", "playstation": "PlayStation", "xbox": "Xbox", "switch": "Switch"}
e_ = html.escape


# ---------- GitHub ----------
def versions():
    if "--hors-ligne" not in sys.argv:
        req = urllib.request.Request(f"https://api.github.com/repos/{DEPOT}/releases?per_page=100",
                                     headers={"Accept": "application/vnd.github+json", "User-Agent": "grimoire-sorties"})
        jeton = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
        if jeton:
            req.add_header("Authorization", f"Bearer {jeton}")
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                brut = json.load(r)
            garde = [{"tag": v["tag_name"], "nom": v.get("name") or v["tag_name"], "date": v["published_at"], "url": v["html_url"],
                      "notes": v.get("body") or "", "fichiers": [{"nom": a["name"], "url": a["browser_download_url"], "taille": a["size"],
                                                                 "dl": a["download_count"]} for a in v.get("assets", [])]}
                     for v in brut if not v.get("draft")]
            CACHE.write_text(json.dumps(garde, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
            return garde
        except Exception as ex:  # GitHub injoignable : on garde la dernière liste connue
            print(f"GitHub injoignable ({ex}) : liste gardée.")
    return json.loads(CACHE.read_text(encoding="utf-8"))


def libelle(tag):
    return re.sub(r"^v\.?", "v", tag).replace("-beta", " bêta")


def choisir(tout):
    """Choix pur (sans entrée-sortie) des versions à mettre en avant."""
    tri = sorted(tout, key=lambda v: v["date"], reverse=True)
    vs = [v for v in tri if fichier(v, r"\.xdelta$")]
    der = vs[0] if vs else None
    x = fichier(der, r"\.xdelta$") if der else None
    hd = next((fichier(v, r"HD.*\.zip$") for v in tri if fichier(v, r"HD.*\.zip$")), None)
    dl = sum(a["dl"] for v in tout for a in v["fichiers"] if a["nom"].lower().endswith(".xdelta"))
    return {"tri": tri, "vs": vs, "der": der, "x": x, "hd": hd, "dl": dl}


def _texte(t):
    t = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", t)
    t = t.replace("`", "").replace("**", "")
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?!\w)", r"\1", t)
    return re.sub(r"\s+", " ", t).strip()


def titre(v):
    """Résumé d'une version, tiré de ses données (nom, puis notes) ; « » si rien d'exploitable.
    « v1.0 – Patch FR (V1 - Profils, écran du nom…) » → « Profils, écran du nom… »"""
    m = re.search(r"\(([^()]*)\)\s*$", v["nom"])
    if m:
        dedans = m.group(1)
        if " - " in dedans:
            return dedans.split(" - ", 1)[1].strip()
        if dedans.strip() and not re.match(r"^(hotfix\s+)?b[êe]ta$", dedans.strip(), re.I):
            return dedans.strip()
    for ligne in v.get("notes", "").replace("\r\n", "\n").split("\n"):
        s = ligne.strip()
        if not s or s == "---" or s.startswith("#") or re.match(r"[*-]\s+", s):
            continue
        t = _texte(s)
        if not t or t.endswith(":"):
            continue
        fin = re.search(r"[.!?](?=\s|$)", t)
        if fin:
            t = t[:fin.end()]
        if len(t) > 140:
            t = t[:140].rsplit(" ", 1)[0].rstrip(" ,;:.") + "…"
        return t
    return ""


def date_fr(iso, annee=True):
    d = dt.datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return f"{d.day} {MOIS[d.month - 1]}" + (f" {d.year}" if annee else "")


def fichier(v, motif):
    return next((a for a in v["fichiers"] if re.search(motif, a["nom"], re.I)), None)


# ---------- texte des notes (Markdown de GitHub → HTML) ----------
def en_ligne(t):
    t = e_(t, quote=False)
    t = re.sub(r"`([^`]+)`", r"<code>\1</code>", t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?!\w)", r"<em>\1</em>", t)
    t = re.sub(r"\[([^\]]+)\]\((https?://[^)\s]+)\)", r'<a href="\2" target="_blank" rel="noopener noreferrer">\1</a>', t)
    return t


def notes_html(md):
    out, liste, para = [], [], []
    def vider():
        if para:
            out.append("<p>" + en_ligne(" ".join(para)) + "</p>"); para.clear()
        if liste:
            out.append("<ul>" + "".join(f"<li>{en_ligne(x)}</li>" for x in liste) + "</ul>"); liste.clear()
    for ligne in md.replace("\r\n", "\n").split("\n"):
        s = ligne.strip()
        if not s or s == "---":
            vider(); continue
        h = re.match(r"#{1,6}\s+(.*?)\s*:?\s*$", s)
        if h:
            vider()
            if h.group(1).lower() != "description":
                out.append(f"<h4>{en_ligne(h.group(1))}</h4>")
            continue
        li = re.match(r"[*-]\s+(.*)", s)
        if li:
            if para:
                vider()
            liste.append(li.group(1)); continue
        if liste:
            vider()
        para.append(s)
    vider()
    return out


def entree_notes(v, derniere):
    blocs = notes_html(v["notes"])
    resume = next((b for b in blocs if b.startswith("<p>")), "")
    fich = ", ".join(f'<a href="{a["url"]}">{e_(a["nom"])}</a>' for a in v["fichiers"])
    return (f'        <li id="{v["tag"].replace(".", "-")}">\n'
            f'          <div class="when"><b>{libelle(v["tag"])}</b><time datetime="{v["date"][:10]}">{date_fr(v["date"])}</time>'
            + ('<span class="latest">Dernière version</span>' if derniere else "") + '</div>\n'
            f'          <div class="body">\n            <h3>{e_(titre(v) or v["nom"])}</h3>\n            {resume}\n'
            f'            <p>Fichiers : {fich}. <a href="{v["url"]}" target="_blank" rel="noopener noreferrer">Page de la version sur GitHub</a></p>\n'
            f'            <details><summary>Lire toutes les notes</summary><div class="more">' + "\n".join(blocs) + '</div></details>\n'
            '          </div>\n        </li>\n')


# ---------- pages ----------
def ecrire(rel, fn):
    p = WWW / rel
    raw = p.read_bytes().decode("utf-8")
    nl = "\r\n" if "\r\n" in raw else "\n"
    s = raw.replace("\r\n", "\n")
    neuf = fn(s)
    if neuf != s:
        p.write_bytes(neuf.replace("\n", nl).encode("utf-8"))
        print(f"  {rel}")


def main():
    c = choisir(versions())
    vs, der, x, hd, dl = c["vs"], c["der"], c["x"], c["hd"], c["dl"]
    if not vs:
        return
    lib = libelle(der["tag"])
    print(f"Dernière version du patch : {lib} ({der['date'][:10]})")

    def release(s):
        s = re.sub(r'(<[^>]*data-release="version"[^>]*>)[^<]*', lambda m: m.group(1) + lib, s)
        s = re.sub(r'(<[^>]*data-release="date"[^>]*>)[^<]*', lambda m: m.group(1) + date_fr(der["date"]), s)
        s = re.sub(r'(<[^>]*data-release="downloads"[^>]*>)[^<]*', lambda m: m.group(1) + f"{dl:,}".replace(",", " "), s)
        if x:
            s = re.sub(r'(<[^>]*data-release="size"[^>]*>)[^<]*', lambda m: m.group(1) + f"{round(x['taille'] / 1048576)} Mo", s)
            s = re.sub(r'(<a [^>]*data-release="link"[^>]*href=")[^"]*', lambda m: m.group(1) + x["url"], s)
        return s

    def liens(s):
        if x:
            s = re.sub(rf"https://github\.com/{DEPOT}/releases/download/[^\"'\s<]+?\.xdelta", x["url"], s)
        if hd:
            s = re.sub(rf"https://github\.com/{DEPOT}/releases/download/[^\"'\s<]+?HD[^\"'\s<]*?\.zip", hd["url"], s)
        return s

    def p2is(s):
        s = liens(release(s))
        s = re.sub(r'"softwareVersion": "[^"]*"', f'"softwareVersion": "{der["tag"]}"', s)
        s = re.sub(r'"datePublished": "[^"]*"', f'"datePublished": "{der["date"][:10]}"', s, count=1)
        s = re.sub(r"\(v[\d.]+(?: bêta)?\)", f"({lib})", s)
        # les quatre dernières versions et leur nombre
        s = re.sub(r"(<p class=\"lp-releases\"><b>)\d+(</b>)", lambda m: m.group(1) + str(len(vs)) + m.group(2), s)
        def entree(v):
            dernier = v is der
            marque = '<a class="rel-latest" href="#telecharger">Dernière version : la télécharger</a>' if dernier else ""
            resume = titre(v)
            cls = ' class="is-latest"' if dernier else ""
            return (f'          <li{cls}><time datetime="{v["date"][:10]}">{date_fr(v["date"])}</time>'
                    f'<span class="rel-head"><a href="patch-notes.html#{v["tag"].replace(".", "-")}">{libelle(v["tag"])}</a>{marque}</span>'
                    + (f"<p>{e_(resume)}</p>" if resume else "") + "</li>")
        lis = "\n".join(entree(v) for v in vs[:4])
        s = re.sub(r'(<ol class="releases">\n).*?(\n        </ol>)', lambda m: m.group(1) + lis + m.group(2), s, flags=re.S)
        return s
    ecrire("p2is/index.html", p2is)

    def notes(s):
        s = release(s)
        s = re.sub(r"(de la première bêta jouable de juillet 2026 à la )v[\d.]+(?: bêta)?", lambda m: m.group(1) + lib, s)
        manque = [v for v in vs if f'<li id="{v["tag"].replace(".", "-")}">' not in s]
        if manque:
            s = s.replace('<span class="latest">Dernière version</span>', "")
            debut = s.index("<ol class=\"timeline\" data-releases>") + len("<ol class=\"timeline\" data-releases>")
            s = s[:debut] + "\n" + "".join(entree_notes(v, v is der) for v in manque).rstrip("\n") + s[debut:]
        return s
    ecrire("p2is/patch-notes.html", notes)

    for f in sorted(WWW.rglob("*.html")):
        rel = f.relative_to(WWW).as_posix()
        if rel not in ("p2is/index.html", "p2is/patch-notes.html"):
            ecrire(rel, liens)

    # ---------- bandeau de l'accueil ----------
    maintenant = dt.datetime.now(dt.timezone.utc)
    age = lambda iso: (maintenant - dt.datetime.fromisoformat(iso.replace("Z", "+00:00"))).days
    items = []
    stable = re.match(r"v?(\d+)\.(\d+)", der["tag"])
    if "beta" not in der["tag"] and stable and stable.group(2) == "0":
        txt = f"La {lib} est sortie : jouable en français du début à la fin"
    else:
        t = titre(der)
        txt = f"Patch {lib} : {t[:1].lower() + t[1:]}" if t else f"Patch {lib}"
    items.append(("p2is/#telecharger", "Persona 2", txt, age(der["date"]) <= 14))

    ch = (WWW / "changelog.html").read_text(encoding="utf-8")
    m = re.search(r'<li id="([^"]+)">\s*<div class="when"><b>([^<]+)</b><time datetime="([^"]+)".*?<h3>(.*?)</h3>', ch, re.S)
    if m:
        items.append((f"changelog.html#{m.group(1)}", "Le site", f"{m.group(2)} : {html.unescape(m.group(4))}", age(m.group(3) + "T12:00:00Z") <= 7))

    # dernier article publié (tools/actualites/AAAA-MM-JJ-slug.html), pendant un mois
    for f in sorted((Path(__file__).resolve().parent / "actualites").glob("20*.html"), reverse=True):
        tete = f.read_text(encoding="utf-8").split("\n---", 1)[0]
        nom, brouillon = re.search(r"(?m)^titre:\s*(.+)$", tete), re.search(r"(?mi)^brouillon:\s*oui", tete)
        if not nom or brouillon:
            continue
        jours = age(f.stem[:10] + "T12:00:00Z")
        if jours <= 30:
            items.insert(0, (f"actualites/{f.stem[11:]}/", "Actualité", nom[1].strip(), jours <= 14))
        break

    src = (WWW / "data.js").read_text(encoding="utf-8")
    titres = {e["folder_name"]: e["title"] for e in json.loads(src[src.index("["):src.rindex("]") + 1])}
    prix = json.loads((WWW / "prix.json").read_text(encoding="utf-8")).get("jeux", {})
    promos = sorted(((p.get("remise", 0), slug, b, p) for slug, j in prix.items() for b, p in j.items()
                     if p.get("remise") and slug in titres), key=lambda t: (-t[0], titres[t[1]]))
    if promos:
        r, slug, b, p = promos[0]
        items.append(("promos/", "Promo", f"{titres[slug]} à {p['prix']} sur {BOUTIQUES[b]} (-{r} %)", False))
    else:
        items.append(("consoles/switch/", "Catalogue", "Les jeux Atlus en français, console par console", False))

    lis = "\n".join(f'            <li><a class="news-item{" is-new" if neuf else ""}" href="{href}"><span class="news-kind">{e_(k)}</span>'
                    f'<span class="news-text" title="{e_(t)}">{e_(t)}</span></a></li>' for href, k, t, neuf in items)
    ecrire("index.html", lambda s: re.sub(r'(<ul class="hero-news" aria-label="Nouveautés">\n).*?(\n          </ul>)', lambda mm: mm.group(1) + lis + mm.group(2), s, flags=re.S))
    print("Nouveautés à jour.")


if __name__ == "__main__":
    main()
