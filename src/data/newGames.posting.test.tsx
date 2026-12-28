// Posting Connections, Strands, Jinxed and Karman in sample mode, from the shared
// text to the board and the game's page.
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { parseShare } from '../games/parseShare';
import { AuthProvider } from './auth';
import { sampleState } from './sampleData';
import { useSampleStore } from './sampleStore';
import { StoreProvider } from './store';

vi.mock('./supabaseClient', () => ({ supabase: null }));

const DAY = '2026-12-23'; // the day of Connections 1291 and Strands 1025
const fixture = (name: string) => readFileSync(`fixtures/shares/${name}.txt`, 'utf8').trim();
const EVIL = '<img src=x onerror="window.__xss=1">';

const GAMES = [
  ['connections', 'Connections', 'connections-1-mistake', '1', 1],
  ['strands', 'Strands', 'strands-no-hints', '0', 0],
  ['jinxed', 'Jinxed', 'jinxed-32000', '32,000', 32000],
  ['karman', 'Karman', 'karman-16-mi', '16 mi', 25],
] as const;

/** Sample data where Lunch Crew also plays the new games. */
function stateWithNewGames() {
  const state = sampleState(DAY);
  const [first, ...rest] = state.groups;
  return { ...state, groups: [{ ...first!, gameIds: [...first!.gameIds, ...GAMES.map(([id]) => id)] }, ...rest] };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 23, 12));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the sample store', () => {
  it.each(GAMES)('posts %s once a day', async (gameId, name, file, _shown, value) => {
    const hook = renderHook(() => useSampleStore(stateWithNewGames()));
    const outcome = parseShare(fixture(file));
    if (!outcome.ok) throw new Error('not read');
    const post = async () => {
      let saved;
      await act(async () => {
        saved = await hook.result.current.actions.addPost({
          text: outcome.text,
          result: outcome.result,
          route: 'paste',
        });
      });
      return saved;
    };
    expect(await post()).toEqual({ ok: true });
    const mine = hook.result.current.state!.posts.filter((p) => p.result.gameId === gameId);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ memberId: 'maya', day: DAY, text: fixture(file), result: { value } });
    expect(await post()).toEqual({ ok: false, error: `You already posted ${name} for today.` });
  });
});

describe('the app', () => {
  it.each(GAMES)('shares %s in, posts it, and shows the full result as text', async (_id, name, file, shown) => {
    const text = `${EVIL}\n${fixture(file)}`;
    const { container } = render(
      <AuthProvider>
        <StoreProvider initialState={stateWithNewGames()}>
          <App initialShare={text} initialJoin={null} />
        </StoreProvider>
      </AuthProvider>,
    );
    const click = async (el: HTMLElement) => {
      await act(async () => {
        fireEvent.click(el);
      });
    };
    await click(screen.getByRole('button', { name: 'Post' }));
    const row = screen.getAllByRole('row').find((r) => r.textContent?.includes(name))!;
    expect(row).toHaveTextContent(shown);

    await click(row.querySelector('button')!);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(name);
    expect(container.querySelector('pre.share')?.textContent).toBe(text);
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  });
});
