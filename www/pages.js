/* Pages secondaires : menu mobile, galerie, dernière version du patch, recherche dans la F.A.Q. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* site ouvert directement depuis le disque (file://) : un lien vers un dossier (« p2is/ », « ./ »)
     afficherait la liste des fichiers ; on vise son index.html. En ligne, rien ne change. */
  if (location.protocol === "file:") {
    const fix = a => {
      const href = a && a.getAttribute("href");
      if (!href || /^[a-z]+:|^\/\//i.test(href) || href.startsWith("#")) return;
      const [path, hash] = href.split("#");
      if (path === "" || path.endsWith("/")) a.setAttribute("href", path + "index.html" + (hash !== undefined ? "#" + hash : ""));
    };
    // tous les liens dès le chargement (clic du milieu, « ouvrir dans un nouvel onglet ») ;
    // puis ceux ajoutés plus tard (fiches du catalogue) au moment où on les vise
    $$("a[href]").forEach(fix);
    ["click", "auxclick", "contextmenu", "mousedown"].forEach(t => document.addEventListener(t, e => fix(e.target.closest("a[href]")), true));
  }

  /* site installable : le service worker garde les pages vues et le patcher pour le hors-ligne */
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }

  /* menu mobile */
  const toggle = $("#navToggle"), nav = $("#siteNav");
  if (toggle && nav) {
    const icon = toggle.querySelector("path");
    const traits = icon && icon.getAttribute("d");  // le tracé écrit par tools/entete.py, remis à la fermeture
    const setMenu = open => {
      nav.classList.toggle("open", open);
      document.documentElement.classList.toggle("nav-open", open);  // la page dessous ne défile plus
      toggle.setAttribute("aria-expanded", open);
      toggle.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
      if (icon) icon.setAttribute("d", open ? "M3.9 18L7 19.1L20.1 6L17 4.9zM3.9 6L17 19.1L20.1 18L7 4.9z" : traits);
    };
    toggle.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
    nav.addEventListener("click", e => { if (e.target.closest("a")) setMenu(false); });
    addEventListener("keydown", e => { if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); toggle.focus(); } });
    matchMedia("(min-width: 961px)").addEventListener("change", e => { if (e.matches) setMenu(false); });
    // ordinateur : le menu « Plus » (guide, vidéos, partenaires, changelog…)
    const more = $(".nav-more"), plus = $("#navPlus");
    if (more && plus) {
      const setPlus = open => { plus.classList.toggle("open", open); more.setAttribute("aria-expanded", open); };
      more.addEventListener("click", e => { e.stopPropagation(); setPlus(!plus.classList.contains("open")); });
      document.addEventListener("click", e => { if (!e.target.closest("#navPlus")) setPlus(false); });
      addEventListener("keydown", e => { if (e.key === "Escape" && plus.classList.contains("open")) { setPlus(false); more.focus(); } });
    }
  }

  /* recherche, sur toutes les pages : le bouton loupe de l'en-tête, la touche « / » ou Ctrl+K.
     Le catalogue (data.min.js) n'est chargé qu'à la première ouverture. */
  const findBtn = $(".nav-search");
  if (findBtn) {
    const root = findBtn.dataset.search.replace(/data\.min\.js.*$/, "");
    const STATUS = { green: ["official", "Traduction officielle"], yellow: ["done", "Fan-trad terminée"], orange: ["wip", "Fan-trad en cours"], blue: ["soon", "Français annoncé"] };
    const QUICK = [["Nos traductions", root ? root + "#traductions" : "#traductions"], ["Tout le catalogue", root + "jeux/"], ["Promos du moment", root + "promos/"], ["Patcher un jeu", root + "patcher/"], ["Aide et installation", root + "faq.html"]];
    const ALIAS = { smt: "shin megami tensei", p1: "persona psp", p2: "persona 2", p2is: "persona 2 innocent sin", p2ep: "persona 2 eternal punishment", p3: "persona 3", p3p: "persona 3 portable", p3r: "persona 3 reload", p4: "persona 4", p4g: "persona 4 golden", p5: "persona 5", p5r: "persona 5 royal", p5s: "persona 5 strikers", p5t: "persona 5 tactica", p5x: "persona 5 phantom x", pq: "persona q", pq2: "persona q2", p4au: "persona 4 arena ultimax", smtv: "shin megami tensei v", tms: "tokyo mirage", eo: "etrian odyssey", sh2: "soul hackers 2", dds: "digital devil" };
    const fold = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    const esc = t => String(t ?? "").replace(/[&<>\x22]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const near = (a, b) => {  // une faute de frappe tolérée sur les mots de 4 lettres et plus
      if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
      let i = 0, j = 0, d = 0;
      while (i < a.length && j < b.length) {
        if (a[i] === b[j]) { i++; j++; continue; }
        if (++d > 1) return false;
        if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
      }
      return d + (a.length - i) + (b.length - j) <= 1;
    };
    let items = null, box, input, body, links = [], sel = -1, last = null;
    const load = () => items ? Promise.resolve() : new Promise((ok, ko) => {
      if (typeof megatenData !== "undefined") return ok();
      const sc = document.createElement("script");
      sc.src = findBtn.dataset.search; sc.onload = ok; sc.onerror = ko;
      document.head.appendChild(sc);
    }).then(() => {
      items = megatenData.map(e => ({ e, t: fold(e.title), k: fold([e.title, e.series, e.subcategory, e.platform, e.traduction].join(" ")).split(" ") }));
    });
    const words = q => fold(q).split(" ").filter(Boolean).flatMap(w => fold(ALIAS[w] || w).split(" "));
    const search = q => {
      const ws = words(q), qq = ws.join(" ");
      if (!ws.length) return [];
      return items.map(it => {
        let score = 0;
        for (const w of ws) {
          if (it.k.some(t => t.startsWith(w))) score += 3;
          else if (it.k.some(t => near(w, t))) score += 1;
          else return null;
        }
        if (it.t.startsWith(qq)) score += 6; else if (it.t.includes(qq)) score += 3;
        return { it, score };
      }).filter(Boolean).sort((a, b) => b.score - a.score || a.it.e.title.localeCompare(b.it.e.title, "fr")).slice(0, 8).map(r => r.it.e);
    };
    const mark = n => {
      links.forEach((a, i) => a.classList.toggle("sel", i === n));
      sel = n;
      if (links[n]) links[n].scrollIntoView({ block: "nearest" });
    };
    const render = () => {
      const q = input.value.trim();
      if (!q) {
        body.innerHTML = `<p class="find-note">Un jeu, un manga, une console ou un surnom (p5r, smt v, nocturne…).</p><ul class="find-quick">` +
          QUICK.map(([n, h]) => `<li><a href="${h}">${n}</a></li>`).join("") + `</ul>`;
      } else if (!items) {
        body.innerHTML = `<p class="find-note">Chargement du catalogue…</p>`;
      } else {
        const res = search(q), all = `${root}jeux/?q=${encodeURIComponent(q)}`;
        body.innerHTML = (res.length
          ? `<ul class="find-res">` + res.map(e => {
              const st = STATUS[e.status] || STATUS.green;
              return `<li><a href="${root}jeux/${esc(e.folder_name)}/">` +
                (e.coverUrl ? `<img src="${root}${esc(e.coverUrl)}" alt="" width="42" height="63" loading="lazy" decoding="async">` : `<span class="find-ph"></span>`) +
                `<span><b>${esc(e.title)}</b><small>${esc(e.platform)}<span class="status ${st[0]}">${st[1]}</span></small></span></a></li>`;
            }).join("") + `</ul>`
          : `<p class="find-note">Rien trouvé pour « ${esc(q)} ». Le catalogue cherche aussi dans les consoles et les traducteurs :</p>`) +
          `<a class="find-all" href="${all}">Chercher « ${esc(q)} » dans tout le catalogue</a>`;
      }
      links = $$("a", body);
      mark(q && links.length > 1 ? 0 : -1);
    };
    const build = () => {
      box = document.createElement("div");
      box.className = "find";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      box.setAttribute("aria-label", "Chercher dans le Grimoire");
      box.innerHTML = `<div class="find-panel"><div class="find-field">${findBtn.querySelector("svg").outerHTML}` +
        `<input type="search" placeholder="Chercher un jeu, un manga, un animé…" autocomplete="off" spellcheck="false" aria-label="Chercher un jeu, un manga, un animé">` +
        `<button class="find-close" type="button" aria-label="Fermer la recherche"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.9 18L7 19.1L20.1 6L17 4.9zM3.9 6L17 19.1L20.1 18L7 4.9z"/></svg></button></div>` +
        `<div class="find-body"></div></div>`;
      document.body.appendChild(box);
      input = $("input", box); body = $(".find-body", box);
      input.addEventListener("input", () => { render(); if (!items) load().then(render, () => {}); });
      input.addEventListener("keydown", e => {
        if (e.key === "ArrowDown") { e.preventDefault(); mark(Math.min(sel + 1, links.length - 1)); }
        else if (e.key === "ArrowUp") { e.preventDefault(); mark(Math.max(sel - 1, 0)); }
        else if (e.key === "Enter") {
          e.preventDefault();
          const q = input.value.trim(), go = links[sel] || links[0];
          if (go) location.href = go.href; else if (q) location.href = `${root}jeux/?q=${encodeURIComponent(q)}`;
        }
      });
      $(".find-close", box).addEventListener("click", close);
      box.addEventListener("click", e => { if (e.target === box) close(); else if (e.target.closest("a")) close(true); });
    };
    const open = () => {
      if (!box) build();
      last = document.activeElement;
      box.classList.add("open");
      document.documentElement.classList.add("locked");
      render();
      load().then(() => { if (input.value.trim()) render(); }, () => {});
      requestAnimationFrame(() => input.focus());
    };
    function close(keep) {
      if (!box || !box.classList.contains("open")) return;
      box.classList.remove("open");
      document.documentElement.classList.remove("locked");
      if (keep !== true && last) last.focus({ preventScroll: true });
    }
    findBtn.addEventListener("click", open);
    // un survol ou un appui suffit à précharger le catalogue : la recherche répond dès la première lettre
    ["pointerenter", "touchstart", "focus"].forEach(t => findBtn.addEventListener(t, () => load().catch(() => {}), { once: true, passive: true }));
    document.addEventListener("keydown", e => {
      const typing = /^(input|textarea|select)$/i.test(e.target.tagName) || e.target.isContentEditable;
      if (box && box.classList.contains("open") && e.key === "Escape") { e.preventDefault(); close(); return; }
      if ((e.key === "/" && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) { e.preventDefault(); open(); }
    });
    // les liens « chercher » d'une page (accueil, 404) ouvrent la même recherche
    $$("[data-find]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); open(); if (b.dataset.find) { input.value = b.dataset.find; render(); } }));
  }

  /* accueil : les affiches des autres traductions. Chaque affiche a une position continue autour du centre
     (0 = au centre, 1 = à droite…) : pendant un glisser, tout suit le doigt ou la souris image par image,
     l'assombrissement et la taille compris ; au lâcher, l'élan choisit l'affiche et tout se recale en douceur.
     Une affiche qui passe d'un bord à l'autre le fait hors de l'écran, sans animation. */
  const projs = $("#projsList");
  if (projs && projs.children.length > 1) {
    const cartes = [...projs.children], n = cartes.length;
    const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let pos = 0, tir = null, bloque = 0;
    const avant = new Array(n).fill(null);
    projs.classList.add("pile");
    projs.tabIndex = 0;
    const pas = () => cartes[0].offsetWidth + (innerWidth < 761 ? 14 : 26);
    const rang = () => ((Math.round(pos) % n) + n) % n;
    const place = (anime) => {
      const p = pas(), c = rang();
      const x0 = Math.round((projs.clientWidth - cartes[0].offsetWidth) / 2);
      projs.scrollLeft = 0;
      projs.classList.toggle("anime", !!anime && !calme);
      cartes.forEach((li, k) => {
        let f = ((k - pos) % n + n) % n;
        if (f >= n / 2) f -= n;
        const saut = avant[k] !== null && Math.abs(f - avant[k]) > n / 2;
        avant[k] = f;
        const d = Math.min(1, Math.abs(f));
        li.style.transition = saut ? "none" : "";
        li.style.transform = `translateX(${x0 + (tir && tir.bouge ? f * p : Math.round(f * p))}px) scale(${1 - d * .08})`;
        li.style.setProperty("--d", d.toFixed(3));
        li.style.zIndex = String(10 - Math.round(Math.abs(f) * 2));
        const centre = k === c;
        li.classList.toggle("is-centre", centre);
        li.setAttribute("aria-hidden", String(!centre));
        li.querySelectorAll("a").forEach(x => { x.tabIndex = centre && x.getAttribute("aria-hidden") !== "true" ? 0 : -1; });
      });
    };
    const aller = cible => { pos = Math.round(cible); place(true); };
    place(false);
    $$("[data-projs]").forEach(bt => bt.addEventListener("click", () => aller(Math.round(pos) + Number(bt.dataset.projs))));
    projs.addEventListener("keydown", e => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault(); aller(Math.round(pos) + (e.key === "ArrowRight" ? 1 : -1));
    });
    projs.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      tir = { x: e.clientX, y: e.clientY, depart: pos, bouge: false, id: e.pointerId, hist: [[e.timeStamp, e.clientX]] };
    });
    projs.addEventListener("pointermove", e => {
      if (!tir || e.pointerId !== tir.id) return;
      const dx = e.clientX - tir.x, dy = e.clientY - tir.y;
      if (!tir.bouge) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { tir = null; return; }  // la page défile
        if (Math.abs(dx) < 6) return;
        tir.bouge = true; projs.classList.add("dragging");
        try { projs.setPointerCapture(tir.id); } catch (_) {}
      }
      e.preventDefault();
      tir.hist.push([e.timeStamp, e.clientX]);
      if (tir.hist.length > 6) tir.hist.shift();
      pos = tir.depart - dx / pas();
      place(false);
    });
    const lacher = e => {
      if (!tir || (e && e.pointerId !== undefined && e.pointerId !== tir.id)) return;
      const t = tir; tir = null;
      projs.classList.remove("dragging");
      if (!t.bouge) return;
      bloque = Date.now();
      // vitesse sur les derniers instants du geste (px par ms), pour l'élan
      const h = t.hist, a0 = h[0], a1 = h[h.length - 1];
      const v = a1[0] > a0[0] ? (a1[1] - a0[1]) / (a1[0] - a0[0]) : 0;
      let cible = pos - Math.max(-1.2, Math.min(1.2, v * 180 / pas()));
      // un geste net passe au moins à l'affiche voisine
      if (Math.round(cible) === Math.round(t.depart) && Math.abs(pos - t.depart) > .12) cible = t.depart + Math.sign(pos - t.depart);
      aller(cible);
    };
    projs.addEventListener("pointerup", lacher);
    projs.addEventListener("pointercancel", lacher);
    // pas de lostpointercapture : la capture passe de l'enfant touché à projs et ce
    // événement remonterait ici, ce qui lâcherait le geste dès 6 px
    // un clic sur une affiche de côté la ramène au centre ; pas de clic juste après un glisser
    // un clic sur un lien de la carte du centre envoie une seule balise anonyme à clic.php ;
    // un glisser ou un clic sur une carte de côté n'est jamais compté
    projs.addEventListener("click", e => {
      if (Date.now() - bloque < 350) { e.preventDefault(); e.stopPropagation(); return; }
      const li = e.target.closest(".proj");
      if (!li) return;
      if (li.classList.contains("is-centre")) {
        // mesure des clics (clic.php) : quelle carte, quel lien ; rien d'autre n'est envoyé
        const a = e.target.closest("a[data-clic]");
        if (a && navigator.sendBeacon) { try { navigator.sendBeacon("clic.php", a.dataset.clic); } catch (_) {} }
        return;
      }
      e.preventDefault(); e.stopPropagation();
      let f = ((cartes.indexOf(li) - pos) % n + n) % n;
      if (f >= n / 2) f -= n;
      aller(pos + f);
    }, { capture: true });
    projs.addEventListener("dragstart", e => e.preventDefault());
    projs.addEventListener("scroll", () => { if (projs.scrollLeft) projs.scrollLeft = 0; });
    addEventListener("resize", () => place(false));
  }

  /* accueil : les nouveautés passent l'une après l'autre dans la ligne sous le menu */
  const nouv = $$(".news-bar .hero-news li");
  if (nouv.length) {
    let k = 0, arret = false;
    nouv[0].classList.add("on");
    const bar = nouv[0].closest(".news-bar");
    bar.addEventListener("pointerenter", () => { arret = true; });
    bar.addEventListener("pointerleave", () => { arret = false; });
    bar.addEventListener("focusin", () => { arret = true; });
    bar.addEventListener("focusout", () => { arret = false; });
    if (nouv.length > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches) setInterval(() => {
      if (arret || document.hidden) return;
      const a = nouv[k]; k = (k + 1) % nouv.length;
      a.classList.add("out"); a.classList.remove("on");
      setTimeout(() => a.classList.remove("out"), 520);
      nouv[k].classList.add("on");
    }, 5000);
  }

  /* accueil : rubrique du menu soulignée selon la partie de la page à l'écran */
  const secLinks = $$(".nav-main[data-sec]").filter(a => document.getElementById(a.dataset.sec));
  /* carrousel de jaquettes de l'accueil (tools/accueil.py écrit les jaquettes) : en 3D autour de celle du centre,
     sans fin, triable par série, qui tourne seul quand on n'y touche pas. Le fond du bloc prend l'illustration
     du jeu du centre, la légende dit où y jouer et s'il est en promo ; un clic sur lui retourne la jaquette. */
  const flow = $(".cat-wall");
  if (flow && flow.children.length > 2 && "IntersectionObserver" in window) {
    const zone = flow.closest(".cat"), boite = flow.closest(".cat-flow");
    const tous = [...flow.children], tabs = $(".cat-tabs"), pauseBtn = $(".cat-pause");
    const capT = $(".cat-cap-t"), capM = $(".cat-cap-m");
    const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let items = [], n = 0, pas = 1, premier = 0, centre = null, iCentre = 0, actifs = new Set(), raf = 0, fin = 0;
    let promos = null, tir = null, survol = false, vu = false, dernier = 0, pause = true, doigt = false, portee = 8, bloqueMur = 0, bougeT = 0;

    const mesurer = () => {
      pas = items[1].offsetLeft - items[0].offsetLeft;
      premier = items[0].offsetLeft + items[0].offsetWidth / 2;
      portee = Math.ceil(flow.clientWidth / 2 / pas) + 2;  // au-delà, les jaquettes sont hors de l'écran : on ne les dessine pas
    };
    const ici = () => (flow.scrollLeft + flow.clientWidth / 2 - premier) / pas;
    const aller = (i, doux = true) => flow.scrollTo({ left: premier + i * pas - flow.clientWidth / 2, behavior: doux && !calme ? "smooth" : "auto" });
    const regler = (li, d) => {
      const a = Math.min(Math.abs(d), 4), ad = Math.abs(d);
      li.classList.toggle("loin", ad > portee);
      li.classList.toggle("proche", ad < 3.5);
      li.style.setProperty("--d", Math.max(-1, Math.min(1, d)).toFixed(3));
      li.style.setProperty("--a", a.toFixed(3));
      li.style.zIndex = 100 - Math.round(a * 10);
    };

    // le fond : deux calques qui se relaient en fondu
    const amb = [0, 1].map(() => {
      const im = new Image();
      im.className = "cat-amb"; im.alt = ""; im.decoding = "async";
      boite.insertBefore(im, tabs);
      return im;
    });
    let ambI = 0, ambT = 0;
    const bandeau = li => { const img = li.querySelector(".cf-shot img"); if (img && !img.getAttribute("src")) img.src = img.dataset.src; };
    const fond = li => {
      clearTimeout(ambT);
      ambT = setTimeout(() => {
        bandeau(li);
        const full = li.dataset.fond;
        if (!full) {  // sans illustration : le fond fixe .cat-bg reste visible
          amb.forEach(a => { a.classList.remove("on"); delete a.dataset.src; });
          return;
        }
        const im = amb[ambI ^ 1];
        const large = Math.max(im.offsetWidth, im.offsetHeight * 1920 / 620) * devicePixelRatio > 800;
        const src = large ? full : li.querySelector(".cf-shot img").dataset.src;
        if (amb[ambI].dataset.src === src) return;
        im.onload = () => { if (im.dataset.src !== src) return; amb[ambI].classList.remove("on"); im.classList.add("on"); ambI ^= 1; };
        im.dataset.src = src;
        im.style.objectPosition = li.dataset.pos || "";
        im.src = src;
      }, 260);
    };

    const legende = li => {
      capT.textContent = li.querySelector("img").alt;
      const st = document.createElement("span"), co = document.createElement("span");
      st.className = "status " + li.dataset.statut; st.textContent = li.dataset.statutNom;
      co.textContent = li.dataset.consoles;
      const bouts = [st, co], p = promos && promos[li.dataset.slug];
      if (p) {
        const a = document.createElement("a"), f = finPromo(p);
        a.className = "cat-cap-promo"; a.href = "promos/";
        a.textContent = `En promo : ${p.prix} sur ${NOMS[p.b][0]} (-${p.remise} %)` + (f ? `, ${f}` : "");
        bouts.push(a);
      }
      capM.replaceChildren(...bouts);
    };

    const tourner = (li, oui) => {
      li.classList.toggle("flip", oui);
      li.querySelectorAll(".cf-link").forEach(el => { el.tabIndex = oui ? 0 : -1; });
      if (oui) bandeau(li);
    };
    const changer = (li, i) => {
      if (centre) { centre.classList.remove("is-centre"); tourner(centre, false); const f = centre.querySelector(".cf-front"); if (f) f.tabIndex = -1; }
      centre = li; iCentre = i;
      li.classList.add("is-centre");
      li.querySelector(".cf-front").tabIndex = 0;
      legende(li);
      fond(li);
    };
    const place = tout => {
      raf = 0;
      const c = ici(), i0 = Math.max(0, Math.min(items.length - 1, Math.round(c))), neuf = new Set();
      const r = portee + 1, lo = tout ? 0 : Math.max(0, i0 - r), hi = tout ? items.length - 1 : Math.min(items.length - 1, i0 + r);
      for (let i = lo; i <= hi; i++) { regler(items[i], i - c); if (Math.abs(i - i0) <= r) neuf.add(items[i]); }
      actifs.forEach(li => { if (!neuf.has(li)) regler(li, items.indexOf(li) - c); });
      actifs = neuf;
      if (items[i0] !== centre) changer(items[i0], i0);
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(() => place(false)); };

    // sans fin : la liste est copiée de part et d'autre ; une fois arrêté, on revient sans bruit dans la copie du milieu
    let copies = 3;
    const finBouge = () => { clearTimeout(bougeT); bougeT = setTimeout(() => flow.classList.remove("bouge"), 200); };
    const recaler = () => {
      if (tir || doigt) { finBouge(); return; }  // jamais sous le doigt ni pendant qu'on tire à la souris
      const i = Math.round(ici()), m = (copies - 1) >> 1, cible = m * n + ((i % n) + n) % n;
      if (cible === i) { finBouge(); return; }
      const focus = flow.contains(document.activeElement);
      const retournee = !!centre && centre.classList.contains("flip");
      clearTimeout(bougeT);
      flow.classList.remove("bouge");
      flow.scrollLeft += (cible - i) * pas;
      place(true);
      if (retournee) {
        // la jaquette retournée suit dans la copie du milieu, sans animation
        const cf = items[cible].querySelector(".cf-in");
        if (cf) cf.style.transition = "none";
        tourner(items[cible], true);
        if (cf) { void cf.offsetWidth; requestAnimationFrame(() => { cf.style.transition = ""; }); }
      }
      if (focus) items[cible].querySelector(".cf-front").focus({ preventScroll: true });
    };
    const rendre = (liste, depart) => {
      n = liste.length;
      copies = n < 12 ? 5 : 3;
      const m = (copies - 1) >> 1, tout = [];
      for (let c = 0; c < copies; c++) liste.forEach(li => {
        const x = c === m ? li : li.cloneNode(true);
        x.classList.remove("is-centre", "flip");
        if (c === m) x.removeAttribute("aria-hidden"); else x.setAttribute("aria-hidden", "true");
        x.querySelectorAll("a").forEach(a => { a.tabIndex = -1; });
        tout.push(x);
      });
      flow.replaceChildren(...tout);
      items = tout; actifs = new Set(); centre = null;
      mesurer();
      aller(m * n + Math.max(0, liste.indexOf(depart)), false);
      place(true);
    };

    const demarrer = () => {
      rendre(tous, tous[0]);
      tabs.hidden = false;
      $$("[data-flow]").forEach(b => { b.hidden = false; });
      prixJson("").then(d => {
        if (!d) return;
        promos = {};
        Object.entries(d.jeux || {}).forEach(([slug, j]) => Object.entries(j).forEach(([b, p]) => {
          if (p.remise && NOMS[b] && (!promos[slug] || p.remise > promos[slug].remise)) promos[slug] = { ...p, b };
        }));
        if (centre) legende(centre);
      }).catch(() => {});
    };
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); demarrer(); } }, { rootMargin: "400px 0px" });
    io.observe(boite);
    new IntersectionObserver(es => { vu = es[0].isIntersecting; }, { threshold: .35 }).observe(boite);

    flow.addEventListener("scroll", () => {
      if (!flow.classList.contains("bouge")) {
        flow.classList.add("bouge");
        if (centre) { const t = centre.querySelector(".cf-tilt"); if (t) { t.style.removeProperty("--tx"); t.style.removeProperty("--ty"); } }
      }
      queue(); clearTimeout(fin); fin = setTimeout(recaler, 200);
    }, { passive: true });
    // pendant que la page défile sous une souris immobile, aucune transition d'inclinaison ni de reflet sur les jaquettes
    let defT = 0;
    addEventListener("scroll", () => { flow.classList.add("defile"); clearTimeout(defT); defT = setTimeout(() => flow.classList.remove("defile"), 350); }, { passive: true });
    flow.addEventListener("touchstart", () => { doigt = true; }, { passive: true });
    addEventListener("touchend", () => { if (!doigt) return; doigt = false; clearTimeout(fin); fin = setTimeout(recaler, 400); }, { passive: true });
    addEventListener("touchcancel", () => { doigt = false; }, { passive: true });
    addEventListener("resize", () => { if (!items.length) return; mesurer(); aller(iCentre, false); place(true); });

    // les séries
    tabs.addEventListener("click", e => {
      const b = e.target.closest("[data-filtre]");
      if (!b || b.getAttribute("aria-pressed") === "true") return;
      $$("[data-filtre]", tabs).forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      b.scrollIntoView({ inline: "nearest", block: "nearest", behavior: calme ? "auto" : "smooth" });
      const liste = b.dataset.filtre === "tout" ? tous : tous.filter(li => li.dataset.serie === b.dataset.filtre);
      rendre(liste, liste[0]);
      dernier = Date.now();
    });

    // il tourne seul toutes les quatre secondes, sauf quand on le regarde de près ou qu'on vient d'y toucher
    const majPause = () => {
      pauseBtn.setAttribute("aria-pressed", String(pause));
      const t = pause ? "Reprendre le défilement" : "Mettre en pause le défilement";
      pauseBtn.setAttribute("aria-label", t);
      pauseBtn.title = t;
    };
    majPause();
    pauseBtn.addEventListener("click", () => {
      pause = !pause; majPause(); dernier = 0;
      if (!pause && centre) aller(iCentre + 1);  // il repart tout de suite, même avec la souris encore sur le bouton
    });
    flow.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") survol = true; });
    flow.addEventListener("pointerleave", () => { survol = false; });
    ["pointerdown", "wheel", "keydown", "touchstart"].forEach(t => boite.addEventListener(t, () => { dernier = Date.now(); }, { passive: true }));
    setInterval(() => {
      if (pause || survol || !vu || !centre || document.hidden || Date.now() - dernier < 7000 || flow.contains(document.activeElement) || centre.classList.contains("flip")) return;
      aller(iCentre + 1);
    }, 4200);

    // flèches à l'écran et au clavier
    $$("[data-flow]").forEach(b => b.addEventListener("click", () => aller(iCentre + Number(b.dataset.flow))));
    boite.addEventListener("keydown", e => {
      if (e.key === "Escape" && centre && centre.classList.contains("flip")) { tourner(centre, false); centre.querySelector(".cf-front").focus(); return; }
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.target.closest(".cat-tabs")) return;
      e.preventDefault();
      const i = iCentre + (e.key === "ArrowRight" ? 1 : -1);
      aller(i);
      if (flow.contains(document.activeElement)) items[i].querySelector(".cf-front").focus({ preventScroll: true });
    });

    // un clic sur une jaquette l'amène au centre ; sur celle du centre, il la retourne
    flow.addEventListener("click", e => {
      if (Date.now() - bloqueMur < 350) { e.preventDefault(); e.stopPropagation(); return; }
      const li = e.target.closest("li");
      if (!li || e.target.closest(".cf-link")) return;
      e.preventDefault();
      if (li !== centre) { aller(items.indexOf(li)); return; }
      const oui = !li.classList.contains("flip");
      tourner(li, oui);
      if (e.detail === 0) li.querySelector(oui ? ".cf-link" : ".cf-front").focus({ preventScroll: true });
    });

    // l'inclinaison suit la souris sur la jaquette du centre (une fois par image affichée)
    let incl = null, inclRaf = 0;
    flow.addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse" || calme || tir || e.buttons || flow.classList.contains("bouge") || e.target.closest(".cf-link")) return;
      const t = e.target.closest(".is-centre .cf-tilt");
      if (!t) return;
      incl = { t, x: e.clientX, y: e.clientY };
      if (!inclRaf) inclRaf = requestAnimationFrame(() => {
        inclRaf = 0;
        const r = incl.t.parentNode.getBoundingClientRect();
        incl.t.style.setProperty("--tx", Math.max(-.5, Math.min(.5, (incl.x - r.left) / r.width - .5)).toFixed(3));
        incl.t.style.setProperty("--ty", Math.max(-.5, Math.min(.5, (incl.y - r.top) / r.height - .5)).toFixed(3));
      });
    });
    flow.addEventListener("pointerout", e => {
      const t = e.target.closest(".cf-tilt");
      if (t && !t.contains(e.relatedTarget)) { t.style.removeProperty("--tx"); t.style.removeProperty("--ty"); }
    });

    // à la souris, on attrape le carrousel et on le fait tourner
    flow.addEventListener("pointerdown", e => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if (e.target.closest(".cf-link")) return;
      tir = { x: e.clientX, left: flow.scrollLeft, bouge: false };
    });
    addEventListener("pointermove", e => {
      if (!tir) return;
      const dx = e.clientX - tir.x;
      if (!tir.bouge && Math.abs(dx) > 6) { tir.bouge = true; flow.classList.add("dragging"); }
      if (tir.bouge) flow.scrollLeft = tir.left - dx * 1.4;
    });
    addEventListener("pointerup", () => {
      if (!tir) return;
      const bouge = tir.bouge;
      tir = null;
      if (!bouge) return;
      flow.classList.remove("dragging");
      bloqueMur = Date.now();
      aller(Math.round(ici()));
    });
    const abandon = () => { tir = null; flow.classList.remove("dragging"); };
    addEventListener("pointercancel", abandon);
    addEventListener("blur", abandon);
    flow.addEventListener("dragstart", e => e.preventDefault());
  }

  if (secLinks.length && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) secLinks.forEach(a => a.classList.toggle("on", a.dataset.sec === e.target.id));
      else secLinks.forEach(a => { if (a.dataset.sec === e.target.id) a.classList.remove("on"); });
    }), { rootMargin: "-40% 0px -55% 0px" });
    secLinks.forEach(a => io.observe(document.getElementById(a.dataset.sec)));
  }

  /* accueil : chiffres du serveur Discord en direct (la page affiche d'abord ceux écrits dans le HTML) */
  const members = $("#stat-members-card");
  if (members) addEventListener("load", () => setTimeout(async () => {
    const KEY = "discord_live_stats_cache_v2", TTL = 10 * 60 * 1000;
    const nf = n => Number(n).toLocaleString("fr-FR");
    const apply = (online, total) => {
      if (total) members.textContent = nf(total);
      const on = $("#stat-online-card"); if (on && online) on.textContent = nf(online);
    };
    try {
      const c = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (c) { apply(c.online, c.members); if (Date.now() - c.time < TTL) return; }
    } catch (e) {}
    try {
      const r = await fetch("https://discord.com/api/v10/invites/personafr?with_counts=true");
      if (!r.ok) return;
      const d = await r.json();
      apply(d.approximate_presence_count, d.approximate_member_count);
      // l'icône du serveur change avec les saisons : on prend toujours celle du moment
      const ic = document.getElementById("discord-server-icon"), g = d.guild;
      if (ic && g && g.id && g.icon) ic.src = `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.webp?size=128`;
      try { sessionStorage.setItem(KEY, JSON.stringify({ online: d.approximate_presence_count, members: d.approximate_member_count, time: Date.now() })); } catch (e) {}
    } catch (e) { /* on garde les valeurs écrites dans la page */ }
  }, 1000));

  /* illustrations suivantes de l'accueil : chargées après la page, pour ne pas retarder la première */
  const later = $$("img[data-src]").filter(im => !im.closest(".cf-shot"));
  if (later.length) addEventListener("load", () => setTimeout(() => later.forEach(im => { im.src = (matchMedia("(max-width: 760px)").matches && im.dataset.mob) || im.dataset.src; }), 1200));

  /* visionneuse : toute image marquée data-lb s'agrandit dans la page.
     Les images d'un même groupe (data-lb="nom") défilent ensemble ; le conteneur [data-lb-actions]
     le plus proche fournit les boutons affichés sous l'image (fiche du jeu, installation…). */
  $$(".captures > div > a").forEach(a => { a.dataset.lb = "captures"; });
  const triggers = $$("[data-lb]");
  if (triggers.length) {
    const box = document.createElement("div");
    box.className = "lightbox";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "Image agrandie");
    box.innerHTML = `<div class="lb-stage"><img alt="" decoding="async"></div>
      <div class="lb-bar"><p class="lb-cap"></p><span class="lb-count"></span><div class="lb-actions"></div></div>
      <button class="lb-close" type="button" aria-label="Fermer"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.9 18L7 19.1L20.1 6L17 4.9zM3.9 6L17 19.1L20.1 18L7 4.9z"/></svg></button>
      <button class="lb-nav lb-prev" type="button" aria-label="Image précédente"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.1 12L17 2.1L6 12L17 21.9z"/></svg></button>
      <button class="lb-nav lb-next" type="button" aria-label="Image suivante"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11.9 12L7 21.9L18 12L7 2.1z"/></svg></button>`;
    document.body.appendChild(box);
    const img = $("img", box), cap = $(".lb-cap", box), count = $(".lb-count", box), acts = $(".lb-actions", box);
    let group = [], i = 0, last = null;
    const srcOf = t => t.dataset.full || t.getAttribute("href") || $("img", t).src;
    const show = n => {
      i = (n + group.length) % group.length;
      const t = group[i], im = $("img", t);
      img.src = srcOf(t);
      img.alt = im ? im.alt : "";
      img.classList.toggle("pixel", !!(im && im.classList.contains("pixel")));
      cap.textContent = img.alt;
      count.textContent = group.length > 1 ? `${i + 1} / ${group.length}` : "";
      box.classList.toggle("single", group.length < 2);
      // précharge la suivante pour un défilement sans attente
      if (group.length > 1) { const p = new Image(); p.src = srcOf(group[(i + 1) % group.length]); }
    };
    const open = t => {
      last = t;
      group = triggers.filter(x => x.dataset.lb === t.dataset.lb);
      const holder = t.closest("[data-lb-actions]");
      acts.innerHTML = holder ? holder.dataset.lbActions : "";
      show(group.indexOf(t));
      box.classList.add("open");
      document.documentElement.classList.add("locked");
      $(".lb-close", box).focus({ preventScroll: true });
    };
    const close = () => { box.classList.remove("open"); document.documentElement.classList.remove("locked"); if (last) last.focus({ preventScroll: true }); };
    triggers.forEach(t => t.addEventListener("click", e => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); open(t); }));
    $(".lb-close", box).onclick = close;
    $(".lb-prev", box).onclick = () => show(i - 1);
    $(".lb-next", box).onclick = () => show(i + 1);
    acts.addEventListener("click", e => { if (e.target.closest("a, button")) close(); });
    box.addEventListener("click", e => { if (e.target === box || e.target.classList.contains("lb-stage")) close(); });
    let x0 = null;
    box.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
    box.addEventListener("touchend", e => {
      if (x0 === null || group.length < 2) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
    }, { passive: true });
    document.addEventListener("keydown", e => {
      if (!box.classList.contains("open")) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") show(i + 1);
      if (e.key === "ArrowLeft") show(i - 1);
    });
  }

  /* « copier » : data-copy="id" copie le texte de l'élément visé, data-copy-text copie le texte donné */
  $$("[data-copy], [data-copy-text]").forEach(b => b.addEventListener("click", () => {
    const text = b.dataset.copyText || document.getElementById(b.dataset.copy).textContent.trim(), label = b.textContent;
    const done = () => { b.textContent = "Copié"; setTimeout(() => b.textContent = label, 2000); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => {});
  }));

  /* « Ma collection » : l'état choisi pour chaque œuvre, gardé dans ce navigateur (et dans le compte, si la personne s'est connectée).
     <div data-coll="slug"> reçoit un petit menu (fiches, fenêtre du catalogue, page /ma-collection/). */
  const collCle = "grimoire_collection_v1", collEtats = [["plus-tard", "Plus tard"], ["cours", "En cours"], ["fini", "Terminé"]];
  const collLire = () => {
    try {
      const c = JSON.parse(localStorage.getItem(collCle));
      return c && typeof c === "object" && !Array.isArray(c) ? c : {};
    } catch (e) { return {}; }
  };
  const collEcrire = c => { try { localStorage.setItem(collCle, JSON.stringify(c)); } catch (e) {} document.dispatchEvent(new CustomEvent("grimoire:garde")); };
  const collPoser = (r = document) => {
    const c = collLire();
    $$("[data-coll]", r).forEach(d => {
      if (!d.firstElementChild) {
        d.classList.add("coll-etat");
        const nom = d.dataset.collNom;
        d.innerHTML = `<select aria-label="Ma collection"><option value="">${nom ? "Ajouter" : "Ajouter à ma collection"}</option>`
          + collEtats.filter(([e]) => e === "plus-tard" || !d.hasAttribute("data-coll-avenir")).map(([e, t]) => `<option value="${e}">${t}</option>`).join("") + `</select>`;
        if (nom) d.firstElementChild.setAttribute("aria-label", "Ma collection, " + nom);
        d.dataset.vide = d.firstElementChild.options[0].text;
      }
      const s = d.firstElementChild, etat = c[d.dataset.coll] || "";
      s.value = etat;
      if (s.selectedIndex < 0) s.value = "";
      s.options[0].text = s.value ? "Retirer" : d.dataset.vide;
      d.classList.toggle("choisi", !!s.value);
    });
  };

  /* Compte facultatif (connexion avec Discord, worker/compte) : une copie de la collection, de sa présentation et des favoris.
     Sans connexion, rien n'est jamais demandé au serveur. grimoire_compte_v1 = { id, pseudo, avatar, rev, copie } :
     « copie » est ce que le compte contenait au dernier échange ; elle sert à voir ce qui a changé ici ou ailleurs. */
  const compte = (() => {
    const CLE = "grimoire_compte_v1", FAVORIS = "grimoire_favorites_v1", STYLE = "grimoire_collection_style_v1", API = "/api/compte";
    const lire = (cle, sinon) => { try { return JSON.parse(localStorage.getItem(cle)) ?? sinon; } catch (e) { return sinon; } };
    const poser = (cle, v) => { try { v === null ? localStorage.removeItem(cle) : localStorage.setItem(cle, JSON.stringify(v)); } catch (e) {} };
    const memoire = () => { const m = lire(CLE, null); return m && typeof m === "object" ? m : null; };
    const liste = x => Array.isArray(x) ? x.filter(s => typeof s === "string") : [];
    const net = d => {
      const s = d && d.style || {};
      return { collection: d && d.collection || {}, favoris: liste(d && d.favoris), style: { nom: s.nom || "", ordre: liste(s.ordre), haut: s.haut || "", vue: s.vue || "deux" } };
    };
    const ici = () => net({ collection: collLire(), favoris: lire(FAVORIS, []), style: lire(STYLE, {}) });
    const texte = d => JSON.stringify(net(d));
    const ecrire = d => { poser(collCle, d.collection); poser(FAVORIS, d.favoris); poser(STYLE, d.style); };
    // ce qui a changé ici l'emporte, le reste vient du compte ; à la première connexion, les deux s'ajoutent
    const fusion = (base, moi, la) => {
      if (!base) return { collection: { ...la.collection, ...Object.fromEntries(Object.entries(moi.collection).filter(([s]) => !(s in la.collection))) }, favoris: [...new Set([...la.favoris, ...moi.favoris])], style: la.style };
      const garde = (s, b, m, l) => m[s] !== b[s] ? m[s] : l[s];
      const change = JSON.stringify(moi.collection) !== JSON.stringify(base.collection), c = {};
      Object.keys(change ? { ...moi.collection, ...la.collection } : { ...la.collection, ...moi.collection }).forEach(s => {
        const e = garde(s, base.collection, moi.collection, la.collection);
        if (e) c[s] = e;
      });
      const a = (l, s) => l.includes(s);
      return {
        collection: c,
        favoris: [...new Set([...la.favoris, ...moi.favoris])].filter(s => a(moi.favoris, s) !== a(base.favoris, s) ? a(moi.favoris, s) : a(la.favoris, s)),
        style: JSON.stringify(moi.style) !== JSON.stringify(base.style) ? moi.style : la.style
      };
    };
    let probleme = "", enCours = null, minuteur = 0, vu = false;
    const dire = () => document.dispatchEvent(new CustomEvent("macompte"));
    const demander = async (methode, chemin = "", corps) => {
      const r = await fetch(API + chemin, { method: methode, credentials: "same-origin", cache: "no-store", keepalive: methode === "PUT", ...(corps ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) } : {}) });
      if (!r.ok && r.status !== 401 && r.status !== 409) throw new Error(String(r.status));
      return r.json();
    };
    const recevoir = d => { ecrire(d); collPoser(); document.dispatchEvent(new CustomEvent("macollection")); };
    const perdu = () => { poser(CLE, null); probleme = "session"; };
    async function echanger() {
      let la = null;
      if (!vu) {
        la = await demander("GET");
        if (!la.connecte) return perdu();
        vu = true;
      }
      for (let essai = 0; essai < 4; essai++) {
        const m = memoire();
        if (!m) return;
        if (la) {
          const autre = m.id && m.id !== la.id, base = m.copie && !autre ? JSON.parse(m.copie) : null, moi = ici(), deja = la.donnees && net(la.donnees);
          const suivi = { id: la.id, pseudo: la.pseudo, avatar: la.avatar, rev: la.rev, redacteur: la.redacteur ?? !!m.redacteur };
          if (deja) {
            const d = autre ? deja : base && la.rev === m.rev ? moi : fusion(base, moi, deja);
            if (texte(d) !== texte(moi)) recevoir(d);
            suivi.copie = texte(deja);
          }
          poser(CLE, suivi);
          la = null;
          continue;
        }
        const envoi = ici(), t = texte(envoi);
        if (t === m.copie) { probleme = ""; return; }
        const r = await demander("PUT", "", { rev: m.rev, donnees: envoi });
        if (!r.connecte) return perdu();
        if (r.rev !== undefined && !r.conflit) poser(CLE, { ...m, rev: r.rev, copie: t });
        else la = r;
      }
    }
    const synchro = () => {
      clearTimeout(minuteur);
      if (!memoire()) return Promise.resolve();
      if (!enCours) enCours = echanger().catch(() => { probleme = "reseau"; }).finally(() => { enCours = null; dire(); });
      return enCours;
    };
    const change = () => { const m = memoire(); return !!m && texte(ici()) !== m.copie; };
    // un choix part peu après ; en quittant la page, tout de suite
    const garder = () => { if (memoire()) { clearTimeout(minuteur); minuteur = setTimeout(synchro, 700); } };
    const partir = async (methode, chemin) => { await synchro(); const r = await demander(methode, chemin); if (r.connecte) throw new Error("encore connecté"); poser(CLE, null); probleme = ""; vu = false; };
    document.addEventListener("grimoire:garde", garder);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && change()) synchro(); });
    // retour de Discord : /ma-collection/?connexion=ok
    const mot = new URLSearchParams(location.search).get("connexion");
    if (mot) {
      history.replaceState(null, "", location.pathname + location.hash);
      if (mot === "ok") poser(CLE, memoire() || {}); else probleme = mot;
    }
    setTimeout(synchro);
    return {
      etat: () => { const m = memoire(); return { connecte: !!(m && m.id), redacteur: !!(m && m.id && m.redacteur), pseudo: m && m.pseudo || "", avatar: m && m.avatar && m.id ? `https://cdn.discordapp.com/avatars/${m.id}/${m.avatar}.webp?size=64` : "", probleme }; },
      synchro,
      // la collection quitte aussi l'appareil : elle reste dans le compte, et la personne suivante ne la mélange pas à la sienne
      quitter: async () => { await synchro(); if (change()) throw new Error("pas encore envoyé"); await partir("POST", "/deconnexion"); recevoir(net(null)); poser(FAVORIS, null); poser(STYLE, null); dire(); },
      effacer: async () => { await partir("DELETE", ""); dire(); }
    };
  })();
  window.maCollection = {
    CLE: collCle, tout: collLire, poser: collPoser, compte,
    remplacer: c => { collEcrire(c); collPoser(); }
  };
  /* Le lien du compte, en bas du menu « Plus » : l'avatar et le pseudo une fois connecté */
  const lienCompte = document.querySelector(".nav-compte");
  if (lienCompte) {
    const depart = lienCompte.innerHTML;
    const montrer = () => {
      const e = compte.etat();
      // l'équipe trouve ici la page pour écrire ; le serveur vérifie le rôle à chaque demande
      const deja = document.querySelector(".nav-ecrire");
      if (e.redacteur && !deja) {
        const a = document.createElement("a");
        a.className = "nav-ecrire"; a.href = lienCompte.getAttribute("href").replace("ma-collection/#compte", "ecrire/"); a.textContent = "Écrire un article";
        lienCompte.after(a);
      } else if (!e.redacteur && deja) deja.remove();
      if (!e.connecte) { if (lienCompte.dataset.qui) { delete lienCompte.dataset.qui; lienCompte.innerHTML = depart; } return; }
      if (lienCompte.dataset.qui === e.pseudo + e.avatar) return;
      lienCompte.dataset.qui = e.pseudo + e.avatar;
      const nom = document.createElement("span"), en = document.documentElement.lang === "en";
      nom.textContent = (en ? "My account: " : "Mon compte : ") + e.pseudo;
      lienCompte.replaceChildren(nom);
      if (e.avatar) { const i = new Image(24, 24); i.alt = ""; i.src = e.avatar; i.onerror = () => i.remove(); lienCompte.prepend(i); }
    };
    montrer();
    document.addEventListener("macompte", montrer);
  }
  document.addEventListener("change", e => {
    const s = e.target.closest("[data-coll] select");
    if (!s) return;
    const slug = s.parentElement.dataset.coll, c = collLire();
    if (s.value) c[slug] = s.value; else delete c[slug];
    collEcrire(c);
    collPoser();
    document.dispatchEvent(new CustomEvent("macollection"));
  });
  // fiches /jeux/<œuvre>/ : le menu se range sous les boutons de la fiche
  const collFiche = location.pathname.match(/\/jeux\/([a-z0-9-]+)\/(?:index\.html)?$/), collAncre = $(".work-head .actions");
  if (collFiche && collAncre) {
    const p = document.createElement("div");
    p.className = "coll-fiche";
    p.innerHTML = `<div data-coll="${collFiche[1]}"${$(".work-head .status.soon") ? " data-coll-avenir" : ""}></div><a href="../../ma-collection/">Voir ma collection</a>`;
    collAncre.after(p);
  }
  collPoser();

  /* retour en haut : sur téléphone, après un long défilement ; caché quand une fiche ou la visionneuse est ouverte */
  if (matchMedia("(max-width: 760px)").matches) {
    const up = document.createElement("button");
    up.className = "to-top"; up.type = "button"; up.hidden = true;
    up.setAttribute("aria-label", "Revenir en haut de la page");
    up.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 6.4L20.1 10.5L12 1.5L3.9 10.5zM13.4 7L13 4.5L11 4.5L10.6 7L12 22.5z"/></svg>';
    document.body.appendChild(up);
    let ticking = false;
    addEventListener("scroll", () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => { up.hidden = scrollY < innerHeight * 2.5; ticking = false; });
    }, { passive: true });
    up.addEventListener("click", () => {
      scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      (document.querySelector(".top a, a") || document.body).focus({ preventScroll: true });
    });
  }

  /* avancement des traductions (Persona 1, SMT II) : relu en direct dans SUIVI.md, généré à chaque fusion
     dans le dépôt du projet. Toute ligne ajoutée au tableau apparaît toute seule ; sans réseau, la page garde
     les chiffres écrits au moment de sa génération. */
  const lps = $$("[data-suivi]");
  if (lps.length) addEventListener("load", () => setTimeout(() => {
    const fmt = n => n.toLocaleString("fr-FR");
    const pc = x => (Number.isInteger(x) ? String(x) : x.toFixed(1).replace(".", ",")) + "\u202f%";
    const esc2 = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const parse = {
      md: src => {
        const nb = s => s.replace(/\D/g, "") * 1;
        return (src.split("```text")[1] || "").split("```")[0].split("\n")
          .map(l => l.trim().match(/^(\S.*?)\s{2,}[█░]+\s+(\d+)\s*%\s+([\d\s\u202f\u00a0]+?)\s*\/\s*([\d\s\u202f\u00a0]+?)\s+(\S.*)$/))
          .filter(Boolean).map(m => ({ name: m[1].trim(), pct: +m[2], txt: `${fmt(nb(m[3]))} / ${fmt(nb(m[4]))} ${m[5].trim()}` }));
      },
      svg: src => {
        const doc = new DOMParser().parseFromString(src, "image/svg+xml");
        const t = [...doc.querySelectorAll("text")].map(e => e.textContent.trim());
        const rows = [];
        for (let i = 2; i + 2 < t.length; i += 3) {
          let name = t[i].split("·")[0].split("—").pop().trim();
          rows.push({ name: name.charAt(0).toUpperCase() + name.slice(1), pct: parseFloat(t[i + 2].replace(",", ".")), txt: `${fmt(t[i + 1].replace(/\D/g, "") * 1)} entrées` });
        }
        const m = (doc.documentElement.getAttribute("aria-label") || "").match(/(\d+) entr\S+ sur (\d+)/);
        if (m) rows.push({ name: "Total", pct: Math.floor(m[1] * 1000 / m[2]) / 10, txt: `${fmt(+m[1])} / ${fmt(+m[2])} entrées` });
        return rows;
      }
    };
    const FILE = { md: "SUIVI.md", svg: "docs/assets/progression-sombre.svg" };
    [...new Set(lps.map(el => el.dataset.suivi + "|" + el.dataset.kind))].forEach(k => {
      const [repo, kind] = k.split("|");
      fetch(`https://raw.githubusercontent.com/${repo}/main/${FILE[kind]}`).then(r => r.ok ? r.text() : "").then(src => {
        const rows = src ? parse[kind](src) : [];
        if (!rows.length) return;
        const total = rows.find(r => r.name.toLowerCase() === "total"), parts = rows.filter(r => r !== total);
        lps.filter(el => el.dataset.suivi === repo).forEach(el => {
          if (el.classList.contains("compact")) {
            const r = total || parts[0];
            el.querySelector(".lp-head").innerHTML = `<b>Avancement : ${pc(r.pct)}</b><span>${esc2(r.txt)}</span>`;
            el.querySelector(".lp-bar i").style.width = r.pct + "%";
            return;
          }
          el.querySelector("ul").innerHTML = parts.map(r => `<li><span class="lp-name">${esc2(r.name)}</span><span class="lp-bar"><i style="width:${r.pct}%"></i></span><span class="lp-pct">${pc(r.pct)}</span><span class="lp-n">${esc2(r.txt)}</span></li>`).join("");
          const tl = el.querySelector(".lp-total");
          if (tl && total) tl.innerHTML = `Total : <b>${pc(total.pct)}</b>, ${esc2(total.txt)}`;
        });
      }).catch(() => {});
    });
  }, 800));

  /* dernière version du patch : lue sur GitHub, la page garde ses valeurs si l'appel échoue */
  const rel = $$("[data-release]");
  if (rel.length) {
    const KEY = "p2is_latest_release_v3";
    const apply = r => {
      if (!r || !r.tag) return;
      const date = new Date(r.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
      rel.forEach(el => {
        const k = el.dataset.release;
        if (k === "version") el.textContent = r.tag.replace(/^v\.?/, "v").replace("-beta", " bêta");
        if (k === "date") el.textContent = date;
        if (k === "size" && r.size) el.textContent = Math.round(r.size / 1048576) + " Mo";
        if (k === "link" && r.asset) el.href = r.asset;
        if (k === "downloads" && r.dl) el.textContent = r.dl.toLocaleString("fr-FR");
      });
    };
    try { const c = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (c) apply(c); } catch (e) {}
    fetch("https://api.github.com/repos/Grimoire-du-Coeur/P2-IS-FR-PSP/releases?per_page=100")
      .then(r => r.ok ? r.json() : null)
      .then(list => {
        if (!Array.isArray(list)) return;
        // la plus récente des versions qui ont un .xdelta : une sortie réduite au pack HD n'est jamais annoncée
        const r = [...list].sort((a, b) => new Date(b.published_at) - new Date(a.published_at))
          .find(v => (v.assets || []).some(a => /\.xdelta$/i.test(a.name)));
        if (!r) return;
        const x = r.assets.find(a => /\.xdelta$/i.test(a.name));
        // téléchargements : les fichiers .xdelta de toutes les versions publiées
        const dl = list.reduce((n, v) => n + (v.assets || []).filter(a => /\.xdelta$/i.test(a.name)).reduce((m, a) => m + a.download_count, 0), 0);
        const data = { tag: r.tag_name, date: r.published_at, asset: x.browser_download_url, size: x.size, dl };
        apply(data);
        try { sessionStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
        // notes de version : une version sortie après la génération de la page est ajoutée en tête
        const tl = $(".timeline[data-releases]");
        const id = r.tag_name.replace(/\./g, "-");
        if (tl && !document.getElementById(id)) {
          const li = document.createElement("li");
          li.id = id;
          li.className = "fresh";
          li.innerHTML = `<div class="when"><b></b><time></time><span class="latest">Dernière version</span></div><div class="body"><h3></h3><p>Cette version vient de sortir : ses notes complètes sont sur GitHub.</p><p><a class="btn btn-heart" target="_blank" rel="noopener noreferrer">Voir la version sur GitHub</a></p></div>`;
          $("b", li).textContent = r.tag_name.replace(/^v\.?/, "v").replace("-beta", " bêta");
          $("time", li).textContent = new Date(r.published_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
          $("h3", li).textContent = r.name || r.tag_name;
          $("a", li).href = r.html_url;
          $$(".latest", tl).forEach(x => x.remove());
          tl.prepend(li);
        }
      })
      .catch(() => {});
  }

  /* vidéos YouTube : le lecteur se lance dans la page au clic (youtube-nocookie, rien n'est chargé avant) */
  $$("a[data-yt]").forEach(a => a.addEventListener("click", e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    let box = $(".thumb", a);
    if (!box) { box = document.createElement("span"); box.className = "thumb"; $("img", a).replaceWith(box); }
    if (box.classList.contains("playing")) return;
    if (a.classList.contains("yt-card")) $$(".yt-shot.playing").forEach(b => { b.classList.remove("playing"); b.replaceChildren(...b._avant); });
    box._avant = [...box.childNodes];
    box.classList.add("playing");
    const f = document.createElement("iframe");
    f.src = `https://www.youtube-nocookie.com/embed/${a.dataset.yt}?autoplay=1&rel=0`;
    f.title = ($("strong", a) || a).textContent.trim();
    f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    f.allowFullscreen = true;
    box.replaceChildren(f);
    // dans le carrousel, la carte lue reste en vue (le lecteur apparaît sur place)
    if (a.classList.contains("yt-card")) a.closest("li").scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
  }));

  /* sous-menu du patch : le lien de la section à l'écran s'allume (aria-current="location") */
  const sub = $(".subnav");
  const ici = sub && $('a[aria-current="page"]', sub);
  const liens = sub ? $$('a[href^="#"]', sub).map(a => [a, document.getElementById(a.getAttribute("href").slice(1))]).filter(([, t]) => t) : [];
  if (ici && liens.length && "IntersectionObserver" in window) {
    const vus = new Set();
    let actif;
    const allumer = a => {
      if (a === actif) return;
      actif = a;
      liens.forEach(([l]) => l.removeAttribute("aria-current"));
      if (a) { a.setAttribute("aria-current", "location"); ici.removeAttribute("aria-current"); }
      else ici.setAttribute("aria-current", "page");
      const on = a || ici, row = $(".wrap", sub);
      if (row && row.scrollWidth > row.clientWidth) row.scrollTo({ left: on.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft - 16, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    };
    const io = new IntersectionObserver(es => {
      es.forEach(e => e.isIntersecting ? vus.add(e.target) : vus.delete(e.target));
      const l = liens.find(([, t]) => vus.has(t));
      allumer(l ? l[0] : null);
    }, { rootMargin: "-35% 0px -64% 0px" });
    liens.forEach(([, t]) => io.observe(t));
  }

  /* F.A.Q : recherche, catégorie active, ouverture depuis un lien #question */
  const faq = $(".faq");
  if (faq) {
    const input = $("#faqSearch"), items = $$("details", faq), cats = $$(".faq-cat", faq), empty = $(".faq-empty");
    const fold = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const text = items.map(d => fold(d.textContent));
    if (input) input.addEventListener("input", () => {
      const q = fold(input.value.trim());
      items.forEach((d, n) => {
        const hit = !q || q.split(/\s+/).every(w => text[n].includes(w));
        d.hidden = !hit;
        if (q && hit) d.open = true;
        if (!q) d.open = false;
      });
      cats.forEach(c => c.hidden = !$$("details:not([hidden])", c).length);
      if (empty) empty.hidden = !!$$("details:not([hidden])", faq).length;
      const top = $(".faq-top"); if (top) top.hidden = !!q;
    });
    // questions fusionnées : les anciens liens (#q44) mènent à la question gardée (#q41)
    let alias = {};
    try { alias = JSON.parse(faq.dataset.alias || "{}"); } catch (e) {}
    const openHash = () => {
      let id = location.hash && decodeURIComponent(location.hash.slice(1));
      if (id && alias[id]) { id = alias[id]; try { history.replaceState(null, "", "#" + id); } catch (e) {} }
      const t = id && document.getElementById(id);
      if (t && t.tagName === "DETAILS") { t.open = true; t.scrollIntoView({ block: "start" }); }
    };
    addEventListener("hashchange", openHash);
    openHash();
    const links = $$(".faq-side a");
    const obs = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      // la catégorie a son lien (#persona-2-…) ; sinon on allume celui du jeu qui la contient (#persona-1)
      const g = e.target.closest(".faq-group");
      const href = links.some(a => a.getAttribute("href") === "#" + e.target.id) ? "#" + e.target.id : g ? "#" + g.id : "";
      links.forEach(a => a.classList.toggle("on", a.getAttribute("href") === href));
      // sur téléphone, la rangée de sections défile pour garder la section en cours visible
      const on = links.find(a => a.classList.contains("on")), row = on && on.closest("ol");
      if (row && row.scrollWidth > row.clientWidth) row.scrollTo({ left: on.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft - 16, behavior: "smooth" });
    }), { rootMargin: "-35% 0px -60% 0px" });
    cats.forEach(c => obs.observe(c));
  }

  // prix relevés quatre fois par jour par tools/prix.py sur quatre boutiques (fiches et page des promos)
  const NOMS = { steam: ["Steam", "images/platforms/steam.webp?v=0cdf3cc4"], playstation: ["PlayStation", "images/platforms/playstation.webp?v=dabb2e3c"], xbox: ["Xbox", "images/platforms/xbox.webp?v=b98b50c3"], switch: ["Switch", "images/platforms/switch.webp?v=723c24a1"], switch2: ["Switch 2", "images/platforms/switch.webp?v=723c24a1"] };
  const val = p => p.gratuit ? 0 : parseFloat(String(p.prix).replace(/[^\d,.]/g, "").replace(",", "."));
  const jour = d => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  const quandMaj = d => {
    if (!d.maj) return jour(d.date);
    const t = new Date(d.maj), o = { timeZone: "Europe/Paris" };
    return t.toLocaleDateString("fr-FR", { ...o, day: "numeric", month: "long" }) + " à " + t.toLocaleString("fr-FR", { ...o, hour: "numeric", hour12: false }).replace(/\D/g, "") + " h";
  };
  const shop = (root, k, p) => `<a href="${p.url}" target="_blank" rel="noopener noreferrer"><img src="${root}${NOMS[k][1]}" alt="" width="16" height="16"><span class="shop-name">${NOMS[k][0]}</span></a>`;
  const finPromo = p => {
    if (!p || !p.remise || !p.fin) return "";
    const t = new Date(new Date(p.fin).getTime() - 3 * 3600e3), jours = Math.ceil((t - Date.now()) / 864e5);
    if (jours < 0) return "";
    const date = t.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long" });
    return jours <= 0 ? "dernier jour" : jours <= 3 ? `jusqu'au ${date}, plus que ${jours} jour${jours > 1 ? "s" : ""}` : `jusqu'au ${date}`;
  };
  const finTag = p => { const f = finPromo(p); return f ? `<span class="promo-end${/plus que|dernier/.test(f) ? " soon" : ""}">${f}</span>` : ""; };
  const prixJson = root => fetch(root + "prix.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null);

  const prixEl = $("[data-prix]");
  if (prixEl) {
    const root = document.documentElement.dataset.root || "../../";
    prixJson(root).then(d => {
      const j = d && d.jeux && d.jeux[prixEl.dataset.prix];
      if (!j) return;
      const rows = Object.keys(NOMS).filter(k => j[k]).map(k => [k, j[k]]);
      if (!rows.length) return;
      const min = Math.min(...rows.map(([, p]) => val(p))), max = Math.max(...rows.map(([, p]) => val(p)));
      const promo = rows.some(([, p]) => p.remise);
      prixEl.innerHTML = `<p class="wp-title">Prix du jour${promo ? " <span class=\"wp-flag\">Promo en cours</span>" : ""}</p><ul class="wp-list">` +
        rows.map(([k, p]) => {
          const best = val(p) === min && min < max, fin = p.remise ? finTag(p) : "";
          const sub = (p.remise ? `<span class="wp-off">-${p.remise} %</span>${p.initial ? `<s class="wp-was">${p.initial}</s>` : ""}` : "") + (best ? `<span class="wp-cheap">le moins cher</span>` : "") + fin;
          return `<li class="wp-row${best ? " wp-best" : ""}"><span class="wp-shop">${shop(root, k, p)}</span><span class="wp-now">${p.gratuit ? "Gratuit" : p.prix}</span>${sub ? `<span class="wp-sub">${sub}</span>` : ""}</li>`;
        }).join("") +
        `</ul><p class="wp-src">Prix vérifiés quatre fois par jour, dernier changement le ${quandMaj(d)}. <a href="${root}promos/">Toutes les promos du moment</a></p>`;
      prixEl.hidden = false;
    }).catch(() => {});
  }

  // pages par console : prix du jour du jeu sur la boutique de cette console
  const consPrix = $$("[data-prix-store]");
  if (consPrix.length) {
    prixJson(document.documentElement.dataset.root || "../../").then(d => {
      if (!d || !d.jeux) return;
      consPrix.forEach(el => {
        const j = d.jeux[el.dataset.prixOf], p = j && (j[el.dataset.prixStore] || (el.dataset.prixStore === "switch" ? j.switch2 : null));
        if (!p || !p.prix) return;
        el.innerHTML = p.remise ? `<b>${p.prix}</b><span class="wp-off">-${p.remise} %</span>${p.initial ? `<s>${p.initial}</s>` : ""}${finTag(p)}` : (p.gratuit ? "Gratuit" : p.prix);
      });
    }).catch(() => {});
  }

  // page des promos : seulement les jeux en réduction, avec le prix sur chaque boutique où il est vendu
  const promosEl = $("[data-promos]");
  if (promosEl) {
    const root = document.documentElement.dataset.root || "../";
    const fiches = {};
    (typeof megatenData !== "undefined" ? megatenData : []).forEach(e => { fiches[e.folder_name] = e; });
    const esc = s => String(s ?? "").replace(/[&<>\x22\x27]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const fiche = slug => `${root}jeux/${slug}/`;
    prixJson(root).then(d => {
      if (!d || !d.jeux) throw 0;
      const jeux = Object.entries(d.jeux).filter(([slug]) => fiches[slug]).map(([slug, j]) => {
        const rows = Object.keys(NOMS).filter(k => j[k]).map(k => [k, j[k]]);
        return { slug, e: fiches[slug], rows, best: Math.max(0, ...rows.map(([, p]) => p.remise || 0)) };
      }).filter(g => g.best > 0).sort((a, b) => b.best - a.best || a.e.title.localeCompare(b.e.title, "fr"));
      const quand = `Prix vérifiés quatre fois par jour, dernier changement le ${quandMaj(d)}.`;
      if (!jeux.length) {
        promosEl.innerHTML = `<p class="promos-none">Aucun jeu du catalogue n'est en promo en ce moment. ${quand}</p>`;
        return;
      }
      const shops = Object.keys(NOMS).filter(k => jeux.some(g => g.rows.some(([b, p]) => b === k && p.remise)));
      const cover = g => g.e.coverUrl ? `<img src="${root}${esc(g.e.coverUrl)}" alt="" width="100" height="150" loading="lazy" decoding="async">` : "";
      const ligne = (k, p) => `<li${p.remise ? ' class="is-off"' : ""}><div class="promo-shop">${shop(root, k, p)}${finTag(p)}</div>` +
        (p.remise ? `<span class="promo-price"><b>${p.prix}</b>${p.initial ? `<s>${p.initial}</s>` : ""}</span><span class="wp-off">-${p.remise} %</span>`
                  : `<span class="promo-price">${p.gratuit ? "Gratuit" : p.prix}</span><span class="promo-normal">prix normal</span>`) + `</li>`;
      // langue du jeu, d'après le statut du catalogue : green = traduction officielle, yellow et orange = fan-trad
      const PLAT = { NS: "Switch", NS2: "Switch 2", XB1: "Xbox One", XSX: "Xbox Series", PSX: "PS1" };
      const sur = e => String(e.platform || "").split(",").map(x => x.trim()).filter(Boolean).map(x => PLAT[x] || x).join(", ");
      const langue = e => {
        const par = String(e.traduction || "").replace(/\s*\(.*?\)/g, "").trim();
        if (e.status === "green") return "Disponible en français, traduction officielle.";
        if (e.status === "blue") return "Pas encore sorti, textes en français annoncés.";
        if (e.status === "yellow") return `Pas de version française officielle. Il existe une fan-traduction terminée${par ? ", par " + par : ""}.`;
        if (e.status === "orange") return `Pas de version française officielle. Une fan-traduction est en cours${par ? ", par " + par : ""}.`;
        return "Pas de version française connue.";
      };
      promosEl.innerHTML = `<p class="promos-count">${quand}</p>` +
        (shops.length > 1 ? `<div class="promos-filter" role="group" aria-label="Promos sur"><button type="button" class="btn btn-line" aria-pressed="true" data-shop="">Toutes les boutiques</button>` +
          shops.map(k => `<button type="button" class="btn btn-line" aria-pressed="false" data-shop="${k}"><img src="${root}${NOMS[k][1]}" alt="" width="16" height="16">${NOMS[k][0]}</button>`).join("") + `</div>` : "") +
        `<ul class="promo-list">` + jeux.map(g => `<li class="promo" data-off="${g.rows.filter(([, p]) => p.remise).map(([k]) => k).join(" ")}">` +
          `<a class="promo-cover" href="${fiche(g.slug)}" tabindex="-1" aria-hidden="true">${cover(g)}</a><div class="promo-head"><h2><a href="${fiche(g.slug)}">${esc(g.e.title)}</a></h2><p class="promo-lang${g.e.status === "green" ? "" : " is-warn"}">${esc(langue(g.e))}</p><p class="promo-plat">Sur ${esc(sur(g.e))}</p></div><ul class="promo-shops">` +
          g.rows.slice().sort((a, b) => (b[1].remise ? 1 : 0) - (a[1].remise ? 1 : 0) || val(a[1]) - val(b[1])).map(([k, p]) => ligne(k, p)).join("") +
          `</ul></li>`).join("") + `</ul>`;
      promosEl.addEventListener("click", ev => {
        const btn = ev.target.closest("[data-shop]");
        if (!btn) return;
        $$("[data-shop]", promosEl).forEach(x => x.setAttribute("aria-pressed", String(x === btn)));
        $$(".promo", promosEl).forEach(li => { li.hidden = !!btn.dataset.shop && !li.dataset.off.split(" ").includes(btn.dataset.shop); });
      });
    }).catch(() => { promosEl.innerHTML = `<p class="promos-none">Les prix n'ont pas pu être chargés. Ils sont aussi sur la fiche de chaque jeu.</p>`; });
  }
  /* pages de traduction : un lien du tuto éclaire la ligne du panneau des fichiers qui lui correspond */
  $$("[data-vise]").forEach(a => {
    const cible = document.getElementById(a.dataset.vise);
    if (!cible) return;
    const panneau = cible.closest(".fichiers");
    a.addEventListener("mouseenter", () => cible.classList.add("vise"));
    a.addEventListener("mouseleave", () => cible.classList.remove("vise"));
    a.addEventListener("click", e => {
      if (panneau && getComputedStyle(panneau).position === "sticky") {
        e.preventDefault(); cible.focus({ preventScroll: true }); cible.classList.add("vise");
        setTimeout(() => cible.classList.remove("vise"), 1200);
      }
    });
  });
  /* Covers FR : carrousel des vidéos (flèches, glisser à la souris, clavier) */
  $$("[data-yt-car]").forEach(car => {
    const list = $(".yt-car-list", car), btns = $$(".yt-car-nav button", car);
    if (!list) return;
    const step = () => { const c = list.firstElementChild; return c ? c.getBoundingClientRect().width + (parseFloat(getComputedStyle(list).columnGap) || 16) : 400; };
    const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
    const sync = () => {
      const max = list.scrollWidth - list.clientWidth;
      car.classList.toggle("fits", max <= 4);
      btns.forEach(b => { b.disabled = Number(b.dataset.dir) < 0 ? list.scrollLeft <= 2 : list.scrollLeft >= max - 2; });
    };
    btns.forEach(b => b.addEventListener("click", () => list.scrollBy({ left: step() * Number(b.dataset.dir) * Math.max(1, Math.floor(list.clientWidth / step())), behavior: smooth() })));
    list.addEventListener("scroll", () => requestAnimationFrame(sync), { passive: true });
    // flèches du clavier : on passe d'une carte à l'autre
    list.addEventListener("keydown", e => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const a = $$(":scope > li > a", list), i = a.indexOf(document.activeElement);
      const n = i < 0 ? null : a[i + (e.key === "ArrowRight" ? 1 : -1)];
      if (n) { e.preventDefault(); n.focus(); }
    });
    // à la souris : on attrape la rangée et on la fait glisser (au doigt ou au stylet, le navigateur défile déjà)
    let drag = null, glisse = false;
    const lache = () => {
      if (drag && drag.moved) {
        list.classList.remove("dragging");
        const x0 = list.getBoundingClientRect().left - list.scrollLeft;
        let best = 0, dist = Infinity;
        $$(":scope > li", list).forEach(li => {
          const left = li.getBoundingClientRect().left - x0, d = Math.abs(left - list.scrollLeft);
          if (d < dist) { dist = d; best = left; }
        });
        list.scrollTo({ left: best, behavior: smooth() });
      }
      drag = null;
      setTimeout(() => { glisse = false; }, 0);
    };
    const bouge = e => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 6) {
        drag.moved = true; glisse = true; list.classList.add("dragging");
        try { list.setPointerCapture(drag.id); } catch {}
      }
      if (drag.moved) list.scrollLeft = drag.left - dx;
    };
    list.addEventListener("pointerdown", e => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      glisse = false;
      drag = { id: e.pointerId, x: e.clientX, left: list.scrollLeft, moved: false };
    });
    list.addEventListener("pointermove", bouge);
    addEventListener("pointermove", bouge);
    ["pointerup", "pointercancel"].forEach(t => { list.addEventListener(t, lache); addEventListener(t, lache); });
    list.addEventListener("lostpointercapture", lache);
    // le clic qui suit un glissé n'ouvre pas la vidéo (écouteur permanent, rien ne reste armé)
    list.addEventListener("click", e => { if (glisse) { e.preventDefault(); e.stopPropagation(); glisse = false; } }, true);
    list.addEventListener("dragstart", e => e.preventDefault());
    addEventListener("resize", sync);
    sync();
  });
  /* Covers FR : la vignette de fond change (accueil #iqcCardBg, page #iqcHeroBg) */
  const COVERS = {
    "_xmnZBOSqXQ": ["Last Surprise","Persona 5, par Mporte et MegaTraducteur FR"],
    "d0rxFaeGnQQ": ["I Believe","Persona 5, par Leratchomeur"],
    "_-cKeDwmpm8": ["Burn My Dread -Last Battle-","Persona 3 Reload, Persona 3 Portable"],
    "INKaq1IixY4": ["Full Moon Full Life","Persona 3 Reload"],
    "Z-zVLCdBzZA": ["Life Will Change","Persona 5 Royal"],
    "iONwHNysP48": ["Aria of the Soul","Persona 3 Reload, Persona 3 Portable, Persona 5 Tactica"],
    "IiZ_qvOOE_4": ["It's Going Down Now","Persona 3 Reload"],
    "Fi5-e67IbnE": ["Your Affection (version métal)","Persona 4 Golden"],
    "MMhQiuX1hTs": ["Signs of Love","Persona 4 Golden"],
    "-Hx-kpe9po4": ["Your Affection","Persona 4 Golden"]
  };
  $$("img[data-rot]").forEach(el => {
    const ids = el.dataset.rot.split(" ").filter(Boolean);
    if (ids.length < 2) return;
    const url = id => el.getAttribute("src").replace(/[^/]+\.webp(\?.*)?$/, id + ".webp");
    const cap = el.parentNode.querySelector("[data-rot-cap]");
    const setCaption = id => {
      const c = COVERS[id];
      if (!cap || !c) return;
      const b = cap.querySelector("b"), sp = cap.querySelector("span");
      if (b) b.textContent = c[0];
      if (sp) sp.textContent = c[1];
    };
    let i = Math.max(0, ids.findIndex(id => el.getAttribute("src").includes(id + ".webp")));
    if (el.hasAttribute("data-rot-first")) {
      i = Math.floor(Math.random() * ids.length);
      el.src = url(ids[i]);
      setCaption(ids[i]);
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const n = el.cloneNode();
    ["id", "data-rot", "data-rot-first", "fetchpriority"].forEach(k => n.removeAttribute(k));
    n.loading = "eager"; n.alt = ""; n.setAttribute("aria-hidden", "true"); n.classList.add("rot-next");
    el.after(n);
    let busy = false;
    setInterval(() => {
      if (document.hidden || busy) return;
      busy = true;
      let j;
      do { j = Math.floor(Math.random() * ids.length); } while (j === i);
      n.src = url(ids[j]);
      n.decode().then(() => {
        let fait = false;
        const fin = () => {
          if (fait) return;
          fait = true;
          el.src = n.src;
          el.decode().catch(() => {}).finally(() => { n.classList.remove("on"); i = j; busy = false; });
          setCaption(ids[j]);
        };
        n.classList.add("on");
        n.addEventListener("animationend", fin, { once: true });
        setTimeout(fin, 1500);
      }).catch(() => { busy = false; });
    }, 6000);
  });
  // page « Par où commencer » : classe les jeux selon les réponses, qui restent dans l'adresse pour pouvoir la partager
  const choixForm = $("[data-choix]");
  if (choixForm) {
    const liste = $("[data-choix-liste]"), titre = $("[data-choix-titre]"), jeux = [...liste.children];
    const noms = ["console", "envie", "temps"];
    const montrer = () => {
      const r = Object.fromEntries(noms.map(n => [n, (choixForm.querySelector(`input[name="${n}"]:checked`) || {}).value]));
      const note = li => {
        const d = li.dataset, envies = d.envie.split(" ");
        return (r.envie ? (envies[0] === r.envie ? 4 : envies.includes(r.envie) ? 3 : 0) : 0) - (r.temps ? Math.abs(d.duree - r.temps) * 1.5 : 0);
      };
      const tri = jeux.map((li, i) => ({ li, i, n: note(li) }))
        .filter(o => (!r.console || o.li.dataset.mach.split(" ").includes(r.console)) && (!r.envie || o.li.dataset.envie.split(" ").includes(r.envie)))
        .sort((a, b) => b.n - a.n || a.i - b.i).slice(0, 3);
      jeux.forEach(li => { li.hidden = true; });
      tri.forEach(o => { o.li.hidden = false; liste.append(o.li); });
      titre.textContent = noms.every(n => r[n]) ? "Nos conseils pour vous" : "Nos conseils pour débuter";
      const q = new URLSearchParams(Object.entries(r).filter(([, v]) => v)).toString();
      history.replaceState(null, "", q ? "?" + q : location.pathname);
    };
    new URLSearchParams(location.search).forEach((v, n) => {
      const i = noms.includes(n) && [...choixForm.elements].find(x => x.name === n && x.value === v);
      if (i) i.checked = true;
    });
    choixForm.hidden = false;
    choixForm.addEventListener("change", montrer);
    choixForm.addEventListener("submit", ev => ev.preventDefault());
    montrer();
  }
})();
