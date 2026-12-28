import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { sampleState } from '../data/sampleData';
import { StoreProvider } from '../data/store';
import type { AppState } from '../data/types';
import { localDay } from '../lib/dates';
import { GameDetail } from './GameDetail';
import { GroupGrid } from './GroupGrid';

// Swap in hostile links for some built-in games: none of them may reach an href.
const HOSTILE: Record<string, string> = vi.hoisted(() => ({
  wordle: 'javascript:alert(document.cookie)',
  contexto: 'data:text/html,<script>alert(1)</script>',
  'nyt-mini': 'http://example.com',
  krillion: 'https://user:pass@evil.example',
  paintswirl: ' JaVaScRiPt:alert(1)',
}));

vi.mock('../games/builtins', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../games/builtins')>();
  return {
    ...mod,
    BUILTIN_GAMES: mod.BUILTIN_GAMES.map((g) => (g.id in HOSTILE ? { ...g, url: HOSTILE[g.id] } : g)),
  };
});

const TODAY = localDay();
const noop = () => {};

function state(): AppState {
  return { ...sampleState(TODAY), posts: [] };
}
const lunchCrew = (s: AppState) => s.groups.find((g) => g.id === 'lunch-crew')!;

function myCell(gameName: string): HTMLElement {
  const header = screen.getAllByRole('rowheader').find((th) => th.textContent?.startsWith(gameName));
  if (!header) throw new Error(`no row for ${gameName}`);
  return within(header.closest('tr') as HTMLElement).getAllByRole('cell')[0]!;
}

describe('hostile game links never render', () => {
  it('the grid falls back to "Post" and no href has an unsafe scheme', () => {
    const s = state();
    const { container } = render(
      <StoreProvider initialState={s}>
        <GroupGrid
          group={lunchCrew(s)}
          day={TODAY}
          today={TODAY}
          onDayChange={noop}
          onGroupChange={noop}
          onOpenGame={noop}
          onOpenProfile={noop}
          onOpenGroupSettings={noop}
          onOpenHistory={() => {}}
          onCreateOrJoin={noop}
          onOpenMyGames={() => {}}
          onPost={noop}
        />
      </StoreProvider>,
    );
    for (const name of ['Wordle', 'Contexto', 'NYT Mini', 'Krillion', 'PaintSwirl']) {
      const cell = myCell(name);
      expect(within(cell).queryByRole('link')).toBeNull();
      expect(within(cell).getByRole('button', { name: `Post your ${name} score` })).toBeInTheDocument();
    }
    const hrefs = [...container.querySelectorAll('[href]')].map((a) => a.getAttribute('href') ?? '');
    expect(hrefs.length).toBeGreaterThan(0); // the untouched games still link
    for (const href of hrefs) expect(href).toMatch(/^https:\/\/[^@]+$/);
  });

  it.each(Object.keys(HOSTILE))('game detail for %s shows no Play link', (gameId) => {
    const s = state();
    const { container } = render(
      <StoreProvider initialState={s}>
        <GameDetail
          group={lunchCrew(s)}
          gameId={gameId}
          day={TODAY}
          today={TODAY}
          onDayChange={noop}
          onGameChange={noop}
          onBack={noop}
          backLabel="Back"
          onHistory={() => {}}
        />
      </StoreProvider>,
    );
    expect(screen.queryByRole('link', { name: /^Play / })).toBeNull();
    expect(container.querySelector('[href]')).toBeNull();
  });
});
