# Game detail (tap a game row)

Status: **Proposed**. Mockup: `mockups/game-detail.html` (drawn in Direction A, Scoreboard; it would be restyled to whichever direction is chosen). The back link returns to `grid-a-scoreboard.html`.

## What it shows

Tapping a game row in the group grid opens that game's results for the group and the day shown in the grid.

- **Top**: back to the group, the game name, how it scores, and "4 of 5 posted".
- **Game chips**: a sideways strip of the group's games to jump to another game without going back.
- **Day bar**: same as the grid, so you can step through earlier days for this game.
- **Ranked list of cards**, best first. Each card has:
  - place pill (`1st`, `T2nd`, `4th`), name, posting time, and score;
  - notes like "hard mode" or "did not solve" written out in words;
  - the **full shared result exactly as pasted** (Wordle grid, Krillion emoji line, PaintSwirl colour scores, Closest2thePin NFL/NBA/MLB lines, Farflung rarity line, Contexto counts);
  - a **screenshot thumbnail** if they attached one. Tapping opens it full screen with a Close button (in the mockup, tap Jonas's or Priya's "Photo").
- **Your card** is outlined like your grid column. If you haven't attached a screenshot it shows "+ Add a screenshot".
- **Not posted yet**: names listed at the bottom.

## Safety rules (must follow when building)

- Shared text is untrusted. It is rendered **as text only** (React text node / `textContent`) inside a `pre` with `white-space: pre-wrap`, never through `innerHTML` or `dangerouslySetInnerHTML`, and never parsed as Markdown.
- **Proposed:** links inside shared text (for example the Farflung or PaintSwirl URL) are shown as plain text, not made clickable.
- **Proposed:** cap stored shared text (for example 1,000 characters and 20 lines) and wrap long lines with `overflow-wrap: anywhere`.
- Screenshots are images only (JPEG/PNG/WebP/HEIC converted), size-limited, stripped of location data, and visible only to members of groups that person shares with you (Supabase storage behind the same group RLS).

## Posting: optional screenshot step

Posting a score becomes: share or paste, confirm the detected score, then an optional "Add a screenshot" step (pick from photos or skip), then done. Skip is the default so posting still takes seconds. A screenshot can also be added later from your card here. The full posting screen is a later design run (`post-score.md`).

## Spoilers

A Wordle or Contexto screenshot can show the answer, and a Farflung screenshot shows the places. That's a real taste and product question, so it's in "Decisions for the user" rather than decided here.

## Notes from the mockup

- Emoji squares inside a monospace block look slightly uneven on some systems. Using the system font for the board lines (not monospace) may look better. Check on real phones.
