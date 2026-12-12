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
    const setMenu = open => {
      nav.classList.toggle("open", open);
      document.documentElement.classList.toggle("nav-open", open);  // la page dessous ne défile plus
      toggle.setAttribute("aria-expanded", open);
      toggle.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
      if (icon) icon.setAttribute("d", open ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16");
    };
    toggle.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
    nav.addEventListener("click", e => { if (e.target.closest("a")) setMenu(false); });
    addEventListener("keydown", e => { if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); toggle.focus(); } });
    matchMedia("(min-width: 1101px)").addEventListener("change", e => { if (e.matches) setMenu(false); });
  }

  /* illustrations suivantes de l'accueil : chargées après la page, pour ne pas retarder la première */
  const later = $$("img[data-src]");
  if (later.length) addEventListener("load", () => setTimeout(() => later.forEach(im => { im.src = (matchMedia("(max-width: 760px)").matches && im.dataset.mob) || im.dataset.src; }), 1200));

  /* visionneuse : toute image marquée data-lb s'agrandit dans la page.
     Les images d'un même groupe (data-lb="nom") défilent ensemble ; le conteneur [data-lb-actions]
     le plus proche fournit les boutons affichés sous l'image (fiche du jeu, installation…). */
  const triggers = $$("[data-lb]");
  if (triggers.length) {
    const box = document.createElement("div");
    box.className = "lightbox";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "Image agrandie");
    box.innerHTML = `<div class="lb-stage"><img alt="" decoding="async"></div>
      <div class="lb-bar"><p class="lb-cap"></p><span class="lb-count"></span><div class="lb-actions"></div></div>
      <button class="lb-close" type="button" aria-label="Fermer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <button class="lb-nav lb-prev" type="button" aria-label="Image précédente"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
      <button class="lb-nav lb-next" type="button" aria-label="Image suivante"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`;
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

  /* « copier » : data-copy="id" copie le texte de l'élément visé */
  $$("[data-copy]").forEach(b => b.addEventListener("click", () => {
    const el = document.getElementById(b.dataset.copy), label = b.textContent;
    const done = () => { b.textContent = "Copié"; setTimeout(() => b.textContent = label, 2000); };
    if (navigator.clipboard) navigator.clipboard.writeText(el.textContent.trim()).then(done, () => {});
  }));

  /* retour en haut : sur téléphone, après un long défilement ; caché quand une fiche ou la visionneuse est ouverte */
  if (matchMedia("(max-width: 760px)").matches) {
    const up = document.createElement("button");
    up.className = "to-top"; up.type = "button"; up.hidden = true;
    up.setAttribute("aria-label", "Revenir en haut de la page");
    up.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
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
    const KEY = "p2is_latest_release_v2";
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
        const r = list && list[0];
        if (!r) return;
        const x = (r.assets || []).find(a => /\.xdelta$/i.test(a.name));
        // téléchargements : les fichiers .xdelta de toutes les versions publiées
        const dl = list.reduce((n, v) => n + (v.assets || []).filter(a => /\.xdelta$/i.test(a.name)).reduce((m, a) => m + a.download_count, 0), 0);
        const data = { tag: r.tag_name, date: r.published_at, asset: x ? x.browser_download_url : r.html_url, size: x ? x.size : 0, dl };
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
    box.classList.add("playing");
    const f = document.createElement("iframe");
    f.src = `https://www.youtube-nocookie.com/embed/${a.dataset.yt}?autoplay=1&rel=0`;
    f.title = a.textContent.trim();
    f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    f.allowFullscreen = true;
    box.replaceChildren(f);
  }));

  /* sous-menu du patch : « Installer » s'allume quand sa section est à l'écran */
  const inst = document.getElementById("installer");
  const subPatch = $('.subnav a[href="index.html"]'), subInst = $('.subnav a[href="index.html#installer"]');
  if (inst && subPatch && subInst) {
    new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { subInst.setAttribute("aria-current", "page"); subPatch.removeAttribute("aria-current"); }
      else if (e.boundingClientRect.top > 0) { subPatch.setAttribute("aria-current", "page"); subInst.removeAttribute("aria-current"); }
    }), { rootMargin: "-30% 0px -60% 0px" }).observe(inst);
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
  const NOMS = { steam: ["Steam", "steam.webp?v=0cdf3cc4"], playstation: ["PlayStation", "playstation.webp?v=ff1b9de3"], xbox: ["Xbox", "xbox.webp?v=b98b50c3"], switch: ["Switch", "switch.webp?v=723c24a1"] };
  const val = p => p.gratuit ? 0 : parseFloat(String(p.prix).replace(/[^\d,.]/g, "").replace(",", "."));
  const jour = d => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  const quandMaj = d => {
    if (!d.maj) return jour(d.date);
    const t = new Date(d.maj), o = { timeZone: "Europe/Paris" };
    return t.toLocaleDateString("fr-FR", { ...o, day: "numeric", month: "long" }) + " à " + t.toLocaleString("fr-FR", { ...o, hour: "numeric", hour12: false }).replace(/\D/g, "") + " h";
  };
  const shop = (root, k, p) => `<a href="${p.url}" target="_blank" rel="noopener noreferrer"><img src="${root}images/platforms/${NOMS[k][1]}" alt="" width="16" height="16"><span class="shop-name">${NOMS[k][0]}</span></a>`;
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
      prixEl.innerHTML = `<p class="wp-title">Prix du jour${promo ? " <span class=\"wp-flag\">Promo en cours</span>" : ""}</p><table class="wp-table"><tbody>` +
        rows.map(([k, p]) => `<tr${val(p) === min && min < max ? ' class="wp-best"' : ""}><th scope="row">${shop(root, k, p)}</th>` +
          `<td class="wp-now">${p.gratuit ? "Gratuit" : p.prix}</td><td>${p.remise ? `<span class="wp-off">-${p.remise} %</span>` : ""}</td></tr>`).join("") +
        `</tbody></table><p class="wp-src">Prix vérifiés quatre fois par jour, dernier changement le ${quandMaj(d)}. <a href="${root}promos/">Toutes les promos du moment</a></p>`;
      prixEl.hidden = false;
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
      const ligne = (k, p) => `<li${p.remise ? ' class="is-off"' : ""}>${shop(root, k, p)}` +
        (p.remise ? `<span class="promo-price"><b>${p.prix}</b>${p.initial ? `<s>${p.initial}</s>` : ""}</span><span class="wp-off">-${p.remise} %</span>`
                  : `<span class="promo-price">${p.prix}</span><span class="promo-normal">prix normal</span>`) + `</li>`;
      promosEl.innerHTML = `<p class="promos-count">${quand}</p>` +
        (shops.length > 1 ? `<div class="plays-list promos-filter" role="group" aria-label="Promos sur"><button type="button" aria-pressed="true" data-shop="">Toutes les boutiques</button>` +
          shops.map(k => `<button type="button" aria-pressed="false" data-shop="${k}"><img src="${root}images/platforms/${NOMS[k][1]}" alt="" width="16" height="16">${NOMS[k][0]}</button>`).join("") + `</div>` : "") +
        `<ul class="promo-list">` + jeux.map(g => `<li class="promo" data-off="${g.rows.filter(([, p]) => p.remise).map(([k]) => k).join(" ")}">` +
          `<a class="promo-cover" href="${fiche(g.slug)}" tabindex="-1" aria-hidden="true">${cover(g)}</a><div class="promo-body"><h3><a href="${fiche(g.slug)}">${esc(g.e.title)}</a></h3><ul class="promo-shops">` +
          g.rows.slice().sort((a, b) => (b[1].remise ? 1 : 0) - (a[1].remise ? 1 : 0) || val(a[1]) - val(b[1])).map(([k, p]) => ligne(k, p)).join("") +
          `</ul></div></li>`).join("") + `</ul>`;
      promosEl.addEventListener("click", ev => {
        const btn = ev.target.closest("[data-shop]");
        if (!btn) return;
        $$("[data-shop]", promosEl).forEach(x => x.setAttribute("aria-pressed", String(x === btn)));
        $$(".promo", promosEl).forEach(li => { li.hidden = !!btn.dataset.shop && !li.dataset.off.split(" ").includes(btn.dataset.shop); });
      });
    }).catch(() => { promosEl.innerHTML = `<p class="promos-none">Les prix n'ont pas pu être chargés. Ils sont aussi sur la fiche de chaque jeu.</p>`; });
  }
})();
