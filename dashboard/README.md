# Usage dashboard

Private numbers for Sam: how many people use Brag Board, whether they come back, and where the app fails. It isn't part of the app and isn't deployed. It runs on one computer.

Double-click **Brag Board Dashboard** on the desktop, or run `npm run dashboard`. Either one gets the latest numbers, writes them into `dashboard/output/index.html` (not committed) and opens it. Open it again to refresh.

## Setting up

1. Run `supabase/migrations/20261228000100_usage_stats.sql` in the Supabase SQL editor.
2. Run `npm run dashboard`. The first time, it makes a key, saves it in `.env.local` as `DASHBOARD_KEY`, and shows some SQL.
3. Run that SQL in Supabase. It saves only the key's hash.
4. Run `npm run dashboard:icon` to put the icon on a Windows desktop.

If the key ever leaks, delete the `DASHBOARD_KEY` line and repeat steps 2 and 3. The old key stops working.

## What's recorded

- **Opens:** each time a signed-in person opens the app or comes back after 5 minutes away. Kept as one total per account and day, with no times, to count how often people check.
- **Failures and ways of posting:** only a count for each day, by kind, game and device. There's no account and no time of day, so nothing saved says who a failure happened to. The dashboard can't show it. Someone with direct access to the database (only Sam) could still guess on a day when hardly anyone used the app. What was pasted is never sent.
- Failures while offline are kept on the phone and sent later. Failures before someone has an account are sent once they get one, and are lost if they never do.

The database returns totals only, never a name, an account or a group. With very few users, a small total can still hint at who it is.

## What the numbers mean

- **Active:** posted a score or opened the app that day. Before opens were counted, only posting shows.
- **Days** are in Eastern time.
- **A user** is an account. A new phone makes a new account, so counts run a little high. Sam's own use is included.
- **Still active after joining:** of people who joined more than N days ago, how many did anything N or more days after joining.
