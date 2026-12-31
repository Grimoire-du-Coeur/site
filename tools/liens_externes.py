"""Vérifie les liens externes (http/https) du site : lesquels sont morts ?
python tools/liens_externes.py            → affiche le rapport Markdown
python tools/liens_externes.py --issue    → crée / met à jour / ferme l'issue GitHub « Liens externes morts »
                                            (variables GITHUB_TOKEN et GITHUB_REPOSITORY)
Sont scannés : les pages *.html, data.js et les liens de boutiques de www/prix.json.
Mort = 404, 410, ou erreur DNS / connexion après 2 essais.
Délai dépassé ou connexion coupée par le site = « à vérifier à la main » (souvent un anti-robot).
Lien de boutique redirigé hors de la fiche produit (accueil de la boutique, etc.) = « redirigé ».
Page de recherche de boutique (/search/) = « à vérifier à la main » (ce n'est pas une fiche produit).
403 / 429 / 5xx = « à vérifier à la main » (anti-bot ou panne passagère), jamais compté mort.
Bibliothèque standard uniquement."""
import argparse
import json
import os
import re
import socket
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit

WWW = Path(__file__).resolve().parent.parent / "www"
HOTE_SITE = "personalegrimoireducoeur.fr"
TITRE_ISSUE = "Liens externes morts"
ETIQUETTE = "liens-morts"
TIMEOUT = 15
PARALLELE = 8
ESSAIS = 2
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
# Adresses techniques (espaces de noms, schémas) : ce ne sont pas de vrais liens
IGNORES = ("www.w3.org", "schema.org", "localhost", "127.0.0.1", "example.com", "example.org")
BOUTIQUES = ("steam", "playstation", "xbox", "switch", "switch2")
URL_RE = re.compile(r'https?://[^\s"\'<>\\\]}`]+')


def nettoyer(u):
    u = re.sub(r"&(quot|#39|apos|lt|gt)\b.*$", "", u).replace("&amp;", "&")
    u = u.rstrip(".,;:!?")
    # une parenthèse fermante en trop appartient à la phrase, pas à l'adresse
    while u.endswith(")") and u.count(")") > u.count("("):
        u = u[:-1].rstrip(".,;:!?")
    return u


def extraire():
    """Renvoie {url: set(pages du site où elle apparaît)}."""
    trouves = {}
    fichiers = sorted(WWW.rglob("*.html")) + [WWW / "data.js"]
    for f in fichiers:
        if not f.exists():
            continue
        rel = f.relative_to(WWW).as_posix()
        if rel == "data.js":
            page = "data.js (catalogue)"
        else:
            page = "/" + re.sub(r"index\.html$", "", rel)
        texte = f.read_text(encoding="utf-8", errors="replace")
        for m in URL_RE.findall(texte):
            u = nettoyer(m)
            hote = (urlsplit(u).hostname or "").lower()
            if not hote or hote == HOTE_SITE or hote.endswith("." + HOTE_SITE):
                continue
            if hote in IGNORES:
                continue
            trouves.setdefault(u.split("#")[0], set()).add(page)
    for u, labels in liens_prix().items():
        trouves.setdefault(u, set()).update(labels)
    return trouves


def _lire_prix():
    """Renvoie [(slug, boutique, url)] lus dans www/prix.json ; fichier absent ou illisible : []."""
    f = WWW / "prix.json"
    if not f.exists():
        return []
    try:
        jeux = json.loads(f.read_text(encoding="utf-8"))["jeux"]
        sortie = []
        for slug, boutiques in jeux.items():
            for b, infos in boutiques.items():
                if isinstance(infos, dict) and isinstance(infos.get("url"), str):
                    sortie.append((slug, b, infos["url"]))
        return sortie
    except (ValueError, KeyError, TypeError, AttributeError, OSError) as e:
        print(f"Avertissement : prix.json illisible ou de forme inattendue ({e.__class__.__name__}: {e}), ignoré.",
              file=sys.stderr)
        return []


