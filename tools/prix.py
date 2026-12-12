"""Relève chaque matin le prix des jeux du catalogue sur Steam, le PlayStation
Store, le Microsoft Store (Xbox) et le Nintendo eShop (Switch et Switch 2, deux fiches distinctes), en France, et l'écrit
dans www/prix.json. Les fiches /jeux/ affichent ces prix dans un petit tableau,
avec les promos.

    python tools/prix.py

Lancé par .github/workflows/prix.yml. Le fichier n'est réécrit que si un prix
a changé (la date seule ne compte pas), pour ne pas relancer la mise en ligne
pour rien. Si une boutique ne répond pas, l'ancien prix est gardé.

Les liens des boutiques viennent du champ "stores" de www/data.js.
"""
import json
import re
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / "www" / "prix.json"
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
      "Accept-Language": "fr-FR,fr;q=0.9"}


def lire(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=25) as r:
        return r.read().decode("utf-8", "replace")


def euros(v):
    return f"{v:.2f}".replace(".", ",") + " €"


def nombre(t):
    m = re.search(r"(\d+(?:[.,]\d{1,2})?)", (t or "").replace(" ", "").replace("\xa0", "").replace(" ", ""))
    return float(m.group(1).replace(",", ".")) if m else None


def fin_iso(ts):
    """date de fin d'une promo (secondes, millisecondes ou texte ISO) en ISO UTC ; None si absente ou lointaine."""
    try:
        if isinstance(ts, str) and not ts.isdigit():
            d = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        else:
            t = int(ts)
            d = datetime.fromtimestamp(t / 1000 if t > 10**11 else t, timezone.utc)
    except (TypeError, ValueError, OverflowError, OSError):
        return None
    if d.year > 2090:
        return None  # « sans fin » : les boutiques mettent une date en 9998
    return d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def fiche(prix, initial, url, fin=None):
    """prix et initial en euros (float) ; fin : date de fin de la promo, si la boutique la donne."""
    if prix is None:
        return None
    if prix == 0:
        return {"gratuit": True, "url": url}
    initial = initial if initial and initial > prix else None
    remise = round((1 - prix / initial) * 100) if initial else 0
    f = {"prix": euros(prix), "initial": euros(initial) if initial else None, "remise": remise, "url": url}
    fin = fin_iso(fin) if remise and fin else None
    if fin:
        f["fin"] = fin
    return f


def meme_jeu(nom, titre, boutique):
    """Un lien périmé ou faux peut mener à un autre jeu : on vérifie les deux premiers mots du titre."""
    mots = [m for m in re.findall(r"[a-z0-9]+", titre.lower()) if len(m) > 2][:2]
    propre = re.sub(r"[^a-z0-9 ]", " ", (nom or "").lower())
    if all(m in propre for m in mots):
        return True
    print(f"    {boutique} : le lien mène à « {nom} », pas à {titre}")
    return False


def steam(url, titre):
    appid = re.search(r"/app/(\d+)", url).group(1)
    d = json.loads(lire(f"https://store.steampowered.com/api/appdetails?appids={appid}&cc=fr&l=french&filters=basic,price_overview"))[appid]
    if not d.get("success"):
        return None
    data = d.get("data") or {}
    if isinstance(data, dict) and not meme_jeu(data.get("name"), titre, "Steam"):
        return None
    po = data.get("price_overview") if isinstance(data, dict) else None
    if not po:
        return None  # pas de prix lisible : on n'affiche rien plutôt qu'un faux « gratuit »
    fin = None
    if po["final"] < po["initial"]:
        try:
            m = re.search(r"DiscountCountdown,\s*(\d+)", lire(f"https://store.steampowered.com/app/{appid}/?cc=fr&l=french"))
            fin = m.group(1) if m else None
        except Exception:
            pass
    return fiche(po["final"] / 100, po["initial"] / 100, url, fin)


def playstation(url, titre):
    h = lire(url)
    ld = re.search(r'<script id="mfe-jsonld-tags" type="application/ld\+json">(.*?)</script>', h, re.S)
    if not ld:
        return None
    ld = json.loads(ld.group(1))
    # le lien doit mener au bon jeu (un lien périmé peut afficher autre chose)
    mots = [m for m in re.findall(r"[a-z0-9]+", titre.lower()) if len(m) > 2][:2]
    nom = re.sub(r"[^a-z0-9 ]", " ", ld.get("name", "").lower())
    if not all(m in nom for m in mots):
        print(f"    PlayStation : le lien mène à « {ld.get('name')} », pas à {titre}")
        return None
    prix = (ld.get("offers") or {}).get("price")
    # prix de base de cette édition-là (pas d'une édition Deluxe)
    initial = fin = None
    # d'abord la paire « prix de base / prix réduit » dont le prix réduit est celui payé (et sa date de fin)
    for b, r, t in re.findall(r'"basePrice":"([^"]*)","discountedPrice":"([^"]*)"[^}]*?"endTime":"?(\d+|null)', h):
        if prix is not None and nombre(r) == float(prix) and nombre(b):
            initial = nombre(b)
            fin = t if t != "null" else None
            break
    for m in (() if initial else re.finditer(re.escape(ld.get("sku", "\0")), h)):
        b = re.search(r'"basePrice":"([^"]*)"', h[m.start():m.start() + 1500])
        if b:
            initial = nombre(b.group(1))
            break
    return fiche(float(prix), initial, url, fin) if prix is not None else None


