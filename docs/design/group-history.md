# Group history: average places and records

Status: **Confirmed 2026-12-27 and built**, see `decisions.md`. The grid is option B, average and wins (frame 2).

Mockup: `mockups/group-history.html` (14 frames at 390px, Tally in Slate blue, light and dark). Frames 1 to 4 are the grids to choose from.

## Confirmed

- **The way in:** a clock and "History" at the end of the day bar, on the board and on a game's page (frames 5, 8). A solid "‹ Scores" button in the same spot goes back (moved there 2026-12-30).
- **The layout:** a grid like the board, people across and games down, with each game's record and its holder's name.
- **The big number** is that person's average place, or their average score: two buttons above the grid switch between them (added 2026-12-29, see `decisions.md`). What follows describes average place.
- **An average needs 3 days.** In All time, being marked best needs 15.
- **Only one person played:** not a win. The score can still be a record.
- **Equal records** are shared.
- **Connections and Strands** show no record, on the grid or the game's page (frame 7).

## A calmer grid (frames 1 to 4; the user chose B)

The user likes the grid layout but found each cell too cluttered. A cell held up to eight things: the average, "avg", a 1 2 3 key, a line, three counts and the wash.

- **A. Average only (frame 1).** One number. The 1st, 2nd and 3rd counts are on the game's page.
- **B. Average and wins (frame 2). Chosen.** "9 wins" under the average.
- **C. Average and one quiet line (frame 3).** The three counts, evenly spaced, with no key in the cell.
- **D. One number, you choose which (frame 4).** Average place, 1st, 2nd or 3rd, from a row above the grid. The wash marks the best in whichever is showing.

Calmer in all four:

- "Average place" is said once, above the grid, in one short line.
- No tint down your own column. Your name keeps its solid tab and "(you)".
- The record is one small grey line, "2/6 Priya", and the column heading says "Game, record". Two holders are both named if they fit, otherwise "Maya +1". A long name is cut short, with the full name on the game's page.
- Numbers other than the best are a lighter weight.

**The best has no word now.** What shows it without colour is the much heavier number, which is also the lowest in its row. The slanted wash is extra. Screen readers hear "best". The app's own font must load for the weights to differ clearly, so check this on a real phone.

## How average place works

- **The sum:** the person's places on the days that count, divided by the number of those days. Shown to one decimal.
- **Days that count:** finished days, up to yesterday, when at least two people in the group played and at least one of them finished.
- **Ties and fails** use the place from `rank.ts`. Two people at T1st both get 1, and the next gets 3. A fail on a two-person day is a 2nd.
- **Everyone failed:** `rank.ts` would call them all T1st, so the day is left out. Its cells say only "fail".
- **Fewer than 3 days:** a dash, read as "no average yet". The mockups show the first version, a count ("4 days") and a 5 day wait, which Sam didn't like. No scores at all: the same dash, read as "didn't play".
- **Level:** people whose averages look the same to one decimal are all marked best. At least two people must have an average.
- **All time** needs 15 days for best only once it covers more than 30 days. Before that, 3 is enough.

One thing to know: a place depends on how many people played, so someone who mostly plays on quiet days gets a better average.

## Records

- Always all time, whichever range is showing. A record counts as soon as it's posted.
- A fail is never a record.
- No record line until the group has 3 finished scores in the game.
- Everyone who shares a record is counted: two names if they fit, otherwise "Ana +2". The game's page names them all.

## One game's history (frames 6, 7)

1. **Record,** on one line with the holder and day. Tapping it opens that day.
2. **Averages:** a row per person with average, 1st, 2nd and 3rd. Lowest average first, then most 1sts. People with too few days come last.
3. **Day by day:** days down, people across, newest first, with the board's scores and places. A day only one person played says "only one". Tapping a day opens the existing game page on that day (frame 8), and Back returns to the same spot.

Days nobody played are left out. The list starts with 14 days, and "Show earlier days" adds 14 more. At the end of the last 30 days, the button becomes "See all time".

## Time range

- **All time** first, with one link to **Last 30 days** (changed 2026-12-30; frame 9 shows it the other way round). A group with 30 days of history or less only has All time.
- The choice carries over between the group and its games until the app is closed. The app always opens on Scores.
- On a past day, the day bar reads "Thursday Nov 19", without repeating the weekday, to leave room for History.

## Who counts

- **Someone who joined later:** scores count from 14 days before they joined, for averages and records. A line under the days says so (frame 7).
- **A game added later:** the same, from 14 days before the group added it. A game that's removed and added back keeps its first date.
- **Someone removed, or who left:** their scores go. Past places are worked out again, and a record they held passes to the next best.
- **Someone who rejoins:** counts from 14 days before they rejoined, because the join date is reset.

The daily board doesn't change: it still says "1st" when only one person has played.

## Other states

- **New group** (frame 10): days so far instead of averages. On the first day: "No history yet. Today's finishes show up here tomorrow."
- **2 people** (frame 11): fills the width. The game's page leaves out 3rd.
- **10 people** (frame 12): swipe sideways, with the game column pinned.
- **Loading** (frame 13) and **couldn't load** (frame 14): Scores still works.

## Accessibility

- Every tap target is at least 44px tall. Grid rows are 72px.
- Grids are real tables with row and column headings. Screen readers hear "Record 2/6, Priya" for the grey line.
- "Only one", "fail" and every daily place are written.
- Names, game names and results are shown as text, never HTML.

## Notes for building

- **Work out averages and records in the database.** All-time posts soon pass Supabase's usual 1,000-row limit for one request. One function can return each person's totals and the record posts, and another can return one game's posts 14 days at a time. Both must check that the caller is in the group.
- **Compare averages after rounding,** so two people showing 2.0 are both best.
- **Keep places the same in both.** Test the database's places against `rank.ts`, including ties, fails, everyone failing, and both directions.
- **Load the shared text for the posts shown.** Scores are displayed by re-reading it ("4/6", "16 mi").
- **Date when a game joined a group.** `group_games` has no such column, so this needs a migration. Existing rows can use the group's start date, which is a guess for games added later.
- **The 14 day limits.** The app loads 14 days, and `DayBar` stops there. A day opened from history needs its own posts and screenshots, and arrows that go further back.
- **Names on a long day list.** Not built: keeping the heading row in view needs a copy that scrolls sideways with the grid.
- Sam would need to apply the migration.

## Smaller choices, as drawn

Built as drawn unless the user says otherwise: the words "only one" and "4 days", records always being all time, and 3 scores before a record shows.

## Not included

Streaks, charts, an alert for a new record, and a calendar to jump to a date.
