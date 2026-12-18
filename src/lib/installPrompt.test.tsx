// Chrome's install box on Android, caught at startup (a fresh module per file).
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AddToHomeScreen } from '../screens/AddToHomeScreen';
import { listenForInstallPrompt, promptInstall } from './installPrompt';

function installEvent(prompt: () => Promise<void> = () => Promise.resolve()) {
  return Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn(prompt),
    userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
  });
}

const installButton = () => screen.queryByRole('button', { name: 'Install Brag Board' });

describe('the Android install box', () => {
  it('does nothing before Chrome offers it', async () => {
    await expect(promptInstall()).resolves.toBeUndefined();
  });

  it('when dismissed or refused, hides the button, claims nothing, keeps the steps, and can be offered again', async () => {
    listenForInstallPrompt();
    const onContinue = vi.fn();
    render(<AddToHomeScreen context="android" inviteCode={null} onContinueInBrowser={onContinue} />);

    const dismissed = installEvent();
    act(() => {
      window.dispatchEvent(dismissed);
    });
    await act(async () => fireEvent.click(installButton()!));
    expect(dismissed.prompt).toHaveBeenCalledOnce();
    expect(installButton()).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('How to install');
    await act(() => promptInstall()); // An event can't be used twice.
    expect(dismissed.prompt).toHaveBeenCalledOnce();

    const refused = installEvent(() => Promise.reject(new DOMException('no', 'NotAllowedError')));
    act(() => {
      window.dispatchEvent(refused);
    });
    expect(installButton()).toBeInTheDocument();
    await act(async () => fireEvent.click(installButton()!));
    expect(refused.prompt).toHaveBeenCalledOnce();
    expect(installButton()).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Not now, continue in the browser' }));
    expect(onContinue).toHaveBeenCalledOnce();
  });
});
