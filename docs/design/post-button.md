# A lighter way to post

Status: **Confirmed 2026-12-18**: option A, "+ Post" with the pale blue fill and outline. Options B and C were not chosen; their notes are kept for the record. See `decisions.md`.

Mockup: `mockups/post-button.html` (today for comparison, then options A, B and C, each in light and dark at 390 by 780, Tally in Slate blue).

## The problem

The user: "Let's get rid of the post a score button at the bottom of the web app. That makes it too clunky."

Today (`src/screens/GroupGrid.tsx`): a sticky bar at the bottom holds a full-width "+ Post a score" button (56px) and the hint "Paste a result or share it straight from the game". With its padding and heavy rule it takes about 110px, a game and a half. At 390 by 780 you see 5 game rows with it and 7 without it. It stays loud even after you've posted everything.

Posting can't just disappear. On iPhone, the bar is the main way to post: Copy in the game, come back, tap it, and `startPost` in `App.tsx` reads the copied result. iPhone only allows that read inside a tap, so any replacement must be a real button that calls `startPost` directly. The Apple Shortcut and the Android Share Target are optional extras.

## Options

### A. A small "+ Post" button in the top bar, beside your "M" (Recommended)

```
+--------------------------------------+
| Brag Board          [+ Post]  [ M ]  |
| Lunch Crew v                         |
| 5 people          (gear) Group settings |
|======================================|
| <        Today  Fri, Dec 18        > |
```

- The top line is mostly empty, so the button fits even at 375px ("Brag Board" about 85px, "+ Post" 76px, "M" 44px).
- A post belongs to you, not the group (it shows in all your groups), so it sits by your own tile, away from the group name and Group settings. The group-nav layout doesn't change.
- It keeps the Post look people know: the pale blue wash with an ink outline (deep slate in dark mode), 44px tall, narrow bold type. It's the only filled button on the screen, so it's the one bold thing. The rest of the header stays quiet.
- Tapping it does exactly what the bar did: opens the sheet and reads the copied result.
- Your empty cells keep **Play** (decided in `game-links.md`). Custom games, which have no link, say **Post** instead of "+ Add", so posting uses one word everywhere.
- Trade-off: the top right is a stretch one-handed. Posting happens a few times a day, so a stretch is acceptable, and option B adds a target lower down.

### B. A, plus your cell turns from "Play" into "Post" after you tap Play (an add-on)

- The app can't tell whether you played, but it knows you tapped **Play**. For the rest of that day, that cell says **Post** and opens the same sheet. So the loop is: Play, play, Copy, come back, tap the same spot.
- "+ Post" in the top bar stays, for games you opened another way (from your home screen, the NYT app).
- The row is only where you tapped, not a filter: if the copied result is for another game, that game gets posted (as `game-links.md` already says about hints).
- To play again after the swap, the game's own page keeps its "Play Contexto" button.
- Play and Post use the same small ink button; only the word changes, so meaning never relies on colour.
- Remembered on the phone only (local storage, keyed by day and game). It clears itself the next day. Nothing goes to the server.

### C. A small floating "+ Post" button, bottom right (not recommended)

- Easiest to reach with a thumb and keeps the grid full height.
- It always covers part of the board (frame C1 outlines the hidden cells), and scrolling sideways just moves the problem onto someone else's cells. It's also the most stock-app look of the three, which the user has turned down before.

### Dropped before the mockup

- **Both "Play" and "Post" in your cell:** two 44px buttons don't fit in an 82 by 70px cell without widening your column.
- **Tapping your column header to post:** nothing says it does that; hard to find is the complaint group-nav just fixed.
- **"+ Post" on the "5 people / Group settings" line:** it fits, but it would put a personal action with group things.
- **An icon-only round "+":** doesn't say what it does.

## Review against the brief

| Check                        | A                    | A + B                    | C                         |
| ---------------------------- | -------------------- | ------------------------ | ------------------------- |
| Bar gone, rows visible       | 7 (was 5)            | 7                        | 7, two partly covered     |
| One tap from the grid        | Yes                  | Yes, in two places       | Yes                       |
| Findable without learning    | Yes, worded          | Yes, worded              | Yes, worded               |
| One control, one job         | Yes                  | Yes, the word says which | Yes                       |
| Quiet header, one bold thing | Yes: one filled chip | Yes                      | Bold thing floats on grid |
| One-handed                   | Stretch to top right | Cell is in reach         | Best                      |
| Build cost                   | Small                | Small, plus a local flag | Small                     |

**Recommended: A, with B as an add-on.** A alone fully replaces the bar. B makes the common loop (Play, Copy, come back) a tap on the same spot and costs little.

## Settled points (not taste)

- Every way to post calls `startPost` directly in the tap, so the iPhone clipboard read still works.
- Accessible names contain the visible word (WCAG 2.5.3): the top button is named "Post a score" (visible "+ Post"); a cell's Post is "Post your Contexto score".
- Tap targets: the top button and cell buttons are 44px tall; the top button is at least 76px wide.
- Contrast uses existing tokens: on-wash `#1f3147` on wash `#d7e3f0` is about 11:1; dark `#e2ebf5` on `#33475e` is about 8:1.
- The bar's hint "Paste a result or share it straight from the game" goes. New people still get the steps in the sheet's placeholder ("Tap Share or Copy in the game, then paste here"). Until your first post, the note under the grid reads "Played? Tap Copy in the game, then **+ Post**." and goes back to the usual note after.
- The post sheet itself doesn't change. Its title stays "Post a score".
- Past days: "+ Post" still posts for today (posting rules unchanged). Your cells on past days show "didn't play" as now.

## Copy that changes elsewhere (once picked)

- `src/screens/GroupGrid.tsx`: remove the `postbar` block; add the top button; custom-game cells say "Post" instead of "+ Add" (and the `PlayOrAdd` comment).
- `src/screens/ShareMenuSetup.tsx:211`: "You can always post in the app too: Copy in the game, then **+ Post a score**." becomes "... then tap **+ Post** at the top of the board." (C: "... at the bottom right.")
- `src/styles.css`: `.postbar` goes. Keep `.post-hint`, which the sheet's Share menu hint still uses.
- Tests that find the button by name "+ Post a score": `src/App.test.tsx`, `src/App.clipboard.test.tsx`, `src/screens/ShareMenuSetup.test.tsx` (name becomes "Post a score").
- `CLAUDE.md` line 9 ("then "+ Post a score" reads the copied result").
- Docs: `group-grid.md` item 5, `iphone-shortcut.md` (lines 23 and 68), `mockups/iphone-shortcut.html` line 214. The older `decisions.md` entries that name "+ Post a score" (iPhone posting, game links) get a "replaced by" note when this is confirmed.

## Decisions (answered 2026-12-18)

1. Posting lives on the top line, beside the M tile (A). Not floating (C), and not on the profile.
2. Your cell keeps "Play" all day (no B).
3. The button says "+ Post".
4. It has the pale blue fill and outline of the old bar.
