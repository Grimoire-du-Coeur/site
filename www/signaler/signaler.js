(function () {
  "use strict";

  // --- TABLES (début) : comparées au Worker par tools/tests_signaler/test_page.mjs
  var PPSSPP = ["PPSSPP PC", "PPSSPP Steam Deck", "PPSSPP Mac", "PPSSPP Linux", "PPSSPP Android", "PPSSPP iOS", "PSP", "PS Vita"];
  var JEUX = {
    p2is: { nom: "Persona 2: Innocent Sin", depot: "Grimoire-du-Coeur/P2-IS-FR-PSP", supports: PPSSPP },
    p1: { nom: "Persona 1 (PSP)", depot: "Grimoire-du-Coeur/P1-FR-PSP", supports: PPSSPP },
    p2ep: { nom: "Persona 2: Eternal Punishment", depot: "Grimoire-du-Coeur/signalements", supports: PPSSPP },
    jackbros: { nom: "Jack Bros.", depot: "Grimoire-du-Coeur/JackBros-FR-VB", supports: ["Mednafen", "RetroArch", "Virtual Boy"] },
    smt2: { nom: "Shin Megami Tensei II", depot: "Grimoire-du-Coeur/SMT-II-FR-PSX", supports: ["DuckStation", "PS1", "PS2"] },
    synchro: { nom: "Synchronicity Prologue", depot: "Grimoire-du-Coeur/signalements", supports: ["PC"] },
    pq2: { nom: "Persona Q2", depot: "Grimoire-du-Coeur/PQ2-FR-3DS", supports: ["Azahar / Citra", "Nintendo 3DS"] },
    site: { nom: "Le site lui-même", depot: "Grimoire-du-Coeur/signalements", supports: ["Ordinateur", "Téléphone", "Tablette"] },
    autre: { nom: "Autre jeu ou autre patch", depot: "Grimoire-du-Coeur/signalements", supports: [], libre: true }
  };
  var LIMITES = { images: 8, octetsImage: 4 * 1024 * 1024, octetsTotal: 18 * 1024 * 1024, autreJeu: 80, description: 5000, descriptionMin: 20, support: 40, version: 60, lieu: 200, contact: 60 };
  // À chaque nouvelle version publiée d'un patch : l'ajouter ici, la plus récente en premier.
  var VERSIONS = {
    p2is: ["v1.2.1", "v1.2", "v1.1", "v1.0", "Version bêta (0.x)"],
    jackbros: ["v1.0.0"],
    synchro: ["v1.0"]
  };
  // --- TABLES (fin)

  // Le Worker Cloudflare qui crée le ticket GitHub répond sur le site lui-même (route /api/*).
  var URL_WORKER = "/api/signaler";
  var SEUIL_COMPRESSION = 1024 * 1024;
  var MAX_OCTETS_SOURCE = 50 * 1024 * 1024; // au-delà, on ne tente même pas de décoder
  // Essais de compression : [grand côté maximal, qualité].
  var PALIERS = [[2200, 0.82], [2200, 0.70], [1600, 0.82], [1600, 0.70], [1600, 0.55]];
  var PALIERS_SECOURS = [[1280, 0.70], [1024, 0.70], [800, 0.60]]; // seulement si la limite l'exige
  var TYPES_IMAGES = ["image/jpeg", "image/png", "image/webp"];

  var form = document.getElementById("form-signalement");
  if (!form) return;

  function $(id) { return document.getElementById(id); }
  function connu(table, cle) { return Object.prototype.hasOwnProperty.call(table, cle); }

  var radioBug = $("type-bug");
  var radioSuggestion = $("type-suggestion");
  var selJeu = $("jeu");
  var autreJeu = $("autre-jeu");
  var versionChoix = $("version-choix");
  var versionTexte = $("version-texte");
  var versionInconnue = $("version-inconnue");
  var selSupport = $("support");
  var supportLibre = $("support-libre");
  var lieu = $("lieu");
  var desc = $("description");
  var contact = $("contact");
  var sansCompte = $("sans-compte");
  var compteur = $("desc-compteur");
  var fichierInput = $("captures");
  var liste = $("apercus");
  var infoImages = $("images-info");
  var statut = $("statut");
  var bouton = $("envoyer");
  var secours = $("secours");
  var lienGithub = $("lien-github");
  var widget = $("turnstile");

  var images = []; // { fichier, url }
  var preparation = false;
  var enCours = false;

  autreJeu.maxLength = LIMITES.autreJeu;
  versionTexte.maxLength = LIMITES.version;
  supportLibre.maxLength = LIMITES.support;
  lieu.maxLength = LIMITES.lieu;
  contact.maxLength = LIMITES.contact;
  desc.maxLength = LIMITES.description;

  function typeChoisi() { return radioSuggestion.checked ? "suggestion" : "bug"; }

  // ---- Compteur de description
  function majCompteur() {
    var n = desc.value.trim().length;
    var reste = LIMITES.descriptionMin - n;
    compteur.textContent = reste > 0 ? "Encore " + reste + " caractère" + (reste > 1 ? "s" : "") + " minimum." : n + " caractères.";
  }
  desc.addEventListener("input", majCompteur);

  // ---- Statut
  var resume = false; // le statut annonce le nombre d'erreurs
  function dire(type, html) {
    resume = false;
    statut.className = "statut" + (type ? " statut-" + type : "");
    statut.innerHTML = html || "";
    statut.hidden = !html;
  }
  function echapper(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }

  // ---- Erreurs rattachées à leur champ (dans l'ordre de la page)
  var CHAMPS = ["jeu", "autre-jeu", "version-choix", "version-texte", "lieu", "description", "captures", "contact"];
  var descriptions = {}; // aria-describedby d'origine, à garder
  CHAMPS.forEach(function (id) { descriptions[id] = $(id).getAttribute("aria-describedby") || ""; });

  function montrerErreur(id, message) {
    var champ = $(id), p = $("err-" + id);
    p.textContent = "Erreur : " + message;
    p.hidden = false;
    // Les captures déjà acceptées restent bonnes : un refus ne rend pas le champ invalide.
    if (id !== "captures") champ.setAttribute("aria-invalid", "true");
    champ.setAttribute("aria-describedby", (descriptions[id] + " err-" + id).trim());
  }
  function effacerErreur(id) {
    var champ = $(id), p = $("err-" + id);
    p.textContent = "";
    p.hidden = true;
    champ.removeAttribute("aria-invalid");
    if (descriptions[id]) champ.setAttribute("aria-describedby", descriptions[id]);
    else champ.removeAttribute("aria-describedby");
  }
  // Les captures gèrent leurs messages elles-mêmes (l'ajout est asynchrone).
  // Plus aucune erreur à corriger : le décompte affiché n'a plus lieu d'être.
  function majResume() {
    var reste = CHAMPS.some(function (id) { return id !== "captures" && !$("err-" + id).hidden; });
    if (resume && !reste) dire("", "");
  }
  function effacerSurSaisie(ev) {
    var id = ev.target.id;
    if (id !== "captures" && CHAMPS.indexOf(id) >= 0) effacerErreur(id);
    majResume();
  }
  form.addEventListener("input", effacerSurSaisie);
  form.addEventListener("change", effacerSurSaisie);

  // ---- Listes et affichage selon le type et le jeu
  function remplir(select, choix, garder) {
    select.innerHTML = "";
    choix.forEach(function (c) { select.add(new Option(c[1], c[0])); });
    select.value = choix.some(function (c) { return c[0] === garder; }) ? garder : "";
  }

  // Choix faits pour chaque jeu : au clavier, les flèches traversent d'autres jeux
  // dont la liste remplace celle-ci, il faut retrouver le choix au retour.
  var choixSupport = {}, choixVersion = {};
  selSupport.addEventListener("change", function () { choixSupport[selJeu.value] = selSupport.value; });
  versionChoix.addEventListener("change", function () { choixVersion[selJeu.value] = versionChoix.value; });

  function changerJeu() {
    var cle = selJeu.value;
    var jeu = connu(JEUX, cle) ? JEUX[cle] : null;
    // Jeu à saisie libre : la liste est cachée, on la laisse telle quelle.
    if (jeu && !jeu.libre) {
      var supports = [["", "Je ne sais pas"]].concat(jeu.supports.map(function (s) { return [s, s]; }), [["Autre", "Autre"]]);
      remplir(selSupport, supports, connu(choixSupport, cle) ? choixSupport[cle] : selSupport.value);
    }
    if (connu(VERSIONS, cle)) {
      var versions = [["", "Choisir…"]].concat(VERSIONS[cle].map(function (v) { return [v, v]; }), [["__autre", "Autre version"], ["__inconnu", "Je ne sais pas"]]);
      remplir(versionChoix, versions, connu(choixVersion, cle) ? choixVersion[cle] : versionChoix.value);
    }
    majAffichage();
  }

  // Montre (ou cache) et active (ou désactive) : un champ caché n'est ni vérifié ni envoyé.
  function activer(bloc, champ, visible) {
    bloc.hidden = !visible;
    champ.disabled = !visible;
    champ.required = visible;
  }

  function majAffichage() {
    var bug = typeChoisi() === "bug";
    var cle = selJeu.value;
    var site = cle === "site";
    var libre = connu(JEUX, cle) && !!JEUX[cle].libre;
    var avecListe = connu(VERSIONS, cle);
    var avecVersion = bug && !site;

    document.querySelector(".sig-hero h1").textContent = bug ? "Signaler un bug" : "Faire une suggestion";
    $("sig-accroche").textContent = bug
      ? "Une faute, un texte coupé, un plantage dans une de nos traductions\u00a0? Décrivez-le ici. Le ticket est créé pour l'équipe sur GitHub, et il n'y a aucun compte à ouvrir."
      : "Une idée pour le site, un patch ou un outil\u00a0? Décrivez-la ici. Le ticket est créé pour l'équipe sur GitHub, et il n'y a aucun compte à ouvrir.";
    $("label-jeu").textContent = bug ? "Jeu concerné" : "Jeu ou partie du site concernée";

    activer($("champ-autre-jeu"), autreJeu, cle === "autre");

    $("bloc-version-support").hidden = !bug;
    $("champ-version").hidden = !avecVersion;
    activer($("bloc-version-choix"), versionChoix, avecVersion && avecListe);
    activer($("bloc-version-texte"), versionTexte, avecVersion && (!avecListe || versionChoix.value === "__autre"));
    $("label-version-texte").textContent = avecListe ? "Précisez la version" : "Version du patch";
    $("bloc-version-inconnue").hidden = !(avecVersion && !avecListe);
    versionInconnue.disabled = !(avecVersion && !avecListe);
    if (!versionInconnue.disabled && versionInconnue.checked) {
      versionTexte.disabled = true;
      versionTexte.required = false;
    }

    $("champ-support").hidden = !bug;
    selSupport.hidden = libre;
    selSupport.disabled = !bug || libre;
    supportLibre.hidden = !libre;
    supportLibre.disabled = !bug || !libre;
    $("label-support").htmlFor = libre ? "support-libre" : "support";

    activer($("champ-lieu"), lieu, bug);
    $("label-lieu").textContent = site ? "Sur quelle page du site\u00a0?" : "Où en étiez-vous dans le jeu\u00a0?";
    lieu.placeholder = site ? "Par exemple\u00a0: la page du patcher, ou son adresse" : "Par exemple\u00a0: chapitre 2, dans la boutique de Sumaru";

    $("label-description").textContent = bug ? "Description du problème" : "Votre suggestion";
    $("desc-aide").textContent = bug ? "Ce que vous avez vu, ce que vous attendiez, et comment le retrouver." : "Ce que vous proposez, et ce que cela apporterait.";
    if (!enCours) bouton.textContent = bug ? "Envoyer le signalement" : "Envoyer la suggestion";

    // Pseudo obligatoire, sauf case cochée. La saisie est gardée : décocher la rend.
    contact.disabled = sansCompte.checked;
    contact.required = !sansCompte.checked;

    CHAMPS.forEach(function (id) {
      if (id === "captures") return;
      if ($(id).disabled) effacerErreur(id);
      else if (!$("err-" + id).hidden) montrerErreur(id, messageErreur(id));
    });
    majResume();
  }

  selJeu.addEventListener("change", changerJeu);
  [radioBug, radioSuggestion, versionChoix, versionInconnue, sansCompte].forEach(function (el) {
    el.addEventListener("change", majAffichage);
  });

  // ---- Images
  // Un refus arrive après coup (compression) : on le fait annoncer.
  $("err-captures").setAttribute("role", "alert");

  function formatMo(o) {
    return (o / 1048576).toFixed(1).replace(".", ",").replace(/,0$/, "") + " Mo";
  }
  function formatTaille(o) {
    return o >= 1048576 ? (o / 1048576).toFixed(1).replace(".", ",") + " Mo" : Math.max(1, Math.round(o / 1024)) + " Ko";
  }
  function poidsTotal() {
    return images.reduce(function (s, it) { return s + it.fichier.size; }, 0);
  }

  function chargerImage(fichier) {
    return new Promise(function (ok, ko) {
      var url = URL.createObjectURL(fichier);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); ok(img); };
      img.onerror = function () { URL.revokeObjectURL(url); ko(new Error("illisible")); };
      img.src = url;
    });
  }

  function versBlob(canvas, type, qualite) {
    return new Promise(function (ok) { canvas.toBlob(ok, type, qualite); });
  }

  // Un essai : redessiner (sans jamais agrandir) puis encoder. null si le format n'est pas obtenu.
  async function encoder(img, cible, qualite, type) {
    var echelle = Math.min(1, cible / Math.max(img.naturalWidth, img.naturalHeight));
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * echelle));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * echelle));
    var ctx = canvas.getContext("2d");
    // Le JPEG n'a pas de transparence : fond blanc, sinon elle devient noire.
    if (type === "image/jpeg") {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    var blob = await versBlob(canvas, type, qualite);
    return blob && blob.type === type ? blob : null;
  }

  // Au-dessus de 1 Mo : redessiner en WebP (JPEG si le navigateur ne sait pas), en réduisant si besoin.
  async function compresser(fichier, img) {
    if (fichier.size <= SEUIL_COMPRESSION) return fichier;
    var type = "image/webp";
    var meilleur = null; // le plus léger obtenu

    // S'arrête au premier essai qui tient dans « max ».
    async function parcourir(paliers, max) {
      for (var i = 0; i < paliers.length; i++) {
        var blob = await encoder(img, paliers[i][0], paliers[i][1], type);
        if (!blob && type === "image/webp") {
          type = "image/jpeg"; // et on y reste pour les essais suivants
          blob = await encoder(img, paliers[i][0], paliers[i][1], type);
        }
        if (!blob) continue;
        if (!meilleur || blob.size < meilleur.size) meilleur = blob;
        if (blob.size <= max) return;
      }
    }

    await parcourir(PALIERS, SEUIL_COMPRESSION);
    if (meilleur && meilleur.size > LIMITES.octetsImage) await parcourir(PALIERS_SECOURS, LIMITES.octetsImage);

    if (!meilleur || meilleur.size >= fichier.size) return fichier;
    var extension = meilleur.type === "image/webp" ? ".webp" : ".jpg";
    var nom = fichier.name.replace(/\.[^.]+$/, "") + extension;
    return new File([meilleur], nom, { type: meilleur.type });
  }

  function majInfoImages() {
    infoImages.textContent = preparation ? "Préparation des images…" : images.length + " sur " + LIMITES.images + " captures, " + formatMo(poidsTotal()) + " sur " + formatMo(LIMITES.octetsTotal) + ".";
    fichierInput.disabled = preparation || images.length >= LIMITES.images;
  }

  function dessinerApercus() {
    liste.innerHTML = "";
    images.forEach(function (it, i) {
      var li = document.createElement("li");
      var img = document.createElement("img");
      img.src = it.url;
      img.alt = "Aperçu de la capture " + (i + 1);
      var info = document.createElement("span");
      info.className = "ap-info";
      info.textContent = formatTaille(it.fichier.size);
      var b = document.createElement("button");
      b.type = "button";
      b.className = "ap-retirer";
      b.setAttribute("aria-label", "Retirer la capture " + (i + 1) + " (" + it.fichier.name + ")");
      b.textContent = "Retirer";
      b.addEventListener("click", function () {
        URL.revokeObjectURL(it.url);
        images.splice(images.indexOf(it), 1);
        effacerErreur("captures");
        dessinerApercus();
        fichierInput.focus();
      });
      li.appendChild(img); li.appendChild(info); li.appendChild(b);
      liste.appendChild(li);
    });
    majInfoImages();
  }

  function refusNombre(f) { return "Huit captures au maximum : " + f.name + " n'a pas été ajoutée."; }

  async function ajouterFichiers(fichiers) {
    var refus = [];
    for (var i = 0; i < fichiers.length; i++) {
      var f = fichiers[i];
      if (images.length >= LIMITES.images) { refus.push(refusNombre(f)); continue; }
      if (TYPES_IMAGES.indexOf(f.type) < 0) { refus.push(f.name + " : seuls les JPG, PNG et WebP sont acceptés."); continue; }
      if (f.size > MAX_OCTETS_SOURCE) { refus.push(f.name + " pèse " + formatTaille(f.size) + " : 50 Mo au maximum, même avant allègement."); continue; }
      var prete;
      try {
        // Toute image est décodée, même légère : un fichier illisible est refusé ici.
        var img = await chargerImage(f);
        if (!img.naturalWidth || !img.naturalHeight) throw new Error("illisible");
        prete = await compresser(f, img);
      } catch (e) {
        refus.push(f.name + " : image illisible, votre navigateur n'a pas pu l'ouvrir.");
        continue;
      }
      // La liste a pu changer pendant la compression : on revérifie.
      if (images.length >= LIMITES.images) { refus.push(refusNombre(f)); continue; }
      if (prete.size > LIMITES.octetsImage) { refus.push(f.name + " pèse encore " + formatTaille(prete.size) + " après allègement : 4 Mo au maximum."); continue; }
      if (poidsTotal() + prete.size > LIMITES.octetsTotal) { refus.push("Les captures dépassent 18 Mo en tout : " + f.name + " n'a pas été ajoutée."); continue; }
      images.push({ fichier: prete, url: URL.createObjectURL(prete) });
    }
    return refus;
  }

  fichierInput.addEventListener("change", async function () {
    var choisis = Array.prototype.slice.call(fichierInput.files);
    fichierInput.value = "";
    if (!choisis.length) return;
    effacerErreur("captures");
    preparation = true;
    majInfoImages();
    var refus = [];
    try {
      refus = await ajouterFichiers(choisis);
    } finally {
      preparation = false;
      dessinerApercus();
    }
    if (refus.length) montrerErreur("captures", refus.join("\n"));
  });

  // ---- Valeurs saisies
  function versionSaisie() {
    if (connu(VERSIONS, selJeu.value)) {
      if (versionChoix.value === "__autre") return versionTexte.value.trim();
      if (versionChoix.value === "__inconnu" || !versionChoix.value) return "";
      return versionChoix.options[versionChoix.selectedIndex].text;
    }
    return versionInconnue.checked ? "" : versionTexte.value.trim();
  }
  function supportSaisi() {
    var jeu = JEUX[selJeu.value];
    return jeu && jeu.libre ? supportLibre.value.trim() : selSupport.value;
  }

  // ---- Lien de secours GitHub
  // Coupe sans laisser une moitié de caractère (encodeURIComponent la refuse).
  function couper(s, max) {
    return s.slice(0, max).replace(/[\uD800-\uDBFF]$/, "");
  }

  function lienSecours() {
    var cle = connu(JEUX, selJeu.value) ? selJeu.value : "site";
    var jeu = JEUX[cle];
    var type = typeChoisi();
    var bug = type === "bug";
    var nomAutre = cle === "autre" ? autreJeu.value.trim() : "";
    var champs = [
      ["Jeu", jeu.nom],
      ["Nom du jeu ou du patch", nomAutre],
      ["Version du patch", bug && cle !== "site" ? versionSaisie() : ""],
      ["Support", bug ? supportSaisi() : ""],
      ["Endroit dans le jeu", bug ? lieu.value.trim() : ""],
      ["Pseudo Discord ou GitHub", sansCompte.checked ? "" : contact.value.trim()]
    ].filter(function (c) { return c[1]; });
    var corps = champs.map(function (c) { return "- **" + c[0] + "** : " + c[1]; }).join("\n");
    corps += "\n\n## Description\n\n" + couper(desc.value.trim(), 4000) + "\n";
    if (images.length) corps += "\n(Les captures d'écran sont à glisser dans ce champ avant d'envoyer.)\n";
    var debut = desc.value.trim().replace(/\s+/g, " ");
    if (debut.length > 70) debut = couper(debut, 69) + "…";
    var titre = (bug ? "[Signalement] " : "[Suggestion] ") + (nomAutre || jeu.nom) + " : " + (debut || "…");
    return "https://github.com/" + jeu.depot + "/issues/new?title=" + encodeURIComponent(titre) + "&body=" + encodeURIComponent(corps);
  }

  function majLienSecours() { lienGithub.href = lienSecours(); }
  lienGithub.addEventListener("click", majLienSecours);
  lienGithub.addEventListener("auxclick", majLienSecours);

  function montrerSecours() {
    majLienSecours();
    secours.hidden = false;
  }

  // ---- Turnstile (seulement si la clé de site est renseignée)
  var cleSite = widget ? widget.getAttribute("data-sitekey") : "";
  var turnstileActif = !!cleSite && cleSite.indexOf("REMPLACER") < 0;
  if (turnstileActif) {
    var s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true; s.defer = true;
    s.onload = function () {
      if (window.turnstile) window.turnstile.render(widget, { sitekey: cleSite, language: "fr", theme: "dark" });
    };
    document.head.appendChild(s);
  } else if (widget) {
    widget.hidden = true;
  }

  // Tant que le script Turnstile n'est pas chargé, window.turnstile désigne le <div id="turnstile"> lui-même.
  function apiTurnstile() {
    return turnstileActif && window.turnstile && typeof window.turnstile.getResponse === "function" ? window.turnstile : null;
  }

  // ---- Envoi
  function messageErreur(id) {
    if (id === "jeu") return "Choisissez le jeu concerné.";
    if (id === "autre-jeu") return "Indiquez le nom du jeu ou du patch.";
    if (id === "version-choix") return "Choisissez la version du patch, ou « Je ne sais pas ».";
    if (id === "version-texte") return connu(VERSIONS, selJeu.value) ? "Indiquez la version du patch." : "Indiquez la version du patch, ou cochez « Je ne sais pas ».";
    if (id === "lieu") return selJeu.value === "site" ? "Indiquez sur quelle page du site." : "Indiquez où vous en étiez dans le jeu.";
    if (id === "contact") return "Indiquez votre pseudo Discord ou GitHub, ou cochez « Je n'ai ni Discord ni GitHub ».";
    return (typeChoisi() === "bug" ? "Décrivez le problème" : "Décrivez votre suggestion") + " en au moins " + LIMITES.descriptionMin + " caractères.";
  }

  // Un champ désactivé n'est pas concerné par le type ou le jeu choisi : il n'est pas vérifié.
  function fautif(id) {
    var champ = $(id);
    if (champ.disabled) return false;
    if (id === "jeu") return !connu(JEUX, champ.value);
    if (id === "description") return champ.value.trim().length < LIMITES.descriptionMin;
    return !champ.value.trim();
  }

  // Marque tous les champs fautifs et les rend dans l'ordre de la page.
  function valider() {
    return CHAMPS.filter(function (id) {
      if (id === "captures") return false;
      effacerErreur(id);
      if (!fautif(id)) return false;
      montrerErreur(id, messageErreur(id));
      return true;
    });
  }

  function reinitialiser() {
    var type = typeChoisi(), jeu = selJeu.value;
    form.reset();
    choixSupport = {};
    choixVersion = {};
    radioBug.checked = type === "bug";
    radioSuggestion.checked = type === "suggestion";
    selJeu.value = jeu;
    images.forEach(function (it) { URL.revokeObjectURL(it.url); });
    images = [];
    CHAMPS.forEach(effacerErreur);
    changerJeu();
    dessinerApercus();
    majCompteur();
  }

  function messageEnvoye(type, url, doublon) {
    var lien = "<a href=\"" + echapper(url) + "\" target=\"_blank\" rel=\"noopener noreferrer\">" + echapper(url) + "</a>";
    var bug = type === "bug";
    if (doublon) {
      return "<strong>" + (bug ? "Ce signalement avait déjà été envoyé." : "Cette suggestion avait déjà été envoyée.") + "</strong> Le ticket existe déjà : " + lien + ". Nous y avons noté votre nouvel envoi.";
    }
    return "<strong>" + (bug ? "Merci, le signalement est envoyé." : "Merci, la suggestion est envoyée.") + "</strong> Vous pouvez le suivre ici : " + lien;
  }

  form.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    if (enCours) return;
    secours.hidden = true;
    var fautifs = valider();
    if (fautifs.length) {
      dire("erreur", "Le formulaire contient " + fautifs.length + " erreur" + (fautifs.length > 1 ? "s" : "") + ".");
      resume = true;
      $(fautifs[0]).focus();
      return;
    }
    if (preparation) { dire("erreur", "Patientez : les images sont en préparation."); return; }

    var jeton = "";
    if (apiTurnstile()) {
      jeton = apiTurnstile().getResponse(widget) || "";
      if (!jeton) { dire("erreur", "Validez d'abord la vérification anti-robot."); return; }
    }

    var type = typeChoisi();
    var jeu = selJeu.value;
    var data = new FormData();
    data.append("type", type);
    data.append("jeu", jeu);
    if (jeu === "autre") data.append("autre_jeu", autreJeu.value.trim());
    if (type === "bug") {
      if (jeu !== "site") data.append("version", versionSaisie());
      data.append("support", supportSaisi());
      data.append("lieu", lieu.value.trim());
    }
    data.append("description", desc.value.trim());
    if (!sansCompte.checked) data.append("contact", contact.value.trim());
    data.append("site_web", $("site_web").value);
    data.append("turnstile", jeton);
    images.forEach(function (it) { data.append("images", it.fichier, it.fichier.name); });

    enCours = true;
    bouton.disabled = true;
    bouton.textContent = "Envoi en cours…";
    dire("info", "Envoi en cours" + (images.length ? ", les captures peuvent prendre un moment" : "") + "…");

    var reponse = null, texte = "";
    try {
      var ctl = new AbortController();
      var minuteur = setTimeout(function () { ctl.abort(); }, 60000);
      var res = await fetch(URL_WORKER, { method: "POST", body: data, signal: ctl.signal });
      clearTimeout(minuteur);
      texte = await res.text();
      try { reponse = JSON.parse(texte); } catch (e) { reponse = null; }
    } catch (e) {
      reponse = null;
    }

    enCours = false;
    bouton.disabled = false;

    if (reponse && reponse.ok && reponse.url) {
      dire("ok", messageEnvoye(type, reponse.url, reponse.doublon === true));
      reinitialiser();
      if (apiTurnstile()) apiTurnstile().reset(widget);
      statut.scrollIntoView({ block: "nearest" });
      statut.focus({ preventScroll: true });
      return;
    }

    majAffichage();
    if (apiTurnstile()) apiTurnstile().reset(widget);
    if (reponse && reponse.erreur) {
      dire("erreur", echapper(reponse.erreur));
    } else {
      dire("erreur", "Le service d'envoi ne répond pas pour l'instant. " + (type === "bug" ? "Votre texte est toujours là" : "Votre suggestion est toujours là") + " : vous pouvez ouvrir le ticket directement sur GitHub, ou nous écrire sur Discord.");
      montrerSecours();
    }
    statut.scrollIntoView({ block: "nearest" });
  });

  // ---- Départ : la liste des jeux, puis le pré-remplissage ?type=suggestion et ?jeu=p2is
  Object.keys(JEUX).forEach(function (cle) { selJeu.add(new Option(JEUX[cle].nom, cle)); });
  try {
    var params = new URLSearchParams(location.search);
    if (params.get("type") === "suggestion") radioSuggestion.checked = true;
    var voulu = params.get("jeu");
    if (voulu && connu(JEUX, voulu)) selJeu.value = voulu;
  } catch (e) {}

  changerJeu();
  majCompteur();
  dessinerApercus();
  // Retour en arrière : le navigateur peut avoir rétabli des choix après ce script.
  window.addEventListener("pageshow", changerJeu);
})();
