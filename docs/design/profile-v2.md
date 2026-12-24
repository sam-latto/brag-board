# Profile v2: My groups and Suggested for you

Status: **Partly confirmed 2026-12-21** (see `decisions.md`). These are confirmed: the section order, the tick-groups sheet, posting a game no group plays, and the weekly board card. Everything marked **Proposed** is still open.

Mockup: `mockups/profile-v2.html` (9 frames at 375px, Tally in Slate blue, light and dark).

## Agreed scope

- The app still opens on the last group's board. The profile is reached from the "M" tile, as today.
- Suggestions are per person, not per group. They come from a hand-picked list shipped with the app. A game counts as popular only once 3 or more groups play it, and other groups are never named.
- Suggestions live on the profile. The board gets at most a rare card that links there.
- Posts belong to the person, and a score shows in every group that plays that game (decided 2026-12-18).
- **No "My games" section.** The user found a list of every game, with which groups lack each one, clunky and wordy. The games you post are still used to pick suggestions, quietly, but are never listed. The page stays short and calm.

## The page, top to bottom (frames 1, 2). **Confirmed**

1. **Back** ("‹ Lunch Crew") and the title **Profile** (the title is still Proposed, see the wording list).
2. **You:** name, "Shown on your groups' boards", **Edit name**. A heavy ink rule under it.
3. **My groups:** as today. Each row ("Lunch Crew", "5 people, 7 games", "Group settings ›") opens that group's settings. Then **+ Create or join a group**.
4. **Suggested for you:** a few short cards (how many is an open question), then "Show 3 more".
5. **Posting** (iPhone only, as today).
6. **Account** (the same words as today).
7. **Show game ideas on the board**: an on/off switch at the very bottom (**Proposed** spot: here, or directly under the suggestion cards).

## Suggestion cards. **Proposed** (frame 8)

Leanest version (option A, recommended):

- **Name** (narrow bold).
- **One line** that says what the game is and how it scores: "Find the theme words in a grid of letters. Fewest hints wins." This is written by hand in the shipped list, so the rule needs no extra line.
- **Try Strands** (solid ink): opens the game's link in a new tab or the game's app, as "Play" does on the board.
- **Add to a group** (outlined): the tick sheet (frame 3).
- **Not interested** (quiet grey link): hides the game, with a toast "Strands hidden" and **Undo**.

No popularity line and no "because you play Wordle" reason. Popularity still decides the order; it just isn't written. Option B adds a small "Played by 6 groups" line, shown only at 3 groups or more. Option C is the earlier draft, with the rule on its own line plus a reason line.

**What's suggested:** games from the shipped list that at least one of your groups doesn't play yet, that you haven't posted a score for, and that you haven't hidden. Games that only other groups added to the library are never suggested, which keeps out spam names and keeps other groups' private games private.

**Ranking** (simple, can change later):

1. For each pick, count the groups anywhere that play it **and** share at least one game with the games you've posted in the last 30 days.
2. Counts under 3 are treated as 0.
3. Sort by that count, then by the list's own order.

A new person with no posts gets the same cards, sorted by how many groups play each game overall (again 3 or more), then by the list's own order. There's no separate empty state for them.

