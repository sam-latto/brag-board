# Restyle: Tally in Slate blue

Status: **Confirmed and built** (see `decisions.md`, 2026-12-18). This replaced the first look (Scoreboard: navy and lime). Two other directions, Scorecard and Quiet, were drawn and dropped; their mockups were removed.

Only the look changed. The screens, words, buttons, and what happens when you tap stayed the same. The mockups show four phone screens side by side at 375px: the grid in light mode, the grid in dark mode, the Wordle detail list, and the post sheet.

| Mockup                              | What it shows                                                            |
| ----------------------------------- | ------------------------------------------------------------------------ |
| `mockups/restyle-3-tally.html`      | Tally's layout, type and shapes (in its first black and yellow colours). |
| `mockups/restyle-3-tally-soft.html` | The soft colour options; Slate blue is the one chosen.                   |

## What it avoids

The user said the current look "looks like every vibe coded app". The style drops the things that cause that:

- No navy-and-lime, no glow, no colour washes behind the Post button.
- No small labels in spaced-out capitals ("TODAY", "BRAG BOARD").
- No medal emoji or pill-shaped place badges. Places are written plainly: 1st, T2nd, T2nd, 4th (T for a tie, decided 2026-12-18).
- No pill-shaped day bar, no dashed "+ Add" box.
- No typewriter font. Pasted results (the emoji boards) use the normal font, since emoji line up fine without one.
- The same corner rounding isn't used on everything. Each direction has a small set of sizes, and different things get different ones.
- Words joined with a dot ("4th · fail", "posted 9:03 am · hard mode", "Fewest guesses wins · 4 of 5 posted") keep the same words, but the dot is gone. Layout does the job: "fail" is set in the fail colour next to "4th", the note goes on its own line, and "4 of 5 posted" moves to the right.

Rules:

- Every place is written in words, so colour is never the only signal. "You" is always written as "(you)". Fails say "fail" or "Gave up".
- Numbers use tabular figures, so digits line up down a column.
- Every tap target is at least 44px.
- Text contrast meets WCAG AA in light and dark. Body and muted text are 5:1 or better.
- Avatars stay decorative. The name is always shown.

---

## 3. Tally (bold)

**In plain words:** It's like a tally sheet stuck on the fridge: black ink, big narrow numbers, thick rules, and a yellow highlighter swipe over the winner of each game. It's loud and "brag". The yellow is used only for winners and the Post button, so it still feels sharp rather than busy.

**Font:** Archivo, a free Google font with adjustable width. Use the narrow width (75%) for numbers and titles and the normal width for everything else. Weights 400, 500, 600, 700 and 800. Self-host it with `@fontsource-variable/archivo`, using its width-axis file so the narrow width is included.

### Tokens

| Token         | Light     | Dark      | Used for                                                     |
| ------------- | --------- | --------- | ------------------------------------------------------------ |
| `--bg`        | `#ffffff` | `#141414` | Page (white, and neutral charcoal in dark)                   |
| `--surface`   | `#ffffff` | `#1e1e1e` | Cards, sheet                                                 |
| `--surface-2` | `#f0f0ee` | `#2a2a2a` | Pasted result box, preview                                   |
| `--line`      | `#d4d4d4` | `#3d3d3d` | Thin row rules (heavy rules use `--text`)                    |
| `--text`      | `#111111` | `#f2f2f2` | Ink, the heavy rules, your name tab                          |
| `--muted`     | `#595959` | `#ababab` | Secondary text                                               |
| `--accent`    | `#ffd400` | `#ffd60a` | Highlighter yellow: winners and Post (fill only, never text) |
| `--on-accent` | `#111111` | `#111111` | Text on yellow                                               |
| `--mine`      | `#f2f2f0` | `#242424` | Your column's light grey band                                |
| `--mine-line` | `#111111` | `#f2f2f2` | Your card's thick border                                     |
| `--gold`      | `#ffd400` | `#ffd60a` | 1st: the highlighter swipe                                   |
| `--silver`    | `#111111` | `#f2f2f2` | 2nd and 3rd: bold ink                                        |
| `--bronze`    | `#111111` | `#f2f2f2` | Same as silver (only the winner is marked)                   |
| `--fail`      | `#c0141b` | `#ff7b72` | X/6 and "fail"                                               |

### Type scale

