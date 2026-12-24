"""Chiffres et statuts de l'accueil, tirés du catalogue (www/data.js).

L'accueil ne charge plus le catalogue (59 Ko de moins sur téléphone) : ce qu'il en montre
est écrit dans la page par ce script.
  - la phrase sous le titre (« 56 œuvres recensées, dont… ») ;
  - le statut de chaque projet maison (data-status-of) ;
  - la phrase et la liste des séries du bloc « Universo Atlus FR » ;
  - le mur de jaquettes (cadrage de chaque bannière : tools/cadrages.json, data-pos sur la carte et object-position sur .cf-shot ; fond de la bande : data-fond, empreinte ajoutée par finition.py) : à la une d'abord (DEBUT), puis l'ordre du catalogue : séries dans l'ordre de /jeux/, jeux dans l'ordre de data.js ; les onglets gardent cet ordre (onglet « smt » : la série « Shin Megami Tensei » seule, sans Tokyo Mirage Sessions #FE Encore, un crossover ; Devil Summoner, Digital Devil Story, Last Bible, Majin Tensei et TMS vont dans « Les autres ») ;
  - le JSON-LD ItemList du catalogue (script data-accueil="catalogue-ld"), une entrée par œuvre dans l'ordre de data.js.
python tools/accueil.py          → met l'accueil à jour
python tools/accueil.py --check  → échoue si l'accueil n'est plus à jour
"""
import html
import json
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path

WWW = Path(__file__).resolve().parent.parent / "www"
PAGE = WWW / "index.html"
CHECK = "--check" in sys.argv
SITE = "https://personalegrimoireducoeur.fr/"
STATUT = {"green": ("official", "Traduction officielle"), "yellow": ("done", "Fan-trad terminée"), "orange": ("wip", "Fan-trad en cours"), "blue": ("soon", "Français annoncé")}


# carrousel de l'accueil : à la une d'abord (DEBUT, le premier est au centre), puis l'ordre du catalogue :
# séries dans l'ordre de /jeux/ (ORDER de grimoire.js), jeux dans l'ordre de data.js ; les onglets gardent cet ordre.
# Onglet « smt » = série SERIE_SMT seule, moins HORS_SMT ; toutes les autres séries (hors Persona) vont dans « autres ».
DEBUT = ["persona-5-royal-fr", "persona-3-reload-fr", "metaphor-refantazio-fr", "shin-megami-tensei-v-vengeance-fr",
         "persona-4-golden-fr", "shin-megami-tensei-iii-nocturne-hd-remaster-fr", "persona-2-innocent-sin-psp-fr", "soul-hackers-2-fr"]
SERIE_SMT = "Shin Megami Tensei"
# Tokyo Mirage Sessions #FE Encore est un crossover (Fire Emblem x SMT) : il va dans « Les autres », pas dans l'onglet SMT.
HORS_SMT = {"tokyo-mirage-sessions-fe-encore-fr"}
LISIBLE = {"NS": "Switch", "NS2": "Switch 2", "XB1": "Xbox One", "XSX": "Xbox Series", "PSX": "PS1"}


def ordre_series():
    """L'ordre des séries du catalogue : la constante ORDER de grimoire.js, seule source."""
    m = re.search(r"const ORDER\s*=\s*(\[.*?\])\s*;", (WWW / "grimoire.js").read_text(encoding="utf-8"), re.S)
    if not m:
        sys.exit("accueil : « const ORDER = [...] » introuvable dans www/grimoire.js")
    try:
        return json.loads(m.group(1))
    except ValueError:
        sys.exit("accueil : ORDER de www/grimoire.js n'est pas un tableau JSON lisible")


def famille(e):
    if e["series"] == "Persona":
        return "persona"
    return "smt" if e["series"] == SERIE_SMT and e["folder_name"] not in HORS_SMT else "autres"


def resume(t, n=150):
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) <= n:
        return t
    return t[:n].rsplit(" ", 1)[0].rstrip(" ,;:.") + "…"


