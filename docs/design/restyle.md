# Restyle: three cleaner directions

Status: **Proposed**. Nothing here is confirmed. The current look (Direction A, Scoreboard) stays in place until the user picks one.

Only the look changes. The screens, words, buttons, and what happens when you tap stay the same, and so does the sample data. Each mockup shows four phone screens side by side at 375px: the grid in light mode, the grid in dark mode, the Wordle detail list, and the post sheet.

| #   | Direction | Mockup                             | In one line                                                                          |
| --- | --------- | ---------------------------------- | ------------------------------------------------------------------------------------ |
| 1   | Scorecard | `mockups/restyle-1-scorecard.html` | A golf scorecard: a boxed grid on white, blue pen, and the winner circled.           |
| 2   | Quiet     | `mockups/restyle-2-quiet.html`     | Looks like an app that came with the phone. Your column stands out in white.         |
| 3   | Tally     | `mockups/restyle-3-tally.html`     | A tally sheet on the fridge: big black numbers and the winner highlighted in yellow. |

## What all three avoid

The user said the current look "looks like every vibe coded app". All three directions drop the things that cause that:

- No navy-and-lime, no glow, no colour washes behind the Post button.
- No small labels in spaced-out capitals ("TODAY", "BRAG BOARD").
- No medal emoji or pill-shaped place badges. Places are written plainly: 1st, T2nd, T2nd, 4th (T for a tie, decided 2026-12-18).
- No pill-shaped day bar, no dashed "+ Add" box.
- No typewriter font. Pasted results (the emoji boards) use the normal font, since emoji line up fine without one.
- The same corner rounding isn't used on everything. Each direction has a small set of sizes, and different things get different ones.
- Words joined with a dot ("4th · fail", "posted 9:03 am · hard mode", "Fewest guesses wins · 4 of 5 posted") keep the same words, but the dot is gone. Layout does the job: "fail" is set in the fail colour next to "4th", the note goes on its own line, and "4 of 5 posted" moves to the right.

Shared rules in all three:

- Every place is written in words, so colour is never the only signal. "You" is always written as "(you)". Fails say "fail" or "Gave up".
- Numbers use tabular figures, so digits line up down a column.
- Every tap target is at least 44px.
- Text contrast meets WCAG AA in light and dark. The lowest is about 4.6:1, for the "+ Add" tint in Quiet. Body and muted text are 5:1 or better.
- Avatars stay decorative. The name is always shown.

---

## 1. Scorecard (light-first)

**In plain words:** The grid looks like a golf scorecard. It sits in one white box with ruled lines, the names go across the top, and the ink is ballpoint blue. In each game, the best score is circled in pen, the way you'd circle a birdie. It's calm and clear, and the circle is what people will remember.

**Font:** Libre Franklin, weights 400, 600 and 700. It's free on Google Fonts, and you can self-host it with `@fontsource/libre-franklin` (or `@fontsource-variable/libre-franklin`). Franklin Gothic is the classic sports-page typeface, so it fits a results table.

### Tokens

| Token         | Light     | Dark      | Used for                                      |
| ------------- | --------- | --------- | --------------------------------------------- |
| `--bg`        | `#f4f6f9` | `#121417` | Page (cool grey, not navy)                    |
| `--surface`   | `#ffffff` | `#1b1e23` | The scorecard box, cards, sheet               |
| `--surface-2` | `#eaeef4` | `#252a31` | Pasted result box, secondary buttons          |
| `--line`      | `#c9d1dd` | `#3a414c` | Ruled grid lines, borders                     |
| `--text`      | `#14171c` | `#eef0f3` | Text                                          |
| `--muted`     | `#5a6372` | `#a2a9b4` | Rules under game names, times, "not yet"      |
| `--accent`    | `#1d3fd1` | `#8fa6ff` | Pen blue: Post button, links, the circle      |
| `--on-accent` | `#ffffff` | `#0b1240` | Text on blue                                  |
| `--mine`      | `#edf1ff` | `#1a2140` | Your column's tint                            |
| `--mine-line` | `#1d3fd1` | `#8fa6ff` | Your column's header fill, your card's border |
| `--gold`      | `#1d3fd1` | `#8fa6ff` | 1st: the circle and the "1st" text            |
| `--silver`    | `#14171c` | `#eef0f3` | 2nd and 3rd: plain text, semibold             |
| `--bronze`    | `#14171c` | `#eef0f3` | Same as silver (only the winner is marked)    |
| `--fail`      | `#b3261e` | `#ff8f86` | X/6 and "fail"                                |

### Type scale

28 / 700 group name and game title, 24 / 700 score in a detail card, 20 / 700 score in a grid cell, 17 / 700 "Today" and Post, 15–16 / 600 game names and people, 13–14 / 400 muted text, 12 / 600 place under a score.

### Shapes

- 10px corners on the scorecard box, cards and the Post button. 8px on small buttons and inputs. 6px on the "+ Add" box, thumbnails and the pasted result. 16px on the top corners of the sheet.
- The grid has real ruled lines in both directions, with a double-weight line after the game column, like a scorecard. No shadows.

