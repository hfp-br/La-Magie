# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Players** (about five friends: Irina, Vesper, Rek'No, Mavoika, and others) of a private pt-BR tabletop RPG campaign. They use the sites at the PC during a session (next to the Discord call), on the phone during a session (checking PV, attacks and conditions), and between sessions (reading the Diário, the map, the Compêndio, the guild, shopping).
- **The Mestre** (DM). Runs NPCs, monsters, combat, teams, maestria and the timelines, often live during a session.
- **"Mestre de rodinhas"**: a player account with read-only Mestre views, used for practice.

## Product Purpose

La Magie is the campaign's living archive and toolkit for the world of Malkharya. Character sheets are wired to the item compendium, the shop, the guild, the conditions codex, the diary, the map and the in-world timeline. Success means a player finds their character and the campaign's state in seconds, and nothing they saved is ever lost or silently changed.

## Positioning

The tool is built for one campaign. It runs on Malkharya's own calendar (12 months, year 5001 DE, its moon cycle), its own currency (T$ tibares and PC/PP/PO/PL), the table's homebrew rules (Maestria, Iluminação, recipes) and its own sessions. It is not a generic VTT or character builder.

## Operating Context

- Sessions run on a Discord voice call. A recorder bot transcribes them, and the Diário publishes summaries.
- The Timeline pública holds "hoje" (the current in-world date) and the public events. Both can be read without login.
- Accounts are Supabase emails `<name>@players.rpg` and `<name>@mestre.rpg`. The RPC `eh_mestre` tells whether the logged-in account is the Mestre.

## Capabilities and Constraints

- Static HTML, CSS and JS on GitHub Pages (`hfp-br/La-Magie`, branch main), with Supabase on the free plan ("Projeto Players" and "Npcs Do Mestre") plus Edge Functions. There is no build step.
- The root URL must stay the character sheet page; players are used to it.
- Saved data (sheets, items, IDs, descriptions, talents, progression) must never change silently. Every write to Supabase or the repo needs the user's confirmation.
- New versions are tested as `_beta` copies before they replace the files players use.
- Mestre-only tools may be hidden in the UI from non-Mestre accounts. Real security stays in Supabase RLS.

## Brand Commitments

- The name is "La Magie" and the world is Malkharya. All copy is in Portuguese (pt-BR).
- The fantasy atmosphere must stay. A generic app or SaaS look is the main way a redesign fails (user, 2026-12-03).
- The custom gold SVG icon set in `img/icones/` (game-icons) and the faction coats of arms in `img/icones/brasoes/`.
- The site already has sounds (`som.js`).
- **Visual world (user, 2026-12-03):** the dark fantasy portal look: near-black and walnut, gold, Cinzel. After three rolls of other directions, the user chose this category standard on purpose. Craft bar: D&D Beyond, Baldur's Gate 3 menus, Foundry VTT.

## Evidence on Hand

- Real campaign content: the Compêndio (about 2,600 items), the timeline events, Diário sessions, the map images, recipes and NPCs.
- There are no screenshots or art of the player characters beyond the sheet portraits users upload.

## Product Principles

1. **The campaign's state comes first.** A page should show where the story stands (date, latest events), not only links.
2. **Few clicks during a session.** The user accepts some speed cost for atmosphere, but not much.
3. **Never lose player data.** Saves must be visible and failures must be loud.
4. **Players and Mestre see different worlds.** Mestre tools stay out of the players' way.
5. **One world across every page.** It should read as a single product, not one app per page.

## Accessibility & Inclusion

- Pages must work on phones as well as desktop: each needs a real viewport and tap targets of 44 px or more.
- Readable text sizes: a 12 px floor for reading text.
- Use pt-BR `lang`, real form labels, and keyboard access for dialogs and lists.