**Trying a game:** tapping Try records nothing. If you then post a score for it, it leaves the suggestions (you've posted it). If none of your groups play it, the post sheet offers to add it (frame 5).

**"Not interested" (frame 6). Proposed:** undo it right away with the toast's **Undo**, or later from a quiet "1 hidden" line with **Show**. That lists the hidden picks, each with **Show again**.

**Nothing left (frame 6). Proposed:** "You've seen all our picks for now. New ones arrive with app updates.", plus the "hidden" line.

## Add to a group (frames 3, 4). **Confirmed**

- A sheet: "Add Strands to", your groups with "5 people, 7 games". Tick one or more. The button names what it'll do: "Add to Lunch Crew" or "Add to 2 groups", and it's disabled with nothing ticked.
- A group that already plays the game is greyed with a filled tick and "Plays it". This happens if a group-mate added it since the profile loaded, or when the sheet is opened from the post sheet.
- A group at 50 games is greyed with "Full: 50 games", as in add-game.md.
- **In only one group:** no sheet. The button says "Add to Lunch Crew" and adds at once, with "Added Strands to Lunch Crew" and **Undo**.
- **All your groups play it:** it isn't suggested any more, so the card leaves the list.
- Anyone in a group can add games to it (decided 2026-12-18). The game goes at the end of that group's list.

## Posting a game none of your groups play (frame 5). **Confirmed**

It's allowed, as today: in-app posting already accepts every built-in game, and the Shortcut replies "None of your groups plays Krillion yet, so it's not on a board." The post sheet's done step says "None of your groups play Strands yet. So it's not on a board. It's saved, and shows up as soon as a group adds Strands.", with **Add Strands to a group** (the tick sheet) and **Not now**. When a group adds the game later, your last 14 days show there.

## The board card (frame 7). **Confirmed**

- At most once a week, and only after you've posted at least one score today. It needs a suggestion you haven't been shown on the board before.
- It sits under the last game row, above the "Swipe sideways" note. It's never above the scores and never takes the place of Play or + Post.
- It reads "A game you might like", then "Strands: find the theme words in a grid of letters.", then **See it in your profile**, which opens the profile scrolled to that card. It shows one game, with no Try or Add buttons, so the board stays a board.
- The X (44px, "Not now, hide this") hides it until next week. It doesn't mark the game "Not interested".
- The "Show game ideas on the board" switch on the profile turns it off for good, and back on.

## Accessibility

- Tap targets: Try, Add to a group and Not interested are 44px tall, sheet rows 56px, the board card's X 44px, and the switch row 56px.
- Never colour alone: "Plays it", "Adding" and "Full" are words next to the ticks. The switch shows "On" or "Off" in words and uses `role="switch"`.
- Each card's buttons name the game ("Try Strands"). "Add to a group" and "Not interested" get full labels for screen readers ("Add Strands to a group"). Toasts use `role="status"`, and the sheet is a dialog that traps focus.
- Contrast uses the existing tokens (`restyle.md`). The muted "Not interested" link is about 6:1 in light mode and 8:1 in dark.
- Game names, descriptions and group names are rendered as text, never HTML.

## Notes for building

**Data**

- `src/games/suggestions.ts`: the shipped list, `{ gameId, line, order }`. The name and link come from the game itself. **Every pick must be a game we can read**: either a built-in parser (with real results in `fixtures/shares/` and tests, per CLAUDE.md) or a custom rule shipped with the app. Otherwise it could be tried but never posted. Shipped rules must also be in `postableGames`. That's safe, since they're our own rules, not user-added ones. Strands, Worldle and Waffle are only examples; the user picks the real list.
- A test checks that every pick's link passes `safeGameUrl` and that every `gameId` exists.
- **No `my_games` table for suggestions.** (One was added on 2026-12-23 for the My games page: see `my-games.md`.) With My games gone from the profile, the "games you play" signal is simply your posts from the last 30 days, which the database already has. Tapping Try isn't recorded, and the first post is the signal.
- New table `hidden_suggestions (member_id, game_id, hidden_at)`: your "Not interested" list. RLS: only your own rows.
- A small `suggested_games` table, filled by a migration with the shipped list's ids, so the server function can only report on those games.
- New database function `my_game_suggestions()`, `security definer`, no arguments (it uses `auth.uid()`). It reads your own posts' game ids, your groups and your hidden list, and returns ordered `game_id`s, plus `group_count` only if option B on the card is picked, and null below 3. It never returns group ids, names or members.
- The board card's last-shown date and the switch live in localStorage on the phone.

**Store actions**

- `getSuggestions()`, `hideSuggestion(gameId)`, `unhideSuggestion(gameId)`.
- `addGameToGroups(gameId, groupIds)`, calling the existing `add_group_games` for each group.
- Undo needs `removeGameFromGroup(groupId, gameId)`, which removes the game only if nobody has posted it there. It's the only way to remove a game for now, since removing games isn't designed yet.

**Privacy and security**

- **Group isolation:** the profile names only your own groups. Anything about other groups comes from `my_game_suggestions()`, as order or a count at most.
- **Small groups:** the 3-group minimum hides what one or two groups play. To make fake groups less useful for pushing a count past 3, count only groups with at least 2 members who've posted in the last 30 days. Even so, the most anyone could learn is "some unnamed group plays Waffle".
- **Only shipped picks are counted**, so nobody can find out that some group plays a private custom game.
- **Links:** Try uses `gameLink()` / `safeGameUrl`, with `rel="noopener noreferrer"`. The links live in our code, never typed by users.
- Tester checks: RLS on `hidden_suggestions` with two users; `my_game_suggestions()` never exposes a count under 3 and takes no group; Undo can't remove a game from a group you're not in, or one that has posts.

## Open decisions

See the designer's final message for this run:

1. Whether the profile has any way to add a game you play (or Group settings stays the only place).
2. How many suggestions show at once.
3. How much each card says (frame 8).

Wording still Proposed (frame 9): the title "Profile", "Suggested for you", "Try / Add to a group / Not interested", "Strands hidden" + Undo and "1 hidden. Show", the "nothing left" line, the board card's words, the switch's label, and where the switch sits.
