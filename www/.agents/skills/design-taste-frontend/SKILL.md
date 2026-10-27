---
name: design-taste-frontend
description: >-
  Cultivate bespoke frontend aesthetics, typography balance, authentic micro-typography,
  restraint, and visual hierarchy. Use when elevating UI beyond cookie-cutter frameworks,
  establishing art direction, or pairing gaming/community themes with high-end digital craft.
---

# Design Taste Frontend (Art Direction & Craft)

This skill provides guidelines for infusing authentic art direction, editorial sensibility, and sophisticated visual balance into web projects.

## Core Pillars of Design Taste

### 1. Intentional Hierarchy & Restraint
- **White space as punctuation**: Give prominent cards room to breathe. Density does not mean clutter.
- **Scale contrast over font proliferation**: Limit typography to 2 font families (one expressive title font like Outfit, one legible UI font like Plus Jakarta Sans). Create hierarchy using weight, tracking, and scale rather than font changes.
- **Single focal point per viewport**: The user's eye should naturally gravitate to the primary action or feature before scanning secondary metadata.

### 2. Domain-Authentic Styling (Persona / Atlus Aesthetic)
- **High-contrast dark mode**: Deep blacks (`#08090d`, `#0d0f17`) with punchy crimson (`#ff384d`, `#e60012`) accents and subtle ambient glows.
- **Tactile game cards**: Physical borders (`rgba(255, 255, 255, 0.08)`), subtle card elevation, crisp aspect ratios (2:3 for game covers, 1:1 for web apps/icons).
- **Asymmetric edge**: Sharp geometric badges, bold uppercase micro-tags (`letter-spacing: 0.08em; font-weight: 800; font-size: 0.72rem`), and angular borders reminiscent of Persona UI menus.

### 3. Responsive Geometry & Symmetry
- **Avoid orphan cards**: Always organize grids so that rows are balanced (e.g. 2-column or 3-column with a full-width featured hero row at the bottom).
- **Consistent card heights**: Flex column layouts with `margin-top: auto` on CTA rows so that action buttons always align along the bottom edge regardless of description length.
- **Fluid transitions on resize**: Ensure cards smoothly scale or stack on mobile without horizontal clipping or awkward margins.

### 4. Respectful Micro-Interactions
- Subtle `:hover` lifts: `transform: translateY(-2px)` with refined shadow expansion.
- Instant `:active` feedback: `transform: translateY(0) scale(0.98)` for tactile button feel.
- Keyboard focus rings: Clean, high-contrast focus rings for full accessibility compliance.
