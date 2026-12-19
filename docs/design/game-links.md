# Links to the games

Status: **Decided 2026-12-18**, see `decisions.md`. The user chose a "Play" button in your own empty cell for today (in place of "+ Add") and the frame 3 button on the game page, with no icon. Options A (grid arrows) and C (Post sheet line) and both arrow icons were not chosen; the notes below on them are kept for the record. Since 2026-12-18, "+ Post a score" is "+ Post" on the top line and custom games say "Post" instead of "+ Add" (see `post-button.md`).

Mockup: `mockups/game-links.html` (six frames at 375px, in Tally / Slate blue, light and dark).

## The idea

People open Brag Board, see who has played, and then go hunting for the game. A link straight to each built-in game saves that search. The leaderboard stays the main thing on screen, so the links are quiet: ink colour, no wash, no new colours.

Built-in games link to the `url` in `src/games/builtins.ts`. Custom games added by groups have no link (frames 1 and 2 show a custom "Quordle" row with no arrow).

## Options (can be combined)

| Option | Where                                                   | Frames | Good                                                    | Cost                                                                                                                                                       |
| ------ | ------------------------------------------------------- | ------ | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A      | A small arrow beside each game name on the grid         | 1, 2   | One tap from the main screen                            | The sticky game column gets about 36px wider: at 375px you see about 2½ people before scrolling, instead of almost 3. Seven more icons on the hero screen. |
| B1     | An outlined "Play Wordle" button opposite the back link | 3      | Always fits, even "Closest2thePin". Clear button.       | Two taps from the grid (row, then Play).                                                                                                                   |
| B2     | An underlined "Play Wordle" link under the rule line    | 4      | Quieter, sits with the title                            | Pushes the results down one line (44px).                                                                                                                   |
| C      | "Not played yet? Play PaintSwirl" in the Post sheet     | 5      | Fits the flow: open, play, Copy, come back, Paste, Post | Only when the sheet was opened from that game's "+ Add".                                                                                                   |

### Why A is shaped the way it is

The game column is sticky and narrow. The longest name, "Closest2thePin", is one word and can't wrap, and the rule line is just as wide. So the arrow can't go after the name or under it without widening the column. It sits in its own strip on the right of the cell: 36px wide and the full 70px row tall, with a thin rule separating it from the name. Its tap area meets WCAG 2.2's 24px minimum and the full row height, but it's narrower than our usual 44px. That's the trade-off for not widening the column more.

### Why B1 sits in the top bar, not beside the title

The title is 44px tall in the narrow width. "Closest2thePin" at that size fills most of the 343px line, so a button beside it would wrap or squash. The top bar has the back link on the left and empty space on the right, which works for every name.

### C: only when the game is known

The general "+ Post a score" sheet doesn't know the game until something is pasted, so it shows no link. Listing all seven games there would clutter the quickest path in the app. The "+ Add" button in your own cell does know the game (today it just opens the same sheet), so:

- "+ Add" passes its game to the sheet. The sheet shows the line only while the box is empty and the sheet was opened for a specific built-in game.
- The line disappears as soon as a result is pasted. If the pasted result is for a different game, it's posted as usual: the game passed in is only a hint and changes nothing about posting.
- After playing, the person comes back and taps **Paste**. On iPhone, reading the clipboard needs a tap, so the sheet does not try to read it by itself when the app comes back into view.

## Settled points (technical, accessibility)

These aren't matters of taste, so they're settled here:

- **Real links.** Each is an `<a href target="_blank" rel="noopener noreferrer">`, so long-press shows the address and "Open in…" as people expect. `noreferrer` means the game doesn't learn which Brag Board page sent the person. No tracking or account details are added to the address.
- **Only built-in addresses.** The address comes only from `BUILTIN_GAMES` in code, never from data a group or a person typed. A custom game has no `url` and shows no link. If custom games get links one day, that needs its own design: https only, the site's name shown before leaving, and a check by `tester`.
- **What screen readers hear.** The visible words are "Play Wordle". A hidden suffix adds ", opens outside Brag Board". This is more accurate than "opens in a new tab": from the home-screen app it opens Safari or the NYT Games app, not a tab. The icon-only arrow in A uses `aria-label="Play Wordle, opens outside Brag Board"`. The arrow itself is `aria-hidden`.
- **Grid (A): separate from the row.** The row's tap opens the detail. The arrow link calls `stopPropagation()` on click, as "+ Add" already does, so it never also opens the detail. The link sits next to the name button, not inside it, because a link inside a button isn't valid. Keyboard order: name button, then its arrow.
- **Contrast.** The links use the ink (`--accent`) or text colour: about 9:1 on white in light mode and 10:1 or better in dark. The arrow in A uses `--muted` (about 6:1 light, 7:1 dark), which is more than the 3:1 needed for icons. Focus uses the existing 2px ink outline.
- **Signposting.** Every link carries the outward arrow next to its words, so leaving the app never comes as a surprise. Nothing else in Brag Board uses that arrow.
- **Days.** The link always opens the game itself, which shows today's puzzle. The links show on every day of the day bar, since they don't change with it.

## What happens when you tap it

- **iPhone, home-screen app:** the game opens in Safari, or in an in-app Safari view. Wordle and the Mini may open the NYT Games app instead, if it's installed. To come back, people use the "◀ Brag Board" shortcut that iPhone usually shows at the top left, or switch apps. Brag Board is still where they left it.
- **Android, installed app:** opens in Chrome (or the NYT Games app). Back returns to Brag Board.
- **In a browser:** opens a new tab.

## Building it (once picked)

- Add an `ExternalIcon` to `src/components/Icons.tsx`, drawn with the same `STROKE` as the chevrons (square ends, 2.5px).
- A small `GameLink` component that takes a game and returns nothing when the game has no `url`, so custom games are covered in one place.
- Option C: `onPost` takes an optional game id from "+ Add", and `PostScoreSheet` takes an optional `forGameId` prop.
