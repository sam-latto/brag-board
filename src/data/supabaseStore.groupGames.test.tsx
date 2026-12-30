// The Supabase store's side of removing games from a group, against a faked client.
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { GroupGames } from '../components/GroupGames';
import { StoreProvider, useAppState, useStoreStatus } from './store';
import { useSupabaseStore } from './supabaseStore';

const fake = vi.hoisted(() => ({
  groupGames: [] as string[],
  memberIds: [] as string[],
  remove: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('./supabaseClient', () => ({
  supabase: {
    from: (table: string) => {
      const group = {
        id: 'g1',
        name: 'Crew',
        invite_code: '7KQ2M9XD4HPT',
        created_by: 'ben',
        group_members: fake.memberIds.map((member_id) => ({ member_id, joined_at: '2026-12-01T12:00:00Z' })),
        group_games: fake.groupGames.map((game_id, position) => ({ game_id, position })),
      };
      const answer = Promise.resolve({ data: table === 'groups' ? [group] : [], error: null });
      const query = {
        select: () => query,
        eq: () => query,
        gte: () => query,
        delete: () => ({
          eq: (...group: unknown[]) => ({ in: (...games: unknown[]) => fake.remove(table, group, games) as unknown }),
        }),
        then: answer.then.bind(answer),
      };
      return query;
    },
    rpc: fake.rpc,
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  fake.rpc.mockResolvedValue({ data: [], error: null });
  fake.groupGames = ['wordle', 'krillion', 'contexto'];
  fake.memberIds = ['ben', 'me'];
});

async function removeGames(gameIds: string[]) {
  const { result } = renderHook(() => useSupabaseStore('me'));
  await waitFor(() => expect(result.current.state).not.toBeNull());
  let saved: unknown;
  await act(async () => {
    saved = await result.current.actions.removeGroupGames('g1', gameIds);
  });
  return { saved, left: result.current.state!.groups[0]!.gameIds };
}

it('deletes only those games from only that group, then loads what’s left', async () => {
  fake.remove.mockImplementation(() => {
    fake.groupGames = ['krillion'];
    return Promise.resolve({ error: null });
  });
  expect(await removeGames(['wordle', 'contexto'])).toEqual({ saved: { ok: true }, left: ['krillion'] });
  expect(fake.remove).toHaveBeenCalledWith('group_games', ['group_id', 'g1'], ['game_id', ['wordle', 'contexto']]);
});

it('keeps the games and says so when it fails', async () => {
  fake.remove.mockResolvedValue({ error: { message: 'permission denied for table group_games' } });
  const { saved, left } = await removeGames(['wordle']);
  expect(saved).toEqual({ ok: false, error: expect.stringMatching(/^Couldn’t save/) as string });
  expect(left).toEqual(['wordle', 'krillion', 'contexto']);
});

it('doesn’t ask the server for a group you’re not in', async () => {
  fake.memberIds = ['ben'];
  expect((await removeGames(['wordle'])).saved).toMatchObject({ ok: false });
  expect(fake.remove).not.toHaveBeenCalled();
});

it('Undo asks the server to add them back', async () => {
  fake.remove.mockImplementation(() => {
    fake.groupGames = ['krillion'];
    return Promise.resolve({ error: null });
  });
  const Games = () => <GroupGames group={useAppState().groups[0]!} />;
  const Page = () => (useStoreStatus().loaded ? <Games /> : null);
  render(
    <StoreProvider userId="me">
      <Page />
    </StoreProvider>,
  );
  const press = async (name: string, role = 'button') => {
    const element = await screen.findByRole(role, { name });
    await act(async () => {
      fireEvent.click(element);
    });
  };
  await press('Remove games');
  await press('Wordle', 'checkbox');
  await press('Contexto', 'checkbox');
  await press('Remove 2 games');
  await press('Yes, remove 2 games');
  expect(screen.getByRole('heading', { name: 'Games 1' })).toBeInTheDocument();
  await press('Undo');
  expect(fake.rpc).toHaveBeenCalledWith('add_group_games', { target_group: 'g1', game_ids: ['wordle', 'contexto'] });
});
