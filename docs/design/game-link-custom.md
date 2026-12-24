# Links for games people add

Status: **Confirmed and built** (2026-12-24), with the recommended choices: frames 4, 8 and 10. Frames 9 and 11 are dropped.

Mockup: `mockups/game-link-custom.html` (12 frames at 375px, with a switch for all light or all dark).

## Why

Sam added Chainle and couldn't open it from Brag Board. Built-in games have a web address in the code, which gives them "Play". Games people add have nowhere to keep one.

## What each frame shows

| Frame | Shows                                                                                     |
| ----- | ----------------------------------------------------------------------------------------- |
| 1     | Step 3 with the link filled in from the result                                            |
| 2     | Step 3 with no link found. The box can stay empty                                         |
| 3     | An address that isn't accepted                                                            |
| 4     | A result with a personal link: only the site is filled in                                 |
| 5, 6  | The game's page with no link, as the person who added it sees it, and as anyone else does |
| 7     | The add-link sheet                                                                        |
| 8     | The page after saving, with the site named in the button (recommended)                    |
| 9     | The site named on its own line instead                                                    |
| 10    | The board, with the site named under the game (recommended)                               |
| 11    | A clean board that asks the first time you tap Play instead                               |
| 12    | Changing or removing the link                                                             |

## What gets filled in

**Recommended: only the site**, `https://chainle.io`, never the whole address from the result.

- Farflung's real result ends in `/s/n9jhj7?c=cmd2kmr`, and Jinxed's in `/?r=daily`. Saving a whole address could send strangers to one person's result, or give that person referral credit.
- The cost: a game that lives on a page inside a site, like `nytimes.com/games/wordle`, would open the site's front page. So when something was cut off, the box says so (frame 4), and "Try it" lets people check.
- If a result has several addresses, use the first one that's accepted. An `http://` address in a result is ignored.
- What a person types or pastes in the box themselves is kept whole, because some games need the page.
- In the add-link sheet, the site comes from the newest of **your own** loaded results for that game, never from someone else's.

## Where the site's name appears

- **For the person adding:** under the box, "Play will open **chainle.io**", updated as they type.
- **On the game's page:** inside the Play button (frame 8) or on its own line (frame 9).
- **On the board and My games:** under the game's name (frame 10), or in a sheet the first time (frame 11).
- Built-in games don't show a site, because their links are set by us.

The name is the full host without a leading `www.`. If it's too long, drop whole parts from the **start**, never the end, and always keep the last two: `chainle.io.evil.example` must not look like `chainle.io`. Names with foreign letters show in their coded `xn--` form, which exposes look-alikes.

## Exact wording

**Step 3**

- Label: "Link to the game", with "Optional" on the right. Placeholder: "https://"
- Found: "From your result. Play will open **chainle.io**." and "Try it"
- Found, with part cut off: "Play will open **tiletrail.example**." then "This is just the site from your result. The rest of the address may be personal to you. If the game is on another page, paste that page's address."
- Not found: "Your result has no link in it. Paste the game's web address so people can open it from here, or add one later." and "Paste"
- Typed by the person: "Play will open **chainle.io**."
- My games notice, title only: "Check it's right: only the link can be changed later"
- Group hint, last sentence: "Only the link can be changed later."

**Game page and sheets**

- Buttons: "Add a link", "Play Chainle", "Change the link"
- Under "Change the link": "Only you can change it, because you added Chainle."
- Add sheet: "Add a link". "Everyone who plays Chainle gets a Play button that opens it." When filled in: "From your last result. Play will open **chainle.io**." Button: "Save link"
- Change sheet: "Change the link". "This changes the Play button for everyone who plays Chainle." Buttons: "Save link", "Remove link"
- Messages: "Link saved", "Link removed" with "Undo", then "Link put back"

**First-time sheet (frame 11 only):** "Open chainle.io?" "The person who added Chainle chose this link. Brag Board hasn't checked it." "Open chainle.io", "Not now"

**Errors**

