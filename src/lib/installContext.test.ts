import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  detectInstallContext,
  installStepSkipped,
  isIpad,
  rememberInstallStepSkipped,
  type Device,
} from './installContext';

const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iphoneInstagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101',
  ipadAsMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  android:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

const device = (userAgent: string, more: Partial<Device> = {}): Device => ({
  userAgent,
  platform: '',
  maxTouchPoints: 0,
  standalone: false,
  ...more,
});

describe('detectInstallContext', () => {
  it('knows each phone browser', () => {
    expect(detectInstallContext(device(UA.iphoneSafari))).toBe('ios-safari');
    expect(detectInstallContext(device(UA.iphoneChrome))).toBe('ios-other');
    expect(detectInstallContext(device(UA.iphoneInstagram))).toBe('ios-other');
    expect(detectInstallContext(device(UA.android))).toBe('android');
  });

  it('treats an iPad (which says it is a Mac) as iPhone, and a real Mac as a computer', () => {
    expect(detectInstallContext(device(UA.ipadAsMac, { platform: 'MacIntel', maxTouchPoints: 5 }))).toBe('ios-safari');
    expect(detectInstallContext(device(UA.ipadAsMac, { platform: 'MacIntel', maxTouchPoints: 0 }))).toBe('desktop');
    expect(detectInstallContext(device(UA.windows))).toBe('desktop');
  });

  it('tells an iPad from an iPhone and a real Mac', () => {
    expect(isIpad(device(UA.ipadAsMac, { platform: 'MacIntel', maxTouchPoints: 5 }))).toBe(true);
    expect(isIpad(device(UA.iphoneSafari.replace('iPhone', 'iPad')))).toBe(true);
    expect(isIpad(device(UA.iphoneSafari, { platform: 'iPhone', maxTouchPoints: 5 }))).toBe(false);
    expect(isIpad(device(UA.ipadAsMac, { platform: 'MacIntel', maxTouchPoints: 0 }))).toBe(false);
  });

  it('asks nothing once opened from the home screen', () => {
    expect(detectInstallContext(device(UA.iphoneSafari, { standalone: true }))).toBe('standalone');
    expect(detectInstallContext(device(UA.android, { standalone: true }))).toBe('standalone');
  });

  it('reads the real browser in jsdom without crashing', () => {
    expect(detectInstallContext()).toBe('desktop');
  });
});

describe('remembering "continue in the browser"', () => {
  afterEach(() => localStorage.clear());

  it('is off until chosen, then stays on', () => {
    expect(installStepSkipped()).toBe(false);
    rememberInstallStepSkipped();
    expect(installStepSkipped()).toBe(true);
  });
});

describe('detectInstallContext edge cases', () => {
  const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';

  it('sends every other iPhone browser and in-app browser to Safari', () => {
    for (const tail of [
      'FxiOS/133.0 Mobile/15E148 Safari/605.1.15',
      'EdgiOS/131.0 Version/18.0 Mobile/15E148 Safari/604.1',
      'Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0]',
      'Mobile/15E148 Snapchat/13.0',
      'Mobile/15E148 GSA/350.0 Safari/604.1',
    ]) {
      expect(detectInstallContext(device(`${ios} ${tail}`))).toBe('ios-other');
    }
  });

  it('knows an iPad or iPod that says so, and an iPadOS Chrome that says it is a Mac', () => {
    expect(detectInstallContext(device(UA.iphoneSafari.replace('iPhone', 'iPad')))).toBe('ios-safari');
    expect(detectInstallContext(device(UA.iphoneSafari.replace('iPhone', 'iPod touch')))).toBe('ios-safari');
    const macChrome = UA.ipadAsMac.replace('Version/18.1', 'CriOS/131.0');
    expect(detectInstallContext(device(macChrome, { platform: 'MacIntel', maxTouchPoints: 5 }))).toBe('ios-other');
  });

  it('treats an Android in-app browser as Android, and touch laptops as computers', () => {
    expect(detectInstallContext(device(`${UA.android} [FB_IAB/FB4A;FBAV/490.0]`))).toBe('android');
    expect(detectInstallContext(device(UA.windows, { platform: 'Win32', maxTouchPoints: 10 }))).toBe('desktop');
    expect(detectInstallContext(device(UA.ipadAsMac, { platform: 'MacIntel', maxTouchPoints: 1 }))).toBe('desktop');
    expect(detectInstallContext(device(''))).toBe('desktop');
  });

  it('only asks on phones', async () => {
    const { asksToInstall } = await import('./installContext');
    expect(asksToInstall('ios-safari')).toBe(true);
    expect(asksToInstall('ios-other')).toBe(true);
    expect(asksToInstall('android')).toBe(true);
    expect(asksToInstall('standalone')).toBe(false);
    expect(asksToInstall('desktop')).toBe(false);
  });
});

describe('remembering the choice when storage is refused', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reads as not skipped and does not throw', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(() => rememberInstallStepSkipped()).not.toThrow();
    expect(installStepSkipped()).toBe(false);
  });

  it('only counts the exact value it wrote', () => {
    localStorage.setItem('brag-board.install-step-skipped', 'true');
    expect(installStepSkipped()).toBe(false);
    localStorage.clear();
  });
});
