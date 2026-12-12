"""Rapport Search Console : compare les 14 derniers jours disponibles aux 14 jours d'avant.
python tools/rapport_search_console.py --demo     → faux jeu de données, affiche le Markdown (aucune clé nécessaire)
python tools/rapport_search_console.py            → affiche le rapport (variable GSC_CLE_JSON)
python tools/rapport_search_console.py --issue    → crée en plus l'issue GitHub (GITHUB_TOKEN, GITHUB_REPOSITORY)
Bibliothèques : standard + google-auth + requests (installées par le workflow).
Les données Search Console ont environ 3 jours de retard : la période finit donc à « aujourd'hui - 3 jours »."""
import argparse
import json
import os
import random
import sys
from datetime import date, timedelta

PROPRIETE = "https://personalegrimoireducoeur.fr/"  # propriété « préfixe d'URL », pas sc-domain
PORTEE = "https://www.googleapis.com/auth/webmasters.readonly"
JOURS = 14
RETARD = 3
ETIQUETTE = "search-console"

# Seuils des règles (modifiables ici)
MIN_CLICS_VARIATION = 3        # ignorer les requêtes trop petites pour comparer
MIN_IMPR_TITRE = 100           # « titres à revoir » : au moins 100 impressions
CTR_TITRE = 0.03               # ... et un taux de clic sous 3 %
MIN_IMPR_PRESQUE = 30          # « presque en 1re page » : position 8 à 20
PERTE_POSITION = 2.0           # une page « perd » si sa position recule d'au moins 2 places
MIN_IMPR_PAGE = 50


# ---------- Récupération des données ----------

def periodes(aujourdhui=None):
    fin = (aujourdhui or date.today()) - timedelta(days=RETARD)
    cur = (fin - timedelta(days=JOURS - 1), fin)
    fin_prec = cur[0] - timedelta(days=1)
    prec = (fin_prec - timedelta(days=JOURS - 1), fin_prec)
    return cur, prec


def ouvrir_session():
    from google.oauth2 import service_account
    from google.auth.transport.requests import AuthorizedSession
    info = json.loads(os.environ["GSC_CLE_JSON"])
    cred = service_account.Credentials.from_service_account_info(info, scopes=[PORTEE])
    return AuthorizedSession(cred)


def interroger(session, periode, dimensions):
    """Renvoie {clé: {clics, impr, ctr, pos}}; clé = '' si aucune dimension (totaux)."""
    from urllib.parse import quote
    url = "https://www.googleapis.com/webmasters/v3/sites/%s/searchAnalytics/query" % quote(PROPRIETE, safe="")
    sortie, debut = {}, 0
    while True:
        corps = {"startDate": periode[0].isoformat(), "endDate": periode[1].isoformat(),
                 "dimensions": dimensions, "rowLimit": 5000, "startRow": debut, "dataState": "final"}
        r = session.post(url, json=corps, timeout=60)
        if r.status_code != 200:
            raise SystemExit("Erreur de l'API Search Console (%s) : %s" % (r.status_code, r.text[:300]))
        lignes = r.json().get("rows", [])
        for l in lignes:
            cle = " | ".join(l["keys"]) if dimensions else ""
            sortie[cle] = {"clics": l["clicks"], "impr": l["impressions"], "ctr": l["ctr"], "pos": l["position"]}
        if len(lignes) < 5000 or debut >= 20000:
            return sortie
        debut += 5000


def donnees_reelles():
    cur, prec = periodes()
    s = ouvrir_session()
    return {"cur": cur, "prec": prec,
            "tot": {"cur": interroger(s, cur, []).get("", vide()), "prec": interroger(s, prec, []).get("", vide())},
            "req": {"cur": interroger(s, cur, ["query"]), "prec": interroger(s, prec, ["query"])},
            "page": {"cur": interroger(s, cur, ["page"]), "prec": interroger(s, prec, ["page"])}}


def vide():
    return {"clics": 0, "impr": 0, "ctr": 0.0, "pos": 0.0}


