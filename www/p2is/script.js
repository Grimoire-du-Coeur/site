const files = [
  { name:"AlwaysByYourSide.webp", cat:"Text" },
  { name:"CardTypes.webp", cat:"Text", bg:"white" },
  { name:"End.webp", cat:"Text" },
  { name:"EquipTypes.webp", cat:"Text" },
  { name:"Font1.webp", cat:"Text" },
  { name:"FusionOwnOnHand.webp", cat:"Text" },
  { name:"FusionStats.webp", cat:"Text" },
  { name:"FusionText.webp", cat:"Text" },
  { name:"FusionTraits.webp", cat:"Text" },
  { name:"HPSP.webp", cat:"Text" },
  { name:"InLakechText.webp", cat:"Text" },
  { name:"Loading.webp", cat:"Text" },
  { name:"MAX.webp", cat:"Text" },
  { name:"MaxHpMaxSP.webp", cat:"Text" },
  { name:"MenuItems.webp", cat:"Text" },
  { name:"MenuUIText.webp", cat:"Text" },
  { name:"MovieTitles.webp", cat:"Text" },
  { name:"ProfileBlack.webp", cat:"Text", bg:"white" },
  { name:"ResultText.webp", cat:"Text" },
  { name:"RumorMenu.webp", cat:"Text" },
  { name:"Absorb.webp", cat:"UI" },
  { name:"AutoReplayPactSkip.webp", cat:"UI" },
  { name:"BarHPSP.webp", cat:"UI" },
  { name:"Block.webp", cat:"UI" },
  { name:"Crit.webp", cat:"UI" },
  { name:"Disclaimer.webp", cat:"UI" },
  { name:"Emotions.webp", cat:"UI" },
  { name:"Guard.webp", cat:"UI" },
  { name:"LevelUp.webp", cat:"UI" },
  { name:"Order.webp", cat:"UI" },
  { name:"Pact.webp", cat:"UI" },
  { name:"Reflect.webp", cat:"UI" },
  { name:"Spread.webp", cat:"UI" },
  { name:"SummonPersonaHeader.webp", cat:"UI" },
  { name:"TitleOptions.webp", cat:"UI", bg:"white" },
  { name:"TotalCoins.webp", cat:"UI" },
  { name:"Weak.webp", cat:"UI" }
];

// --- GITHUB STATS ---
async function fetchGitHubStats() {
  const container = document.getElementById('github-stats-container');
  if (!container) return; 

  // Données de secours (Fallback) en cas de Rate Limit API
  const fallbackHTML = `
    <a href="https://github.com/Grimoire-du-Coeur/P2-IS-FR-PSP/graphs/contributors?all=1" target="_blank" class="stat-card" style="text-decoration: none; color: inherit; display: flex;">
      <div class="stat-label">Contributeurs</div>
      <div class="stat-value">46</div>
    </a>
    <a href="https://github.com/Grimoire-du-Coeur/P2-IS-FR-PSP/stargazers" target="_blank" class="stat-card" style="text-decoration: none; color: inherit; display: flex;">
      <div class="stat-label">Stars GitHub</div>
      <div class="stat-value">120+</div>
    </a>
    <a href="https://github.com/Grimoire-du-Coeur/P2-IS-FR-PSP/commits/main/" target="_blank" class="stat-card" style="text-decoration: none; color: inherit; display: flex;">
      <div class="stat-label">Dernière Mise à Jour</div>
      <div class="stat-value">Actif</div>
    </a>
  `;

  try {
    // Timeout manuel de 3 secondes pour l'API
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const [repoRes, contRes] = await Promise.all([
      fetch('https://api.github.com/repos/Grimoire-du-Coeur/P2-IS-FR-PSP', { signal: controller.signal }),
      fetch('https://api.github.com/repos/Grimoire-du-Coeur/P2-IS-FR-PSP/contributors?per_page=100&anon=1', { signal: controller.signal })
    ]);
    
    clearTimeout(timeoutId);

    if (!repoRes.ok || !contRes.ok) {
      throw new Error("Rate limit ou erreur API");
    }

    const repoData = await repoRes.json();
    const contributors = await contRes.json();

    if (!Array.isArray(contributors)) throw new Error("Format invalide");

    const top3 = contributors.slice(0, 3).map(c => `@${c.login}`).join(', ');

    container.innerHTML = `
      <a href="https://github.com/Grimoire-du-Coeur/P2-IS-FR-PSP/graphs/contributors?all=1" target="_blank" class="stat-card" style="text-decoration: none; color: inherit; display: flex;">
        <div class="stat-label">Contributeurs</div>
        <div class="stat-value">${contributors.length}</div>
      </a>
      <a href="https://github.com/Grimoire-du-Coeur/P2-IS-FR-PSP/stargazers" target="_blank" class="stat-card" style="text-decoration: none; color: inherit; display: flex;">
        <div class="stat-label">Stars GitHub</div>
        <div class="stat-value">${repoData.stargazers_count || 0}</div>
      </a>
      <a href="https://github.com/Grimoire-du-Coeur/P2-IS-FR-PSP/commits/main/" target="_blank" class="stat-card" style="text-decoration: none; color: inherit; display: flex;">
        <div class="stat-label">Dernière Mise à Jour</div>
        <div class="stat-value">${new Date(repoData.pushed_at).toLocaleDateString('fr-FR')}</div>
      </a>
    `;
  } catch (error) {
    // Si l'API bloque (limite de requêtes), on affiche le fallback
    container.innerHTML = fallbackHTML;
  }
}

