---
name: avoid-ai-design
description: >-
  Audit and eliminate generic AI frontend tropes, AI-slop layouts, purple gradient clichés,
  and lazy cookie-cutter components. Use when designing, reviewing, or refactoring UI
  to ensure human craft, distinct artistic personality, and authentic design taste.
---

# Avoid AI Design (Anti-Slop Craft Guide)

This skill provides an auditing checklist and concrete rules to eliminate generic "AI slop" frontend patterns and replace them with intentional, human-crafted design.

## The 8 Cardinal Sins of AI Frontend Design

1. **The Purple/Indigo Gradient Cliché**
   - *AI trope*: Random purple-to-indigo or cyan-to-violet linear gradients on text, buttons, and card borders.
   - *Fix*: Use purposeful color palettes tied to the brand or domain (e.g. Atlus crimson `#e60012`, warm dark charcoal `#0b0c10`, authentic accents).

2. **The "L-Shape" Orphan Card Grid**
   - *AI trope*: `grid-template-columns: repeat(auto-fit, minmax(300px, 1fr))` with 4 items on desktop, producing 3 cards on top and 1 lonely orphan card below, creating an unbalanced "L" shape.
   - *Fix*: Use explicit, intentional grids (e.g. 2 columns for 4 items, or 3 columns for 3 items, or a 2-column grid where the last feature card spans `grid-column: 1 / -1`).

3. **Copied Discord-Server-Banner Slop**
   - *AI trope*: Slapping a circle avatar next to 3 pill badges ("Online", "Members", "Free") with giant radial shadows onto completely unrelated components.
   - *Fix*: Maintain visual consistency with existing domain cards (e.g. `.featured-project-card`). If displaying a web game or project, use its actual cover/icon, genuine author credit, and real gameplay links.

4. **Marketing Buzzwords & Slop Prose**
   - *AI trope*: "Plongez au cœur d'une expérience inégalée", "chef-d'œuvre intemporel", "solution révolutionnaire", "fédérer les passionnés", utilisation excessive de tirets cadratins.
   - *Fix*: Direct, concise, gamer/community language. Explain what the project actually is: platform, translation progress, patch format (xdelta), key features, and contributors. Never use em-dashes.

5. **Floaty Giant Blurry Shadows**
   - *AI trope*: `box-shadow: 0 25px 60px rgba(120, 50, 255, 0.4)` on every hover.
   - *Fix*: Crisp, layered, physical shadows with subtle borders: `box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4), 0 1px 2px rgba(0, 0, 0, 0.2)` and `border: 1px solid rgba(255, 255, 255, 0.08)`.

6. **Unnecessary Emojis in Headings & Badges**
   - *AI trope*: 🚀 Launch, ✨ Magic, 🎮 Gaming, 💡 Ideas everywhere.
   - *Fix*: Clean SVG line icons or minimalist typographic tags with crisp micro-labels.

7. **Vague Placeholders Over Real Content**
   - *AI trope*: Generic descriptions talking about the project rather than the actual game/work (e.g. describing a patch process instead of the actual Shin Megami Tensei / Persona storyline and setting).
   - *Fix*: Authentic lore, real release notes, verified platforms, accurate author names, and direct download/repository links.

8. **Inconsistent Navigation & Disappearing Bars**
   - *AI trope*: Adding a banner on the homepage only, so navigating to subpages feels disjointed.
   - *Fix*: Uniform global top bars, headers, and footer components across all pages.