def donnees_demo():
    """Faux jeu de données pour tester la mise en forme sans clé Google."""
    rnd = random.Random(42)
    cur, prec = periodes(date(2026, 12, 11))
    mots = ["persona 3 reload fr", "traduction persona 4 golden", "patch fr persona 5 royal", "iqc persona fr",
            "grimoire du coeur", "persona q2 traduction", "shin megami tensei fr", "devil survivor fr patch",
            "persona 3 portable fr", "guide ppsspp persona", "etrian odyssey fr", "catherine full body fr",
            "metaphor refantazio vf", "persona 5 strikers fr", "traduction jeux ps vita", "persona 2 eternal punishment fr",
            "nocturne hd fr", "persona 1 psp patch fr", "jack bros fr", "megami tensei gaiden fr"]
    pages = ["https://personalegrimoireducoeur.fr/", "https://personalegrimoireducoeur.fr/jeux/persona-3-reload-fr/",
             "https://personalegrimoireducoeur.fr/jeux/persona-4-golden-fr/", "https://personalegrimoireducoeur.fr/guide-ppsspp/",
             "https://personalegrimoireducoeur.fr/iqc-covers/", "https://personalegrimoireducoeur.fr/faq.html"]

    def serie(cles, mult):
        d = {}
        for c in cles:
            impr = int(rnd.uniform(20, 900) * mult)
            pos = rnd.uniform(1.5, 24)
            ctr = max(0.0, min(0.5, 0.35 / (pos ** 0.9) * rnd.uniform(0.2, 1.1)))
            d[c] = {"clics": round(impr * ctr), "impr": impr, "ctr": ctr, "pos": pos}
        return d

    def total(d):
        i = sum(v["impr"] for v in d.values()); c = sum(v["clics"] for v in d.values())
        return {"clics": c, "impr": i, "ctr": c / i if i else 0.0,
                "pos": sum(v["pos"] * v["impr"] for v in d.values()) / i if i else 0.0}

    rc, rp = serie(mots, 1.0), serie(mots, 1.0)
    pc, pp = serie(pages, 2.0), serie(pages, 2.0)
    rc["persona 3 reload fr"].update(clics=120, impr=2400, ctr=0.05, pos=2.1)   # forte hausse
    rp["persona 3 reload fr"].update(clics=40, impr=1100, ctr=0.036, pos=3.5)
    rc["iqc persona fr"].update(clics=4, impr=300, ctr=4 / 300, pos=6.2)        # forte baisse
    rp["iqc persona fr"].update(clics=60, impr=900, ctr=60 / 900, pos=3.0)
    rc["traduction persona 4 golden"].update(clics=6, impr=800, ctr=0.0075, pos=5.0)  # titre à revoir
    rc["etrian odyssey fr"].update(clics=1, impr=250, ctr=0.004, pos=11.0)      # presque en 1re page
    pc[pages[3]].update(pos=9.5, impr=400, clics=12, ctr=0.03)                   # page qui recule
    pp[pages[3]].update(pos=5.0, impr=400, clics=30, ctr=0.075)
    return {"cur": cur, "prec": prec, "tot": {"cur": total(rc), "prec": total(rp)},
            "req": {"cur": rc, "prec": rp}, "page": {"cur": pc, "prec": pp}}


# ---------- Analyses ----------

def top_requetes(d, n=15):
    return sorted(d["req"]["cur"].items(), key=lambda kv: -kv[1]["clics"])[:n]


def variations(d, n=8):
    """Requêtes dont les clics changent le plus (hausse, baisse)."""
    res = []
    for q in set(d["req"]["cur"]) | set(d["req"]["prec"]):
        a = d["req"]["cur"].get(q, vide()); b = d["req"]["prec"].get(q, vide())
        if max(a["clics"], b["clics"]) < MIN_CLICS_VARIATION:
            continue
        res.append((q, b["clics"], a["clics"], a["clics"] - b["clics"]))
    hausse = sorted((r for r in res if r[3] > 0), key=lambda r: -r[3])[:n]
    baisse = sorted((r for r in res if r[3] < 0), key=lambda r: r[3])[:n]
    return hausse, baisse


def pages_en_recul(d, n=10):
    res = []
    for p, a in d["page"]["cur"].items():
        b = d["page"]["prec"].get(p)
        if b and a["impr"] >= MIN_IMPR_PAGE and a["pos"] - b["pos"] >= PERTE_POSITION:
            res.append((p, b["pos"], a["pos"], a["pos"] - b["pos"], a["impr"]))
    return sorted(res, key=lambda r: -r[3])[:n]


