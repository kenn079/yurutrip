const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'] as const;

export interface TripDateInfo {
  fullDate: string; // YYYY-MM-DD
  dayDisplay: string; // M/D
  weekday: string; // 日/一/二/三/四/五/六
}

/**
 * 以本地中午 12:00 解析 YYYY-MM-DD，避免任何時區偏移問題
 */
export function parseLocalDate(ymd: string): Date {
  const fallback = () => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  };
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return fallback();
  }
  const [year, month, day] = ymd.split('-').map(Number);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return fallback();
  }
  const d = new Date(year, month - 1, day, 12, 0, 0);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return fallback();
  }
  return d;
}

/**
 * 格式化 Date 為本地 YYYY-MM-DD，不使用 toISOString()
 */
export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 產生起訖日期之間的所有日期清單（安全限制 1 ~ 90 天）
 */
export function generateTripDates(startDate: string, endDate: string): TripDateInfo[] {
  const start = parseLocalDate(startDate);
  const end = parseLocalDate(endDate);
  const diffMs = end.getTime() - start.getTime();
  const rawDays = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;
  const totalDays = Math.max(1, Math.min(90, rawDays));

  const result: TripDateInfo[] = [];
  for (let i = 0; i < totalDays; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12, 0, 0);
    result.push({
      fullDate: formatLocalDate(d),
      dayDisplay: `${d.getMonth() + 1}/${d.getDate()}`,
      weekday: WEEKDAYS[d.getDay()],
    });
  }
  return result;
}

/**
 * 顯示區間，例如 2026/01/21 - 02/02（跨年時會顯示完整年份）
 */
export function formatDateRange(startDate: string, endDate: string): string {
  const s = parseLocalDate(startDate);
  const e = parseLocalDate(endDate);
  const sy = s.getFullYear();
  const sm = String(s.getMonth() + 1).padStart(2, '0');
  const sd = String(s.getDate()).padStart(2, '0');
  const ey = e.getFullYear();
  const em = String(e.getMonth() + 1).padStart(2, '0');
  const ed = String(e.getDate()).padStart(2, '0');

  if (sy === ey && sm === em && sd === ed) {
    return `${sy}/${sm}/${sd}`;
  }
  if (sy === ey) {
    return `${sy}/${sm}/${sd} - ${em}/${ed}`;
  }
  return `${sy}/${sm}/${sd} - ${ey}/${em}/${ed}`;
}

export function formatShortDate(ymd: string): string {
  const d = parseLocalDate(ymd);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/**
 * 計算兩個 YYYY-MM-DD 日期之間相差的天數（toYmd - fromYmd）
 */
export function diffDays(fromYmd: string, toYmd: string): number {
  const from = parseLocalDate(fromYmd);
  const to = parseLocalDate(toYmd);
  return Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * 將 YYYY-MM-DD 日期平移指定天數
 */
export function shiftDateString(ymd: string, deltaDays: number): string {
  const d = parseLocalDate(ymd);
  const shifted = new Date(d.getFullYear(), d.getMonth(), d.getDate() + deltaDays, 12, 0, 0);
  return formatLocalDate(shifted);
}

/**
 * 取得預設的新行程日期區間（從本地今天起算共 days 天）
 */
export function getDefaultTripDateRange(days = 5): { startDate: string; endDate: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  const safeDays = Math.max(1, days);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + (safeDays - 1), 12, 0, 0);
  return {
    startDate: formatLocalDate(start),
    endDate: formatLocalDate(end),
  };
}