// --- SCREENSHOT CAROUSEL ---
function initCarousel() {
  const track = document.getElementById('carouselTrack');
  const btnPrev = document.getElementById('prevSlide');
  const btnNext = document.getElementById('nextSlide');
  const dotsContainer = document.getElementById('carouselDots');
  
  if (!track || !btnPrev || !btnNext) return;

  let originalSlides = Array.from(track.children);
  if (originalSlides.length <= 1) return;
  const slideCount = originalSlides.length;

  // Create dots
  if (dotsContainer) {
    for (let i = 0; i < slideCount; i++) {
      const dot = document.createElement('div');
      dot.classList.add('carousel-dot');
      if (i === 0) dot.classList.add('active');
      dot.addEventListener('click', () => {
        if (isTransitioning) return;
        goToSlide(i + 1);
        resetAutoplay();
      });
      dotsContainer.appendChild(dot);
    }
  }

  // Clone first and last for infinite loop effect
  const firstClone = originalSlides[0].cloneNode(true);
  const lastClone = originalSlides[slideCount - 1].cloneNode(true);
  
  track.appendChild(firstClone);
  track.insertBefore(lastClone, originalSlides[0]);

  let slides = Array.from(track.children);
  let currentIndex = 1;
  let isTransitioning = false;
  let autoplayInterval;

  track.style.transform = `translateX(-${currentIndex * 100}%)`;

  function updateDots() {
    if (!dotsContainer) return;
    const dots = Array.from(dotsContainer.children);
    dots.forEach(d => d.classList.remove('active'));
    let activeIndex = currentIndex - 1;
    if (activeIndex < 0) activeIndex = slideCount - 1;
    if (activeIndex >= slideCount) activeIndex = 0;
    if(dots[activeIndex]) dots[activeIndex].classList.add('active');
  }

  function updateCarousel() {
    isTransitioning = true;
    track.style.transition = 'transform 0.5s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
    track.style.transform = `translateX(-${currentIndex * 100}%)`;
    updateDots();
  }

  function goToSlide(index) {
    currentIndex = index;
    updateCarousel();
  }

  btnNext.addEventListener('click', () => {
    if (isTransitioning) return;
    currentIndex++;
    updateCarousel();
    resetAutoplay();
  });

  btnPrev.addEventListener('click', () => {
    if (isTransitioning) return;
    currentIndex--;
    updateCarousel();
    resetAutoplay();
  });

  track.addEventListener('transitionend', () => {
    isTransitioning = false;
    if (slides[currentIndex] === firstClone) {
      track.style.transition = 'none';
      currentIndex = 1;
      track.style.transform = `translateX(-${currentIndex * 100}%)`;
    }
    if (slides[currentIndex] === lastClone) {
      track.style.transition = 'none';
      currentIndex = slides.length - 2;
      track.style.transform = `translateX(-${currentIndex * 100}%)`;
    }
  });

  // Autoplay
  function startAutoplay() {
    autoplayInterval = setInterval(() => {
      if (!isTransitioning) {
        currentIndex++;
        updateCarousel();
      }
    }, 8000);
  }

  function resetAutoplay() {
    clearInterval(autoplayInterval);
    startAutoplay();
  }

  const container = track.parentElement;
  container.addEventListener('mouseenter', () => clearInterval(autoplayInterval));
  container.addEventListener('mouseleave', startAutoplay);
  
  // Touch / Swipe support
  let touchStartX = 0;
  let touchEndX = 0;

  container.addEventListener('touchstart', e => {
    touchStartX = e.changedTouches[0].screenX;
    clearInterval(autoplayInterval);
  }, {passive: true});

  container.addEventListener('touchend', e => {
    touchEndX = e.changedTouches[0].screenX;
    handleSwipe();
    startAutoplay();
  }, {passive: true});

  function handleSwipe() {
    if (isTransitioning) return;
    if (touchEndX < touchStartX - 50) {
      currentIndex++;
      updateCarousel();
    }
    if (touchEndX > touchStartX + 50) {
      currentIndex--;
      updateCarousel();
    }
  }

  startAutoplay();
}

