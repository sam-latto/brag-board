# Add a game to a group

Status: **Decided 2026-12-18**, see `decisions.md`.

Mockup: `mockups/add-game.html` (14 frames at 375px, Tally in Slate blue, light and dark).

## The flow

1. **Way in** (open decision, frames 1 to 3). Recommended: a quiet "+ Add a game" line under the last game row on the grid, with the group's game count on the right (frame 1).
2. **Pick from the library** (frame 4). This is the create-group picker with a search by name, "Built-in" and "Added by other groups" sections. The differences:
   - Games already in the group show a filled grey tick and the words "In group". They can't be unticked here (removing games isn't part of this design).
   - Newly ticked games say "Adding". The line above the list says "2 picked" and "7 of 50 in the group".
   - The button names the count: "Add 2 games". It's disabled with nothing ticked.
   - At 50 games, a note says so and unticked games can't be ticked (frame 14). If ticking would go past 50, the extra ticks are refused with the same note.
3. **"+ Add a game that isn't listed"** opens the new-game flow (frames 5 to 8). The same flow replaces the "Coming soon" hint in create-group.

## New game: paste and tap

**Step 1, paste** (frame 5). One text box and a Paste button. On Next:

- If `suggestMatchText` returns null, show "This game can't be added" with a plain reason and what to try (frame 11). Next stays off.
- If any library game already reads the paste (built-in parsers and saved custom rules), show "That's Wordle" with "Add Wordle to Lunch Crew", or "it's already in Lunch Crew" (frame 12). This stops duplicate games in the shared library.
- Otherwise go to step 2.

**Step 2, tap the numbers** (frames 6, 7). The pasted text is shown as it was pasted. Every number from `findNumbers` becomes a button in reading order, and everything between the numbers is plain text.

- The first prompt is "Tap the score". After a tap, that number fills with ink and gains the word "score", and the prompt becomes "Now tap the puzzle number".
- The puzzle number gets the pale wash and the word "puzzle". "No puzzle number: use the date" is a checkbox that clears the puzzle pick.
- A list under the text says "Score 27" and "Puzzle number 1,042" in words, so colour is never the only signal.
- Tapping a picked number again clears it. The score and the puzzle can't be the same number.
- Next moves on once there's a score and either a puzzle number or "use the date". Before that it can still be tapped, and says what's missing (changed 2026-12-23: a greyed-out Next didn't explain that "use the date" still needs a score).

**Step 3, name and rules** (frame 8).

- Name: 1 to 40 characters, with a counter. It's prefilled from `suggestMatchText`, with the trailing symbols and spaces trimmed ("Quordle #" becomes "Quordle").
- "Which score wins?" offers "Lower is better" and "Higher is better". Neither is pre-picked.
- The preview is one sentence ("Quordle: score 27, lower wins", puzzle 1,042 or "puzzle: the date") and a one-row grid sample showing the rule line and a winner.
- Small print: the match text in quotes, that the game goes into the shared library for every group, and that it can't be changed later (as `backend-requirements.md` says).
- The button says "Add Quordle". It saves the rule to the library, then goes to the finish (open decision: frame 9 or 10).

In the grid, a custom game has no web link, so your empty cell keeps "+ Add" (frame 10), as already decided. (Now "Post": see `post-button.md`.)

## Settled points (not matters of taste)

- **Plain text only.** The sample is split at each number's `start`. Each piece is a React text node, and each number is a `<button>` whose label is the number's text. Never use `dangerouslySetInnerHTML`. Cap the sample at the same length as a posted result.
- **Only the stored rule matters.** We save `matchText`, `scoreIndex`, `puzzleIndex`, `direction` and `name` as plain data. Nothing typed becomes a pattern.
- **Screen readers.** Each number button reads e.g. "27, number 6 of 6", and once picked, "27, the score" with `aria-pressed`. The prompt is a live region.
- **Tap targets.** Number buttons are at least 44 by 44px. Lines with numbers grow taller to fit them, and lines without numbers stay compact.
- **Same name.** If a library game already has the same name (ignoring capitals), step 3 says "There's already a game called Quordle. Pick it from the list, or use a different name." It offers a link back to the list.
- **Errors in words.** "This game can't be added" (no name before the first number) gives the reason in one sentence.

## Notes for building

- **Keycap digits.** Some games share emoji such as 6️⃣. `findNumbers` sees the 6, and splitting there would break the emoji in two. Either skip digits followed by U+FE0F or U+20E3, or make the whole keycap one button. Worth a test with a real sample.
- **Many numbers.** `findNumbers` stops at 200. A long sample with dozens of numbers will be tall, but it scrolls, and that's acceptable.
- **Store actions.** This needs `addGamesToGroup(groupId, gameIds)` (the 50 limit and membership are checked in the database) and `addCustomGame(rule)`, which returns the new id. Create-group keeps its own list of ticked games, and a new custom game joins it.
- **The Shortcut.** `/api/share` needs the custom rules once these exist (see `iphone-shortcut.md`).

## Open decisions

See the final section of the designer's run. In short:

- Who may add games (frames 4 and 13).
- Where the way in lives (frames 1 to 3).
- How it finishes (frames 9 and 10).
- Wording (frame 14).