| Problem                                                                   | Message                                                                                  |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Starts with `http://`                                                     | "Links have to start with https://. Try https://chainle.io." (using the site they typed) |
| Not a web address, another scheme, a login in it, an IP address or a port | "That link won't work here. It should look like https://chainle.io."                     |
| Save tapped with an empty box, in the sheets                              | "Put in the game's web address."                                                         |
| Over 300 characters                                                       | "That link is too long. Try the game's main page."                                       |
| Too many changes                                                          | "You've changed links a lot today. Try again tomorrow."                                  |
| Saving failed                                                             | "Couldn't save the link. Check your connection and try again."                           |

## How it behaves

- An address typed without a scheme, like `chainle.io`, gets `https://` added.
- Errors appear on leaving the box, or on tapping Add or Save, which moves focus to the box. An empty box is fine in step 3. In the sheets, Save needs an address, and "Remove link" clears one.
- Pasting a different result in step 1 clears the link, as it does the name. Going back from step 3 to change the score keeps it.
- "Try it" is a real link that opens outside Brag Board, like Play. What's typed in the app stays.
- Once a link is saved, "Post" in your empty cell becomes "Play", as for built-in games. Posting is "+ Post" at the top.
- "Add a link" shows on both of the game's pages: the group's and My games'. On My games, "Change the link" sits above "Remove from My games".
- A long game name is cut with "…" inside the Play button, and screen readers still hear all of it. The site line stays.
- Screen readers hear "Play Chainle, opens chainle.io outside Brag Board". Errors are tied to the box and announced. Tap targets are at least 44px, and colours are the existing tokens.

## Edge cases

- **A new phone means a new account**, so that person can no longer add or change links on games they added before. Sam would have to do it in the database. Nobody else is told why there's no button.
- **A link that turns bad.** Someone could save a good link, wait for groups to pick the game, then change it. Showing the site everywhere it can be tapped helps, and so does the limit on changes. Neither proves a site is safe. Sam can clear a link in the database.
- **Someone else has the page open** when a link changes. They get the new one at the next refresh.
- **Undo at the daily limit.** Removing a link always works, even after 10 changes, so a bad one can come down. Undo then counts as a new change, so it's refused and says to try again tomorrow.
- **The site shuts down or moves.** The app doesn't check links. The person who added the game can change it.
- **Results stay plain text.** An address inside a shared result still can't be tapped.

## What the database must store and enforce

This needs a new migration, which Sam must apply **before** the app that reads the new column goes live.

1. **Store** `games.url`: text, empty by default, for games people added only. Built-in links stay in the code.
2. **Check the address in the database too**, since the app's check can be skipped. Allow only: `https://`, then a site name in lowercase letters, digits, hyphens and dots, ending in a name rather than a number, then `/` and the rest. No login, port, spaces, control characters, quotes, angle brackets or backslashes. At most 300 characters. The app saves the tidied address that `safeGameUrl` returns.
3. **Let signed-in people read `url`**, by adding it to the columns they may read. `created_by` stays hidden.
4. **Tell people only about their own games:** a function that returns the ids of games the caller added. This is what shows "Add a link", and it never says who added anyone else's.
5. **Change links only through a function**, such as `set_game_link(game, link)`. It refuses unless the caller added that game and it isn't built in. An empty link removes it. The error is the same for "not yours" and "no such game". Nobody can update `games` directly.
6. **Limit changes** to 10 per person a day, counted in a private table. Removing counts, but is never refused.
7. **`add_custom_game` takes an optional link** and checks it the same way. Replace the old function rather than adding a second version, and let the link default to empty so phones still running the old app keep working.

## Notes for building

- Add `url` to `CustomGameRule` and pass it through `customGame()`. `PlayLink` and `PlayOrPost` then work as they are, apart from the site's name.
- `safeGameUrl` accepts IP addresses, ports and names without a dot. Add a stricter check on top of it for links people enter, and use it again before showing a link.
- Use one component for the box, its hint, "Try it" and its error, shared by step 3 and both sheets.
- Run `npm run build:api` after changing `src/games`.
- Tests: hostile addresses in the app and the database, a non-owner trying to change a link, `created_by` still hidden, and long and look-alike site names.
- Once confirmed, update the "Only built-in addresses" point in `game-links.md`, and `backend-requirements.md`, which says a game can't be changed later.

## Extras, not included

- A "Report this link" button.
- Showing the site in the list when a group picks games.
