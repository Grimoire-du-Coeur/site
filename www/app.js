document.addEventListener("DOMContentLoaded", () => {
    const catalogContainer = document.getElementById("universo-catalog");
    const filterBtns = document.querySelectorAll(".filter-btn");
    const gameModal = document.getElementById("gameModal");
    const closeModalBtn = document.getElementById("closeModal");
    const modalBadge = document.getElementById("modalBadge");
    const modalSeries = document.getElementById("modalSeries");
    const modalTitle = document.getElementById("modalTitle");
    const modalPlatform = document.getElementById("modalPlatform");
    const modalTrad = document.getElementById("modalTrad");
    const modalNotes = document.getElementById("modalNotes");
    const modalActions = document.getElementById("modalActions");
    const modalCover = document.getElementById("modalCover");
    const countAllEl = document.getElementById("count-all");
    const countYellowEl = document.getElementById("count-yellow");
    const countOrangeEl = document.getElementById("count-orange");
    const countGreenEl = document.getElementById("count-green");
    const countFavEl = document.getElementById("count-fav");
    let currentFilter = "all";
    let currentSearch = "";
    const searchInput = document.getElementById("universoSearchInput");
    const searchClearBtn = document.getElementById("universoSearchClear");
    const searchFeedback = document.getElementById("universoSearchFeedback");

    // LocalStorage key for user wishlist/favorites
    const FAV_STORAGE_KEY = "grimoire_favorites_v1";

    function getGameSlug(item) {
        if (!item) return "";
        if (item.folder_name) return item.folder_name;
        return (item.title || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "");
    }

    function getFavorites() {
        try {
            const raw = localStorage.getItem(FAV_STORAGE_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch (e) {
            return [];
        }
    }

    function isFavorite(slug) {
        if (!slug) return false;
        return getFavorites().includes(slug);
    }

    function toggleFavorite(slug) {
        if (!slug) return false;
        try {
            const favs = getFavorites();
            const idx = favs.indexOf(slug);
            let isFav = false;
            if (idx >= 0) {
                favs.splice(idx, 1);
            } else {
                favs.push(slug);
                isFav = true;
            }
            localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(favs));
            updateFavoriteUI();
            return isFav;
        } catch (e) {
            return false;
        }
    }

    function updateFavoriteUI() {
        const favs = getFavorites();
        if (countFavEl) {
            countFavEl.textContent = favs.length;
        }
        const modalFavBtn = document.getElementById("modalFavBtn");
        if (modalFavBtn) {
            const currentSlug = modalFavBtn.getAttribute("data-slug");
            const active = favs.includes(currentSlug);
            modalFavBtn.classList.toggle("active", active);
            modalFavBtn.setAttribute("aria-label", active ? "Retirer des favoris" : "Ajouter aux favoris");
            const txt = document.getElementById("modalFavBtnText");
            if (txt) txt.textContent = active ? "Dans mes favoris" : "Ajouter aux favoris";
            const svg = modalFavBtn.querySelector("svg");
            if (svg) {
                svg.setAttribute("fill", active ? "#ff384d" : "none");
                svg.setAttribute("stroke", active ? "#ff384d" : "currentColor");
            }
        }
        if (currentFilter === "favorites") {
            renderUniversoCatalog();
        }
    }

    function copyTextToClipboard(text, successCb, errorCb) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(successCb).catch(() => {
                fallbackExecCopy(text, successCb, errorCb);
            });
        } else {
            fallbackExecCopy(text, successCb, errorCb);
        }
    }

    function fallbackExecCopy(text, successCb, errorCb) {
        try {
            const textArea = document.createElement("textarea");
            textArea.value = text;
            textArea.style.position = "fixed";
            textArea.style.top = "-9999px";
            textArea.style.left = "-9999px";
            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            const successful = document.execCommand("copy");
            document.body.removeChild(textArea);
            if (successful) {
                if (successCb) successCb();
            } else {
                if (errorCb) errorCb();
            }
        } catch (err) {
            if (errorCb) errorCb();
        }
    }

    function findGameByHash(hashStr) {
        if (!hashStr || typeof megatenData === "undefined" || !megatenData.length) return null;
        const cleanHash = hashStr.replace(/^#/, "").toLowerCase().trim();
        if (!cleanHash) return null;

        // 1. Direct folder_name match
        let found = megatenData.find(item => item.folder_name && item.folder_name.toLowerCase() === cleanHash);
        if (found) return found;

        // 2. Curated alias dictionary
        const aliasMap = {
            "p1": "persona-1-psp-fr",
            "persona-1": "persona-1-psp-fr",
            "p2is": "persona-2-innocent-sin-psp-fr",
            "p2-innocent-sin": "persona-2-innocent-sin-psp-fr",
            "p2ep": "persona-2-eternal-punishment-psp-fr",
            "p2-eternal-punishment": "persona-2-eternal-punishment-psp-fr",
            "p3p": "persona-3-portable-psp-fr",
            "p3r": "persona-3-reload",
            "p4g": "persona-4-golden",
            "p4a": "persona-4-arena-ultimax",
            "p5r": "persona-5-royal",
            "p5s": "persona-5-scramble-the-phantom-strikers-fr",
            "p5-strikers": "persona-5-scramble-the-phantom-strikers-fr",
            "persona-5-strikers": "persona-5-scramble-the-phantom-strikers-fr",
            "strikers": "persona-5-scramble-the-phantom-strikers-fr",
            "p5t": "persona-5-tactica",
            "smt1": "shin-megami-tensei-snes-fr",
            "smt2": "shin-megami-tensei-ii-snes-fr",
            "smt3": "shin-megami-tensei-iii-nocturne-hd-remaster-fr",
            "nocturne": "shin-megami-tensei-iii-nocturne-hd-remaster-fr",
            "smt-nocturne": "shin-megami-tensei-iii-nocturne-hd-remaster-fr",
            "smt4": "shin-megami-tensei-iv",
            "smt4a": "shin-megami-tensei-iv-apocalypse",
            "smt5": "shin-megami-tensei-v-vengeance",
            "smtv": "shin-megami-tensei-v-vengeance",
            "last-bible": "megami-tensei-gaiden-last-bible-gbc-fr",
            "soul-hackers-2": "soul-hackers-2",
            "metaphor": "metaphor-refantazio",
            "synchronicity": "shin-megami-tensei-synchronicity-prologue-pc-fr",
            "smt-synchronicity": "shin-megami-tensei-synchronicity-prologue-pc-fr"
        };
        if (aliasMap[cleanHash]) {
            const targetSlug = aliasMap[cleanHash];
            found = megatenData.find(item => item.folder_name && item.folder_name.toLowerCase() === targetSlug);
            if (found) return found;
        }

        // 3. Slugified title match
        const slugify = (str) => (str || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
        found = megatenData.find(item => slugify(item.title) === cleanHash);
        if (found) return found;

        // 4. Substring / fuzzy match
        found = megatenData.find(item => {
            const fn = (item.folder_name || "").toLowerCase();
            const st = slugify(item.title);
            return fn.includes(cleanHash) || cleanHash.includes(fn) || st.includes(cleanHash) || cleanHash.includes(st);
        });

        return found || null;
    }

    function handleHashNavigation() {
        if (!window.location.hash || window.location.hash === "#" || window.location.hash === "#universo") return;
        const found = findGameByHash(window.location.hash);
        if (found) {
            openModal(found);
        }
    }

    function escapeHtml(str) {
        return (str || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    }

    let searchDebounceTimer = null;
    if (searchInput) {
        searchInput.addEventListener("input", () => {
            const rawVal = searchInput.value;
            if (searchClearBtn) {
                searchClearBtn.style.display = rawVal.trim().length > 0 ? "flex" : "none";
            }
            clearTimeout(searchDebounceTimer);
            try { sessionStorage.setItem("universo_search_query", rawVal); } catch (e) {}
            searchDebounceTimer = setTimeout(() => {
                currentSearch = rawVal.trim().toLowerCase();
                renderUniversoCatalog();
            }, 120);
        });
        if (searchClearBtn) {
            searchClearBtn.addEventListener("click", () => {
                clearTimeout(searchDebounceTimer);
                searchInput.value = "";
                currentSearch = "";
                try { sessionStorage.removeItem("universo_search_query"); } catch (e) {}
                searchClearBtn.style.display = "none";
                if (searchFeedback) searchFeedback.style.display = "none";
                searchInput.focus();
                renderUniversoCatalog();
            });
        }
    }
    async function fetchDiscordLive() {
        const cacheKey = "discord_live_stats_cache_v2";
        const cacheTTL = 10 * 60 * 1000; // 10 minutes cache to avoid rate limit & CLS

        function applyDiscordData(onlineCount, memberCount, iconUrl) {
            const onlineEl = document.getElementById("discord-online");
            const statOnlineEl = document.getElementById("stat-online-card");
            const membersEl = document.getElementById("discord-members");
            const statMembersEl = document.getElementById("stat-members-card");
            const avatarImgs = document.querySelectorAll(".server-avatar-img, #discord-server-icon");

            if (onlineCount) {
                const formattedOnline = Number(onlineCount).toLocaleString('fr-FR');
                if (onlineEl) onlineEl.textContent = formattedOnline;
                if (statOnlineEl) statOnlineEl.textContent = formattedOnline;
            }
            if (memberCount) {
                const formattedMembers = Number(memberCount).toLocaleString('fr-FR');
                if (membersEl) membersEl.textContent = formattedMembers;
                if (statMembersEl) statMembersEl.textContent = formattedMembers;
                const roundedCount = Math.floor(memberCount / 50) * 50;
                const fansCountEl = document.getElementById("discord-fans-count");
                if (fansCountEl) {
                    fansCountEl.textContent = Number(roundedCount).toLocaleString('fr-FR');
                }
            }
            if (iconUrl && avatarImgs.length) {
                avatarImgs.forEach(img => {
                    if (img.src !== iconUrl) {
                        img.src = iconUrl;
                    }
                });
            }
        }

        try {
            const raw = sessionStorage.getItem(cacheKey);
            if (raw) {
                const cached = JSON.parse(raw);
                if (cached && (cached.online || cached.members || cached.iconUrl)) {
                    applyDiscordData(cached.online, cached.members, cached.iconUrl);
                    if (Date.now() - cached.time < cacheTTL) {
                        return; // Fresh cache, skip external network fetch
                    }
                }
            }
        } catch (e) {}

        try {
            const res = await fetch("https://discord.com/api/v10/invites/personafr?with_counts=true");
            if (res.ok) {
                const data = await res.json();
                const onlineCount = data.approximate_presence_count || 960;
                const memberCount = data.approximate_member_count || 2467;
                let iconUrl = null;
                if (data.guild && data.guild.id && data.guild.icon) {
                    iconUrl = `https://cdn.discordapp.com/icons/${data.guild.id}/${data.guild.icon}.webp?size=128`;
                }
                applyDiscordData(onlineCount, memberCount, iconUrl);
                try {
                    sessionStorage.setItem(cacheKey, JSON.stringify({
                        online: onlineCount,
                        members: memberCount,
                        iconUrl: iconUrl,
                        time: Date.now()
                    }));
                } catch (e) {}
            } else {
                fallbackStats();
            }
        } catch (e) {
            fallbackStats();
        }
    }
    function fallbackStats() {
        const elOnline = document.getElementById("discord-online");
        const statOnlineEl = document.getElementById("stat-online-card");
        if (elOnline) elOnline.textContent = "960+";
        if (statOnlineEl) statOnlineEl.textContent = "960+";
    }
    fetchDiscordLive();
    function isItemPublished(item) {
        if (!item) return false;
        if (item.publishedNow === true) return true;
        if (!item.publishDate) return true;
        try {
            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.get("preview") === "all" || urlParams.get("preview") === "true" || urlParams.get("preview") === "p1") {
                return true;
            }
        } catch (e) {}
        const pubTime = new Date(item.publishDate).getTime();
        return Date.now() >= pubTime;
    }

    function getVisibleMegatenData() {
        if (typeof megatenData === "undefined" || !Array.isArray(megatenData)) return [];
        return megatenData.filter(isItemPublished);
    }

    function updateCatalogCounters() {
        if (typeof megatenData === "undefined" || !Array.isArray(megatenData)) return;
        const visibleData = getVisibleMegatenData();
        const countAll = visibleData.length;
        const countYellow = visibleData.filter(d => d.status === "yellow").length;
        const countOrange = visibleData.filter(d => d.status === "orange").length;
        const countGreen = visibleData.filter(d => d.status === "green").length;

        if (countAllEl) countAllEl.textContent = countAll;
        if (countYellowEl) countYellowEl.textContent = countYellow;
        if (countOrangeEl) countOrangeEl.textContent = countOrange;
        if (countGreenEl) countGreenEl.textContent = countGreen;
        if (countFavEl) countFavEl.textContent = getFavorites().length;

        const heroTradEl = document.getElementById("count-hero-translations");
        if (heroTradEl) heroTradEl.textContent = countAll;

        document.querySelectorAll(".dynamic-catalog-count").forEach(el => {
            el.textContent = countAll;
        });
    }
    updateCatalogCounters();

    const PLATFORM_ICONS = {
        playstation: `<img src="images/platforms/playstation.webp" alt="PlayStation" class="pill-platform-img" width="20" height="16" />`,
        switch: `<img src="images/platforms/switch.webp" alt="Nintendo Switch" class="pill-platform-img" width="16" height="16" />`,
        snes: `<img src="images/platforms/snes.webp" alt="Super Nintendo" class="pill-platform-img" width="22" height="16" />`,
        gbc: `<img src="images/platforms/gbc.webp" alt="Game Boy Color" class="pill-platform-img" width="38" height="16" />`,
        xbox: `<img src="images/platforms/xbox.webp" alt="Xbox" class="pill-platform-img" width="16" height="16" />`,
        pc: `<img src="images/platforms/windows.webp" alt="PC / Windows" class="pill-platform-img" width="16" height="16" />`,
        steam: `<img src="images/platforms/steam.webp" alt="Steam" class="pill-platform-img" width="16" height="16" />`,
        psp: `<img src="images/platforms/psp.webp" alt="PSP" class="pill-platform-img" width="16" height="16" />`,
        vita: `<img src="images/platforms/vita.webp" alt="PS Vita" class="pill-platform-img" width="46" height="11" />`,
        gamegear: `<img src="images/platforms/gamegear.webp" alt="Game Gear" class="pill-platform-img" width="16" height="16" />`,
        wii: `<img src="images/platforms/wii.webp" alt="Wii" class="pill-platform-img" width="16" height="16" />`,
        ds: `<img src="images/platforms/ds.webp" alt="Nintendo DS" class="pill-platform-img" width="16" height="16" />`,
        vb: `<img src="images/platforms/vb.webp" alt="Virtual Boy" class="pill-platform-img" width="36" height="13" />`,
        book: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/><path d="M6 6h10"/><path d="M6 10h7"/></svg>`,
        manga: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`,
        anime: `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z"/></svg>`
    };
    function renderPlatformPills(platformStr, maxPills, stores) {
        if (!platformStr) return "";
        const parts = platformStr.split(",").map(p => p.trim()).filter(Boolean);
        const count = parts.length;
        const toShow = (maxPills && count > maxPills) ? parts.slice(0, maxPills) : parts;
        let html = toShow.map(p => {
            let label = p;
            const low = p.toLowerCase();
            let iconSvg = "";
            let iconClass = "pill-pc";

            if (low === "nintendo 3ds" || low === "3ds") {
                label = "3DS";
                iconSvg = PLATFORM_ICONS.ds;
                iconClass = "pill-ds";
            } else if (low === "nintendo ds" || low === "ds") {
                label = "DS";
                iconSvg = PLATFORM_ICONS.ds;
                iconClass = "pill-ds";
            } else if (low === "virtual boy" || low === "vb") {
                label = maxPills ? "VB" : "Virtual Boy";
                iconSvg = PLATFORM_ICONS.vb;
                iconClass = "pill-vb";
            } else if (low === "ns" || low === "ns2" || low.includes("switch")) {
                iconSvg = PLATFORM_ICONS.switch;
                iconClass = "pill-switch";
            } else if (low.includes("snes") || low.includes("super nintendo") || low.includes("super famicom")) {
                iconSvg = PLATFORM_ICONS.snes;
                iconClass = "pill-snes";
            } else if (low.includes("gbc") || low.includes("game boy")) {
                iconSvg = PLATFORM_ICONS.gbc;
                iconClass = "pill-gbc";
            } else if (low.includes("wii")) {
                iconSvg = PLATFORM_ICONS.wii;
                iconClass = "pill-wii";
            } else if (low.includes("xsx") || low.includes("xss") || low.includes("xb") || low.includes("xbox") || low.includes("series")) {
                iconSvg = PLATFORM_ICONS.xbox;
                iconClass = "pill-xbox";
            } else if ((low.includes("pc") || low.includes("steam") || low.includes("windows")) && (low.includes("steam") || (stores && stores.some(s => s.icon === "steam" || (s.name && s.name.toLowerCase().includes("steam")))))) {
                label = "Steam";
                iconSvg = PLATFORM_ICONS.steam;
                iconClass = "pill-steam";
            } else if (low.includes("pc") || low.includes("windows")) {
                label = "PC";
                iconSvg = PLATFORM_ICONS.pc;
                iconClass = "pill-pc";
            } else if (low.includes("manga")) {
                iconSvg = PLATFORM_ICONS.manga;
                iconClass = "pill-manga";
            } else if (low.includes("roman") || low.includes("pdf") || low.includes("comic")) {
                iconSvg = PLATFORM_ICONS.book;
                iconClass = "pill-roman";
            } else if (low.includes("anim") || low.includes("série") || low.includes("serie") || low.includes("film") || low.includes("dvd") || low.includes("blu-ray") || low.includes("oav") || low.includes("ova") || low.includes("épisode") || low.includes("episode") || low.includes("spécial") || low.includes("special")) {
                iconSvg = PLATFORM_ICONS.anime;
                iconClass = "pill-anime";
                if (low.includes("oav") || low.includes("ova")) label = "OAV";
                else if (low.includes("épisode") || low.includes("episode") || low.includes("spécial") || low.includes("special")) label = "Épisode Spécial";
                else if (low.includes("film")) label = "Film";
                else if (low.includes("blu-ray") || low.includes("dvd")) label = "Blu-ray";
                else if (low.includes("série") || low.includes("serie")) label = "Série";
                else label = "Anime";
            } else if (low.includes("sega") || low.includes("gear")) {
                iconSvg = PLATFORM_ICONS.gamegear;
                iconClass = "pill-gamegear";
            } else if (low.includes("psp")) {
                iconSvg = PLATFORM_ICONS.psp;
                iconClass = "pill-ps";
            } else if (low.includes("vita")) {
                iconSvg = PLATFORM_ICONS.vita;
                iconClass = "pill-ps";
            } else if (low.includes("ps") || low.includes("playstation") || low.includes("psx")) {
                iconSvg = PLATFORM_ICONS.playstation;
                iconClass = "pill-ps";
            } else {
                iconSvg = "";
                iconClass = "pill-default";
            }
            const svgSpan = iconSvg ? `<span class="pill-svg">${iconSvg}</span>` : "";
            return `<span class="platform-pill ${iconClass}">${svgSpan}<span>${escapeHtml(label)}</span></span>`;
        }).join("");

        if (maxPills && count > maxPills) {
            html += `<span class="platform-pill pill-more" title="${escapeHtml(parts.slice(maxPills).join(', '))}">+${count - maxPills}</span>`;
        }
        return html;
    }
    function formatPlatformText(platformStr, stores) {
        if (!platformStr) return "Non spécifié";
        const parts = platformStr.split(",").map(p => p.trim()).filter(Boolean);
        const formatted = parts.map(p => {
            const low = p.toLowerCase();
            if (low === "ns" || low === "ns2" || low === "switch" || low.includes("switch")) return "Nintendo Switch";
            if (low === "ps4") return "PlayStation 4";
            if (low === "ps5") return "PlayStation 5";
            if (low === "ps3") return "PlayStation 3";
            if (low === "ps2") return "PlayStation 2";
            if (low === "ps1" || low === "psx" || low === "playstation") return "PlayStation";
            if (low === "psp") return "PSP";
            if (low === "ps vita" || low === "vita") return "PS Vita";
            if (low === "xb1" || low === "xbox one") return "Xbox One";
            if (low === "xsx" || low === "xss" || low.includes("series")) return "Xbox Series X|S";
            if (low === "xbox") return "Xbox";
            if (low.includes("steam") || (low.includes("pc") && stores && stores.some(s => s.icon === "steam" || (s.name && s.name.toLowerCase().includes("steam"))))) return "PC (Steam)";
            if (low.includes("pc") || low.includes("windows")) return "PC (Windows)";
            if (low === "3ds" || low.includes("3ds")) return "Nintendo 3DS";
            if (low === "ds" || low.includes("ds")) return "Nintendo DS";
            if (low.includes("snes") || low.includes("super nintendo") || low.includes("super famicom")) return "Super Nintendo";
            if (low.includes("gbc") || low.includes("game boy")) return "Game Boy Color";
            if (low === "wii" || low.includes("wii")) return "Nintendo Wii";
            if (low === "vb" || low.includes("virtual boy")) return "Virtual Boy";
            if (low.includes("gamegear") || low.includes("game gear")) return "Game Gear";
            if (low.includes("série") || low.includes("serie")) return "Série Animée";
            if (low.includes("film")) return "Film";
            if (low.includes("blu-ray") || low.includes("dvd")) return "Blu-ray";
            if (low.includes("oav") || low.includes("ova")) return "OAV";
            if (low.includes("épisode") || low.includes("episode") || low.includes("spécial") || low.includes("special")) return "Épisode Spécial";
            if (low.includes("manga")) return "Manga";
            if (low === "roman") return "Roman";
            if (low.includes("roman") || low.includes("comic") || low.includes("livre")) return "Livre / Roman";
            return p;
        });
        const unique = [...new Set(formatted)];
        return unique.join(", ");
    }

    let previousActiveElement = null;
    function openModal(item) {
        const isOfficial = item.status === "green";
        if (modalBadge) {
            modalBadge.style.display = "none";
        }
        modalSeries.textContent = `${item.series.toUpperCase()} ${item.subcategory ? `• ${item.subcategory.toUpperCase()}` : ''}`;
        modalTitle.textContent = item.title;

        // Clean structured metadata: Unified specs list
        const isMangaOrBook = item.subcategory && (item.subcategory.includes("Manga") || item.subcategory.includes("Comics") || item.subcategory.includes("Roman") || item.subcategory.includes("Livre"));
        const devLabel = isMangaOrBook ? "Auteur" : "Développeur";
        const devVal = item.developer || (item.author || "Atlus");
        const pubVal = item.publisher || (isMangaOrBook ? "Éditions Delcourt / Mana Books" : "Atlus / SEGA");
        const locVal = item.localization || item.traduction || (isOfficial ? "Officielle" : "Non spécifié");

        let statusTagHtml = "";
        const locLower = locVal.toLowerCase();
        if (item.status === "orange") {
            if (!locLower.includes("en cours")) {
                statusTagHtml = ` <span class="spec-status-note note-orange">(en cours)</span>`;
            }
        } else if (isOfficial) {
            if (!locLower.includes("officiel") && !locLower.includes("fandub") && !locLower.includes("projet golden")) {
                statusTagHtml = ` <span class="spec-status-note note-green">(officielle)</span>`;
            }
        }

        let metaHtml = `
            <div class="modal-specs-list">
                <div class="modal-spec-row">
                    <span class="modal-spec-label">Support(s)</span>
                    <span class="modal-spec-value">${escapeHtml(formatPlatformText(item.platform, item.stores))}</span>
                </div>
                <div class="modal-spec-row">
                    <span class="modal-spec-label">${devLabel}</span>
                    <span class="modal-spec-value">${escapeHtml(devVal)}</span>
                </div>
                <div class="modal-spec-row">
                    <span class="modal-spec-label">Édition</span>
                    <span class="modal-spec-value">${escapeHtml(pubVal)}</span>
                </div>
                <div class="modal-spec-row">
                    <span class="modal-spec-label">Traduction</span>
                    <span class="modal-spec-value">${escapeHtml(locVal)}${statusTagHtml}</span>
                </div>
            </div>
        `;
        modalPlatform.innerHTML = metaHtml;
        modalTrad.innerHTML = "";
        modalNotes.innerHTML = item.notes || "Aucune note spécifique disponible pour ce projet.";
        if (modalCover) {
            modalCover.src = item.coverUrl || 'covers/persona-2-innocent-sin-psp-fr.webp';
            modalCover.alt = item.title;
        }
        modalActions.innerHTML = "";
        if (item.stores && item.stores.length > 0) {
            const STORE_SVGS = {
                steam: `<img src="images/platforms/steam.webp" alt="Steam" class="store-btn-logo" width="18" height="18" decoding="async" />`,
                playstation: `<img src="images/platforms/playstation.webp" alt="PlayStation" class="store-btn-logo" width="18" height="18" decoding="async" />`,
                xbox: `<img src="images/platforms/xbox.webp" alt="Xbox" class="store-btn-logo" width="18" height="18" decoding="async" />`,
                switch: `<img src="images/platforms/switch.webp" alt="Nintendo Switch" class="store-btn-logo" width="18" height="18" decoding="async" />`,
                manabooks: `<img src="images/platforms/manabooks-icon.webp" alt="Éditions Mana Books" class="store-btn-logo" width="18" height="18" decoding="async" />`,
                mangacollec: `<img src="images/platforms/mangacollec.svg" alt="MangaCollec" class="store-btn-logo" width="18" height="18" decoding="async" />`,
                book: `<svg class="store-btn-logo" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/><path d="M6 6h10"/><path d="M6 10h7"/></svg>`,
                anime: `<svg class="store-btn-logo" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M18 3v2h-2V3H8v2H6V3H4v18h2v-2h2v2h8v-2h2v2h2V3h-2zM8 17H6v-2h2v2zm0-4H6v-2h2v2zm0-4H6V7h2v2zm10 8h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V7h2v2z"/></svg>`,
                crunchyroll: `<svg class="store-btn-logo" width="18" height="18" viewBox="0 0 24 24" fill="#f47521"><path d="M2.933 13.467a10.55 10.55 0 1 1 21.067-.8V12c0-6.627-5.373-12-12-12S0 5.373 0 12s5.373 12 12 12h.8a10.617 10.617 0 0 1-9.867-10.533zM19.2 14a3.85 3.85 0 0 1-1.333-7.467A7.89 7.89 0 0 0 14 5.6a8.4 8.4 0 1 0 8.4 8.4 6.492 6.492 0 0 0-.133-1.6A3.415 3.415 0 0 1 19.2 14z"/></svg>`,
                primevideo: `<svg class="store-btn-logo" width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="2" y="3" width="20" height="14" rx="3" stroke="#00a8e1" stroke-width="2"/><polygon points="10 7.5 15.5 10 10 12.5" fill="#00a8e1"/><path d="M6 19.5c3.5 1.5 8.5 1.5 12 0" stroke="#00a8e1" stroke-width="2" stroke-linecap="round"/><path d="M17 18.5l1.5 1.2" stroke="#00a8e1" stroke-width="2" stroke-linecap="round"/></svg>`,
                justwatch: `<svg class="store-btn-logo" width="18" height="18" viewBox="0 0 24 24"><path d="M5 2h14a1 1 0 0 1 1 1v19a1 1 0 0 1-1.6.8L12 18.25l-6.4 4.55A1 1 0 0 1 4 22V3a1 1 0 0 1 1-1z" fill="#ffcb05"/><polygon points="10 8 16 12 10 16" fill="#0d0f17"/></svg>`
            };
            const isAnimeOrStreaming = item.subcategory === "Animations Persona" || 
                (item.platform && (item.platform.toLowerCase().includes("animé") || item.platform.toLowerCase().includes("film") || item.platform.toLowerCase().includes("oav"))) ||
                item.stores.some(st => ['crunchyroll', 'primevideo', 'justwatch', 'anime'].includes(st.icon));
            const hasDuplicateSingleStore = item.stores.length === 1 && item.links && item.stores[0].url.trim() === item.links.trim();

            if (!hasDuplicateSingleStore) {
                const storesBlock = document.createElement("div");
                storesBlock.className = "modal-stores-block";
                storesBlock.innerHTML = `<span class="stores-label">${isAnimeOrStreaming ? 'Plateformes de Diffusion & Streaming :' : 'Boutiques Officielles & Éditeurs :'}</span>`;
                const storesList = document.createElement("div");
                storesList.className = "stores-button-list";
                item.stores.forEach(st => {
                    const sBtn = document.createElement("a");
                    sBtn.href = st.url;
                    sBtn.target = "_blank";
                    sBtn.rel = "noopener noreferrer";
                    sBtn.className = `btn btn-store btn-store-${st.icon || 'link'}`;
                    const iconSvg = STORE_SVGS[st.icon] || '';
                    sBtn.innerHTML = `${iconSvg}<span>${st.name}</span>`;
                    storesList.appendChild(sBtn);
                });
                storesBlock.appendChild(storesList);
                modalActions.appendChild(storesBlock);
            }
        }
        const mainButtonsRow = document.createElement("div");
        mainButtonsRow.className = "modal-primary-buttons";
        const isP2IS = item.title.toLowerCase().includes("persona 2: innocent sin") || item.title.toLowerCase().includes("persona 2 innocent sin");
        if (isP2IS) {
            const p2Btn = document.createElement("a");
            p2Btn.href = "p2is/index.html";
            p2Btn.className = "btn btn-crimson";
            p2Btn.innerHTML = `<span>Page Officielle du Patch P2IS FR</span>`;
            mainButtonsRow.appendChild(p2Btn);
        } else if (item.links && item.links.trim() !== "") {
            let url = item.links.trim();
            if (!url.startsWith("http://") && !url.startsWith("https://") && !url.endsWith(".pdf") && !url.endsWith(".html")) {
                url = "https://" + url;
            }
            const linkBtn = document.createElement("a");
            linkBtn.href = url;
            linkBtn.target = "_blank";
            linkBtn.rel = "noopener noreferrer";
            linkBtn.className = "btn btn-crimson";
            let label = "Voir le Projet / Patch";
            const isAnime = item.subcategory === "Animations Persona" || (item.platform && (item.platform.toLowerCase().includes("animé") || item.platform.toLowerCase().includes("film") || item.platform.toLowerCase().includes("oav")));

            const itemTitleLower = (item.title || "").toLowerCase();
            if (itemTitleLower.includes("persona 4: golden") || itemTitleLower.includes("persona 4 golden")) {
                label = "Patch PS Vita (Projet Golden)";
            } else if (itemTitleLower.includes("persona 4 the animation")) {
                label = "Regarder sur Anime-Sama (VOSTFR / VF)";
            } else if (url.endsWith(".pdf")) {
                label = "Télécharger le Roman (PDF)";
            } else if (url.includes("blogspot.com")) {
                label = "Lire le Roman sur Blogspot";
            } else if (url.includes("mangadex.org")) {
                label = "Lire le Manga sur MangaDex";
            } else if (url.includes("eklablog.com")) {
                label = "Lire en Ligne (Eklablog)";
            } else if (url.includes("mangacollec.com")) {
                label = "Fiche MangaCollec";
            } else if (url.includes("github.com")) {
                label = "Dépôt GitHub du Projet";
            } else if (url.includes("alltheanime.fr")) {
                label = "Précommander chez All The Anime";
            } else if (url.includes("crunchyroll.com")) {
                label = "Regarder sur Crunchyroll";
            } else if (url.includes("primevideo.com")) {
                label = "Regarder sur Prime Video";
            } else if (url.includes("anime-sama.to")) {
                label = "Regarder sur Anime-Sama (VF)";
            } else if (url.includes("youtube.com")) {
                label = "Regarder sur YouTube";
            } else if (isAnime) {
                label = "Regarder l'Animé";
            }
            linkBtn.innerHTML = `<span>${label}</span>`;
            mainButtonsRow.appendChild(linkBtn);
        }
        if (item.readOnlineUrl && item.readOnlineUrl.trim() !== "") {
            const onlineBtn = document.createElement("a");
            onlineBtn.href = item.readOnlineUrl.trim();
            onlineBtn.target = "_blank";
            onlineBtn.rel = "noopener noreferrer";
            onlineBtn.className = "btn btn-surface";
            onlineBtn.innerHTML = `<span>Lire sur le Blog</span>`;
            mainButtonsRow.appendChild(onlineBtn);
        }
        if (item.forumUrl && item.forumUrl.trim() !== "") {
            const forumBtn = document.createElement("a");
            forumBtn.href = item.forumUrl.trim();
            forumBtn.target = "_blank";
            forumBtn.rel = "noopener noreferrer";
            forumBtn.className = "btn btn-surface";
            forumBtn.innerHTML = `<span>Topic Forum (Univers Digital)</span>`;
            mainButtonsRow.appendChild(forumBtn);
        }
        if (item.wiki && item.wiki.trim() !== "") {
            let wikiUrl = item.wiki.trim();
            if (!wikiUrl.startsWith("http://") && !wikiUrl.startsWith("https://")) {
                wikiUrl = `https://megamitensei.fandom.com/wiki/${encodeURIComponent(item.wiki.trim())}`;
            }
            const wikiBtn = document.createElement("a");
            wikiBtn.href = wikiUrl;
            wikiBtn.target = "_blank";
            wikiBtn.rel = "noopener noreferrer";
            wikiBtn.className = "btn btn-surface";
            let wikiLabel = "Fiche Wiki Megaten";
            if (wikiUrl.includes("etrian.fandom.com")) {
                wikiLabel = "Fiche Wiki Etrian Odyssey";
            } else if (wikiUrl.includes("traumacentergame.fandom.com")) {
                wikiLabel = "Fiche Wiki Trauma Center";
            }
            wikiBtn.innerHTML = `<span>${wikiLabel}</span>`;
            mainButtonsRow.appendChild(wikiBtn);
        }

        modalActions.appendChild(mainButtonsRow);

        const slug = getGameSlug(item);
        try {
            history.replaceState(null, null, "#" + slug);
        } catch (e) {}

        const utilButtonsRow = document.createElement("div");
        utilButtonsRow.className = "modal-utility-buttons";

        const favActive = isFavorite(slug);
        const favBtn = document.createElement("button");
        favBtn.type = "button";
        favBtn.className = `btn btn-utility-fav ${favActive ? "active" : ""}`;
        favBtn.id = "modalFavBtn";
        favBtn.setAttribute("data-slug", slug);
        favBtn.setAttribute("aria-label", favActive ? "Retirer des favoris" : "Ajouter aux favoris");
        favBtn.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="${favActive ? '#ff384d' : 'none'}" stroke="${favActive ? '#ff384d' : 'currentColor'}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
            </svg>
            <span id="modalFavBtnText">${favActive ? "Dans mes favoris" : "Ajouter aux favoris"}</span>
        `;
        favBtn.addEventListener("click", () => {
            toggleFavorite(slug);
        });

        const shareBtn = document.createElement("button");
        shareBtn.type = "button";
        shareBtn.className = "btn btn-utility-share";
        shareBtn.id = "modalShareBtn";
        shareBtn.setAttribute("aria-label", "Copier le lien direct vers cette fiche");
        shareBtn.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
            </svg>
            <span id="modalShareBtnText">Copier le lien</span>
        `;
        shareBtn.addEventListener("click", () => {
            const shareUrl = `${window.location.origin}${window.location.pathname}#${slug}`;
            copyTextToClipboard(shareUrl, () => {
                shareBtn.classList.add("copied");
                const txt = document.getElementById("modalShareBtnText");
                if (txt) txt.textContent = "Lien copié !";
                setTimeout(() => {
                    shareBtn.classList.remove("copied");
                    if (txt) txt.textContent = "Copier le lien";
                }, 2200);
            });
        });

        utilButtonsRow.appendChild(favBtn);
        utilButtonsRow.appendChild(shareBtn);
        modalActions.appendChild(utilButtonsRow);

        previousActiveElement = document.activeElement;
        gameModal.classList.remove("closing");
        gameModal.style.display = "flex";
        void gameModal.offsetWidth;
        gameModal.removeAttribute("inert");
        gameModal.classList.add("active");
        gameModal.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
        if (closeModalBtn) closeModalBtn.focus();
    }
    function closeModal() {
        if (!gameModal.classList.contains("active")) return;
        if (window.location.hash && window.location.hash !== "#" && window.location.hash !== "#universo") {
            try {
                history.replaceState(null, null, window.location.pathname + window.location.search);
            } catch (e) {}
        }
        gameModal.classList.add("closing");
        gameModal.classList.remove("active");
        gameModal.setAttribute("aria-hidden", "true");
        gameModal.setAttribute("inert", "");
        document.body.style.overflow = "";
        setTimeout(() => {
            gameModal.classList.remove("closing");
            if (!gameModal.classList.contains("active")) {
                gameModal.style.display = "none";
            }
        }, 220);
        if (previousActiveElement && typeof previousActiveElement.focus === "function") {
            previousActiveElement.focus();
        }
    }
    if (closeModalBtn && gameModal) {
        closeModalBtn.addEventListener("click", closeModal);
        gameModal.addEventListener("click", (e) => {
            if (e.target === gameModal) closeModal();
        });
        document.addEventListener("keydown", (e) => {
            if (!gameModal.classList.contains("active")) return;
            if (e.key === "Escape") {
                closeModal();
            } else if (e.key === "Tab") {
                const focusables = gameModal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
                if (focusables.length === 0) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        });
    }

    const btnCopyInvite = document.getElementById("btnCopyInvite");
    const copyInviteText = document.getElementById("copyInviteText");
    if (btnCopyInvite && copyInviteText) {
        btnCopyInvite.addEventListener("click", () => {
            navigator.clipboard.writeText("https://discord.gg/personafr").then(() => {
                const originalText = copyInviteText.textContent;
                btnCopyInvite.classList.add("copied");
                copyInviteText.textContent = "Lien copié !";
                setTimeout(() => {
                    btnCopyInvite.classList.remove("copied");
                    copyInviteText.textContent = originalText;
                }, 2200);
            }).catch(() => {
                window.open("https://discord.gg/personafr", "_blank");
            });
        });
    }
    // Top Announcement Bar : Clic pour ouvrir directement la fiche de Shin Megami Tensei: Synchronicity Prologue (PC)
    const topAnnouncementBtn = document.getElementById("topAnnouncementBtn") || document.getElementById("p1OpenModalBtn");
    const topAnnouncementBar = document.getElementById("topAnnouncementBar") || document.getElementById("p1AnnouncementBar");
    function openGameModal(gameTitle) {
        if (typeof megatenData === "undefined" || !megatenData.length) return;
        const query = gameTitle.toLowerCase().trim();
        const found = megatenData.find(item => {
            const itemTitle = item.title.toLowerCase().trim();
            if (itemTitle === query) return true;
            if (query.includes("innocent sin") && itemTitle.includes("innocent sin")) return true;
            if (query.includes("eternal punishment") && itemTitle.includes("eternal punishment")) return true;
            if (query.includes("synchronicity") && itemTitle.includes("synchronicity")) return true;
            if (query.includes("jack bros") && itemTitle.includes("jack bros")) return true;
            if ((query === "smt: persona" || query === "persona 1" || query === "smt persona") && itemTitle === "shin megami tensei: persona") return true;
            return itemTitle.includes(query);
        });
        if (found) {
            openModal(found);
        } else {
            console.warn("Fiche introuvable pour :", gameTitle);
        }
    }
    window.openGameModal = openGameModal;
    window.openSynchronicityModal = () => openGameModal("Shin Megami Tensei: Synchronicity Prologue");
    window.openPersona1Modal = () => openGameModal("Shin Megami Tensei: Persona");

    function openSynchronicityModal() {
        openGameModal("Shin Megami Tensei: Synchronicity Prologue");
    }

    if (topAnnouncementBtn) {
        topAnnouncementBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            openSynchronicityModal();
        });
    }

    if (topAnnouncementBar) {
        topAnnouncementBar.style.cursor = "pointer";
        topAnnouncementBar.addEventListener("click", () => {
            openSynchronicityModal();
        });
    }

    // Deep linking & URL hash navigation
    window.addEventListener("hashchange", handleHashNavigation);
    setTimeout(handleHashNavigation, 250);

    function renderUniversoCatalog() {
        if (!catalogContainer) return;
        catalogContainer.innerHTML = "";
        if (typeof megatenData === "undefined") {
            catalogContainer.innerHTML = "<p style='padding: 2rem; color: #fff;'>Chargement des données...</p>";
            return;
        }

        const visibleData = getVisibleMegatenData();

        // 1. Filtrage par statut ou favoris
        let filteredData = visibleData.filter(item => {
            if (currentFilter === "favorites") {
                return isFavorite(getGameSlug(item));
            }
            if (currentFilter === "all") return true;
            return item.status === currentFilter;
        });

        // 2. Filtrage instantané par mot-clé de recherche
        if (currentSearch) {
            const cleanStr = str => (str || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const q = cleanStr(currentSearch);
            filteredData = filteredData.filter(item => {
                const title = cleanStr(item.title);
                const orig = cleanStr(item.originalTitle);
                const series = cleanStr(item.series);
                const subcat = cleanStr(item.subcategory);
                const platformRaw = cleanStr(item.platform);
                const platformFormatted = cleanStr(formatPlatformText(item.platform, item.stores));
                const author = cleanStr(item.author);
                const dev = cleanStr(item.developer);
                const pub = cleanStr(item.publisher);
                const trad = cleanStr(item.traduction);
                const loc = cleanStr(item.localization);
                const notes = cleanStr(item.notes || item.desc);
                return title.includes(q) || orig.includes(q) || series.includes(q) || subcat.includes(q) ||
                    platformRaw.includes(q) || platformFormatted.includes(q) ||
                    author.includes(q) || dev.includes(q) ||
                    pub.includes(q) ||
                    trad.includes(q) || loc.includes(q) ||
                    notes.includes(q);
            });

            if (searchFeedback) {
                searchFeedback.style.display = "block";
                if (filteredData.length === 0) {
                    searchFeedback.innerHTML = `Aucun résultat pour « <strong>${escapeHtml(searchInput ? searchInput.value.trim() : "")}</strong> »`;
                } else {
                    searchFeedback.innerHTML = `<strong>${filteredData.length}</strong> ${filteredData.length > 1 ? 'projets trouvés' : 'projet trouvé'} pour « <strong>${escapeHtml(searchInput ? searchInput.value.trim() : "")}</strong> »`;
                }
            }
        } else {
            if (searchFeedback) searchFeedback.style.display = "none";
        }

        if (filteredData.length === 0) {
            if (currentFilter === "favorites") {
                catalogContainer.innerHTML = `
                    <div style="padding: 4rem 2rem; text-align: center; color: var(--text-muted);">
                        <div style="font-size: 2.5rem; color: #ff384d; margin-bottom: 0.8rem;" aria-hidden="true">♥</div>
                        <h3 style="font-family: var(--font-title); font-size: 1.6rem; color: #fff; margin-bottom: 0.6rem;">AUCUN FAVORI ENREGISTRÉ</h3>
                        <p style="max-width: 480px; margin: 0 auto; line-height: 1.6;">Ouvrez la fiche d'un jeu et cliquez sur « Ajouter aux favoris » pour sauvegarder vos projets à faire.</p>
                    </div>
                `;
            } else {
                catalogContainer.innerHTML = `
                    <div style="padding: 4rem 2rem; text-align: center; color: var(--text-muted);">
                        <h3 style="font-family: var(--font-title); font-size: 1.8rem; color: #fff; margin-bottom: 0.8rem;">AUCUN PROJET TROUVÉ</h3>
                        <p>Aucun projet ne correspond à votre sélection de filtres ou recherche.</p>
                    </div>
                `;
            }
            return;
        }

        function createPosterCard(item, isEager = false) {
            const card = document.createElement("div");
            card.className = "game-poster-card";
            const seoAlt = `Jaquette ${item.title} en français - ${item.series} (${item.platform})`;
            let visualHtml = "";
            if (item.coverUrl) {
                const loadingAttr = isEager ? 'loading="eager"' : 'loading="lazy"';
                visualHtml = `<img src="${escapeHtml(item.coverUrl)}" alt="${escapeHtml(seoAlt)}" title="${escapeHtml(item.title)} (${escapeHtml(item.platform)})" class="poster-image" width="200" height="300" ${loadingAttr} decoding="async" draggable="false" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                <div class="poster-fallback" style="display:none;">
                    <span class="fallback-series">${escapeHtml(item.series)}</span>
                    <h4 class="fallback-title">${escapeHtml(item.title)}</h4>
                    <span class="fallback-platform">${escapeHtml(item.platform)}</span>
                </div>`;
            } else {
                visualHtml = `
                    <div class="poster-fallback">
                        <span class="fallback-series">${escapeHtml(item.series)}</span>
                        <h4 class="fallback-title">${escapeHtml(item.title)}</h4>
                        <span class="fallback-platform">${escapeHtml(item.platform)}</span>
                    </div>
                `;
            }
            const miniPills = renderPlatformPills(item.platform, 2, item.stores);
            card.innerHTML = `
                ${visualHtml}
                <div class="poster-platform-strip">${miniPills}</div>
                <div class="poster-hover-veil">
                    <span class="veil-action-btn">Voir la fiche</span>
                </div>
                <span class="sr-only">${escapeHtml(item.title)} patch fr traduction francaise ${escapeHtml(item.platform)} ${escapeHtml(item.traduction || item.localization || '')}</span>
            `;
            card.addEventListener("click", () => {
                if (card.dataset.preventClick === "true") return;
                openModal(item);
            });
            return card;
        }

        // Si recherche active : affichage direct en grille complète via DocumentFragment
        if (currentSearch) {
            const frag = document.createDocumentFragment();
            const searchGrid = document.createElement("div");
            searchGrid.className = "search-results-grid";
            filteredData.forEach((item, idx) => {
                searchGrid.appendChild(createPosterCard(item, idx < 8));
            });
            frag.appendChild(searchGrid);
            catalogContainer.appendChild(frag);
            return;
        }

        // Sinon : affichage par sagas / carrousels via DocumentFragment
        const seriesMap = {};
        filteredData.forEach(item => {
            const seriesName = item.series || "Autres Projets Megaten";
            if (!seriesMap[seriesName]) {
                seriesMap[seriesName] = [];
            }
            seriesMap[seriesName].push(item);
        });
        const priorityOrder = [
            "Persona", 
            "Shin Megami Tensei", 
            "Metaphor: ReFantazio",
            "Catherine",
            "Etrian Odyssey",
            "Trauma Center",
            "Devil Summoner", 
            "Last Bible", 
            "Majin Tensei", 
            "Digital Devil Story", 
            "Digital Devil Saga", 
            "Devil Survivor", 
            "Devil Children"
        ];
        const allSeriesKeys = Object.keys(seriesMap);
        allSeriesKeys.sort((a, b) => {
            const indexA = priorityOrder.indexOf(a);
            const indexB = priorityOrder.indexOf(b);
            if (indexA !== -1 && indexB !== -1) return indexA - indexB;
            if (indexA !== -1) return -1;
            if (indexB !== -1) return 1;
            return a.localeCompare(b);
        });

        const catalogFrag = document.createDocumentFragment();

        allSeriesKeys.forEach(seriesName => {
            const rawItems = seriesMap[seriesName];
            const seriesBlock = document.createElement("div");
            seriesBlock.className = "series-block";

            // En-tête de section avec flèches intégrées discrètes et élégantes
            const metaRow = document.createElement("div");
            metaRow.className = "series-meta-row";
            metaRow.innerHTML = `
                <div class="series-title-group">
                    <h3 class="series-title-text">${escapeHtml(seriesName)}</h3>
                    <span class="series-badge">${rawItems.length} ${rawItems.length > 1 ? 'PROJETS' : 'PROJET'}</span>
                </div>
                <div class="series-nav-arrows">
                    <button class="series-nav-btn arrow-prev" aria-label="Défiler ${escapeHtml(seriesName)} vers la gauche">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
                    </button>
                    <button class="series-nav-btn arrow-next" aria-label="Défiler ${escapeHtml(seriesName)} vers la droite">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
                    </button>
                </div>
            `;
            seriesBlock.appendChild(metaRow);

            const shell = document.createElement("div");
            shell.className = "carousel-shell";

            const row = document.createElement("div");
            row.className = "carousel-row";

            const btnPrev = metaRow.querySelector(".arrow-prev");
            const btnNext = metaRow.querySelector(".arrow-next");

            if (rawItems.length <= 4) {
                const navArrows = metaRow.querySelector(".series-nav-arrows");
                if (navArrows) navArrows.style.display = "none";
                row.classList.add("carousel-row-static");
                rawItems.forEach((item, idx) => {
                    row.appendChild(createPosterCard(item, idx < 4));
                });
            } else {
                // Rendu performant et fluide (120 FPS constant)
                rawItems.forEach((item, idx) => {
                    row.appendChild(createPosterCard(item, idx < 5));
                });

                if (btnPrev && btnNext) {
                    const getStep = () => {
                        const firstCard = row.querySelector(".game-poster-card");
                        const cardW = firstCard ? firstCard.offsetWidth + 20 : 200;
                        return Math.max(cardW * 2, Math.min(row.clientWidth * 0.75, 480));
                    };

                    btnNext.addEventListener("click", (e) => {
                        e.preventDefault();
                        const maxScroll = row.scrollWidth - row.clientWidth;
                        if (row.scrollLeft >= maxScroll - 20) {
                            row.scrollTo({ left: 0, behavior: "smooth" });
                        } else {
                            row.scrollBy({ left: getStep(), behavior: "smooth" });
                        }
                    });

                    btnPrev.addEventListener("click", (e) => {
                        e.preventDefault();
                        const maxScroll = row.scrollWidth - row.clientWidth;
                        if (row.scrollLeft <= 20) {
                            row.scrollTo({ left: maxScroll, behavior: "smooth" });
                        } else {
                            row.scrollBy({ left: -getStep(), behavior: "smooth" });
                        }
                    });
                }

                // Glisser-déposer à la souris ultra fluide pour desktop
                let isDown = false;
                let startX = 0;
                let scrollStart = 0;
                let moved = false;

                row.addEventListener("mousedown", (e) => {
                    if (e.button !== 0) return;
                    isDown = true;
                    moved = false;
                    row.style.cursor = "grabbing";
                    row.style.scrollBehavior = "auto";
                    startX = e.pageX - row.offsetLeft;
                    scrollStart = row.scrollLeft;
                });

                row.addEventListener("mousemove", (e) => {
                    if (!isDown) return;
                    const x = e.pageX - row.offsetLeft;
                    const walk = (x - startX);
                    if (Math.abs(walk) > 5) {
                        moved = true;
                        e.preventDefault();
                        row.scrollLeft = scrollStart - walk;
                    }
                });

                const stopDrag = () => {
                    if (!isDown) return;
                    isDown = false;
                    row.style.cursor = "";
                    row.style.scrollBehavior = "";
                    if (moved) {
                        row.querySelectorAll(".game-poster-card").forEach(c => {
                            c.dataset.preventClick = "true";
                        });
                        setTimeout(() => {
                            row.querySelectorAll(".game-poster-card").forEach(c => {
                                delete c.dataset.preventClick;
                            });
                        }, 120);
                    }
                };

                row.addEventListener("mouseup", stopDrag);
                row.addEventListener("mouseleave", stopDrag);
            }

            shell.appendChild(row);
            seriesBlock.appendChild(shell);
            catalogFrag.appendChild(seriesBlock);
        });

        catalogContainer.appendChild(catalogFrag);
    }

    filterBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            filterBtns.forEach(b => {
                b.classList.remove("active");
                b.setAttribute("aria-pressed", "false");
            });
            btn.classList.add("active");
            btn.setAttribute("aria-pressed", "true");
            currentFilter = btn.getAttribute("data-filter");
            try { sessionStorage.setItem("universo_active_filter", currentFilter); } catch (e) {}
            renderUniversoCatalog();
        });
    });

    // Restore session continuity on mobile/desktop (filter & search query)
    try {
        const savedFilter = sessionStorage.getItem("universo_active_filter");
        if (savedFilter && savedFilter !== "all") {
            const targetBtn = document.querySelector(`.filter-btn[data-filter="${savedFilter}"]`);
            if (targetBtn) {
                filterBtns.forEach(b => {
                    b.classList.remove("active");
                    b.setAttribute("aria-pressed", "false");
                });
                targetBtn.classList.add("active");
                targetBtn.setAttribute("aria-pressed", "true");
                currentFilter = savedFilter;
            }
        }
        const savedSearch = sessionStorage.getItem("universo_search_query");
        if (savedSearch && searchInput) {
            searchInput.value = savedSearch;
            currentSearch = savedSearch.trim().toLowerCase();
            if (searchClearBtn) searchClearBtn.style.display = "flex";
        }
    } catch (e) {}

    // Deferred catalog render for 0ms Total Blocking Time and instant LCP
    if ('requestIdleCallback' in window) {
        requestIdleCallback(() => renderUniversoCatalog(), { timeout: 100 });
    } else {
        setTimeout(renderUniversoCatalog, 30);
    }
    const mobileToggleBtn = document.getElementById('mobileNavToggle');
    const siteNavMenu = document.getElementById('siteNavMenu');
    if (mobileToggleBtn && siteNavMenu) {
        mobileToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = siteNavMenu.classList.toggle('open');
            mobileToggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            mobileToggleBtn.innerHTML = isOpen 
                ? '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>'
                : '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>';
        });
        siteNavMenu.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                siteNavMenu.classList.remove('open');
                mobileToggleBtn.setAttribute('aria-expanded', 'false');
                mobileToggleBtn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>';
            });
        });
        document.addEventListener('click', (e) => {
            if (!siteNavMenu.contains(e.target) && !mobileToggleBtn.contains(e.target)) {
                siteNavMenu.classList.remove('open');
                mobileToggleBtn.setAttribute('aria-expanded', 'false');
                mobileToggleBtn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>';
            }
        });
    }

    // NOTE : L'ancien compte à rebours "Prochain Projet" (initP1Countdown) a été supprimé.
    // Persona 1 PSP FR est désormais disponible : la barre d'annonce statique
    // est gérée directement dans index.html et son entrée apparaît instantanément
    // dans l'Universo (aucune publishDate dans data.js).
});