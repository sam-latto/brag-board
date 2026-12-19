# Group grid (main screen)

Status: **Proposed**. Nothing here is confirmed yet. See `decisions.md`.

Mockups (one per visual direction, all 390px wide, light/dark toggle at the top of each):

| Direction     | File                             | Feel                                                                                                                                 |
| ------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| A. Scoreboard | `mockups/grid-a-scoreboard.html` | Dark-first stadium scoreboard. Navy, heavy tabular numbers, lime accent, medal pills. Most "brag".                                   |
| B. Newsprint  | `mockups/grid-b-newsprint.html`  | Light-first newspaper puzzle page. Cream paper, Georgia serif, hairline rules, one ink-red accent, no emoji. Calmest, most grown-up. |
| C. Pop        | `mockups/grid-c-pop.html`        | Light-first, playful and rounded. Purple accent, a colour tile per game, colourful avatars, filled medal pills. Most "game-like".    |

All three use system fonts and CSS only, and all three support light and dark mode. **Proposed:** follow the phone's system setting, with a manual override in settings.

## Layout, top to bottom

1. **Header**: brand + profile button (44px).
2. **Group switcher**: the group name is the button. Tapping opens a list of your groups (name + member count, current one marked) and "+ Create or join a group" at the bottom. Mockups use a plain `<details>` dropdown; the real one could be a bottom sheet.
3. **Day bar**: `‹  Today · Thu, Dec 17  ›`. Back goes to earlier days; forward is disabled on today. When viewing a past day the label shows the date and a "Back to today" shortcut. **Proposed:** tapping the date label opens a calendar picker.
4. **Grid** (a real `<table>` for screen readers):
   - Columns = members. "You" is always the first column and is highlighted (tint + outline, plus the word "you", not colour alone). Other members are ordered **Proposed:** alphabetically, so columns don't jump around day to day.
   - Rows = the group's games, in the order the group set. Each row header shows the game name and how it scores ("Fewest guesses", "Fastest time", "Highest, of 300"), so ranking is never a mystery.
   - The game column is sticky on the left; members scroll sideways. A note under the grid says "Swipe sideways for more people".
   - Tapping a row opens that game's detail view for the day (see `game-detail.md`).
5. **Post a score**: a small **+ Post** button on the top line beside your tile (the full-width bottom bar was replaced 2026-12-18, see `post-button.md`), plus a "Play" button in your own empty cells for today, which opens the game itself ("Post" for a game with no link).

## Cell contents

Each cell has two lines: the score (large, tabular numbers) and the place (small pill).

| Case                | Score line                                            | Place line                                                                                   |
| ------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Normal              | `4/6`, `0:34`, `295`, `186/300`, `365 km`, `24`       | `1st`, `2nd`, `3rd` with medal (or star in B), `4th`...                                      |
| Tie                 | same score                                            | `T2nd`; screen readers hear "T2nd (tied)". The next place is skipped (1st, T2nd, T2nd, 4th). |
| Wordle fail         | `X/6` in the fail colour (A, C) or struck through (B) | `4th · fail`: ranked below everyone who solved                                               |
| Contexto give-up    | `Gave up`                                             | ranked below everyone who solved                                                             |
| Hard mode           | `4/6*` (the `*` from the share text is kept)          | ties with a normal `4/6` (**Proposed**; hard mode is not a tiebreaker)                       |
| Not posted (others) | `—`                                                   | "not yet"                                                                                    |
| Not posted (you)    | "Play" link to the game (44px tall); "Post" if none   |                                                                                              |

Score formatting to fit a ~78px column: the "out of" part is shown small (`186`<small>`/300`</small>), and Farflung drops "/500" from the cell (`365 km`) because the row header already says "of 500 km".

Colour is never the only signal: places are always written as text (1st, T2nd), fails say "fail" or "Gave up", and "you" is labelled.

## Scaling from 2 to 10 members

- 2 to 3 members: columns stretch to fill the width; no scrolling.
- 4+ members: columns stay at ~78px and the grid scrolls sideways with the game column pinned. On 390px about 3.5 member columns are visible, so the half-cut column hints that there is more.
- 7 games fit on screen without vertical scrolling; with more games the page scrolls and the member header row should become sticky too (not shown in mockups).

## Sample data used in the mockups

Group "Lunch Crew", Thursday Dec 17, members Maya (you), Jonas, Priya, Leo, Ana. Other groups: Family (4), Book Club (6). Scores follow the real formats in `fixtures/shares/`.

## Open questions (not yet asked)

- Should a game with nobody posted yet still show a row? (Proposed: yes, with all "not yet".)
- Should the grid show a "day's winner" summary anywhere? Not in scope now; no combined points per product rules.
