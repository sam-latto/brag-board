import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { AuthProvider } from './data/auth';
import { sampleState, wordleNumber } from './data/sampleData';
import { StoreProvider } from './data/store';
import { localDay } from './lib/dates';

const SECRET = 'S3cret-Passw0rd-do-not-leak';
const EVIL = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script><a href="javascript:alert(1)">x</a>';

function copied(text: string) {
  const readText = vi.fn().mockResolvedValue(text);
  Object.defineProperty(navigator, 'clipboard', { value: { readText }, configurable: true });
  return readText;
}

function renderApp() {
  return render(
    <AuthProvider>
      <StoreProvider initialState={sampleState(localDay())}>
        <App />
      </StoreProvider>
    </AuthProvider>,
  );
}

async function openPostSheet() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Post a score' }));
  });
  return screen.getByRole('dialog', { name: 'Post a score' });
}

function storageText(): string {
  const dump = (s: Storage) =>
    Array.from({ length: s.length }, (_, i) => s.key(i))
      .map((k) => `${k}=${k ? s.getItem(k) : ''}`)
      .join('\n');
  return dump(localStorage) + dump(sessionStorage);
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
  delete (window as unknown as { __xss?: number }).__xss;
});

describe('unrecognized clipboard text never leaves the clipboard', () => {
  it.each([
    ['a password', SECRET],
    ['a too-long result', `PaintSwirl #21 — 250/300\n${SECRET}${'x'.repeat(3000)}`],
  ])('keeps %s out of the DOM, the text box and storage', async (_label, text) => {
    copied(text);
    const { baseElement } = renderApp();
    const dialog = await openPostSheet();
    expect(within(dialog).getByLabelText('Your shared result')).toHaveValue('');
    expect(within(dialog).queryByRole('alert')).toBeNull();
    expect(baseElement.outerHTML).not.toContain(SECRET);
    expect(storageText()).not.toContain(SECRET);

    // Closing and reopening doesn't bring it back either (the clipboard is re-read and refused again).
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    });
    const again = await openPostSheet();
    expect(within(again).getByLabelText('Your shared result')).toHaveValue('');
    expect(baseElement.outerHTML).not.toContain(SECRET);
  });
});

describe('a recognized copied result with markup appended', () => {
  it('isn’t filled in by itself; pasted by hand, it posts and shows as plain text, never as HTML', async () => {
    const text = `PaintSwirl #21 — 250/300\n${EVIL}`;
    copied(text);
    const { baseElement } = renderApp();
    const dialog = await openPostSheet();
    expect(within(dialog).getByLabelText('Your shared result')).toHaveValue('');
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Paste' }));
    });
    expect(within(dialog).getByLabelText('Your shared result')).toHaveValue(text);
    expect(within(dialog).getByText('PaintSwirl')).toBeInTheDocument();

    const noInjected = () => {
      expect(baseElement.querySelector('script')).toBeNull();
      expect(baseElement.querySelector('img[src="x"]')).toBeNull();
      expect(baseElement.querySelector('a[href^="javascript"]')).toBeNull();
      expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
    };
    noInjected();

    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Post' }));
    });
    expect(screen.queryByRole('dialog', { name: 'Post a score' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^PaintSwirl/ }));
    const shares = [...baseElement.querySelectorAll('pre.share')].map((p) => p.textContent ?? '');
    expect(shares.some((t) => t.includes(EVIL))).toBe(true);
    noInjected();
  });
});

describe('tapping + Post while the paste prompt is open', () => {
  it('reads the clipboard once and opens one sheet', async () => {
    let answer: (text: string) => void = () => {};
    const readText = vi.fn(() => new Promise<string>((resolve) => (answer = resolve)));
    Object.defineProperty(navigator, 'clipboard', { value: { readText }, configurable: true });
    renderApp();
    const button = screen.getByRole('button', { name: 'Post a score' });
    await act(async () => {
      fireEvent.click(button);
      fireEvent.click(button);
      fireEvent.click(button);
    });
    expect(readText).toHaveBeenCalledTimes(1);
    await act(async () => answer(SECRET));
    expect(screen.getAllByRole('dialog', { name: 'Post a score' })).toHaveLength(1);
    expect(screen.getByLabelText('Your shared result')).toHaveValue('');
  });
});

