import { describe, expect, it } from 'vitest';
import { formatAuthError, isInAppBrowser, isMobileBrowser } from '../utils/authHelper';

describe('authHelper', () => {
  it('detects common in-app WebView browsers where Google blocks OAuth', () => {
    expect(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile Line/14.0.0')).toBe(true);
    expect(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Instagram 310.0')).toBe(true);
    expect(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) [FBAN/FBIOS;FBAV/440.0]')).toBe(true);
    expect(isInAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36')).toBe(true);
    expect(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 Version/17.2 Mobile/15E148 Safari/604.1')).toBe(false);
    expect(isInAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36')).toBe(false);
  });

  it('detects mobile browsers accurately', () => {
    expect(isMobileBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) Safari/604.1')).toBe(true);
    expect(isMobileBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120.0 Mobile Safari/537.36')).toBe(true);
    expect(isMobileBrowser('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36')).toBe(false);
  });

  it('formats Firebase Auth error codes with actionable Traditional Chinese guidance', () => {
    const popupBlocked = formatAuthError({ code: 'auth/popup-blocked' });
    expect(popupBlocked.shouldFallbackToRedirect).toBe(true);
    expect(popupBlocked.code).toBe('auth/popup-blocked');

    const storageErr = formatAuthError({ code: 'auth/web-storage-unsupported' });
    expect(storageErr.shouldFallbackToRedirect).toBe(false);
    expect(storageErr.message).toContain('auth/web-storage-unsupported');

    const unauthorized = formatAuthError({ code: 'auth/unauthorized-domain' });
    expect(unauthorized.message).toContain('授權網域');
    expect(unauthorized.message).toContain('auth/unauthorized-domain');

    const unknown = formatAuthError({ code: 'auth/some-weird-code' });
    expect(unknown.message).toContain('auth/some-weird-code');
  });
});
