export function isInAppBrowser(ua?: string): boolean {
  const agent = ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (!agent) return false;
  return /Line\/|Instagram|FBAN|FBAV|FB_IAB|Messenger|MicroMessenger|Threads|Twitter|; wv\)/i.test(
    agent
  );
}

export function isMobileBrowser(ua?: string): boolean {
  const agent = ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (!agent) return false;
  return /iPhone|iPad|iPod|Android/i.test(agent);
}

export function formatAuthError(err: unknown): {
  code: string;
  message: string;
  shouldFallbackToRedirect: boolean;
} {
  const code = (err as { code?: string })?.code ?? '';

  switch (code) {
    case 'auth/popup-blocked':
      return {
        code,
        message: '瀏覽器攔截了登入視窗，將自動切換為轉址方式登入…',
        shouldFallbackToRedirect: true,
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        message: '登入視窗已關閉；若手機一直自動關閉，請改用下方「改用轉址方式登入」或用 Safari / Chrome 開啟（auth/popup-closed-by-user）',
        shouldFallbackToRedirect: false,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: '已取消先前的登入視窗，請再點一次登入按鈕（auth/cancelled-popup-request）',
        shouldFallbackToRedirect: false,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message: 'Firebase 後台尚未啟用 Google 登入功能（auth/operation-not-allowed）',
        shouldFallbackToRedirect: false,
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: '目前網址尚未加入 Firebase 授權網域（auth/unauthorized-domain）',
        shouldFallbackToRedirect: false,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: '網路連線失敗，請確認網路後再試（auth/network-request-failed）',
        shouldFallbackToRedirect: false,
      };
    case 'auth/web-storage-unsupported':
      return {
        code,
        message: '此瀏覽器限制 Cookie／儲存空間（例如無痕模式或阻擋跨站追蹤），請改用一般分頁或關閉限制後再試（auth/web-storage-unsupported）',
        shouldFallbackToRedirect: false,
      };
    case 'auth/operation-not-supported-in-this-environment':
      return {
        code,
        message: '此瀏覽器環境不支援 Google 登入，請改用 Safari / Chrome 一般分頁開啟（auth/operation-not-supported-in-this-environment）',
        shouldFallbackToRedirect: false,
      };
    case 'auth/internal-error':
      return {
        code,
        message: 'Google 登入內部錯誤；若在 App 內建瀏覽器開啟，請改用 Safari / Chrome（auth/internal-error）',
        shouldFallbackToRedirect: false,
      };
    default:
      return {
        code: code || 'unknown',
        message: `Google 登入失敗（${code || 'unknown'}）`,
        shouldFallbackToRedirect: false,
      };
  }
}