// --- INIT TOUT ---
document.addEventListener("DOMContentLoaded", () => {
  fetchGitHubStats();
  initCarousel();

  // Mobile menu correct
  const btn = document.getElementById('mobileMenuBtn');
  const nav = document.getElementById('navMenu');
  
  if (btn && nav) {
    btn.addEventListener('click', () => {
      nav.classList.toggle('show');
    });
  }
});


// --- TEXTURE COMPARISON SLIDER ---
const grid = document.getElementById('sliderGrid');
if (grid) {
  let currentCategory = 'Text';

  const placeholderSrc = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="250">' +
    '<rect width="300" height="250" fill="#18181b"/>' +
    '<text x="50%" y="50%" fill="#71717a" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="16">Image en cours de chargement...</text>' +
    '</svg>'
  );

  function createSlider(file) {
    const { name, cat, bg } = file;
    const bgColor = bg || '#000';

    const card = document.createElement('div');
    card.className = 'slider-card';
    card.innerHTML = `
      <div class="name">${name}</div>
      <div class="comparison" tabindex="0" style="--pos:50%; background:${bgColor};">
        <img src="patch/${cat}/${name}" alt="Patch FR" class="img-after" width="300" height="250" loading="lazy" decoding="async" style="background:${bgColor};"
            onerror="this.onerror=null; this.src='${placeholderSrc}';">
        <div class="before-wrapper" style="background:${bgColor};">
          <img src="original/${cat}/${name}" alt="Original" class="img-before" width="300" height="250" loading="lazy" decoding="async"
              onerror="this.onerror=null; this.parentElement.style.background='${bgColor}'; this.src='${placeholderSrc}';">
        </div>
        <div class="slider-handle"></div>
        <span class="label-left">ORIGINAL</span>
        <span class="label-right">PATCH FR</span>
      </div>
    `;

    const comp = card.querySelector('.comparison');
    const wrapper = comp.querySelector('.before-wrapper');
    let dragging = false;

    function setPos(percent) {
      percent = Math.min(100, Math.max(0, percent));
      comp.style.setProperty('--pos', percent + '%');
      wrapper.style.clipPath = `inset(0 ${100 - percent}% 0 0)`;
    }

    function getClientX(e) {
      return e.touches ? e.touches[0].clientX : e.clientX;
    }

    function onMove(e) {
      if (!dragging) return;
      const rect = comp.getBoundingClientRect();
      const x = getClientX(e) - rect.left;
      const percent = (x / rect.width) * 100;
      setPos(percent);
    }

    function onStop() {
      if (!dragging) return;
      dragging = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onStop);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onStop);
    }

    comp.addEventListener('mousedown', e => {
      dragging = true;
      e.preventDefault();
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onStop);
    });

    comp.addEventListener('touchstart', e => {
      dragging = true;
      window.addEventListener('touchmove', onMove, { passive: false });
      window.addEventListener('touchend', onStop);
    }, { passive: true });

    comp.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const current = parseFloat(getComputedStyle(comp).getPropertyValue('--pos')) || 50;
        const step = 2;
        setPos(current + (e.key === 'ArrowRight' ? step : -step));
      }
    });

    return card;
  }

  function renderSliders(category) {
    grid.innerHTML = '';
    files.filter(f => f.cat === category).forEach(f => {
      grid.appendChild(createSlider(f));
    });
  }

  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentCategory = btn.dataset.category;
      renderSliders(currentCategory);
    });
  });

  renderSliders(currentCategory);
}