The narrow width is used for display: 42–44 / 800 group name and game title, 32 / 800 score in a detail card, 26 / 800 score in a grid cell, 22 / 800 "Today" and Post, 15 / 700 names across the top. Normal width: 16 / 700 game names and people, 15 body text, 13 / 700 places, 12–13 muted text.

### Shapes

- Small corners only: 8px on cards and the Post button, 6px on buttons, tabs and your name tab, 4px on thumbnails and the pasted result. 14px on the top of the sheet.
- Heavy 2px ink rules mark the structure: above the day bar, under the names, above the Post bar, under the game tabs. Rows are split by thin grey rules. No shadows.

### How things are drawn

- **Places:** 1st gets a slanted yellow highlighter swipe behind its score and the word "1st". 2nd, =2nd and 3rd are bold black. 4th and lower are grey.
- **Fail:** "X/6" in red, with "fail" in red bold next to "4th".
- **You column:** "Maya (you)" sits in a solid black tab (white in dark mode), and the column below is a light grey band.
- **Empty "+ Add":** a solid black button with white text (reversed in dark mode). It's the strongest call to action in the grid.
- **Day bar:** a full-width strip between a heavy rule and a thin one: an arrow at each end, and **Today** Fri, Dec 18 in the middle.
- **Post button:** a full-width yellow button with a black outline and big narrow "+ Post a score".
- **Game picker in detail:** narrow bold words, with the current game in a solid black tab sitting on the heavy rule.
- **A risk to know about:** in dark mode, yellow on charcoal sits close to the "dark background plus one bright accent" look the user dislikes. It's kept to winners and Post only. If it still feels too close, dark mode could drop the yellow fill and use a yellow underline instead.

---

## Chosen: Tally in Slate blue (built)

The user picked Tally but not its black and yellow, then turned down four bold colour pairs as too loud. They chose **Slate blue** from four soft ones (`mockups/restyle-3-tally-soft.html`). Layout, type and shapes are Tally's as described above. Only the colours differ, and these tokens in `src/styles.css` replace the Tally token table:

| Token         | Light     | Dark      | Used for                                                   |
| ------------- | --------- | --------- | ---------------------------------------------------------- |
| `--bg`        | `#ffffff` | `#15181c` | Page                                                       |
| `--surface`   | `#ffffff` | `#1c2026` | Cards, sheet, inputs                                       |
| `--surface-2` | `#f0f3f6` | `#252a31` | Pasted result box, preview, code box                       |
| `--line`      | `#d5dae1` | `#383e47` | Thin row rules and card borders                            |
| `--text`      | `#1a2230` | `#e8edf2` | Text                                                       |
| `--muted`     | `#5a6472` | `#a6afbb` | Secondary text, input borders                              |
| `--accent`    | `#34495e` | `#b8c8da` | Ink: heavy rules, your name tab, "+ Add", links, focus     |
| `--on-accent` | `#ffffff` | `#141b24` | Text on ink                                                |
| `--wash`      | `#d7e3f0` | `#33475e` | The winner's slanted swipe and the Post button (fill only) |
| `--on-wash`   | `#1f3147` | `#e2ebf5` | Text on the wash                                           |
| `--wash-line` | ink       | `#33475e` | The Post button's outline                                  |
| `--mine`      | `#f0f4f8` | `#1b2028` | Your column's band and your detail card                    |
| `--mine-line` | ink       | ink       | Your detail card's border                                  |
| `--fail`      | `#c0141b` | `#ff7b72` | X/6 and "fail"                                             |

There is no gold, silver or bronze: only the winner is marked, and 1st to 3rd are written in bold. The app icon is the same three bars on slate, the middle one in the wash colour.

---

## Notes for building

- Only the tokens at the top of `src/styles.css` and the CSS rules change. A few small markup changes are needed: drop the medal emoji in `PlaceBadge`, put "fail" in its own span instead of joining it with " · ", move the note in the detail card onto its own line, and replace the "▾" and "‹ ›" characters with small inline SVG chevrons.
- Tally hides the letter circles in the column heads. The `Avatar` component can stay and be hidden with CSS, or be removed.
- The other screens (welcome, create group, invite, join, profile, Add to Home Screen, Share menu setup) follow the same tokens and corner rules. No separate mockups are needed for those unless the user wants them.