def liens_prix():
    """Renvoie {url: set(labels « prix.json (slug, boutique) »)} pour les liens de boutiques de prix.json."""
    trouves = {}
    for slug, b, url in _lire_prix():
        u = nettoyer(url)
        hote = (urlsplit(u).hostname or "").lower()
        if not hote or hote == HOTE_SITE or hote.endswith("." + HOTE_SITE) or hote in IGNORES:
            continue
        trouves.setdefault(u.split("#")[0], set()).add(f"prix.json ({slug}, {b})")
    return trouves


def liens_boutiques():
    """Ensemble des liens de boutiques : ceux de prix.json et les `stores` de data.js dont l'icône est une boutique."""
    urls = set(liens_prix())
    f = WWW / "data.js"
    if f.exists():
        try:
            raw = f.read_bytes().decode("utf-8")
            for e in json.loads(raw[raw.index("["):raw.rindex("]") + 1]):
                for st in e.get("stores") or []:
                    if st.get("icon") in BOUTIQUES and isinstance(st.get("url"), str):
                        urls.add(nettoyer(st["url"]).split("#")[0])
        except (ValueError, TypeError, AttributeError) as e:
            print(f"Avertissement : data.js illisible ({e}), boutiques de data.js ignorées.", file=sys.stderr)
    return urls


def cle_produit(url):
    """Identifiant de la fiche : /app/<chiffres> pour Steam, sinon dernier segment du chemin, en minuscules."""
    chemin = urlsplit(url).path
    m = re.search(r"/app/\d+", chemin)
    if m:
        return m.group(0)
    segments = [x for x in chemin.split("/") if x]
    return segments[-1].lower() if segments else ""


def hors_fiche(url, final):
    """Vrai si l'adresse finale ne contient plus la clé du produit (redirection vers l'accueil, etc.)."""
    if not final:
        return False
    return cle_produit(url) not in final.lower()


