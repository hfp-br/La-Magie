---
name: La Magie
description: The campaign's front hall at night. A dark walnut and gold portal for the world of Malkharya.
colors:
  night-ground: "#14120f"
  dusk-walnut: "#221a12"
  dock-walnut: "#1b1713"
  walnut-panel: "#221d17"
  walnut-panel-raised: "#2b241c"
  hairline-seam: "#5e4c3666"
  brass-seam: "#8a6e4a"
  field-stroke: "#6b5640"
  lamp-gold: "#d9b982"
  candle-gold: "#f3d6a0"
  on-gold-ink: "#20170c"
  bone-text: "#f1e8d6"
  ash-text: "#c9bba3"
  faded-text: "#a99a83"
  parchment: "#f3ead6"
  parchment-ink: "#2a2018"
  parchment-muted: "#6e5a42"
  rubric-red: "#7a3b2e"
  group-aventura: "#d58a4f"
  group-equipe: "#78b585"
  group-mundo: "#dcb75e"
  group-cronicas: "#ad92d6"
  group-ferramentas: "#7fabd9"
  group-mestre: "#d36a5c"
  state-ok: "#86c08f"
  state-warn: "#e3b65a"
  state-error: "#e0776a"
  state-error-text: "#ffb2a6"
typography:
  display:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "clamp(32px, 3.4vw, 44px)"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "0.03em"
  headline:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "17px"
    fontWeight: 600
    letterSpacing: "0.12em"
  title:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.02em"
  body:
    fontFamily: "Alegreya Sans, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.5
  body-small:
    fontFamily: "Alegreya Sans, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "13px"
    fontWeight: 600
    letterSpacing: "0.16em"
  button:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "14px"
    fontWeight: 600
    letterSpacing: "0.06em"
  wordmark:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "20px"
    fontWeight: 700
    letterSpacing: "0.2em"
  parchment-text:
    fontFamily: "Georgia, Times New Roman, serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  cell: "6px"
  field: "8px"
  row: "10px"
  panel: "14px"
  dialog: "16px"
  pill: "999px"
spacing:
  hairline-gap: "3px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  xxl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.lamp-gold}"
    textColor: "{colors.on-gold-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.field}"
    height: "46px"
  button-primary-hover:
    backgroundColor: "{colors.candle-gold}"
    textColor: "{colors.on-gold-ink}"
  button-secondary:
    backgroundColor: "{colors.walnut-panel}"
    textColor: "{colors.bone-text}"
    typography: "{typography.body-small}"
    rounded: "{rounded.row}"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.walnut-panel-raised}"
  button-pill:
    backgroundColor: "transparent"
    textColor: "{colors.candle-gold}"
    typography: "{typography.button}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "44px"
  input-field:
    backgroundColor: "{colors.night-ground}"
    textColor: "{colors.bone-text}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    padding: "10px 12px"
    height: "46px"
  day-cell:
    backgroundColor: "transparent"
    textColor: "{colors.faded-text}"
    rounded: "{rounded.cell}"
    height: "44px"
  day-cell-today:
    backgroundColor: "{colors.lamp-gold}"
    textColor: "{colors.on-gold-ink}"
    rounded: "{rounded.cell}"
    height: "44px"
  destination-row:
    backgroundColor: "transparent"
    textColor: "{colors.bone-text}"
    typography: "{typography.title}"
    rounded: "{rounded.row}"
    padding: "12px 52px 12px 8px"
  pinned-chip:
    backgroundColor: "{colors.walnut-panel}"
    textColor: "{colors.bone-text}"
    typography: "{typography.button}"
    rounded: "{rounded.pill}"
    padding: "0 16px 0 12px"
    height: "44px"
  panel:
    backgroundColor: "{colors.walnut-panel}"
    textColor: "{colors.bone-text}"
    rounded: "{rounded.panel}"
    padding: "14px"
  parchment-page:
    backgroundColor: "{colors.parchment}"
    textColor: "{colors.parchment-ink}"
    typography: "{typography.parchment-text}"
    rounded: "{rounded.panel}"
    padding: "20px 24px 26px"
  dock:
    backgroundColor: "{colors.dock-walnut}"
    textColor: "{colors.candle-gold}"
    rounded: "{rounded.pill}"
    padding: "5px"
---

# Design System: La Magie