DOS = {k: v for k, v in json.loads((Path(__file__).with_name("dos_jaquettes.json")).read_text(encoding="utf-8")).items() if not k.startswith("_")}


CADRAGES = {k: v for k, v in json.loads((Path(__file__).with_name("cadrages.json")).read_text(encoding="utf-8")).items() if not k.startswith("_")}
for _k, _v in CADRAGES.items():
    if not re.fullmatch(r"\d{1,3}% \d{1,3}%", _v):
        sys.exit(f"accueil : cadrages.json, « {_k} » : « {_v} » n'est pas de la forme « X% Y% »")


def dos_texte(t, n=330):
    """Le dos de la jaquette : les premières phrases du résumé, jamais plus de n signes, coupées proprement."""
    t = re.sub(r"\s+", " ", t).strip()
    phrases, garde = re.split(r"(?<=[.!?…])\s+", t), ""
    for p in phrases:
        if len(garde) + len(p) + 1 > n:
            break
        garde = (garde + " " + p).strip()
    return garde or resume(t, n)


def carte(e):
    slug, esc = e["folder_name"], lambda t: html.escape(t, quote=True)
    cls, nom = STATUT[e["status"]]
    consoles = ", ".join(LISIBLE.get(c.strip(), c.strip()) for c in e["platform"].split(",") if c.strip())
    hero = (WWW / "images/heroes" / f"{slug}.webp").exists()
    shot = f"images/heroes/m/{slug}-800.webp" if hero else e["coverUrl"]
    pos = CADRAGES.get(slug)
    return (f'<li data-serie="{famille(e)}" data-slug="{slug}" data-statut="{cls}" data-statut-nom="{nom}" data-consoles="{esc(consoles)}"'
            + (f' data-fond="images/heroes/{slug}.webp"' if hero else "") + (f' data-pos="{pos}"' if pos else "") + '>'
            f'<div class="cf"><div class="cf-tilt"><div class="cf-in">'
            f'<a class="cf-front" href="jeux/{slug}/"><img src="{e["coverUrl"]}" alt="{esc(e["title"])}" width="200" height="300" loading="lazy" decoding="async"></a>'
            f'<div class="cf-back">'
            f'<div class="cf-shot"><img data-src="{shot}" alt="" width="800" height="258" decoding="async"' + (f' style="object-position:{pos}"' if pos else "") + '></div>'
            f'<div class="cf-body"><p class="cf-t">{esc(e["title"])}</p>'
            f'<p class="cf-syn">{esc(dos_texte(DOS.get(slug) or e["notes"], 140))}</p>'
            f'<a class="cf-link" href="jeux/{slug}/" tabindex="-1">Voir la fiche</a></div></div>'
            '</div></div></div></li>')


