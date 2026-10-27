---
name: design-research
description: >-
  Systematic design research, visual benchmarking, moodboarding, and aesthetic direction.
  Use when exploring new UI paradigms, deconstructing art directions (such as Atlus / Persona / Megaten
  game UI aesthetics, brutalism, Swiss modernism, or neumorphism), curating color harmonies, typography
  pairing, and translating visual references into cohesive design system tokens.
---

# Design Research & Aesthetic Direction Skill

This skill guides rigorous visual benchmarking, creative direction, moodboarding, and the translation of aesthetic movements into production-ready UI tokens and components.

---

## 1. Research & Benchmarking Methodology

When beginning any design iteration or aesthetic revamp:

1. **Deconstruct the Core Identity & Mood**
   - What emotion should the interface evoke? (e.g. stylish rebellion, sleek utility, arcade nostalgia, occult mystery)
   - What are the historical / subcultural roots? (e.g. Acid Jazz, Punk zines, Swiss International Style, Y2K techwear)

2. **Visual Decomposition Matrix**
   Analyze reference artifacts across 5 key pillars:
   - **Color Palette**: Dominant neutral, key accent (signature color), semantic highlights, surface luminance.
   - **Typography**: Display/hero font (expressive, condensed, serif or display sans), body font (high legibility at 14-16px), micro-copy / tabular numerals font.
   - **Shapes & Silhouettes**: Sharp angled cuts, chamfered corners, organic rounded corners, layered offset frames.
   - **Textures & Overlays**: Halftones, chromatic aberration, scanlines, SVG noise grain, diagonal hatching, subtle grit.
   - **Motion & Dynamics**: Sudden kinetic snappy cuts vs fluid spring physics, screen wipes, diagonal transitions.

---

## 2. Atlus & Persona / Megaten Aesthetic Guide

For projects themed around Persona, Shin Megami Tensei, and Atlus games:

### Persona 5 (Acid Jazz / Punk Zine)
- **Palette**: Pitch black (`#0a0a0a`), deep blood red (`#d50000` / `#e60012`), clean white (`#ffffff`), secondary yellow alert (`#ffe600`).
- **Typography**: Asymmetric cut-out letters, heavy italic gothic display, all-caps angular banners.
- **Visual Tropes**: Newspaper collage clipping, jagged polygonal boxes, high-contrast monochrome manga shading, dotted halftones, dynamic diagonal slashes (`transform: skewX(-8deg)`).

### Persona 3 Reload (Deep Cerulean / Urban Melancholy)
- **Palette**: Deep ocean midnight blue (`#040d1a`), electric cyan (`#00d2ff`), aquatic gradients, crisp white, silver accents.
- **Typography**: Clean, condensed, hyper-modern geometric sans.
- **Visual Tropes**: Water caustics, floating bubbles, translucent acrylic glassmorphism, clean circular dials, digital clock UI, minimalist futuristic crosshairs.

### Persona 4 Golden (Pop Retro / Sunshine Fog)
- **Palette**: Vibrant mustard yellow (`#f9d300`), lime green (`#8ac53f`), TV test-pattern stripes, dark charcoal (`#1a1a1a`).
- **Typography**: Rounded retro display, 70s-inspired curved sans.
- **Visual Tropes**: CRT scanlines, houndstooth patterns, rainbow spectrum bars, lens flare gradients, cathode TV frames.

### Shin Megami Tensei (Occult Cyberpunk / Terminal Brutalism)
- **Palette**: Terminal green (`#00ff66`), digital phosphor amber (`#ffb000`), deep void black (`#050505`), hex wireframe cyan (`#00e5ff`).
- **Typography**: Monospace, pixel/bitmap fonts, military HUD technical fonts.
- **Visual Tropes**: Hexagonal grids, wireframe demon summoning programs, glitch artifacts, technical telemetry, runes combined with circuit lines.

---

## 3. Translating Research into Code

1. **Tokens Definition (`:root` / Tailwind config)**:
   Extract colors, shadows, borders, and timing curves directly into named CSS variables.
   ```css
   :root {
     --color-bg-base: #0c0d10;
     --color-bg-surface: #14171d;
     --color-accent-primary: #e60012;
     --color-accent-glow: rgba(230, 0, 18, 0.35);
     --border-cut: polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%);
     --font-display: "Bebas Neue", "Impact", sans-serif;
     --font-body: "Inter", system-ui, sans-serif;
     --ease-kinetic: cubic-bezier(0.05, 0.9, 0.2, 1);
   }
   ```

2. **Component Prototyping Checklist**:
   - Verify contrast ratios (WCAG AAA for text, AA for UI boundaries).
   - Test responsive scaling (typography clamp, fluid flex/grid layouts).
   - Ensure visual effects degrade gracefully on low-end hardware (CSS `backdrop-filter` fallbacks, optional SVG filters).
   - Apply micro-interactions (pairing with the `emil-kowalski-craft` skill).
