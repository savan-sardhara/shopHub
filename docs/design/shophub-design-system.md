---
name: "ShopHub — Editorial Commerce"
description: "A warm, editorial-first e-commerce design system for ShopHub, a curated multi-category discovery store in India."
---

## Overview

ShopHub is a single-vendor, multi-category online discovery store in India (brand name kept modular and easy to replace). The interface combines the quiet authority of an independent design magazine with the clarity and reliability of a modern retail storefront. Rather than competing for attention with dense promotional banners, aggressive badges, or mass-market templates, ShopHub lets art-directed product photography, restrained typography, and generous breathing room lead the experience.

The visual direction blends **Editorial Minimalism** with **Tactile Craft**: warm parchment-tinted backgrounds (`#F6F4EE`), crisp white product surfaces (`#FFFFFF`), thin hairline borders (`#E7E4DB`), and intentional asymmetrical compositions. Shopping interactions—filtering, variant selection, cart drawers, and checkout—remain familiar, predictable, and effortless.

## Colors

The palette is anchored in warm, natural neutrals and a deep botanical primary, accented sparingly for editorial emphasis.

- **Warm Canvas (`#F6F4EE`):** Primary page background across storefront views, establishing an unhurried, paper-like editorial atmosphere.
- **White Surface (`#FFFFFF`):** Interactive cards, product tiles, drawers, dialogs, and form inputs, creating crisp separation against the warm canvas without heavy shadows.
- **Deep Forest (`#173F35`):** Primary brand and action color for primary buttons, active navigation indicators, and high-priority CTAs.
- **Terracotta (`#D96545`):** Used sparingly for editorial callouts, curated story tags, and limited-edition accents. Never used as a broad background fill.
- **Citrus (`#DCEB78`):** A rare decorative highlight for small editorial markers, new-arrival dots, or subtle callout pills paired with dark ink (`#1A1E00`).
- **Primary & Secondary Text (`#202521` / `#68716B`):** Charcoal-forest ink for headings and body copy; muted sage-slate for metadata, captions, and secondary labels.
- **Subtle Borders (`#E7E4DB`):** Thin 1px structural dividers, card outlines, and input borders that replace heavy drop shadows.

Avoid colorful gradients, saturated full-bleed promotional backgrounds, or arbitrary accent colors.

```yaml
colors:
  warm-canvas: "#F6F4EE"
  white-surface: "#FFFFFF"
  primary-text: "#202521"
  secondary-text: "#68716B"
  deep-forest: "#173F35"
  terracotta: "#D96545"
  citrus: "#DCEB78"
  subtle-border: "#E7E4DB"
  primary-container: "#CFFAEB"
  on-primary-container: "#002019"
  secondary-container: "#FFEDE9"
  on-secondary-container: "#601400"
  tertiary-container: "#EBFA85"
  on-tertiary-container: "#1A1E00"
  error-container: "#FFEDEA"
  on-error-container: "#410002"
  light:
    primary: "#173F35"
    on-primary: "#FFFFFF"
    secondary: "#A33D21"
    on-secondary: "#FFFFFF"
    tertiary: "#DCEB78"
    on-tertiary: "#1A1E00"
    surface: "#F6F4EE"
    surface-variant: "#FFFFFF"
    on-surface: "#202521"
    on-surface-variant: "#58605B"
    outline: "#E7E4DB"
    outline-variant: "#C0C9C2"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    success: "#274E43"
    on-success: "#FFFFFF"
```

## Typography

A dual-font pairing balances expressive magazine storytelling with crisp retail legibility:

- **Newsreader** is used for large editorial headings, collection titles, and expressive hero moments. Its transitional serif proportions and subtle optical contrast lend warmth and permanence without feeling archaic.
- **Manrope** is used for all interface elements, navigation, product titles, descriptions, prices, filters, and buttons. Its geometric-humanist clarity keeps dense product metadata and tabular pricing (`tabular-nums`) effortless to scan.
- **Source Code Pro** is reserved for SKUs, order references, and technical specifications.

**Iconography:** Use **Material Symbols Outlined** (`FILL 0`, `wght 300`, `GRAD 0`, `opsz 20–24`) as the single, consistent line-icon family across the entire product. Never mix filled cartoon icons, emojis, or mismatched stroke weights.

Keep display typography restrained and purposeful—avoid oversized headings everywhere. Every level above `32px` includes a `-mobile` counterpart for responsive scaling.

```yaml
typography:
  display-lg:
    fontFamily: "Newsreader"
    fontSize: 56px
    fontWeight: 400
    lineHeight: 62px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Newsreader"
    fontSize: 32px
    fontWeight: 400
    lineHeight: 38px
    letterSpacing: -0.25px
  display-md:
    fontFamily: "Newsreader"
    fontSize: 44px
    fontWeight: 400
    lineHeight: 50px
    letterSpacing: -0.4px
  display-md-mobile:
    fontFamily: "Newsreader"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 34px
    letterSpacing: -0.2px
  headline-lg:
    fontFamily: "Newsreader"
    fontSize: 36px
    fontWeight: 400
    lineHeight: 44px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Newsreader"
    fontSize: 26px
    fontWeight: 400
    lineHeight: 32px
    letterSpacing: -0.15px
  headline-md:
    fontFamily: "Newsreader"
    fontSize: 28px
    fontWeight: 500
    lineHeight: 34px
    letterSpacing: -0.15px
  headline-sm:
    fontFamily: "Manrope"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.1px
  title-lg:
    fontFamily: "Manrope"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Manrope"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-sm:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  body-lg:
    fontFamily: "Manrope"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Manrope"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.2px
  label-md:
    fontFamily: "Manrope"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.3px
  label-sm:
    fontFamily: "Manrope"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

The storefront is **desktop-first responsive**, anchored to a **1440px maximum content width** with a **12-column desktop grid** (`24px` column gutters, `48px` horizontal page gutters on wide desktop, `32px` on tablet, `16px` on mobile).

- **8-Point Spacing Rhythm:** All padding, gaps, and section margins are multiples of `8px` (`4px` half-step reserved strictly for tight icon-to-label or badge micro-spacing).
- **Editorial Asymmetry:** Feature blocks and curated collection rows intentionally pair unequal column spans (such as `7 + 5` or `8 + 4` on desktop) while collapsing cleanly to single-column or `2-column` product grids on mobile.
- **Generous, Balanced Whitespace:** Let product photography and editorial copy breathe without creating empty voids. Keep internal component padding distinct from page-level section gaps.

```yaml
spacing:
  gutter-2xs: 4px
  gutter-xs: 8px
  gutter-sm: 16px
  gutter-md: 24px
  gutter-lg: 32px
  gutter-xl: 48px
  section: 64px
  section-lg: 96px
  page-gutter-desktop: 48px
  page-gutter-mobile: 16px