def sid(nom):  # même règle que grimoire.js : « serie- » + nom sans accents ni signes
    t = unicodedata.normalize("NFD", nom.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return "serie-" + re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def main():
    src = (WWW / "data.js").read_text(encoding="utf-8")
    data = json.loads(src[src.index("["):src.rindex("]") + 1])
    par_slug = {e["folder_name"]: e for e in data}
    c = Counter(e["status"] for e in data)
    raw = PAGE.read_bytes().decode("utf-8")
    s = raw

    faits = (f"<b>{len(data)}</b> œuvres recensées, dont <b>{c['yellow']}</b> fan-trads terminées, "
             f"<b>{c['orange']}</b> en cours, <b>{c['green']}</b> traductions officielles et <b>{c['blue']}</b> jeux à venir.")
    s = re.sub(r'(<p class="facts" id="heroFacts">).*?(</p>)', lambda m: m.group(1) + faits + m.group(2), s, flags=re.S)

    def statut(m):
        e = par_slug.get(m.group(1))
        if not e:
            sys.exit(f"accueil : « {m.group(1)} » n'est pas dans le catalogue")
        cls, nom = STATUT[e["status"]]
        return f'<span class="status {cls}" data-status-of="{m.group(1)}">{nom}</span>'
    s = re.sub(r'<span class="status[^"]*" data-status-of="([^"]+)">[^<]*</span>', statut, s)

    phrase = (f"{len(data) - c['blue']} jeux, mangas, romans et animés de l'univers Atlus qu'on peut jouer, lire ou regarder en français, "
              "officiels ou traduits par des fans, avec une page pour chacun, et " + str(c["blue"]) + " autres à venir.")
    s = re.sub(r'(<span data-accueil="phrase-catalogue">).*?(</span>)', lambda m: m.group(1) + phrase + m.group(2), s, flags=re.S)

    series = Counter(e["series"] for e in data)
    ordre = sorted(series.items(), key=lambda kv: (-kv[1], kv[0]))
    items = "".join(f'<li><a href="jeux/#{sid(n)}">{n}<span class="n">{k}</span></a></li>' for n, k in ordre)
    s = re.sub(r'(<ul class="cat-series" data-accueil="series">).*?(</ul>)', lambda m: m.group(1) + items + m.group(2), s, flags=re.S)

    # carrousel : tous les jeux, ceux de DEBUT d'abord, puis (rang de la série dans ORDER, place dans data.js)
    jeux = [e for e in data if re.match(r"Jeux|Spin-offs", e["subcategory"]) and e.get("coverUrl")]
    debut, serie_rang = {sl: i for i, sl in enumerate(DEBUT)}, {n: i for i, n in enumerate(ordre_series())}
    place = {e["folder_name"]: i for i, e in enumerate(data)}
    jeux.sort(key=lambda e: (debut[e["folder_name"]], 0, 0) if e["folder_name"] in debut
              else (len(debut), serie_rang.get(e["series"], len(serie_rang)), place[e["folder_name"]]))
    inconnus = sorted(set(CADRAGES) - {e["folder_name"] for e in jeux})
    if inconnus:
        sys.exit("accueil : cadrages.json contient des slugs absents du mur : " + ", ".join(inconnus))
    absents = sorted(HORS_SMT - {e["folder_name"] for e in jeux})
    if absents:
        sys.exit("accueil : HORS_SMT contient des slugs absents du mur : " + ", ".join(absents))
    lis = "".join(carte(e) for e in jeux)
    s = re.sub(r'(<ul class="cat-wall" data-accueil="mur"[^>]*>).*?(</ul>)', lambda m: m.group(1) + lis + m.group(2), s, flags=re.S)
    s = re.sub(r'(<a [^>]*data-accueil="bouton-catalogue">)[^<]*', lambda m: m.group(1) + f"Ouvrir le catalogue ({len(data)} œuvres)", s)

    # JSON-LD du catalogue : ItemList compacte, « </ » protégé pour ne jamais fermer le script
    ld = {"@context": "https://schema.org", "@type": "ItemList", "@id": SITE + "#catalogue",
          "name": "Jeux Atlus en français", "numberOfItems": len(data),
          "itemListElement": [{"@type": "ListItem", "position": i, "name": e["title"], "url": f'{SITE}jeux/{e["folder_name"]}/'}
                              for i, e in enumerate(data, 1)]}
    ld_json = json.dumps(ld, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    marque = re.compile(r'(<script type="application/ld\+json" data-accueil="catalogue-ld">).*?(</script>)', re.S)
    if not marque.search(s):
        sys.exit('accueil : script JSON-LD data-accueil="catalogue-ld" introuvable dans www/index.html')
    s = marque.sub(lambda m: m.group(1) + ld_json + m.group(2), s, count=1)

    sans_v = lambda t: re.sub(r"\?v=[0-9a-f]{8}", "", t)  # finition.py ajoute les empreintes après coup
    if sans_v(s) == sans_v(raw):
        print("Accueil à jour.")
        return
    if CHECK:
        sys.exit("Accueil à refaire avec « python tools/accueil.py ».")
    PAGE.write_bytes(s.encode("utf-8"))
    print("Accueil mis à jour.")


if __name__ == "__main__":
    main()