def titres_a_revoir(d, n=10):
    res = [(q, v) for q, v in d["req"]["cur"].items()
           if v["impr"] >= MIN_IMPR_TITRE and v["ctr"] < CTR_TITRE and v["pos"] <= 10]
    return sorted(res, key=lambda kv: -kv[1]["impr"])[:n]


def presque_premiere_page(d, n=10):
    res = [(q, v) for q, v in d["req"]["cur"].items() if 8 <= v["pos"] <= 20 and v["impr"] >= MIN_IMPR_PRESQUE]
    return sorted(res, key=lambda kv: -kv[1]["impr"])[:n]


def actions(d, hausse, baisse, recul, titres, presque):
    """Règles simples et lisibles ; une action par règle, les 5 premières sont gardées."""
    A = []
    tc, tp = d["tot"]["cur"], d["tot"]["prec"]
    if tp["clics"] and tc["clics"] < tp["clics"] * 0.85:
        A.append("Les clics baissent de plus de 15 % : regarder d'abord les requêtes en baisse ci-dessus.")
    if baisse:
        q = baisse[0]
        A.append("Vérifier la page qui répond à « %s » (%d clics, avant %d) : contenu à jour, titre clair, "
                 "page toujours accessible." % (q[0], q[2], q[1]))
    if titres:
        q, v = titres[0]
        A.append("Réécrire le titre et la description de la page visée par « %s » : %d affichages mais "
                 "seulement %.1f %% de clics alors que le site est dans les 10 premiers." % (q, v["impr"], v["ctr"] * 100))
    if len(titres) > 1:
        A.append("Faire pareil pour les autres « titres à revoir » du tableau, en commençant par ceux qui ont le plus d'affichages.")
    if recul:
        p = recul[0]
        A.append("La page %s a reculé de %.1f places : relire son contenu, l'enrichir et ajouter des liens "
                 "vers elle depuis d'autres pages." % (p[0], p[3]))
    if presque:
        q, v = presque[0]
        A.append("« %s » est en position %.0f : ajouter un paragraphe ou une section qui répond précisément "
                 "à cette recherche pour passer en 1re page." % (q, v["pos"]))
    if hausse:
        A.append("Profiter de la hausse sur « %s » : ajouter des liens internes vers cette page "
                 "et la mentionner sur les pages voisines." % hausse[0][0])
    A.append("Vérifier dans Search Console, rubrique « Pages », qu'aucune page n'est exclue par erreur.")
    A.append("Rien de spécial à corriger : continuer à publier et à garder les fiches à jour.")
    return A[:5]


# ---------- Mise en forme ----------

def jj(dt):
    return dt.strftime("%d/%m")


def delta(a, b, pct=True):
    if not b:
        return "nouveau" if a else "-"
    r = (a - b) / b * 100
    return "%+.0f %%" % r


def court(u):
    return u.replace(PROPRIETE.rstrip("/"), "") or "/"


def tableau(entetes, lignes):
    if not lignes:
        return "_Rien à signaler._\n"
    s = "| " + " | ".join(entetes) + " |\n|" + "|".join("---" for _ in entetes) + "|\n"
    return s + "".join("| " + " | ".join(str(c) for c in l) + " |\n" for l in lignes)


def titre(d):
    return "Rapport Search Console du %s au %s" % (jj(d["cur"][0]), jj(d["cur"][1]))