The tokens live in `tema-beta.css` as `--lm-*` custom properties. Pages opt in with `class="lm-mundo"` on `<html>` and by loading `tema-beta.css` (plus `tema-beta.js` for the dock). As of this writing the world is applied only to the `_beta` pages: `portal/index_beta.html`, `index_beta.html` (the sheet), `compendio_pack/compendio_beta.html`, `combate_beta.html`, `compendio_pack/lista_beta.html`, `Timeline_beta.html`, `Timeline Individual_beta.html` and `diario_beta.html`. The live pages still run the older styles.

Page adapters, one per page family:
- `folha-beta.css` serves the parchment-sheet pages (Combate, Lista). The hall, title and top buttons join the world, and the `.sheet` keeps its parchment and dark ink. Inside the sheet, text must set `color:var(--ink)` explicitly, because the hall's light text would otherwise bleed in.
- `timeline-beta.css` re-themes only the header and the timeline bar. The ruler keeps each timeline's saved Aparência (colour and mode), just as the character sheet keeps each player's hue.
- `paginas-beta.css` covers the second group: Guilda, Mapa, Códice, Facções, Reputação, Câmbio and the Mestre tools (Monstruário, Monstro, NPCs, and the managers for Condições, Equipes and Maestria). Each page marks `<html data-lm="name">`, and its rules are scoped to that page. The hall is dark, while panels and sheets stay parchment with explicit dark ink.
- Exceptions: `cozinha_beta.html` (Rek'No's desert kitchen) keeps its own identity and only gains the dock. `npcsync_beta.html` (the NPC sheet) keeps its per-NPC theme, just as the player sheet does.
- `diario-beta.css` aligns the Diário, which already sat in this world, to the shared buttons, tokens and 12 px floor. The book keeps IM Fell and Alegreya for reading.

## Overview

**Creative North Star: "The Front Hall at Night"**

La Magie is a lamplit hall in Malkharya after dark. The walls are warm near-black and walnut. Gold is the light, and it falls only on what matters: titles, today, the current selection, the one primary action. The look is a deliberate category standard, a dark fantasy portal in the lineage of D&D Beyond, Baldur's Gate 3 menus and Foundry VTT. Its quality comes from execution, not novelty: exact seams, real type, a hand-drawn gold icon set, and tap targets that work on a phone in the middle of a session.

The density is that of a working tool. Lists are rows divided by hairline seams, not floating cards. Groups are named by a small Cinzel label and a coloured diamond, and that colour follows the group from the Portal into its pages. Paper exists only as an object in the world: the character sheet and the Compêndio's item page are parchment set on the dark table. The chrome around them stays dark.

The character sheet is a special case. Each sheet keeps the hue theme and background its player chose. Only the login screen, the tabs, the save chip, the dock and the coins adopt this world. Do not force the walnut palette onto a sheet's body.

**Key Characteristics:**
- Warm near-black ground with a dusk-walnut gradient at the top of each page.
- Gold as light, never as decoration: titles, today, selection, the primary action.
- Cinzel for every title, label and button; Alegreya Sans for reading and UI text.
- Hairline seams between rows instead of boxed cards.
- Six group colours carried as diamond markers from door to page.
- The custom gold SVG icon set, rendered as masks filled with a gold gradient. No emoji.
- Parchment only as an object (sheet, item page), never as the page ground.

## Colors

A warm, low-light palette: walnut darks, bone text, and two golds that read as lamplight, plus six muted group hues and a small parchment set.