describe('the post sheet doesn’t wait for iPhone’s Paste button', () => {
  const RESULT = `Wordle ${wordleNumber(localDay()).toLocaleString('en-US')} 3/6\n\n⬛🟨⬛⬛⬛\n🟩🟩⬛🟨⬛\n🟩🟩🟩🟩🟩`;

  /** iPhone's Paste button is up; `answer(n, text)` taps it for the nth read. */
  function waitingForPaste() {
    const answers: ((text: string) => void)[] = [];
    const readText = vi.fn(() => new Promise<string>((resolve) => answers.push(resolve)));
    Object.defineProperty(navigator, 'clipboard', { value: { readText }, configurable: true });
    return { readText, answer: (text: string, n = 0) => answers[n]?.(text) };
  }

  it('opens at once, then fills in when Paste is tapped', async () => {
    const paste = waitingForPaste();
    renderApp();
    const dialog = await openPostSheet();
    expect(paste.readText).toHaveBeenCalledOnce();
    expect(within(dialog).getByRole('textbox')).toHaveValue('');
    await act(async () => paste.answer(RESULT));
    expect(within(dialog).getByRole('textbox')).toHaveValue(RESULT);
  });

  it('keeps what was typed while iPhone was asking', async () => {
    const paste = waitingForPaste();
    renderApp();
    const dialog = await openPostSheet();
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'typed by hand' } });
    await act(async () => paste.answer(RESULT));
    expect(within(dialog).getByRole('textbox')).toHaveValue('typed by hand');
  });

  it('doesn’t ask again or fill a reopened sheet while the first Paste button is still up', async () => {
    const paste = waitingForPaste();
    renderApp();
    fireEvent.click(within(await openPostSheet()).getByRole('button', { name: 'Close' }));
    const again = await openPostSheet();
    expect(paste.readText).toHaveBeenCalledOnce();
    await act(async () => paste.answer(RESULT));
    expect(within(again).getByRole('textbox')).toHaveValue('');
  });

  it('asks again once the first Paste button was answered', async () => {
    const paste = waitingForPaste();
    renderApp();
    fireEvent.click(within(await openPostSheet()).getByRole('button', { name: 'Close' }));
    await act(async () => paste.answer(''));
    const again = await openPostSheet();
    expect(paste.readText).toHaveBeenCalledTimes(2);
    await act(async () => paste.answer(RESULT, 1));
    expect(within(again).getByRole('textbox')).toHaveValue(RESULT);
  });
});

describe('the top "+ Post" button in the full app', () => {
  it('starts the clipboard read inside the tap, then opens the post sheet filled in', async () => {
    const result = `Wordle ${wordleNumber(localDay()).toLocaleString('en-US')} 3/6`;
    let answer: (text: string) => void = () => {};
    const readText = vi.fn(() => new Promise<string>((resolve) => (answer = resolve)));
    Object.defineProperty(navigator, 'clipboard', { value: { readText }, configurable: true });
    const { container } = renderApp();
    const button = screen.getByRole('button', { name: 'Post a score' });
    expect(button).toHaveTextContent(/^\+ Post$/);
    expect(button).toHaveClass('post-top');
    expect(button.closest('.app-header')).not.toBeNull();
    expect(container.querySelector('.postbar')).toBeNull();
    expect(screen.queryByText('+ Post a score')).toBeNull();

    // No act/await between the tap and this check: iPhone only allows a read that starts in the tap itself.
    fireEvent.click(button);
    expect(readText).toHaveBeenCalledTimes(1);

    await act(async () => answer(result));
    const dialog = screen.getByRole('dialog', { name: 'Post a score' });
    expect(within(dialog).getByLabelText('Your shared result')).toHaveValue(result);
  });
});
