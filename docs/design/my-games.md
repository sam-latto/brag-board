# My games: a page that's just yours

Status: **Confirmed and built 2026-12-23.** The confirmed choices are in `decisions.md`: the page itself, the day grid (frame 1), keeping the Welcome screen (frame 6) and offering to post the pasted result (frame 8). The smaller choices at the end were built as drawn.

Mockup: `mockups/my-games.html` (12 frames at 375px, Tally in Slate blue, light and dark).

## Why

Someone who finds a fun game can only add it through a group today. If none of their groups play a game, its scores show on no board. My games gives everyone, existing accounts included, one place for every game they play, with or without a group.

It's a page, not a group: it has no invite, people, places or leaving. A real group made at sign-up would start empty, need each game added twice, carry an invite code and people list nobody needs, and count towards "3 groups play it".

## What this changes in `decisions.md`

The user agreed to these on 2026-12-23:

- **2026-12-21, no "My games" section on the profile** (listing which groups lack each game was too many words). The profile stays as it is. The list lives on its own page, shows scores, and never says which groups lack a game.
- **2026-12-21, adding games stays in Group settings.** There's still no way to add one from the profile, but My games becomes a second place to do it.
- **2026-12-17, with no groups the welcome screen shows Create and Join.** That stays, with a "Play on my own for now" link added (frame 6).
- **2026-12-18, the group menu lists your groups.** It also lists My games.

## The page (frames 1 to 3)

- **Header:** the same top line and name menu as the board. "6 games" replaces "5 people", and **+ Add a game** replaces Group settings.
- **Games:** every game you've posted, plus any you've added here, minus ones you've removed. The order is the app's own game order, with games people added last, so rows don't move when you post.
- **Today:** your empty cell says **Play**, or **Post** for a game with no link, as on the board.
- **No places.** Scores are written as on the board, with "fail" and "Gave up" in words.
- **Best:** once a game has 3 scores, the best of the last 14 days gets the wash and the word "best". Equal bests are all marked. A fail is never best.

Three ways to show scores over time. **A is confirmed.**

- **A. Day grid (confirmed).** Looks and works like the board, with exact scores whatever the game counts. Earlier days need a sideways swipe.
- **B. List.** No sideways swipe, but it's taller and shows only five past days.
- **C. Small bars.** Two weeks at a glance, but "taller is better" has to be learned for lowest-wins games, and past scores are hidden until you tap.

## The group menu (frame 4)

My games comes after the groups, set apart by a line, with "Just you" or "✓ Showing now". The app still opens on a group's board for anyone in a group.

## No groups yet (frames 5, 6)

- **Frame 6 (confirmed):** keep the Welcome screen, with a "Play on my own for now" link. It opens My games as in frame 5, without the two cards.
- **Frame 5 (not chosen):** start on My games, with how to post, a link to suggested games, and the Create and Join cards.
- Either way, an invite link still opens Join.

## Adding a game without a group (frames 7 to 9)

- The same three steps as `add-game.md`. "Back" from step 1 goes to My games.
- If the paste is from a game in the library, step 1 offers "Add Quordle to My games", or says it's already there.
- Step 3's small print becomes a notice: only the link can be changed later, any group can pick it, and your name isn't shown with it (the database hides who added a game).
- **Finish (confirmed):** frame 8 offers to post the result you just pasted. If you don't, you land on frame 9.
- A new game shows at once with "Post", and a line saying how to post its first score.

## One game's page (frames 10, 12)

- Your results newest first, each as pasted, with a screenshot if there is one (not drawn). **Play Wordle** stays top right for games with a link.
- **Add to a group** shows only while one of your groups doesn't play the game. In one group, it says "Add to Lunch Crew" and adds at once (confirmed 2026-12-21). In no group, it isn't shown.

## Removing a game (confirmed 2026-12-23, not drawn)

- "Remove from My games" is at the bottom of the game's page, laid out like "Leave Lunch Crew".
- It doesn't ask first. You go back to My games, which says "Removed Krillion from My games" with **Undo**.
- Your scores are kept, and groups that play it keep it. Adding it again brings it back with its scores, and so does posting it, if it's built in or one of your groups plays it. It stays in the shared library.
- A game someone added stops reading your results once you remove it, unless one of your groups plays it.

## Adding it to a group (frame 11)

The existing sheet, plus one sentence: "Everyone in the group will see it, with your scores from the last 14 days." A group that already plays it still says "Plays it".

## Accessibility

- Every tap target is at least 44px. Grid rows are 66px.
- "best", "fail" and "Gave up" are always written, so colour is never the only sign. Option C's bars need a text summary for screen readers.
- An empty past day is read as "didn't play".
- Colours are the existing tokens, which already meet AA.
- Game and group names and pasted results are shown as text, never HTML.

## Notes for building

What the build had to handle, all done in migration `20261224000000_my_games.sql` and the app:

- **A solo game can't be posted today.** `postableGames` reads only built-in games and custom games your groups play, so a new solo game would get "doesn't recognize that game yet". It must also include your My games. It should stay limited to those, so other people's broad games still can't catch your results.
- **An unscored game would be forgotten.** `add_custom_game` accepts no group, but `created_by` is hidden from the app, so nothing links the new game to you. This needs a small table, such as `my_games (member_id, game_id, added_at)`, where each person can read and write only their own rows. That's a new migration for Sam to apply.
- **Games would drop off after 14 days without a post**, because only `HISTORY_DAYS` of posts are loaded. Saving a game to `my_games` when you post it fixes that, with a one-time fill from existing posts. Shortcut posts must be saved there too.
- **Don't promise "only you can see this".** The page is yours, but the database lets people in your groups read all your posts. The app just doesn't show ones for games the group doesn't play. The mockup says "Not on a group's board" instead.
- **The iPhone Shortcut** only reads built-in games, so a game someone added is posted with + Post, as today.
- **Popularity counts** only look at groups, so My games doesn't affect them.
- `App.tsx` assumes a current group for the board and the post sheet. Both have to work with none.
- `NewGameFlow` needs wording for My games where it now says "Games" and "the group".

## Extra, not included

- **Extra: scores older than 14 days**, all-time bests and streaks. They're saved, but would need a new query and loading more as you scroll.
- **Extra: a Play link for games people add.** They have none today.

## Smaller choices

Smaller choices, confirmed as drawn on 2026-12-23: My games' place in the menu, "Just you", marking your best score, and the wording in frames 7, 8 and 11.
