"""Relève le prix Steam (France) des jeux du catalogue et l'écrit dans www/prix.json.

Lancé chaque jour par .github/workflows/prix.yml. Les fiches /jeux/ lisent ce
fichier dans le navigateur et affichent le prix, et la promo s'il y en a une.

    python tools/prix_steam.py

Le fichier n'est réécrit que si un prix a changé (la date seule ne compte pas),
pour ne pas relancer la mise en ligne pour rien.
"""
import json
import re
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / "www" / "prix.json"
API = "https://store.steampowered.com/api/appdetails?appids={}&cc=fr&l=french&filters=price_overview"


def jeux_steam():
    raw = (RACINE / "www" / "data.js").read_bytes().decode("utf-8")
    data = json.loads(raw[raw.index("["):raw.rindex("]") + 1])
    for e in data:
        for st in e.get("stores") or []:
            m = re.search(r"store\.steampowered\.com/app/(\d+)", st.get("url", ""))
            if m:
                yield e["folder_name"], m.group(1), st["url"]
                break


def lire(appid):
    req = urllib.request.Request(API.format(appid), headers={"User-Agent": "Mozilla/5.0 (prix du catalogue)"})
    with urllib.request.urlopen(req, timeout=20) as r:
        d = json.load(r)[appid]
    if not d.get("success"):
        return None
    po = (d.get("data") or {}).get("price_overview")
    if not po:
        return {"gratuit": True}
    return {
        "prix": po["final_formatted"].replace(" ", " ").strip(),
        "initial": po["initial_formatted"].replace(" ", " ").strip() or None,
        "remise": po.get("discount_percent", 0),
    }


def main():
    ancien = json.loads(SORTIE.read_text(encoding="utf-8")) if SORTIE.exists() else {}
    jeux = {}
    for slug, appid, url in jeux_steam():
        try:
            p = lire(appid)
        except Exception as exc:
            print(f"  {slug} : Steam ne répond pas ({exc}), on garde l'ancien prix")
            if slug in ancien.get("jeux", {}):
                jeux[slug] = ancien["jeux"][slug]
            continue
        if p:
            jeux[slug] = {"url": url, **p}
            print(f"  {slug} : {p.get('prix', 'gratuit')}" + (f" (-{p['remise']} %)" if p.get("remise") else ""))
        time.sleep(1.5)  # Steam limite le nombre d'appels
    if jeux == ancien.get("jeux"):
        print("Aucun prix n'a changé.")
        return
    SORTIE.write_text(json.dumps({"date": datetime.now(timezone.utc).strftime("%Y-%m-%d"), "jeux": jeux},
                                 ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(jeux)} prix écrits dans www/prix.json")


if __name__ == "__main__":
    main()