def requete(url, methode):
    req = urllib.request.Request(url, method=methode, headers={
        "User-Agent": UA, "Accept": "text/html,*/*;q=0.8", "Accept-Language": "fr,en;q=0.8"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            return r.status, None, r.geturl()
    except urllib.error.HTTPError as e:
        return e.code, None, None
    except (urllib.error.URLError, socket.timeout, TimeoutError, ConnectionError, OSError) as e:
        return None, str(getattr(e, "reason", e)), None
    except Exception as e:  # URL mal formée, etc.
        return None, str(e), None


def tester(url, boutique=False):
    """Renvoie (categorie, détail) avec categorie dans ok / mort / manuel / redirige.
    boutique=True : lien de boutique, dont la redirection hors de la fiche produit est signalée."""
    if boutique and "/search/" in urlsplit(url).path.lower():
        return "manuel", "page de recherche, pas une fiche produit"
    detail = ""
    for _ in range(ESSAIS):
        code, err, final = requete(url, "HEAD")
        if code in (403, 405, 400, 429, 501, 503) or (code and code >= 500):
            code, err, final = requete(url, "GET")
        if code is None:
            detail = "erreur : " + (err or "inconnue")
            continue  # nouvel essai
        if code in (404, 410):
            return "mort", f"HTTP {code}"
        if code < 400:
            if boutique and hors_fiche(url, final):
                return "redirige", f"redirigé vers {final}"
            return "ok", f"HTTP {code}"
        return "manuel", f"HTTP {code}"
    # erreurs de connexion répétées
    if re.search(r"timed out|timeout|closed connection|connection reset|10054", detail, re.I):
        return "manuel", detail  # lenteur ou connexion coupée par le site : on ne conclut pas
    return "mort", detail


def rapport(total, morts, manuels, redirigees=(), prix_urls=()):
    """prix_urls : les liens de boutiques de prix.json, pour la ligne de synthèse des boutiques."""
    prix = set(prix_urls)
    L = ["# Liens externes", "",
         f"{total} liens externes testés : {len(morts)} morts, {len(manuels)} à vérifier à la main.",
         f"Boutiques (prix.json) : {len(prix)} liens testés, {sum(1 for x in morts if x[0] in prix)} morts, "
         f"{sum(1 for x in redirigees if x[0] in prix)} redirigés hors de la fiche, "
         f"{sum(1 for x in manuels if x[0] in prix)} à vérifier à la main.", ""]
    L.append("## Liens morts")
    L.append("")
    if not morts:
        L.append("Aucun lien mort.")
    for u, detail, pages in morts:
        L.append(f"- {u} ({detail})")
        L.append("  - présent sur : " + ", ".join(sorted(pages)))
    L += ["", "## Boutiques : liens redirigés hors de la fiche", ""]
    if not redirigees:
        L.append("Aucun.")
    for u, detail, pages in redirigees:
        L.append(f"- {u} ({detail})")
        L.append("  - présent sur : " + ", ".join(sorted(pages)))
    L += ["", "## À vérifier à la main", "",
          "Ces sites refusent souvent les robots (403/429) ou ont répondu lentement : "
          "ouvre-les dans un navigateur pour être sûr.", ""]
    if not manuels:
        L.append("Aucun.")
    for u, detail, pages in manuels:
        L.append(f"- {u} ({detail}) : " + ", ".join(sorted(pages)))
    return "\n".join(L) + "\n"


def api(methode, chemin, corps=None):
    dep = os.environ["GITHUB_REPOSITORY"]
    req = urllib.request.Request(
        f"https://api.github.com/repos/{dep}{chemin}", method=methode,
        data=json.dumps(corps).encode() if corps is not None else None,
        headers={"Authorization": "Bearer " + os.environ["GITHUB_TOKEN"],
                 "Accept": "application/vnd.github+json", "User-Agent": "liens-externes",
                 "X-GitHub-Api-Version": "2022-11-28"})
    with urllib.request.urlopen(req, timeout=30) as r:
        txt = r.read().decode()
        return json.loads(txt) if txt else None


def gerer_issue(morts, texte, redirigees=()):
    if not (os.environ.get("GITHUB_TOKEN") and os.environ.get("GITHUB_REPOSITORY")):
        sys.exit("--issue demande GITHUB_TOKEN et GITHUB_REPOSITORY.")
    ouvertes = api("GET", f"/issues?state=open&labels={ETIQUETTE}&per_page=100")
    existante = next((i for i in ouvertes if i["title"] == TITRE_ISSUE and "pull_request" not in i), None)
    if morts or redirigees:
        corps = texte + "\n_Mis à jour automatiquement chaque lundi._\n"
        if existante:
            api("PATCH", f"/issues/{existante['number']}", {"body": corps})
            print(f"Issue #{existante['number']} mise à jour.")
        else:
            try:
                api("POST", "/labels", {"name": ETIQUETTE, "color": "d93f0b",
                                        "description": "Liens externes à corriger"})
            except urllib.error.HTTPError:
                pass  # l'étiquette existe déjà
            i = api("POST", "/issues", {"title": TITRE_ISSUE, "body": corps, "labels": [ETIQUETTE]})
            print(f"Issue #{i['number']} créée.")
    elif existante:
        n = existante["number"]
        api("POST", f"/issues/{n}/comments", {"body": "Plus aucun lien mort ni redirigé au dernier contrôle. Je ferme l'issue."})
        api("PATCH", f"/issues/{n}", {"state": "closed", "state_reason": "completed"})
        print(f"Issue #{n} fermée.")
    else:
        print("Aucun lien mort ni redirigé, aucune issue ouverte.")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--issue", action="store_true", help="créer / mettre à jour / fermer l'issue GitHub")
    a = ap.parse_args()
    liens = extraire()
    print(f"{len(liens)} liens externes uniques à tester...", file=sys.stderr)
    urls = sorted(liens)
    boutiques = liens_boutiques()
    with ThreadPoolExecutor(PARALLELE) as ex:
        res = list(ex.map(lambda u: tester(u, u in boutiques), urls))
    morts = [(u, d, liens[u]) for u, (c, d) in zip(urls, res) if c == "mort"]
    manuels = [(u, d, liens[u]) for u, (c, d) in zip(urls, res) if c == "manuel"]
    redirigees = [(u, d, liens[u]) for u, (c, d) in zip(urls, res) if c == "redirige"]
    texte = rapport(len(urls), morts, manuels, redirigees, liens_prix())
    sys.stdout.reconfigure(encoding="utf-8")
    print(texte)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write(texte)
    if a.issue:
        gerer_issue(morts, texte, redirigees)


if __name__ == "__main__":
    main()
