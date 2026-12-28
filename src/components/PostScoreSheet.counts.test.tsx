// Which results the post sheet counts as unreadable, and how a post got there.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { beforeEach, expect, it, vi } from 'vitest';
import { sampleState } from '../data/sampleData';
import type { StoreActions } from '../data/store';
import { PostScoreSheet } from './PostScoreSheet';

const actions = vi.hoisted(() => ({ addPost: vi.fn(), countUnreadable: vi.fn() }));
vi.mock('../data/store', () => ({
  useAppState: () => ({ ...sampleState(), posts: [] }),
  useStoreActions: () => actions as unknown as StoreActions,
}));

const KRILLION = readFileSync('fixtures/shares/krillion-295.txt', 'utf8');
const box = () => screen.getByLabelText('Your shared result');
const paste = (text: string) => {
  fireEvent.paste(box(), { clipboardData: { getData: () => text } });
  fireEvent.change(box(), { target: { value: text } });
};

beforeEach(() => {
  actions.addPost.mockReset().mockResolvedValue({ ok: true });
  actions.countUnreadable.mockReset();
});

it('counts an unreadable pasted result once, without its text', () => {
  render(<PostScoreSheet initialText="" onClose={() => {}} />);
  paste('some other game 12');
  paste('some other game 13');
  expect(actions.countUnreadable.mock.calls).toEqual([['paste']]);
});

it('counts an unreadable shared result', () => {
  render(<PostScoreSheet initialText="some other game" wasShared onClose={() => {}} />);
  expect(actions.countUnreadable.mock.calls).toEqual([['share']]);
});

it('doesn’t count typing', () => {
  render(<PostScoreSheet initialText="" onClose={() => {}} />);
  fireEvent.change(box(), { target: { value: 'W' } });
  expect(actions.countUnreadable).not.toHaveBeenCalled();
});

it.each([
  ['share', true],
  ['paste', false],
] as const)('posts with the route: %s', async (route, wasShared) => {
  render(<PostScoreSheet initialText={wasShared ? KRILLION : ''} wasShared={wasShared} onClose={() => {}} />);
  if (!wasShared) paste(KRILLION);
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  await waitFor(() => expect(actions.addPost).toHaveBeenCalledWith(expect.objectContaining({ route })));
  expect(actions.countUnreadable).not.toHaveBeenCalled();
});