def markdown(d):
    cur, prec = d["cur"], d["prec"]
    tc, tp = d["tot"]["cur"], d["tot"]["prec"]
    hausse, baisse = variations(d)
    recul, titres, presque = pages_en_recul(d), titres_a_revoir(d), presque_premiere_page(d)
    M = ["Période analysée : du %s au %s, comparée au %s - %s (les données Google ont environ 3 jours de retard).\n"
         % (cur[0].strftime("%d/%m/%Y"), cur[1].strftime("%d/%m/%Y"), jj(prec[0]), jj(prec[1])),
         "## En bref\n",
         tableau(["", "Maintenant", "Avant", "Évolution"], [
             ["Clics", tc["clics"], tp["clics"], delta(tc["clics"], tp["clics"])],
             ["Affichages", tc["impr"], tp["impr"], delta(tc["impr"], tp["impr"])],
             ["Taux de clic", "%.1f %%" % (tc["ctr"] * 100), "%.1f %%" % (tp["ctr"] * 100),
              "%+.1f pt" % ((tc["ctr"] - tp["ctr"]) * 100)],
             ["Position moyenne", "%.1f" % tc["pos"], "%.1f" % tp["pos"], "%+.1f" % (tc["pos"] - tp["pos"])]]),
         "_Position : plus le chiffre est petit, mieux c'est (1 = tout en haut)._\n",
         "## Les 15 recherches qui rapportent le plus de clics\n",
         tableau(["Recherche", "Clics", "Affichages", "Taux de clic", "Position"],
                 [[q, v["clics"], v["impr"], "%.1f %%" % (v["ctr"] * 100), "%.1f" % v["pos"]] for q, v in top_requetes(d)]),
         "## Recherches en forte hausse\n",
         tableau(["Recherche", "Clics avant", "Clics maintenant", "Écart"],
                 [[q, b, a, "%+d" % e] for q, b, a, e in hausse]),
         "## Recherches en forte baisse\n",
         tableau(["Recherche", "Clics avant", "Clics maintenant", "Écart"],
                 [[q, b, a, "%+d" % e] for q, b, a, e in baisse]),
         "## Pages qui perdent des places\n",
         tableau(["Page", "Position avant", "Position maintenant", "Recul", "Affichages"],
                 [[court(p), "%.1f" % b, "%.1f" % a, "%+.1f" % e, i] for p, b, a, e, i in recul]),
         "## Titres à revoir\n",
         "Beaucoup d'affichages, bien placé (1re page), mais moins de 3 % de clics : le titre ou la description "
         "donne peu envie de cliquer.\n",
         tableau(["Recherche", "Affichages", "Taux de clic", "Position"],
                 [[q, v["impr"], "%.1f %%" % (v["ctr"] * 100), "%.1f" % v["pos"]] for q, v in titres]),
         "## Presque en 1re page\n",
         "Recherches où le site est entre la 8e et la 20e place : un petit effort peut le faire passer en 1re page.\n",
         tableau(["Recherche", "Affichages", "Clics", "Position"],
                 [[q, v["impr"], v["clics"], "%.1f" % v["pos"]] for q, v in presque]),
         "## 5 actions proposées\n",
         "".join("%d. %s\n" % (i, a) for i, a in enumerate(actions(d, hausse, baisse, recul, titres, presque), 1)),
         "\n_Rapport généré automatiquement par `tools/rapport_search_console.py`._\n"]
    return "\n".join(M)


# ---------- Issue GitHub ----------

def creer_issue(titre_issue, corps):
    import requests
    dep, tok = os.environ.get("GITHUB_REPOSITORY"), os.environ.get("GITHUB_TOKEN")
    if not dep or not tok:
        raise SystemExit("--issue demande GITHUB_TOKEN et GITHUB_REPOSITORY.")
    h = {"Authorization": "Bearer " + tok, "Accept": "application/vnd.github+json"}
    base = "https://api.github.com/repos/" + dep
    requests.post(base + "/labels", headers=h, timeout=30, json={
        "name": ETIQUETTE, "color": "1d76db", "description": "Rapports Search Console"})  # 422 si déjà là : sans gravité
    r = requests.post(base + "/issues", headers=h, timeout=30,
                      json={"title": titre_issue, "body": corps, "labels": [ETIQUETTE]})
    r.raise_for_status()
    print("Issue créée :", r.json()["html_url"])


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--demo", action="store_true", help="faux jeu de données, aucune clé nécessaire")
    ap.add_argument("--issue", action="store_true", help="créer l'issue GitHub")
    a = ap.parse_args()
    if not a.demo and not os.environ.get("GSC_CLE_JSON"):
        sys.exit("Secret GSC_CLE_JSON absent. Voir docs/rapport-search-console.md.")
    d = donnees_demo() if a.demo else donnees_reelles()
    corps = markdown(d)
    sys.stdout.reconfigure(encoding="utf-8")
    print("# " + titre(d) + "\n\n" + corps)
    if a.issue and not a.demo:
        creer_issue(titre(d), corps)


if __name__ == "__main__":
    main()
