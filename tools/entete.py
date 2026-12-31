"""En-tête commun à toutes les pages : logo, menu, recherche, Discord.

Le menu s'écrit ici une seule fois, puis ce script le recopie dans chaque page de www/
(avec les bons chemins relatifs et le lien de la page en cours marqué).
python tools/entete.py          → met à jour les pages
python tools/entete.py --check  → échoue si une page n'a pas l'en-tête à jour
"""
import re
import sys
from pathlib import Path

WWW = Path(__file__).resolve().parent.parent / "www"
CHECK = "--check" in sys.argv

# (libellé, chemin depuis la racine, rubrique)
MENU = [
    ("Nos traductions", "#traductions", "traductions"),
    ("Catalogue", "jeux/", "catalogue"),
    ("Promos", "promos/", "promos"),
    ("Patcher", "patcher/", "patcher"),
    ("FAQ", "faq.html", "aide"),
]
# liens de plus : sous les rubriques sur téléphone, dans le menu « Plus » sur ordinateur
PLUS = [
    ("Actualités", "actualites/"),
    ("Prochaines sorties", "prochaines-sorties/"),
    ("Par où commencer ?", "par-ou-commencer/"),
    ("Dans quel ordre jouer ?", "dans-quel-ordre/"),
    ("Ma collection", "ma-collection/"),
    ("Guide PPSSPP", "guide-ppsspp/"),
    ("Covers FR dans Persona", "iqc-covers/"),
    ("Vidéos", "videos.html"),
    ("Partenaires", "partenaires.html"),
    ("Jeux par console", "consoles/switch/"),
    ("Changelog", "changelog.html"),
]

# pages anglaises (www/en/) : libellés traduits, les liens restent ceux du site
EN_MENU = {"traductions": "Our translations", "catalogue": "Catalogue", "promos": "Deals", "patcher": "Patcher", "aide": "FAQ"}
EN_PLUS = {"Actualités": "News (in French)", "Prochaines sorties": "Upcoming games", "Par où commencer ?": "Where to start", "Dans quel ordre jouer ?": "Play order (in French)",
           "Ma collection": "My collection (in French)", "Guide PPSSPP": "PPSSPP guide", "Covers FR dans Persona": "French covers in Persona", "Vidéos": "Videos",
           "Partenaires": "Partners", "Jeux par console": "Games by console", "Changelog": "Changelog"}
# forme courte sur petit écran : le début reste visible, le reste est masqué en CSS (.nav-long)
COURT = {"Covers FR dans Persona": ("Covers FR", " dans Persona"), "Dans quel ordre jouer ?": ("Dans quel ordre", " jouer ?"), "Par où commencer ?": ("Par où commencer", " ?")}
EN_COURT = {"My collection (in French)": ("My collection", " (in French)"), "Play order (in French)": ("Play order", " (in French)"), "News (in French)": ("News", " (in French)"), "French covers in Persona": ("French covers", " in Persona")}


def libelle(n, en):
    """libellé d'un lien « Plus », avec sa forme courte si elle existe"""
    nom = EN_PLUS[n] if en else n
    court = (EN_COURT if en else COURT).get(nom)
    if court:
        return f'{court[0]}<span class="nav-long">{court[1]}</span>'
    return nom


DISCORD = ('<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.44.86-.61 1.25a18.3 18.3 0 0 0-5.49 0 12.6 12.6 0 0 0-.62-1.25.08.08 0 0 0-.08-.04 19.7 19.7 0 0 0-4.88 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.05 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .09-.03c.46-.63.87-1.3 1.22-1.99a.08.08 0 0 0-.04-.1 13.1 13.1 0 0 1-1.87-.9.08.08 0 0 1 0-.12l.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.07.07 0 0 1 .08.01l.37.29a.08.08 0 0 1 0 .13c-.6.35-1.22.65-1.88.89a.08.08 0 0 0-.04.11c.36.7.77 1.36 1.23 1.99a.08.08 0 0 0 .08.03 19.8 19.8 0 0 0 6-3.03.08.08 0 0 0 .03-.06c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03zM8.02 15.33c-1.18 0-2.16-1.09-2.16-2.42s.96-2.42 2.16-2.42c1.21 0 2.18 1.1 2.16 2.42 0 1.33-.96 2.42-2.16 2.42zm7.97 0c-1.18 0-2.15-1.09-2.15-2.42s.95-2.42 2.15-2.42c1.21 0 2.18 1.1 2.16 2.42 0 1.33-.95 2.42-2.16 2.42z"/></svg>')
LOUPE = '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M10 1.8a8.2 8.2 0 1 0 0 16.4 8.2 8.2 0 0 0 0-16.4zM11 3.7a5.6 5.6 0 1 1 0 11.2 5.6 5.6 0 0 1 0-11.2zM20.4 22.8L22.8 20.4L16.6 14.3L14.3 16.6z"/></svg>'
BURGER = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2.2 7L20.8 7L22 4L3.4 4zM2.2 13.5L16.3 13.5L17.5 10.5L3.4 10.5zM2.2 20L11.3 20L12.5 17L3.4 17z"/></svg>'