def xbox(url, titre):
    m = re.search(r"/store/[^/]+/([0-9a-z]{12})", url, re.I)
    if m:
        big = m.group(1).upper()
    else:
        q = urllib.parse.quote(titre)
        d = json.loads(lire(f"https://displaycatalog.mp.microsoft.com/v7.0/productFamilies/autosuggest?market=FR&languages=fr-fr&query={q}&productFamilyNames=Games"))
        prods = [p for r in d.get("Results", []) for p in r.get("Products", [])]
        prods = [p for p in prods if p.get("Title", "").lower().replace("®", "").startswith(titre.lower()[:12])]
        if not prods:
            return None
        big = prods[0]["ProductId"]
    d = json.loads(lire(f"https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds={big}&market=FR&languages=fr-fr"))
    prod = d["Products"][0]
    if not meme_jeu(prod["LocalizedProperties"][0].get("ProductTitle"), titre, "Xbox"):
        return None
    vendable = any("Purchase" in av.get("Actions", []) for sku in prod["DisplaySkuAvailabilities"] for av in sku["Availabilities"])
    parent = [r["RelatedProductId"] for r in prod.get("RelatedProducts") or [] if r.get("RelationshipType") == "Parent"]
    if not vendable and parent and not url.endswith("#parent"):
        # certaines fiches Xbox ne se vendent pas seules : le jeu est vendu sous un autre identifiant
        return xbox(f"https://www.xbox.com/fr-FR/games/store/p/{parent[0]}#parent", titre)
    for sku in prod["DisplaySkuAvailabilities"]:
        for av in sku["Availabilities"]:
            if "Purchase" in av.get("Actions", []):
                p = (av.get("OrderManagementData") or {}).get("Price") or {}
                if p.get("ListPrice"):
                    fin = (av.get("Conditions") or {}).get("EndDate")
                    return fiche(p["ListPrice"], p.get("MSRP"), f"https://www.xbox.com/fr-FR/games/store/p/{big}", fin)
    return None


def nintendo(url, titre):
    chemin = urllib.parse.urlparse(url).path
    q = urllib.parse.quote(re.sub(r"[^\w ]", " ", titre))
    d = json.loads(lire(f"https://searching.nintendo-europe.com/fr/select?q={q}&fq=type:GAME&rows=30&wt=json"
                        "&fl=title,url,price_regular_f,price_discounted_f,nsuid_txt"))
    for doc in d["response"]["docs"]:
        if doc.get("url") and chemin.endswith(doc["url"].replace("/fr-fr", "", 1)) or doc.get("url") == chemin:
            if doc.get("price_regular_f", -1) < 0:
                return None
            prix = doc.get("price_discounted_f") or doc["price_regular_f"]
            fin = None
            if doc.get("price_discounted_f") and doc.get("nsuid_txt"):
                try:
                    pr = json.loads(lire(f"https://api.ec.nintendo.com/v1/price?country=FR&lang=fr&ids={doc['nsuid_txt'][0]}"))
                    fin = ((pr.get("prices") or [{}])[0].get("discount_price") or {}).get("end_datetime")
                except Exception:
                    pass
            return fiche(prix, doc["price_regular_f"], url, fin)
    return None


BOUTIQUES = {"steam": steam, "playstation": playstation, "xbox": xbox, "switch": nintendo, "switch2": nintendo}


def jeux():
    raw = (RACINE / "www" / "data.js").read_bytes().decode("utf-8")
    for e in json.loads(raw[raw.index("["):raw.rindex("]") + 1]):
        liens = {st["icon"]: st["url"] for st in e.get("stores") or [] if st.get("icon") in BOUTIQUES}
        if liens:
            titre = re.sub(r"^Shin Megami Tensei: (?=Persona)", "", e["title"]).replace(": Royal", " Royal").replace(": Golden", " Golden")
            yield e["folder_name"], titre, liens


def main():
    ancien = json.loads(SORTIE.read_text(encoding="utf-8")) if SORTIE.exists() else {}
    tout = {}
    for slug, titre, liens in jeux():
        res = {}
        for b, url in liens.items():
            try:
                p = BOUTIQUES[b](url, titre)
            except Exception as exc:
                p = (ancien.get("jeux", {}).get(slug) or {}).get(b)
                print(f"  {slug} / {b} : pas de réponse ({exc.__class__.__name__}), ancien prix gardé")
            if p:
                res[b] = p
            else:
                print(f"  {slug} / {b} : aucun prix lu sur {url}")
            time.sleep(1.2)
        if res:
            tout[slug] = res
            print(f"  {slug} : " + ", ".join(f"{b} {v.get('prix', 'gratuit')}" + (f" (-{v['remise']} %)" if v.get("remise") else "") for b, v in res.items()))
    if tout == ancien.get("jeux"):
        print("Aucun prix n'a changé.")
        return
    SORTIE.write_text(json.dumps({"date": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                                 "maj": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "jeux": tout},
                                 ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Prix de {len(tout)} jeux écrits dans www/prix.json")


if __name__ == "__main__":
    main()