### How things are drawn

- **Places:** "1st" in blue, and the winning score has a blue pen circle drawn slightly askew around it. "2nd", "=2nd" and "3rd" are plain semibold. 4th and lower are lighter grey.
- **Fail:** "X/6" in red, and under it "4th" with "fail" in red italics.
- **You column:** the header cell is filled solid blue with "Maya (you)" in white, and the cells below have a faint blue tint. Column heads show names only, with no letter circles.
- **Empty "+ Add":** a small solid-outlined blue box, 44px tall, like a box waiting to be filled in.
- **Day bar:** a plain line, **Today** Fri, Dec 18, with two square back and forward buttons on the right. No pill.
- **Post button:** a full-width blue button with a 10px radius, on a plain bar with a thin line above it. No glow or fade.
- **Game picker in detail:** text tabs with a blue underline on the current one, instead of pills.

---

## 2. Quiet (feels native)

**In plain words:** It looks like an app Apple or Google made, such as Settings or Health. It uses the phone's own font, a grey background, white sections, thin separators and one blue. Your column is a raised white strip running down the grid, so you can find yourself instantly. It's the calmest and most familiar of the three, and it has no web font to load.

**Font:** the phone's own font: SF Pro on iPhone, Roboto on Android, Segoe UI on Windows (`system-ui`). No download.

### Tokens

| Token         | Light     | Dark      | Used for                                                |
| ------------- | --------- | --------- | ------------------------------------------------------- |
| `--bg`        | `#f2f2f7` | `#000000` | Grouped grey background (iOS style), true black in dark |
| `--surface`   | `#ffffff` | `#1c1c1e` | Cards, your column, text box                            |
| `--surface-2` | `#e9e9ee` | `#2c2c2e` | Letter circles, selected game, close button             |
| `--line`      | `#d1d1d6` | `#38383a` | Separators                                              |
| `--text`      | `#111114` | `#f5f5f7` | Text                                                    |
| `--muted`     | `#5f5f66` | `#a1a1a6` | Secondary text                                          |
| `--accent`    | `#0a63d6` | `#4ca2ff` | Blue: buttons, back link, arrows                        |
| `--on-accent` | `#ffffff` | `#00172e` | Text on blue                                            |
| `--mine`      | `#ffffff` | `#1c1c1e` | Your raised column                                      |
| `--mine-line` | `#0a63d6` | `#4ca2ff` | Outline on your card in detail                          |
| `--gold`      | `#a87b00` | `#e6b422` | Dot next to "1st"                                       |
| `--silver`    | `#86868b` | `#aeaeb2` | Dot next to "2nd"                                       |
| `--bronze`    | `#a5612a` | `#d08850` | Dot next to "3rd"                                       |
| `--fail`      | `#c4251c` | `#ff6961` | X/6 and "fail"                                          |

### Type scale

The iPhone's own sizes: 34 / 700 group name and game title (large title), 22 / 600 score in a detail card, 20 / 600 score in a grid cell, 17 / 600 names, "Today", Post, 15–16 game names and buttons, 13 secondary text and places.

### Shapes

- 12px corners on cards, your column and the Post button. 10px on tinted buttons, inputs and the selected game. 8px on thumbnails. 14px on the top of the sheet, which also has a grabber bar.
- Thin separators between rows only. No boxes or outlines around the grid, and no shadows.

### How things are drawn

- **Places:** written in small text under the score. 1st, 2nd and 3rd get a small gold, silver or bronze dot before the word, and 1st is semibold. 4th and lower are grey with no dot.
- **Fail:** "X/6" in red, and "4th" with "fail" in red beside it.
- **You column:** a white strip with rounded top and bottom that sits above the grey background (in dark mode, dark grey on black). Your letter circle is blue. Everyone else sits on the grey.
- **Empty "+ Add":** a tinted button (light blue fill, blue text), like the native iPhone tinted buttons.
- **Day bar:** like the Calendar app header: blue arrows on each side, **Today** in the middle with the date underneath. No box.
- **Post button:** a full-width blue button with a 12px radius, on a plain bar with a separator above it.
- **Game picker in detail:** plain words, with the current game in a soft grey rounded box.

---

## 3. Tally (bold)

**In plain words:** It's like a tally sheet stuck on the fridge: black ink, big narrow numbers, thick rules, and a yellow highlighter swipe over the winner of each game. It's the loudest and most "brag" of the three. The yellow is used only for winners and the Post button, so it still feels sharp rather than busy.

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

## Notes for building (whichever is picked)

- Only the tokens at the top of `src/styles.css` and the CSS rules change. A few small markup changes are needed: drop the medal emoji in `PlaceBadge`, put "fail" in its own span instead of joining it with " · ", move the note in the detail card onto its own line, and replace the "▾" and "‹ ›" characters with small inline SVG chevrons.
- Scorecard and Tally hide the letter circles in the column heads. The `Avatar` component can stay and be hidden with CSS, or be removed.
- The other screens (welcome, create group, invite, join, profile, Add to Home Screen, Share menu setup) follow the same tokens and corner rules. No separate mockups are needed for those unless the user wants them.