// ==========================================
// GITHUB STATS FETCHER (Added during rework)
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    async function fetchGithubStats() {
        const repo = 'Grimoire-du-Coeur/P2-IS-FR-PSP';
        const starsEl = document.getElementById('gh-stars');
        const contribsEl = document.getElementById('gh-contributors');
        const lastCommitEl = document.getElementById('gh-lastcommit');

        if (!starsEl || !contribsEl || !lastCommitEl) return;

        try {
            // Fetch Repo Info (for Stars)
            const repoRes = await fetch(`https://api.github.com/repos/${repo}`);
            if (repoRes.ok) {
                const repoData = await repoRes.json();
                starsEl.textContent = repoData.stargazers_count;
            }

            // Fetch Contributors
            const contribsRes = await fetch(`https://api.github.com/repos/${repo}/contributors?per_page=100`);
            if (contribsRes.ok) {
                const contribsData = await contribsRes.json();
                contribsEl.textContent = contribsData.length;
            }

            // Fetch Last Commit
            const commitsRes = await fetch(`https://api.github.com/repos/${repo}/commits?per_page=1`);
            if (commitsRes.ok) {
                const commitsData = await commitsRes.json();
                if (commitsData.length > 0) {
                    const date = new Date(commitsData[0].commit.committer.date);
                    // Format date as "15/07/2026"
                    const formattedDate = date.toLocaleDateString('fr-FR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric'
                    });
                    lastCommitEl.textContent = formattedDate;
                }
            }
        } catch (error) {
            console.error('Erreur lors de la récupération des stats Github:', error);
            // Fallbacks
            if(starsEl.textContent === '-') starsEl.textContent = 'Err';
            if(contribsEl.textContent === '-') contribsEl.textContent = 'Err';
            if(lastCommitEl.textContent === '-') lastCommitEl.textContent = 'Err';
        }
    }

    // --- DYNAMIC GITHUB LATEST RELEASE ---
    async function fetchLatestRelease() {
        const repo = 'Grimoire-du-Coeur/P2-IS-FR-PSP';
        const cacheKey = 'p2is_latest_release_cache_v3';
        const cacheTTL = 10 * 60 * 1000; // 10 min

        function applyReleaseData(data) {
            if (!data) return;
            const tag = data.tag_name || 'v0.2.6-beta';
            const releaseUrl = data.html_url || 'https://github.com/Grimoire-du-Coeur/P2-IS-FR-PSP/releases';
            const dlUrl = data.download_url || releaseUrl;
            const isPrerelease = data.prerelease !== false;

            // Formatage de la version courte et propre (ex: "v0.2.6")
            let cleanVer = tag.replace(/[-_]beta.*$/i, '').trim();
            if (cleanVer.startsWith('v.')) {
                cleanVer = 'v' + cleanVer.slice(2);
            } else if (!cleanVer.startsWith('v')) {
                cleanVer = 'v' + cleanVer;
            }

            // Statut déterminé dynamiquement : Bêta Jouable vs Version Finale
            const statusLabel = isPrerelease ? 'Bêta Jouable' : 'Version Finale';

            // 1. Mise à jour de la statistique Hero ("v0.2.6" & "Bêta Jouable")
            document.querySelectorAll('[data-p2-hero-version]').forEach(el => {
                el.textContent = cleanVer;
            });
            document.querySelectorAll('[data-p2-hero-status]').forEach(el => {
                el.textContent = statusLabel;
            });

            // 2. Mise à jour de la pastille du bloc Release ("Bêta v0.2.6")
            document.querySelectorAll('[data-p2-release-tag]').forEach(el => {
                el.textContent = isPrerelease ? `Bêta ${cleanVer}` : `Release ${cleanVer}`;
            });

            // 3. Mise à jour de la version brute complète (ex: v0.2.6-beta)
            document.querySelectorAll('[data-p2-release-version]').forEach(el => {
                el.textContent = tag;
            });

            // 4. Mise à jour des liens vers la page de la release
            document.querySelectorAll('[data-p2-release-link]').forEach(el => {
                el.setAttribute('href', releaseUrl);
            });

            // 5. Mise à jour des boutons de téléchargement direct (.xdelta)
            document.querySelectorAll('[data-p2-release-download]').forEach(el => {
                el.setAttribute('href', dlUrl);
            });

            // 6. Date de parution formatée
            if (data.published_at) {
                const pubDate = new Date(data.published_at).toLocaleDateString('fr-FR', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric'
                });
                document.querySelectorAll('[data-p2-release-date]').forEach(el => {
                    el.textContent = pubDate;
                });
            }
        }

        // Lecture instantanée depuis le cache si disponible
        try {
            const cachedRaw = localStorage.getItem(cacheKey);
            if (cachedRaw) {
                const cached = JSON.parse(cachedRaw);
                if (cached && cached.data) {
                    applyReleaseData(cached.data);
                    if (Date.now() - cached.timestamp < cacheTTL) {
                        return; // Cache encore valide
                    }
                }
            }
        } catch (e) {
            console.warn('Cache release indisponible:', e);
        }

        // Requête API GitHub pour récupérer la toute dernière release
        try {
            const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=5`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const list = await res.json();
            if (Array.isArray(list) && list.length > 0) {
                const rel = list.find(r => !r.draft) || list[0];
                let dlUrl = rel.html_url;
                if (rel.assets && rel.assets.length > 0) {
                    const xdelta = rel.assets.find(a => a.name && a.name.toLowerCase().endsWith('.xdelta'));
                    if (xdelta && xdelta.browser_download_url) {
                        dlUrl = xdelta.browser_download_url;
                    } else if (rel.assets[0].browser_download_url) {
                        dlUrl = rel.assets[0].browser_download_url;
                    }
                }

                const data = {
                    tag_name: rel.tag_name,
                    name: rel.name,
                    html_url: rel.html_url,
                    download_url: dlUrl,
                    published_at: rel.published_at,
                    prerelease: rel.prerelease !== false
                };

                applyReleaseData(data);

                try {
                    localStorage.setItem(cacheKey, JSON.stringify({
                        timestamp: Date.now(),
                        data: data
                    }));
                } catch (e) {}
            }
        } catch (err) {
            console.warn('Impossible de rafraîchir la release GitHub:', err);
        }
    }

    fetchGithubStats();
    fetchLatestRelease();
});



// =========================================
// UX/UI ENHANCEMENTS
// =========================================
document.addEventListener('DOMContentLoaded', () => {
    
    // 1. Reactive Top Nav on Scroll
    const topNav = document.querySelector('.top-nav');
    if (topNav) {
        let ticking = false;
        window.addEventListener('scroll', () => {
            if (!ticking) {
                window.requestAnimationFrame(() => {
                    if (window.scrollY > 50) {
                        topNav.classList.add('scrolled');
                    } else {
                        topNav.classList.remove('scrolled');
                    }
                    ticking = false;
                });
                ticking = true;
            }
        }, { passive: true });
        
        // Trigger once on load
        if (window.scrollY > 50) {
            topNav.classList.add('scrolled');
        }
    }

    // 2. Page Transitions (Fade Out on internal links)
    const links = document.querySelectorAll('a[href]');
    const pageWrapper = document.querySelector('.page-wrapper');
    
    links.forEach(link => {
        link.addEventListener('click', (e) => {
            const href = link.getAttribute('href');
            const target = link.getAttribute('target');
            
            if (href && href.endsWith('.html') && !href.startsWith('http') && target !== '_blank' && pageWrapper) {
                e.preventDefault();
                pageWrapper.classList.add('fade-out');
                
                setTimeout(() => {
                    window.location.href = href;
                }, 300);
            }
        });
    });

    // 3. Lightbox Gallery
    const contentImages = document.querySelectorAll('.showcase-row img, .showcase-card img, .carousel-slide img, .page-content img');
    
    if (contentImages.length > 0) {
        const lightbox = document.createElement('div');
        lightbox.className = 'lightbox';
        const lightboxImg = document.createElement('img');
        lightbox.appendChild(lightboxImg);
        document.body.appendChild(lightbox);
        
        contentImages.forEach(img => {
            // Check for specific parents to avoid reading img.width (which forces layout)
            if (img.closest('.footer-social-btn') || img.closest('.team-avatar') || img.classList.contains('no-lightbox')) return;
            
            img.classList.add('lightbox-trigger');
            
            img.addEventListener('click', () => {
                lightboxImg.src = img.src;
                lightbox.classList.add('active');
                document.body.classList.add('lightbox-open');
            });
        });
        
        lightbox.addEventListener('click', () => {
            lightbox.classList.remove('active');
            document.body.classList.remove('lightbox-open');
            setTimeout(() => {
                if (!lightbox.classList.contains('active')) lightboxImg.src = '';
            }, 300);
        });
    }
});


// ==========================================================================
// FAQ SEARCH FILTER & MOBILE NAV TOGGLE (P2IS)
// ==========================================================================
document.addEventListener("DOMContentLoaded", () => {
    const faqInput = document.getElementById("faqSearchInput");
    if (faqInput) {
        const faqGroups = document.querySelectorAll(".p2-faq-group");

        faqInput.addEventListener("input", () => {
            const query = faqInput.value.trim().toLowerCase();
            faqGroups.forEach(group => {
                let groupHasMatch = false;
                const items = group.querySelectorAll(".p2-faq-item");
                items.forEach(item => {
                    const questionText = (item.querySelector(".p2-faq-summary")?.textContent || "").toLowerCase();
                    const answerText = (item.querySelector(".p2-faq-body")?.textContent || "").toLowerCase();
                    if (!query || questionText.includes(query) || answerText.includes(query)) {
                        item.style.display = "";
                        if (query) item.open = true;
                        groupHasMatch = true;
                    } else {
                        item.style.display = "none";
                        item.open = false;
                    }
                });
                group.style.display = groupHasMatch ? "" : "none";
            });
        });
    }

    // Mobile Navigation Toggle
    const navToggle = document.getElementById("mobileNavToggle");
    const siteNav = document.getElementById("siteNavMenu");
    if (navToggle && siteNav) {
        navToggle.addEventListener("click", () => {
            const isOpen = siteNav.classList.toggle("open");
            navToggle.setAttribute("aria-expanded", isOpen);
        });
        siteNav.querySelectorAll(".nav-item, .nav-discord-btn").forEach(link => {
            link.addEventListener("click", () => {
                siteNav.classList.remove("open");
                navToggle.setAttribute("aria-expanded", "false");
            });
        });
    }
});

