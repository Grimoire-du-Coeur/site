---
name: emil-kowalski-craft
description: >-
  Apply Emil Kowalski's UI craft, micro-interactions, fluid animation design, and layout transitions.
  Use when refining frontend components, crafting delightful interactive states, adding smooth spring animations,
  or polishing web interfaces with high-end interaction design.
---

# Emil Kowalski UI Craft & Animation Skill

This skill embodies the principles, patterns, and design engineering techniques popularized by Emil Kowalski (creator of Sonner, Vaul, and renowned design engineer).

## Core Principles

1. **Delight in Details**
   - Interfaces should feel tangible, fluid, and physical.
   - Every state transition (hover, press, open, close, expand) should have intentional timing and physics.
   - Never use abrupt layout snaps when a smooth FLIP or spring transition can communicate context.

2. **Spring Physics & Curves**
   - Avoid generic `ease-in-out` or linear animations.
   - Standard craft easing: `cubic-bezier(0.16, 1, 0.3, 1)` (snappy entry with gentle deceleration).
   - Press states: Quick spring down (`transform: scale(0.97)` on `:active`) with immediate feedback.
   - Floating elements & drawers: Emulate natural inertia with subtle bounce or velocity damping.

3. **Spatial Continuity (FLIP & Shared Layouts)**
   - When expanding a card into a modal or drawer, animate from the trigger's geometry to preserve mental mapping.
   - Animate height and width smoothly when container contents change.
   - Avoid `height: auto` snapping; measure and animate with CSS variables or ResizeObserver.

4. **Micro-Interactions Checklist**
   - **Tactile Buttons**: Subtle border shine (`box-shadow: inset 0 1px 0 rgba(255,255,255,0.1)`), active scale-down (`active:scale-[0.98]`).
   - **Smooth Drawers & Sheets**: Drag handles with rubber-band resistance and velocity thresholds for dismissal.
   - **Toast Notifications (Sonner style)**: Stacked cards with depth perspective (`scale`, `translateY`, `opacity`).
   - **Hover States**: Never just change color; add subtle translateY (-1px or -2px) and shadow bloom.

5. **Accessibility & Respect for Motion**
   - Always wrap continuous or large motion in `@media (prefers-reduced-motion: reduce)`.
   - Ensure interactive elements are keyboard focusable with clean, offset focus rings.
   - Keep interactions performant: only animate `transform` and `opacity` where possible to maintain 60/120 FPS.