def rubrique(rel):
    """rubrique du menu à marquer pour une page (chemin depuis www/)"""
    if rel.startswith(("jeux/", "consoles/", "ma-collection/")):
        return "catalogue"
    if rel.startswith(("p2is/", "p1/", "smt2/", "synchronicity/", "jack-bros/", "iqc-covers/")):
        return "traductions"
    if rel.startswith("promos/"):
        return "promos"
    if rel.startswith(("patcher/", "en/patcher/")):
        return "patcher"
    if rel.startswith("guide-ppsspp/") or rel == "faq.html":
        return "aide"
    return ""


def entete(rel, logo, nl):
    depth = rel.count("/")
    r = "../" * depth
    en = rel.startswith("en/")
    home = r or "./"
    if en:  # l'accueil d'une page anglaise est /en/
        home = "./" if rel == "en/index.html" else "../"
    on = rubrique(rel)
    lignes = [
        '<header class="top">',
        '  <div class="wrap">',
        f'    <a class="brand" href="{home}" aria-label="{"Le Grimoire du Cœur, home" if en else "Le Grimoire du Cœur, accueil"}"><img src="{logo}" alt="" width="36" height="36"><span>Le Grimoire du Cœur</span></a>',
        f'    <nav class="nav" id="siteNav" aria-label="{"Main navigation" if en else "Navigation principale"}">',
    ]
    for nom, chemin, cle in MENU:
        if chemin.startswith("#"):  # une partie de l'accueil
            href = chemin if rel == "index.html" else (r if en else home) + chemin
        else:
            href = r + chemin
        cur = ' aria-current="page"' if cle == on else ""
        lignes.append(f'      <a class="nav-main" href="{href}" data-sec="{cle}"{cur}>{EN_MENU[cle] if en else nom}</a>')
    lignes.append(f'      <button class="nav-more" type="button" aria-expanded="false" aria-controls="navPlus">{"More" if en else "Plus"}<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 11.9L2.1 7L12 18L21.9 7z"/></svg></button>')
    lignes.append('      <div class="nav-plus" id="navPlus">' +
                  f'<a class="nav-compte" href="{r}ma-collection/#compte">{DISCORD}<span>{"Sign in with Discord" if en else "Se connecter avec Discord"}</span></a>' +
                  "".join(f'<a href="{r}{c}">{libelle(n, en)}</a>' for n, c in PLUS) +
                  '<a href="https://github.com/Grimoire-du-Coeur" target="_blank" rel="noopener noreferrer">GitHub</a></div>')
    lignes += [
        f'      <a class="nav-discord" href="https://discord.gg/personafr" target="_blank" rel="noopener noreferrer">{DISCORD} {"Join the Discord" if en else "Rejoindre le Discord"}</a>',
        '    </nav>',
        f'    <button class="nav-search" type="button" data-search="{r}data.min.js" aria-label="{"Search for a game, manga or anime" if en else "Chercher un jeu, un manga, un animé"}">{LOUPE}<span>{"Search a game" if en else "Chercher un jeu"}</span></button>',
        f'    <button class="nav-toggle" id="navToggle" type="button" aria-expanded="false" aria-controls="siteNav" aria-label="{"Open the menu" if en else "Ouvrir le menu"}">{BURGER}</button>',
        '  </div>',
        '</header>',
    ]
    return nl.join(lignes)


BLOC = re.compile(r'([ \t]*)<header class="top">.*?</header>', re.S)
VSEARCH = re.compile(r'data-search="[^"]*data\.min\.js\?v=([0-9a-f]+)"')
LOGO = re.compile(r'<a class="brand"[^>]*><img src="([^"]*)images/logo')
EMPREINTE = re.compile(r"\?v=[0-9a-f]+")

def main():
    a_refaire = []
    for f in sorted(WWW.rglob("*.html")):
        rel = f.relative_to(WWW).as_posix()
        s = f.read_bytes().decode("utf-8")
        m = BLOC.search(s)
        if not m:
            continue
        nl = "\r\n" if "\r\n" in s else "\n"
        ancien = LOGO.search(m.group(0))
        logo = (ancien.group(1) if ancien else "../" * rel.count("/")) + "images/logo.svg"  # la 404 garde ses chemins absolus
        ind = m.group(1)
        neuf = ind + entete(rel, logo, nl).replace(nl, nl + ind)
        # finition.py ajoute ensuite les empreintes ?v= : on garde celle déjà en place
        v = VSEARCH.search(m.group(0))
        if v:
            neuf = neuf.replace('data.min.js"', f'data.min.js?v={v.group(1)}"', 1)
        if EMPREINTE.sub("", neuf) != EMPREINTE.sub("", m.group(0)):
            a_refaire.append(rel)
            if not CHECK:
                f.write_bytes((s[:m.start()] + neuf + s[m.end():]).encode("utf-8"))
    if CHECK:
        if a_refaire:
            print("En-tête à refaire avec « python tools/entete.py » :", *a_refaire, sep="\n  ")
            sys.exit(1)
        print("En-têtes à jour.")
    else:
        print(f"{len(a_refaire)} page(s) mise(s) à jour.")


if __name__ == "__main__":
    main()
