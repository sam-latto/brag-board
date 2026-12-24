-- Brag Board: taking a game off My games (docs/design/my-games.md).
--
-- People can delete their own rows in my_games. Their posts, the shared library and
-- groups' boards aren't touched, and posting the game again puts it back.
-- Run this after 20261224000000_my_games.sql.

grant delete on public.my_games to authenticated;
create policy "my_games: remove my own" on public.my_games
  for delete to authenticated using (member_id = auth.uid());
