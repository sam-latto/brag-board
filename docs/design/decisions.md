# Design decisions

Confirmed decisions only. Each entry: date, decision, and where it applies. Anything not listed here is still **Proposed** in the design notes.

## Confirmed

- **2026-12-17: Visual direction is A, Scoreboard.** Dark navy, bold numbers, lime accent, medal badges, with light and dark mode. Directions B (Newsprint) and C (Pop) are dropped. (Replaced by Tally on 2026-12-18; the Scoreboard, Newsprint and Pop mockups were removed.)
- **2026-12-17: The game detail view is one scrolling list of cards, best first.** Applies to the game detail screen. Reference: `mockups/game-detail.html`.
- **2026-12-17: Nothing is hidden for spoilers.** Everyone can see all shared results and screenshots at any time, whether or not they've posted. The user says none of the games' results give away the answer. Applies to the grid and game detail.
- **2026-12-17: A screenshot shows as a thumbnail in its card and opens full screen when tapped.** Applies to game detail. Reference: `mockups/game-detail.html`.

- **2026-12-17: With no groups, the welcome screen shows two equal cards, Create and Join.** Reference: `mockups/welcome.html` (Option A).
- **2026-12-17: Creating a group takes two steps: name it, then pick its games.** Reference: `mockups/create-group.html` (frames 1 to 3).
- **2026-12-17: Typed invite codes are 12 characters in three groups of 4, e.g. `7KQ2-M9XD-4HPT`.** They use a 32-character alphabet without I, L, O or U, and ignore capitals, spaces and dashes. That's 60 random bits, and guessing is locked out after 10 wrong tries an hour. This replaces the 28-character proposal. Sharing the invite link stays the main way to invite.
- **2026-12-17: The profile opens as its own page from the avatar.** Reference: `mockups/profile.html` (frame 1).
- **2026-12-17: No email or password for now: sign up by picking a name.** It makes an anonymous account saved on that phone, and friends join groups through the invite link. Losing the phone or deleting the app means starting a new account. This replaces the emailed 6-digit code. A "Save my account" option may come later.
- **2026-12-17, replaced 2026-12-18: On iPhone, scores are posted by copy and paste, plus an optional Apple Shortcut.** Tapping "+ Post a score" reads a copied game result (iPhone asks to allow the paste) and fills the sheet. (Since 2026-12-18 the button is "+ Post" on the top line: see the post button entry.) Originally there was no Shortcut, because one that opened Safari would post from Safari's account, which on iPhone is separate from the home-screen app's. A friend suggested a Shortcut that never opens Safari: see the next entry. Copy and paste stays for everyone.
- **2026-12-17: In a phone browser, an "Add to Home Screen" step comes before picking a name.** Reference: `add-to-home-screen.md`, `mockups/add-to-home-screen.html`.
  - From an invite link on iPhone: the step shows the invite code with **Copy invite**; the first open from the icon offers **Paste invite** (frames 2, 6, 7). Before sign-up there is no account, so the group's name can't be shown yet (the server only shows it to signed-in people); it appears on the Join screen after the name.
  - A full step with "Continue in Safari instead"; on iPhone that asks to confirm, because the account would stay in Safari (frames 1, 5).
  - iPhone in Chrome, Edge, Firefox or an in-app browser: always "Open it in Safari" (not Chrome's own steps).
  - Android: the same step, with an **Install Brag Board** button and a gentle "Not now" (frame 4).
  - Later: let someone move a Safari account into the home-screen app without losing it.
- **2026-12-18: A score is posted once and shows in every group you're in that plays that game.** Posts belong to the person, not to a group, so there's no picking which groups get it. Everyone who shares any group with you can see the result and its screenshot. There's one score per game per day, so you can't show different groups different results. A group you join later sees your last 14 days for its games.

- **2026-12-18: Post from the iPhone Share menu with the "Add to Brag Board" Shortcut.** Reference: `iphone-shortcut.md`, `mockups/iphone-shortcut.html`. The Shortcut sends the result to `/api/share` with a personal posting key, so it never opens Safari and posts as the right account. The key can only post scores; only its hash is stored, and it can be reset.
  - Found in a "Posting" row in the profile, plus a one-line hint in the post sheet (with "Not now") until a key is made. iPhone and iPad only (frames 1, 2).
  - The key is never shown: only Copy key, Reset key, and "ends in 7QXM" (frame 6).
  - Called "Post from the Share menu" in the app.
  - Success notification: "Posted Wordle 3/6 ✓" (frame 9).

- **2026-12-18: The visual direction changes from Scoreboard to Tally, in Slate blue.** This replaces the 2026-12-17 Scoreboard decision. Reference: `restyle.md` (direction 3), `mockups/restyle-3-tally.html` for layout and type, and `mockups/restyle-3-tally-soft.html` (Slate blue) for colours. Directions Scorecard and Quiet are dropped, and so are the black-and-yellow, bold-colour and the other soft colours (sage, dusty rose, warm stone).
  - Font: Archivo, the narrow width for numbers and titles.
  - Colours: a soft grey-blue ink for the name tab, heavy rules and "Play" / "Post", and a pale blue wash for each game's winner and the Post button (a deep slate fill in dark mode). No black and yellow, nothing loud.
  - Only the winner in each game gets a mark (the slanted wash). Every place is still written out.
  - Column heads show names only, with no letter circles.
  - Light or dark follows the phone's setting.

- **2026-12-18: Each built-in game links to the game itself.** Reference: `game-links.md`, `mockups/game-links.html`.
  - On the main grid, your own empty cell for today says **Play** instead of "+ Add", and tapping it opens the game (in Safari, or the game's app). After playing, you post with "+ Post a score". A game with no link (custom games) keeps "+ Add". (Since 2026-12-18 posting is "+ Post" on the top line and custom games say "Post": see the post button entry below.)
  - Each game's own page has a **Play Wordle** button at the top right, opposite the back link (frame 3).
  - The wording is "Play" plus the game's name. No arrow or other icon marks the link.
  - No arrows beside the game names on the grid (frames 1 and 2 are dropped), and no link in the Post sheet (frame 5 is dropped).
- **2026-12-18: A tie is written with T: 1st, T2nd, T2nd, 4th.** This replaces "=2nd". The place after a tie still skips. Applies to the grid and game detail.

- **2026-12-18: Any member can add games to a group that already exists.** Reference: `add-game.md`, `mockups/add-game.html`.
  - Who: anyone in the group (frame 4). Frame 13, creator only, is dropped. (Removing people is the group creator's job; adding games isn't.)
  - Where: a **+ Add a game** row on the group's settings page, which the "remove someone from a group" work adds. Frames 1 to 3 are replaced by that.
  - Picking: the create-group list, with games already in the group greyed and marked "In group" (frame 4).
  - New games by paste-and-tap (frames 5 to 8). After setting one up, you go back to the list with it ticked and marked "New", and one tap adds everything ticked (frame 9). Frame 10 is dropped. The same flow replaces "Coming soon" when creating a group.
  - Wording: "+ Add a game", "+ Add a game that isn't listed", and "Lower is better" / "Higher is better".

- **2026-12-18: The person who started a group can remove someone from it.** Reference: `remove-member.md`, `mockups/remove-member.html`. Nobody can remove the person who started the group.
  - Tapping the current group in the group menu, or its "People and invite" row (which replaces "Invite friends to …"), opens one page for the group: the invite link and code, then a **People** list. Each row shows the name with "Joined Nov 30. Last posted Dec 9." so people with the same name can be told apart, and "Started the group" under the starter. Only the starter sees **Remove**; everyone else sees "Only Maya, who started Lunch Crew, can remove people." (The layout of frames 1 and 2, on the group page instead of the Invite screen.) The way in was replaced on 2026-12-18 by the Group settings button: see the entry below.
  - Removing is confirmed in a panel from the bottom that names the person and says what happens, with **Remove Leo** and **Keep Leo**, and an optional "Also make a new invite link" tick (frame 6).
  - The removed person's scores leave that group's board, today and past days. They stay theirs and still show in their other groups (frame 9). No grey "removed" column (frame 12 is dropped).
  - A removed person can't rejoin with the link or code unless the starter taps **Let back in** under a "Removed" list on the group page (frames 8, 11).
  - The removed person isn't told: the group just disappears from their menu (frame 10 is dropped). Everyone else sees no message either.
  - Left for later: if the person who started the group leaves, nobody can remove people, and anyone they removed stays out unless the starter rejoins (which gives them back the power to remove).

- **2026-12-18: Switching groups and reaching a group's settings are two separate controls (option A).** Reference: `group-nav.md`, `mockups/group-nav.html` (frames A1, A3, A4). This replaces the 2026-12-18 rule that tapping the current group in the menu, or "People and invite", opens the group page.
  - Tapping the group name only switches groups. It opens a dropdown under the name, as today (not the bottom sheet in frame A2), listing your groups and "+ Create or join a group". Tapping the current group just closes the menu.
  - A "Group settings" button with a small gear sits on the "5 people" line under the group name. The button and the page it opens are both called "Group settings". The page holds the invite, the people, the games with "+ Add a game", and leaving the group.
  - The "M" profile tile stays as it is and opens your profile.
  - "Leave" moves from the profile to the bottom of each group's settings page. The profile is only about you: each row under My groups opens that group's settings, and its separate "Invite" and "Leave" links go.

- **2026-12-18: The bottom "+ Post a score" bar goes, and posting moves to a small button on the top line, between "Brag Board" and the M tile (option A).** Reference: `post-button.md`, `mockups/post-button.html` (frames A1, A2). Tapping it opens the post sheet and reads the copied result, as the bar did.
  - Your own empty cell keeps "Play" all day: it doesn't turn into "Post" after you play (option B is dropped).
  - No floating button (option C is dropped), and posting doesn't move to the profile: it stays one tap from the board.
  - The button says **+ Post**, with the pale blue fill and outline the old bar had. It's the one bold thing on the board.

- **2026-12-21: The profile gets suggested games; the app still opens on the board.** Reference: `profile-v2.md`, `mockups/profile-v2.html`. Suggestions are per person (from the games you play across all your groups), not per group. They come from a hand-picked list shipped with the app, a game counts as popular only once at least 3 groups play it, and no other group is ever named.
  - Order: your name, **My groups** at the top, then **Suggested for you**, then Posting and Account. There is no "My games" section: listing every game and which groups lack it was too many words.
  - "Add to a group" opens a sheet where you tick one or more of your groups and tap one button. Groups that already play the game are greyed and say "Plays it" (frame 3). In only one group, the button just says "Add to Lunch Crew"; once all your groups play it, it stops being suggested (frame 4).
  - Posting a score for a game none of your groups play is allowed, as today. It shows on no board until a group adds the game, then the last 14 days appear there (frame 5).
  - A suggestion card shows on the board at most once a week, only after you've posted today. Its X hides it until next time, and a switch on the profile turns it off for good (frame 7).
  - No way to add a game from the profile: adding games stays in Group settings ("+ Add a game").
  - Two suggestions show at once, with "Show 3 more" (frame 1).
  - Lean cards: the name, one hand-written line that includes how it scores ("Find the theme words in a grid of letters. Fewest hints wins."), then Try, Add to a group and Not interested. No "Played by" line; popularity only sets the order (frame 8, option A).
  - The screen stays "Profile" and the section is "Suggested for you".
  - Still open: the other wording in frame 9 (toast, "1 hidden. Show", the all-seen message, the board card's words, the switch label and where it sits), and which real games go on the shipped list.

- **2026-12-23: Connections is a built-in game, and fewest mistakes wins.** Its shared result has no written score, so the app counts the rows with mixed colours: 0 to 3 mistakes, or a fail (shown as X) at 4, which ranks below everyone who solved it. It's first on the suggested games list, with Strands, Jinxed and Karman next, because no group plays them yet.
- **2026-12-23: Strands is a built-in game, and fewest hints wins.** The app counts the bulbs in the shared result. It can't be failed.
- **2026-12-23: Jinxed (its Daily Brew) is a built-in game, and the highest score wins.** Its puzzle changes at midnight US Eastern, so a score goes on the day it's posted, like Krillion.
- **2026-12-23: Karman (KÁRMÁN's daily flight) is a built-in game, and the highest climb wins.** The board shows miles or km as shared, but ranks everyone in km so the two compare fairly. (A flight that used a clue and was shared in miles can be about 1 km off, because the miles are rounded.) Unlimited flights aren't accepted.
- **2026-12-23: Everyone gets a "My games" page, for games played with or without a group.** Reference: `my-games.md`, `mockups/my-games.html`. It's a personal page in the group menu, not a real group: no invite, people or places. This changes the 2026-12-21 rule that games are added only in Group settings: My games has its own "+ Add a game". The profile still has no "My games" section and no way to add a game.
  - Your scores show as a grid of days, laid out like the board (frame 1).
  - With no groups, people still start on the Welcome screen, with a "Play on my own for now" link that opens My games (frame 6).
  - After adding a game, the app asks if the result you pasted is from today and offers to post it (frame 8).
  - You can remove a game from My games, at the bottom of its page, with Undo. Past scores stay, and adding it again brings it back.
  - As drawn: it's last in the menu with "Just you", your best score is marked once a game has 3, and the wording in frames 7, 8 and 11.
- **2026-12-23: Adding a game asks one question, "Which number is your score?"** Reference: `pick-score.md` (option A), `mockups/pick-score.html`. Each number in the pasted result is a large choice shown with the words around it, and nothing is picked in advance. The app guesses the puzzle number from a "#", "No." or "Puzzle" before it, and otherwise uses the date. Step 3 shows the guess under "Check these", with Change. This replaces tapping the numbers inside the result.
- **2026-12-24: Games people add can have a link.** Reference: `game-link-custom.md`, `mockups/game-link-custom.html`. This changes the 2026-12-18 rule that custom games have no link.
  - Step 3 of adding a game has an optional "Link to the game" box. It's filled in with only the main site from the pasted result, never the whole address, which can be personal (frame 4).
  - Only the person who added a game can add, change or remove its link, from the game's page. Everyone who plays it gets Play.
  - The site's name shows inside the Play button on the game's page (frame 8) and in small text under the game's name on the board and My games (frame 10). Frames 9 and 11 are dropped.

- **2026-12-27: Each group gets a history of past finishes and records.** Reference: `group-history.md`, `mockups/group-history.html`.
  - The way in is a small clock and "History" in the day bar, on the board and on each game's page (frames 5, 8). There's no Scores / History toggle with two equal halves: Scores is the main thing.
  - It's a grid like the board, with each game's record and the name of who holds it.
  - The big number in each cell is the person's average place in that game. Under it, how many times they won ("9 wins"), and nothing else, to keep the cells calm (frame 2). The 1st, 2nd and 3rd counts are on the game's page (frame 6).
  - An average needs 3 days. In All time, being marked best needs 15. Until there's an average, the cell is a dash, with no count of days (changed 2026-12-28 from 5 days with a count).
  - A day when only one person played doesn't count as a win. The score can still be a record.
  - People who equal a record share it, however many there are: "2/6 Ana, Leo" or "2/6 Ana +2" on the grid, and every name on the game's page.
  - Connections and Strands show no record at all, on the grid or the game's page, because perfect scores are common (frame 7).
- **2026-12-28: A card on the board tells iPhone and iPad users about the Shortcut.** Reference: `shortcut-card.md`, `mockups/shortcut-card.html`.
  - It's the small card above the day bar (frame 1), and says "Post from a game's Share menu" with "Set it up" and "Not now".
  - "Not now" opens a popup saying it can be set up later from the profile, which stays until it's closed (frame 6). The card then stays closed for good on that phone. Only "Finish setting up" can still show, if they start later without finishing, or reset their key.
  - The card, the profile and the line in the post sheet go by whether the Shortcut has really been used, not by whether a key was made. This changes the 2026-12-18 rule that hid the line once a key was made.
  - "Set it up" in the post sheet keeps the pasted score and screenshot, and Back opens the sheet again with them.
- **2026-12-28: The profile has a "Share Brag Board" row.** It shares the app's plain address, with no group invite in it, or copies it where there's no Share menu. A line under it points to Group settings for inviting someone to a group.
- **2026-12-28: On iPhone and iPad, the Home Screen icon carries the invite.** Someone who adds the icon from an invite link opens the app already invited, with no going back to Safari to copy anything. This replaces copying the invite first (2026-12-17). The code and **Copy invite** stay on the step as a small backup, and the app still offers **Paste invite** if the icon opens without one. Not yet checked on a real iPhone or iPad. See `add-to-home-screen.md`, "Invites".
- **2026-12-28: Sam gets a private usage dashboard, outside the app.** Reference: `dashboard/README.md`. It runs only on Sam's computer, opened from a desktop icon. It shows totals only, with no names or groups. Every open counts, except coming back within 5 minutes. Failures are counted without who they happened to.
- **2026-12-29: The board's game column shows only the game's name.** "Fewest guesses" and the like are gone from the board and My games, and stay on the game's page. A game someone added still shows its site there, so people know where Play goes.
- **2026-12-29: History can show average scores as well as average places.** Two buttons above the grid, and on each game's page, switch between them. They replace the line "Average place. Lower is better." An average score covers every finished score, even on days nobody else played. Fails aren't in it. It needs 3 days, like average place.
- **2026-12-29: Farflung scores show as "365/500",** like PaintSwirl, instead of "365 km".
- **2026-12-29: Anyone in a group can remove games from it.** Group settings shows how many games there are, with **+ Add a game** and **Remove games**, and no list, which was too cluttered. Remove games opens a panel from the bottom to tick games in, then asks "Are you sure?", naming them, before anything is removed. Undo is offered after. The games leave that group's board and history for everyone. Scores are kept, and come back if a game is added again. A game put back goes to the end of the list.
- **2026-12-30: The way back from History is a solid "‹ Scores" button on the right,** where the History button was. People had trouble finding the old one, a small link on the left. The bar now says "History", with the days it covers under it. It's the same on a game's history. Tabs for Scores and History, and a separate page with its own header, were turned down.
- **2026-12-30: History opens on All time,** with a link to switch to the last 30 days. It used to be the other way round.
- **2026-12-30: The phone's own Back button or swipe goes back one screen,** the same as the button on screen, and closes an open sheet or photo. It used to leave the app. It still leaves from a group's board or My games. From a game's history opened on the game's page, it returns to that page.

## Waiting on the user

_None._