```

## Elevation & Depth

Hierarchy relies on **tonal surface contrast and hairline borders (`1px solid #E7E4DB`)** rather than drop shadows.

- **Flat Surface Separation:** White product cards (`#FFFFFF`) sit cleanly on the Warm Canvas (`#F6F4EE`) with a `1px` `#E7E4DB` border.
- **Whisper-Soft Shadows:** Shadows are omitted on resting cards and inputs. Only floating layers that must detach from scrolled content—such as dropdown menus, toast notifications, modals, and slide-over cart drawers—use a whisper-soft ambient shadow (`0 8px 24px -6px rgba(32, 37, 33, 0.08)`).
- **Photography Art Direction:** Use realistic studio and natural-light lifestyle photography across home, everyday accessories, technology, and lifestyle objects. Avoid repetitive stock-photo cutouts or embedded promotional text inside product images.

## Shapes

Corner radii are soft, tailored, and restrained—avoiding both sharp brutalist corners and excessive pill-shaped buttons or cards.

- **Buttons & Form Controls:** `8px` (`DEFAULT`) to `10px` (`btn`) for buttons, inputs, select menus, and pagination controls.
- **Cards, Drawers & Dialogs:** `12px` (`md`) to `16px` (`lg`) for product cards, editorial feature tiles, modals, and drawers.
- **Tags & Filter Chips:** `6px` (`sm`) to `8px` (`DEFAULT`) for product badges and filter chips; `full` (`9999px`) is reserved strictly for tiny status dots, radio buttons, and avatar frames.

```yaml
rounded:
  xs: 4px
  sm: 6px
  DEFAULT: 8px
  btn: 10px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is calm, tactile, and responsive—never theatrical or distracting.

- **Interactive Feedback (`state-change`):** Button hovers, border highlights, filter toggles, and focus rings respond within `150ms` using a crisp ease-out curve.
- **Surface Entry & Exit (`surface-enter` / `surface-exit`):** Cart drawers, dialogs, accordions, and dropdowns enter with a gentle deceleration (`260ms`) and exit faster (`180ms`) so they never block the shopper.
- **Image Subtlety (`media-hover`):** Product card imagery may scale subtly (`scale(1.02)`) over `350ms` on hover without shifting layout.
- **Restraint:** Honor `prefers-reduced-motion`. Animate only `transform` and `opacity` (plus `border-color` / `background-color` for micro-states).

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-enter:
    duration: 260ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.4, 0, 1, 1)
  media-hover:
    duration: 350ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

ShopHub speaks like a thoughtful shopkeeper and magazine editor—warm, knowledgeable, unhurried, and free of hype.

- **Tone of Voice:** Warm, assured, and concise. Say *"Hand-thrown stoneware mug with a matte mineral glaze"* rather than *"MUST-HAVE! Best-selling coffee mug at an UNBEATABLE price!"*
- **Capitalization:** Use **sentence case** for editorial headings, navigation links, buttons, filter chips, and form labels. Reserve uppercase strictly for tiny `label-sm` category eyebrows (`HOME OBJECTS`, `NEW ARRIVAL`) with generous letter-spacing.
- **Terminology:** Use consistent storefront terms: **Bag** (not Cart/Basket), **Saved** (not Wishlist), **Explore** (not Browse All), **Out of stock** (not Sold Out / Unavailable).
- **Action Labels:** Use clear verb-first labels (*Add to bag*, *View details*, *Apply filters*, *Continue to checkout*), never vague labels like *Submit* or *OK*.
- **Empty & Error States:** Empty states stay calm and helpful (*"Your bag is currently empty"* + *Explore new arrivals*). Errors explain what went wrong and offer a direct next step.
- **Currency & Numbers:** Format Indian prices in INR with the Rupee symbol and Indian numbering commas (`₹2,450`, `₹14,900`) using `tabular-nums`. Always display MRP/taxes clarity cleanly without visual clutter.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Accordion** → `@components/accordion.html` — `accordion-single`, `accordion-group`
- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Breadcrumb** → `@components/breadcrumb.html` — `breadcrumb-standard`, `breadcrumb-with-icon`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Drawer** → `@components/drawer.html` — `drawer-left`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Navigation** → `@components/navigation.html` — `navigation-default`
- **Pagination** → `@components/pagination.html` — `pagination-default`
- **Select** → `@components/select.html` — `select-native`, `select-custom`
- **Skeleton** → `@components/skeleton.html` — `skeleton-text`, `skeleton-card`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Toast** → `@components/toast.html` — `toast-success`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
