(function () {
  "use strict";

  // Adresse du Cloudflare Worker qui crée le ticket GitHub.
  var URL_WORKER = "https://signaler.personalegrimoireducoeur.fr";
  var DISCORD = "https://discord.gg/personafr";

  // Table utilisée seulement pour le lien de secours. Le vrai choix du dépôt se fait dans le worker.
  var JEUX = {
    p2is: { nom: "Persona 2: Innocent Sin", depot: "Grimoire-du-Coeur/P2-IS-FR-PSP" },
    p1: { nom: "Persona 1 (PSP)", depot: "Grimoire-du-Coeur/P1-FR-PSP" },
    jackbros: { nom: "Jack Bros.", depot: "Grimoire-du-Coeur/JackBros-FR-VB" },
    smt2: { nom: "Shin Megami Tensei II", depot: "Grimoire-du-Coeur/SMT-II-FR-PSX" },
    synchro: { nom: "Synchronicity Prologue", depot: "Grimoire-du-Coeur/site" },
    pq2: { nom: "Persona Q2", depot: "Grimoire-du-Coeur/PQ2-FR-3DS" },
    site: { nom: "Le site lui-même", depot: "Grimoire-du-Coeur/site" }
  };

  var MAX_IMAGES = 4;
  var MAX_OCTETS = 4 * 1024 * 1024;
  var SEUIL_COMPRESSION = 1024 * 1024;
  var TYPES = ["image/jpeg", "image/png", "image/webp"];

  var form = document.getElementById("form-signalement");
  if (!form) return;

  var selJeu = document.getElementById("jeu");
  var desc = document.getElementById("description");
  var compteur = document.getElementById("desc-compteur");
  var fichierInput = document.getElementById("captures");
  var liste = document.getElementById("apercus");
  var infoImages = document.getElementById("images-info");
  var statut = document.getElementById("statut");
  var bouton = document.getElementById("envoyer");
  var secours = document.getElementById("secours");
  var lienGithub = document.getElementById("lien-github");
  var widget = document.getElementById("turnstile");

  var images = []; // { fichier, url }
  var enCours = false;

  // ---- Pré-remplissage : ?jeu=p2is
  try {
    var voulu = new URLSearchParams(location.search).get("jeu");
    if (voulu && JEUX[voulu]) selJeu.value = voulu;
  } catch (e) {}

  // ---- Compteur de description
  function majCompteur() {
    var n = desc.value.trim().length;
    compteur.textContent = n < 20 ? "Encore " + (20 - n) + " caractère" + (20 - n > 1 ? "s" : "") + " minimum." : n + " caractères.";
  }
  desc.addEventListener("input", majCompteur);
  majCompteur();

  // ---- Statut
  function dire(type, html) {
    statut.className = "statut" + (type ? " statut-" + type : "");
    statut.innerHTML = html || "";
    statut.hidden = !html;
  }
  function echapper(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }

  // ---- Images
  function formatTaille(o) {
    return o >= 1048576 ? (o / 1048576).toFixed(1).replace(".", ",") + " Mo" : Math.max(1, Math.round(o / 1024)) + " Ko";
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

  // Au-dessus de 1 Mo : redessiner en WebP, en réduisant si besoin, pour que l'envoi reste léger.
  async function compresser(fichier) {
    if (fichier.size <= SEUIL_COMPRESSION) return fichier;
    var img = await chargerImage(fichier);
    var largeur = img.naturalWidth, hauteur = img.naturalHeight;
    var plusGrand = Math.max(largeur, hauteur);
    var echelle = plusGrand > 2200 ? 2200 / plusGrand : 1;
    var meilleur = null;
    for (var essai = 0; essai < 4; essai++) {
      var canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(largeur * echelle));
      canvas.height = Math.max(1, Math.round(hauteur * echelle));
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      var blob = await versBlob(canvas, "image/webp", 0.82 - essai * 0.08);
      if (!blob || blob.type !== "image/webp") return fichier; // navigateur sans export WebP : on garde l'original
      meilleur = blob;
      if (blob.size <= SEUIL_COMPRESSION) break;
      echelle *= 0.8;
    }
    if (!meilleur || meilleur.size >= fichier.size) return fichier;
    var nom = fichier.name.replace(/\.[^.]+$/, "") + ".webp";
    return new File([meilleur], nom, { type: "image/webp" });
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
        dessinerApercus();
        fichierInput.focus();
      });
      li.appendChild(img); li.appendChild(info); li.appendChild(b);
      liste.appendChild(li);
    });
    infoImages.textContent = images.length + " sur " + MAX_IMAGES + " captures.";
    fichierInput.disabled = images.length >= MAX_IMAGES;
  }

  async function ajouterFichiers(fichiers) {
    var refus = [];
    for (var i = 0; i < fichiers.length; i++) {
      var f = fichiers[i];
      if (images.length >= MAX_IMAGES) { refus.push("Quatre captures au maximum : " + f.name + " n'a pas été ajoutée."); continue; }
      if (TYPES.indexOf(f.type) < 0) { refus.push(f.name + " : seuls les JPG, PNG et WebP sont acceptés."); continue; }
      if (f.size > MAX_OCTETS) { refus.push(f.name + " pèse " + formatTaille(f.size) + " : 4 Mo au maximum."); continue; }
      try {
        var prete = await compresser(f);
        images.push({ fichier: prete, url: URL.createObjectURL(prete) });
      } catch (e) {
        refus.push(f.name + " : image illisible.");
      }
    }
    dessinerApercus();
    return refus;
  }

  fichierInput.addEventListener("change", async function () {
    var choisis = Array.prototype.slice.call(fichierInput.files);
    fichierInput.value = "";
    if (!choisis.length) return;
    dire("", "");
    infoImages.textContent = "Préparation des images…";
    var refus = await ajouterFichiers(choisis);
    if (refus.length) dire("erreur", "<ul>" + refus.map(function (r) { return "<li>" + echapper(r) + "</li>"; }).join("") + "</ul>");
  });

  // ---- Lien de secours GitHub
  function lienSecours() {
    var jeu = JEUX[selJeu.value] || JEUX.site;
    var champs = [
      ["Jeu", jeu.nom],
      ["Version du patch", form.version.value.trim()],
      ["Support", form.support.value],
      ["Endroit dans le jeu", form.lieu.value.trim()],
      ["Pseudo Discord", form.discord.value.trim()]
    ].filter(function (c) { return c[1]; });
    var corps = champs.map(function (c) { return "- **" + c[0] + "** : " + c[1]; }).join("\n");
    corps += "\n\n## Description\n\n" + desc.value.trim().slice(0, 4000) + "\n";
    if (images.length) corps += "\n(Les captures d'écran sont à glisser dans ce champ avant d'envoyer.)\n";
    var debut = desc.value.trim().replace(/\s+/g, " ");
    if (debut.length > 70) debut = debut.slice(0, 69) + "…";
    var titre = "[Signalement] " + jeu.nom + " : " + (debut || "…");
    return "https://github.com/" + jeu.depot + "/issues/new?title=" + encodeURIComponent(titre) + "&body=" + encodeURIComponent(corps);
  }

  function montrerSecours() {
    lienGithub.href = lienSecours();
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

  // ---- Envoi
  function valider() {
    if (!selJeu.value) { selJeu.focus(); return "Choisissez le jeu concerné."; }
    if (desc.value.trim().length < 20) { desc.focus(); return "Décrivez le problème en au moins 20 caractères."; }
    return "";
  }

  form.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    if (enCours) return;
    secours.hidden = true;
    var probleme = valider();
    if (probleme) { dire("erreur", echapper(probleme)); return; }

    var jeton = "";
    if (turnstileActif && window.turnstile) {
      jeton = window.turnstile.getResponse(widget) || "";
      if (!jeton) { dire("erreur", "Validez d'abord la vérification anti-robot."); return; }
    }

    var data = new FormData();
    data.append("jeu", selJeu.value);
    data.append("version", form.version.value.trim());
    data.append("support", form.support.value);
    data.append("lieu", form.lieu.value.trim());
    data.append("description", desc.value.trim());
    data.append("discord", form.discord.value.trim());
    data.append("site_web", form.site_web.value);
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
    bouton.textContent = "Envoyer le signalement";

    if (reponse && reponse.ok && reponse.url) {
      dire("ok", "<strong>Merci, le signalement est envoyé.</strong> Vous pouvez le suivre ici : <a href=\"" + echapper(reponse.url) + "\" target=\"_blank\" rel=\"noopener noreferrer\">" + echapper(reponse.url) + "</a>");
      form.reset();
      images.forEach(function (it) { URL.revokeObjectURL(it.url); });
      images = [];
      dessinerApercus();
      majCompteur();
      if (turnstileActif && window.turnstile) window.turnstile.reset(widget);
      statut.scrollIntoView({ block: "nearest" });
      return;
    }

    if (turnstileActif && window.turnstile) window.turnstile.reset(widget);
    if (reponse && reponse.erreur) {
      dire("erreur", echapper(reponse.erreur));
    } else {
      dire("erreur", "Le service d'envoi ne répond pas pour l'instant. Votre texte est toujours là : vous pouvez ouvrir le ticket directement sur GitHub, ou nous écrire sur Discord.");
      montrerSecours();
    }
    statut.scrollIntoView({ block: "nearest" });
  });

  dessinerApercus();
})();