### Primary
- **Lamp Gold** (`--lm-ouro`): section titles, the month name, labels on dark panels, the fill of today's day cell and of the primary button, field focus borders.
- **Candle Gold** (`--lm-ouro-vivo`): the brighter gold. The wordmark, the large date, the dock and account links, hover state of gold fills, and the focus ring.
- **On-Gold Ink** (#20170c): the only text colour allowed on a gold fill.

### Secondary: the group colours
Each top-level group of destinations has one hue. It appears as the colour of the group's label and its 8px diamond marker, and nowhere else on the Portal.
- **Ember Amber** (`--lm-aventura`): Sua aventura (sheets, combat).
- **Guild Green** (`--lm-equipe`): Equipe (the guild hall).
- **Wheat Gold** (`--lm-mundo`): Malkharya (map, Compêndio, Códice).
- **Chronicle Violet** (`--lm-cronicas`): Crônicas. Also marks events: the dot under an event day and the date line of each Acontecimento.
- **Slate Blue** (`--lm-ferramentas`): Ferramentas.
- **Seal Red** (`--lm-mestre`): the Mestre. Used for the Mestre seal and the top seam of the Mesa do Mestre, always at reduced alpha (18 to 55%) over walnut.

### Tertiary: parchment
- **Parchment** (`--lm-papel`): the face of the Compêndio item page.
- **Parchment Ink** (#2a2018): text on parchment.
- **Parchment Muted** (#6e5a42): subtitles and stat labels on parchment.
- **Rubric Red** (#7a3b2e): section headings on the parchment page, as in a rubricated manuscript.

### Neutral
- **Night Ground** (`--lm-bg`): the page ground, `theme-color`, and the fill of input fields.
- **Dusk Walnut** (#221a12): the top stop of the page gradient (`linear-gradient(180deg, #221a12 0, #14120f 380 to 420px)`). Used on every world page and the login.
- **Walnut Panel** (`--lm-painel`) and **Raised Walnut** (`--lm-painel-2`): panels, the login box, chips; raised walnut is the hover fill.
- **Dock Walnut** (#1b1713 at 95% alpha): floating chrome (dock, save chip).
- **Hairline Seam** (`--lm-linha`, #5e4c36 at 40%): every row divider and section rule.
- **Brass Seam** (`--lm-linha-forte`): the stronger border on pills, chips, dialogs and floating chrome.
- **Field Stroke** (#6b5640): resting border of inputs and secondary buttons.
- **Bone Text** (`--lm-texto`), **Ash Text** (`--lm-texto-2`), **Faded Text** (`--lm-apagado`): primary, secondary and tertiary text. Faded is the floor for any text that must be read.

### States
- **Ok** (`--lm-ok`), **Warning** (`--lm-aviso`), **Error** (`--lm-erro`). Error text on dark uses the lighter #ffb2a6. An error state tints its container (#2a1714) and turns its border to Error.

### Named Rules
**The Lamplight Rule.** Gold marks what matters now: a title, today, the selection, the single primary action. If gold is on something that is neither a title nor a state, remove it.

**The Door-to-Page Rule.** A group's colour is fixed. The colour a group carries on the Portal is the colour it carries on its own pages. Never reassign a group hue, and never use a group hue for a different meaning.

**The Ink-on-Gold Rule.** Text on a gold fill is always On-Gold Ink (#20170c). Never white, never bone.

## Typography

**Display Font:** Cinzel (with Georgia, serif), weights 500 to 700
**Body Font:** Alegreya Sans (with system-ui, sans-serif), 400, 500, 700 and italic 400
**Parchment Text:** Georgia (with Times New Roman, serif), only inside the parchment page

**Character:** Cinzel is carved inscription: all its titles read as stone or coin lettering, which carries the fantasy. Alegreya Sans is a humanist sans with calligraphic roots, warm enough to sit beside Cinzel and plain enough for stats and descriptions during a session.

### Hierarchy
- **Display** (Cinzel 600, `clamp(32px, 3.4vw, 44px)`, 1.05): the in-world date in the Hoje band, the Compêndio title (`clamp(30px, 3.4vw, 42px)`) and the item title on parchment (`clamp(26px, 2.6vw, 34px)`). Candle Gold on dark, Parchment Ink on paper.
- **Headline** (Cinzel 600, 15 to 17px, tracked 0.12 to 0.14em): section titles (Acontecimentos, Caminhos, Fixados, the month name). Lamp Gold.
- **Title** (Cinzel 600, 17px, 1.2 to 1.3): destination names and event titles. Bone Text; event titles warm to Candle Gold on hover.
- **Body** (Alegreya Sans 400, 17px, 1.5): page default on the Portal; 16px in the Compêndio and in fields (16px keeps mobile browsers from zooming).
- **Body Small** (Alegreya Sans 400, 15px, 1.35 to 1.45): one-line destination descriptions, event summaries (clamped to three lines), help text. Ash Text.
- **Label** (Cinzel 600, 13px, 0.16em, uppercase): group names beside their diamond. Coloured by the group.
- **Button** (Cinzel 600, 13 to 15px, 0.06 to 0.08em): account link, dock, login button, pinned chips, sheet tabs.
- **Wordmark** (Cinzel 700, 20px, 0.2em, uppercase "LA MAGIE"): the top-left mark; 17px and 0.16em on phones, 16px and 0.24em on the login.
- **Meta** (Alegreya Sans, 13 to 14px): day numbers (tabular figures), legends, counts, footers. 12px is the floor for anything a player reads.

### Named Rules
**The Inscription Rule.** Every title, label, tab and button is Cinzel; every sentence is Alegreya Sans. Cinzel never sets a paragraph.

**The Twelve-Pixel Floor.** No reading text below 12px. Stat labels on parchment (11px) and coin captions (11px) are the only exceptions, and they are short captions.

## Layout

The Portal is a centred column of at most 1240px with 32px side gutters (16px on phones). A top bar holds the wordmark left and the account right, divided from the page by a hairline seam. Below it, the Hoje band is a two-column grid (`minmax(300px, 440px) 1fr`, 40px gap): moon and date on the left, the month strip on the right. The body is a 320px Acontecimentos column beside a fluid Caminhos column with a 48px gap. Caminhos lays its groups in an auto-fill grid of 250px minimum columns (28px row gap, 32px column gap).

Sections are separated by space and a hairline seam, not by boxes. Vertical rhythm runs in steps of 8: 14px row padding, 28 to 36px between sections, 56px before the footer.

Responsive behaviour:
- At 1000px and below, every two-column grid becomes one column. On the Portal, Caminhos moves above Acontecimentos, so the places come before the news on a phone.
- At 640px and below, the month strip turns into a horizontal scroller of 42px day cells with faded edges (mask gradient), the legend hides, and the account name hides behind the sheet link.
- On the Compêndio below 700px, the filters collapse into a search field plus a "Filtros (n)" button; the full toolbar expands in place.
- On the sheet below 700px, the tab row becomes a single horizontally scrolling strip with a faded right edge.
- Pages with the dock reserve 64px of bottom padding so the dock never covers content.

Every interactive element is at least 44px tall, and fields are 44 to 46px.

## Elevation & Depth

The world is flat by default and layered by tone: Night Ground, then Walnut Panel, then Raised Walnut on hover. Hairline seams do most of the separating. Shadows are reserved for things that float above the page or rest on the table as objects, and they are always deep, soft and black, never coloured or offset.

### Shadow Vocabulary
- **Floating chrome** (`box-shadow: 0 8px 22px #0009`): the dock and the save chip.
- **Object on the table** (`box-shadow: 0 18px 40px #0008`): the parchment item page.
- **Dialog** (`box-shadow: 0 24px 60px #000a`): the login box.
- **Moon halo** (`filter: drop-shadow(0 0 18px #efe6cf22)`): the moon glyph only.
- **Today's light** (`box-shadow` ring pulsing from 0 to 7px of #f3d6a03a over 1.1s, once): today's day cell when the page loads.

### Named Rules
**The Table-and-Lamp Rule.** A surface is flat unless it floats (dock, chip, dialog) or is an object lying on the table (parchment). Panels and rows never carry a shadow.

## Shapes

Corners are gently rounded and scale with the size of the thing: day cells 6px, fields and the login button 8px, buttons and list rows 9 to 10px, panels and the parchment page 14px, the login dialog 16px. Anything that floats or toggles in a row of peers (dock, save chip, account link, pinned chips, the Mestre seal) is a full pill (999px). The pin button is a 44px circle.

The one recurring silhouette is the **diamond**: an 8px square with 2px corners rotated 45 degrees, in the group colour. It marks a group, and it is the only geometric ornament in the system.

Borders are always 1px. Hairline seams divide rows; brass seams outline floating and pill elements; field stroke outlines inputs.

## Components

### Buttons
Solid and quiet: gold is earned, everything else is walnut or transparent.
- **Primary** (login submit, Compêndio primary): Lamp Gold fill, On-Gold Ink text, Candle Gold 1px border, Cinzel button type, 46px tall, 8px radius. Hover fills Candle Gold.
- **Secondary** (Compêndio toolbar): Walnut Panel fill, Bone Text, field-stroke border, Alegreya Sans 15px, 40px tall, 9px radius. Hover raises to Raised Walnut with a Lamp Gold border.
- **Pill link** (account "Entrar" / sheet link, "Limpar filtros"): transparent, brass-seam border, Candle Gold Cinzel, 44px tall. Hover adds a 9% gold wash (#d9b98218).
- **Text action** (retry inside an empty or error state): Candle Gold, underlined, no fill.
- **Toggle** (Compêndio price modes): transparent with field-stroke border; pressed state fills Lamp Gold with On-Gold Ink.

### Chips
- **Pinned shortcut:** a pill with a 22px gold icon and a Cinzel name on Walnut Panel, brass-seam border. Hover raises to Raised Walnut and turns the border Lamp Gold.
- **Mestre seal:** small Cinzel 12px uppercase-tracked pill in pale rose (#ffd9d2) on Seal Red at 18% with a Seal Red border at 53%.

### Cards / Containers
- **Corner Style:** 14px for panels; the Portal itself uses no cards.
- **Background:** Walnut Panel on Night Ground.
- **Shadow Strategy:** none (see The Table-and-Lamp Rule).
- **Border:** 1px hairline seam.
- **Internal Padding:** 14 to 16px.

### Inputs / Fields
- **Style:** Night Ground fill (darker than the panel they sit on), Bone Text, 1px field stroke, 8px radius, 44 to 46px tall, 16px text. Labels sit above in Lamp Gold (12 to 14px, bold or tracked).
- **Focus:** border turns Lamp Gold plus a 2px Candle Gold outline (full strength on the login, 40% in the Compêndio toolbar) with a 1px offset.
- **Error:** message below in #ffb2a6.
- **Global focus:** every focusable element in the world gets `outline: 2px solid` Candle Gold with a 2px offset.

### Navigation
- **Top bar:** wordmark left, account right, hairline seam below. No menu; the Portal itself is the navigation.
- **Destination rows:** the core navigation unit. A 40px icon column and a text column (Cinzel 17px name, one Ash Text line of description), 12px vertical padding, divided by hairline seams. Hover and focus lay a 8% gold wash over a 10px-radius row; the icon grows to 1.08 and turns -4 degrees on the house easing. A 44px pin button sits at the right edge, half transparent until the row is hovered or focused (85% on touch screens).
- **Sheet tabs:** Cinzel 600, 0.04em, 44px minimum; a horizontal scroller on phones.
- **Dock:** a pill fixed bottom-left holding "Portal" and the sound control, separated by a 1px brass divider. Candle Gold Cinzel 13px; hover and open states add a gold wash and a 40% gold border. Hidden in print.

### The Month Strip (signature)
The current month as 30 day cells in one row (`repeat(30, 1fr)`, 3px gaps, 44px tall, 6px radius, tabular 13px numbers). Past days sit on a faint white wash with Ash Text; future days are outlined only, in a dimmer tone; today is a solid Lamp Gold cell with On-Gold Ink and pulses once on load. A day with a public event carries a 5px Chronicle Violet dot at its foot. Every day links to the Timeline at that date. On phones it becomes a 42px-cell horizontal scroller with faded ends.

### The Gold Icon
Icons are the SVGs in `img/icones/`, never inline glyphs or emoji. Each is applied as a CSS mask over a gold gradient (`linear-gradient(165deg, #fbe7b8, #d7a65b 55%, #8c6331)`), so the whole set reads as cast metal. Sizes: 36px in destination rows, 22px in chips, 18px in the pin (flat #e4c98f, #ffd88c when pinned).

### Save Chip (sheet)
A pill fixed top-centre that reports saving. A 9px dot pulses in Lamp Gold while saving, turns Ok green when saved, and turns Error red, with a tinted ground, red border and a "try again" pill button, when a save fails. Saves are always visible and failures are loud.

### Parchment Page (Compêndio item)
The item detail panel is a sheet of parchment on the dark table: Parchment fill, brass-seam border, 14px radius, the object shadow. Title in Cinzel Parchment Ink, section headings in Cinzel 14px Rubric Red tracked 0.1em, body in Georgia 16px/1.6 capped at 72ch.

## Do's and Don'ts

### Do:
- **Do** start every world page with `class="lm-mundo"`, `tema-beta.css`, and the dusk-walnut to night-ground gradient.
- **Do** use the `--lm-*` custom properties instead of new hex values; a new colour needs a role in this file first.
- **Do** separate rows with hairline seams (#5e4c36 at 40%) and let the page breathe instead of boxing content in cards.
- **Do** put text on gold only in On-Gold Ink (#20170c).
- **Do** carry a group's colour from its Portal diamond into its pages, and only for that group.
- **Do** use the gold SVG icons from `img/icones/` as masks over the gold gradient.
- **Do** keep tap targets at 44px or more and field text at 16px.
- **Do** honour `prefers-reduced-motion`: the Portal disables all animation and transition under it.
- **Do** ease movement on `cubic-bezier(.16,1,.3,1)` (`--lm-ease`), with 0.2s colour transitions and 0.3s icon movement.

### Don't:
- **Don't** use emoji or text glyphs as icons.
- **Don't** set a parchment or light page ground; paper appears only as an object (the sheet, the item page).
- **Don't** repaint a player's character sheet in walnut and gold; the sheet keeps the colours its player chose.
- **Don't** put shadows on panels or rows; shadows belong to floating chrome, dialogs and parchment objects.
- **Don't** set paragraphs in Cinzel, or titles and buttons in Alegreya Sans.
- **Don't** use white or bone text on a gold fill.
- **Don't** drift toward a generic app or SaaS look: no flat grey UI, no plain system type for titles.
