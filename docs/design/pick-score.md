# Picking the score when you add a game

Status: **Option A confirmed and built** (2026-12-23). It replaces step 2 of `add-game.md` (frames 6 and 7) and the preview in step 3 (frame 8).

Mockup: `mockups/pick-score.html` (10 frames at 375px, light and dark).

## Why

The app's owner pasted a real Chainle result, ticked "No puzzle number: use the date", and never picked a score. The screen asked for two things at once, the order of taps decided what each one meant, "puzzle number" was jargon, and the checkbox looked like the main action.

## Three options for step 2

- **A. Pick from a list (recommended, frame 1).** "Which number is your score?" Each number is a large radio choice, shown with the words around it. Nothing is picked in advance.
- **B. The app guesses (frame 2).** "Is 2,953 your score?" It's one tap when right, but a wrong guess is easy to accept and can't be fixed after saving. "No" needs A's list anyway.
- **C. Type your score (frame 3).** The app finds what you typed in the result. It suits long results, but needs the keyboard, and a repeated number needs a second question.

## How option A works

1. **Step 1, paste:** unchanged, except its hint says "Next you'll pick your score."
2. **Step 2, one question** (frames 1, 4). Choices are in reading order, then "None of these". The likely puzzle number stays in the list with "Looks like the puzzle number", in case the guess is wrong. Next with nothing picked says "Pick your score first. If it isn't listed, choose None of these."
3. **Step 3, name and rules** (frame 5). "Check these" replaces the preview: the score and the puzzle, each with **Change**. The puzzle line gives a test: "126. The next one should say 127."
4. **Changing the puzzle** (frame 6) opens a sheet with the other whole numbers and "No puzzle number".

It stays three steps. Merging 2 and 3 would put several questions back on one screen.

## Guessing the puzzle number

When unsure, use the date. The two mistakes aren't equal:

- **Date used, though there was a puzzle number:** still one score a day. Only yesterday's result posted today lands on the wrong day.
- **Wrong number used:** the app says "You already posted" whenever that number repeats. If it never changes, nobody can post the game a second time.

A number is the guess only if all of these are true:

1. It comes straight after `#`, `№`, `Nº` or `No.` on the line the match text comes from, or straight after the word "Puzzle" (with or without one of those marks) on any line. Capitals and spaces don't matter.
2. It's a whole number: not a time, a decimal or a percentage.
3. It isn't in a date or a link, or either side of "3/6" or "3 of 6".
4. It isn't the number picked as the score.

"Puzzle" with no mark counts only if nothing but punctuation follows the number, because "Puzzle 500 pieces" and "Puzzle 5x5" never change. Places in the standings ("ranked #4", "#1st") don't count either.

If no number fits, or two different ones do, use the date. A plain number after the name ("Wordle 2,007") isn't guessed, because it could be the score ("Tile Trail 1,310").

By reading the samples in `fixtures/shares/`, this should find Connections 1291, Farflung 74, Jinxed 57, Karman 78, Krillion 155, PaintSwirl 21 and Strands 1025. Wordle, Contexto, NYT Mini and Closest2thePin should get the date.

If someone changes the puzzle by hand, keep their choice unless they then pick that number as the score. In that case, guess again.

## Edge cases

| Case                               | What happens                                                                                                                      |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Many numbers (frame 7)             | Numbers in dates and links, and the total in "268/500", go under "6 more numbers". Everything else is listed. Next stays in view. |
| Only those numbers                 | They're listed straight away, with no "more" link.                                                                                |
| One number (frame 10)              | The same screen. It's never picked in advance: it's often the puzzle number.                                                      |
| A time (frame 9)                   | 1:05 is one choice. "2m 14s" is read as two numbers, so those choices add "Only part of the time".                                |
| "3/6" (frame 9)                    | The choice is 3, as the board will show it.                                                                                       |
| Score only in emoji (frame 10)     | "None of these" explains that the game can't be added, and offers "Paste a different result".                                     |
| Repeated numbers (frame 7)         | The words around each one tell them apart. If they're on the same line, add "1st 40 on this line".                                |
| A number alone on its line         | Show the line above: "Under “Krillion #155”".                                                                                     |
| Long result                        | Over 6 lines, show 4 and "Show all 9 lines". A long line is trimmed around the number with "…", never through an emoji.           |
| Score is the guessed puzzle number | The puzzle becomes the date, and step 3 says so.                                                                                  |

## Accessibility

- A real radio group, named by the question. Each choice reads its number, its words and any note. Arrow keys move between choices.
- Picked is shown by a filled dot, a thicker border and "Your score".
- Choices are at least 64px tall, and links and buttons at least 44px.
- The "None of these" message is a live region. The missing-pick message is an alert, and focus moves to the first choice.

## Build note

- **No database change.** Still save `matchText`, `scoreIndex` and `puzzleIndex` or null. Choices keep their index from `findNumbers`, even when they're moved under "more".
- Add two pure functions beside `findNumbers`: one that guesses the puzzle index, and one that returns each number's surrounding words and whether it's in a date, link or total. Use fixed patterns only. Test both on every file in `fixtures/shares/` and on the Chainle result.
- In `NewGameFlow.tsx`, replace `TapNumbers` with the list. Drop `useDate` and the tap order. Keep "the user changed the puzzle" separate from the guess.
- Step 3 keeps reading the sample with `customGame(...).parse`, so the check shows what will really be saved.
- Show all pasted text as React text nodes, including the surrounding words.

## Known limits, not changed here

- **A failed "X/6" is misread.** The X isn't a number, so the app would read the 6 as the score, or a later number. Games people add have no way to record a fail.
- **A score's position must stay the same.** If a game shows more numbers on some days, the wrong one can be read. Asking for a second sample result would catch this. That's an extra, not included.
