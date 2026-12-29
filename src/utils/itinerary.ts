import { ExpenseCategory, ItineraryCategory, ItineraryItem } from '../types/trip';

/**
 * 解析 HH:mm 為當日分鐘數；格式無效時回傳 1440（排至最後）
 */
export function parseTimeToMinutes(time: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec((time ?? '').trim());
  if (!match) return 24 * 60;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return 24 * 60;
  }
  return hours * 60 + minutes;
}

/**
 * 依時間穩定排序行程節點（回傳新陣列，不修改原陣列）
 */
export function sortItineraryItemsByTime(items: ItineraryItem[]): ItineraryItem[] {
  return items
    .map((item, index) => ({ item, index, min: parseTimeToMinutes(item.time) }))
    .sort((a, b) => (a.min !== b.min ? a.min - b.min : a.index - b.index))
    .map((entry) => entry.item);
}

/**
 * 依時間插入新行程節點（相同時間會接在既有同時間節點之後）
 */
export function insertItineraryItemByTime(
  items: ItineraryItem[],
  newItem: ItineraryItem
): ItineraryItem[] {
  const targetMin = parseTimeToMinutes(newItem.time);
  const idx = items.findIndex((it) => parseTimeToMinutes(it.time) > targetMin);
  if (idx === -1) {
    return [...items, newItem];
  }
  return [...items.slice(0, idx), newItem, ...items.slice(idx)];
}

/**
 * 判斷目前清單是否已依時間升冪排序
 */
export function isItinerarySortedByTime(items: ItineraryItem[]): boolean {
  for (let i = 1; i < items.length; i++) {
    if (parseTimeToMinutes(items[i].time) < parseTimeToMinutes(items[i - 1].time)) {
      return false;
    }
  }
  return true;
}

/**
 * 產生免付費 API 的 Google Maps 當日多點路線連結
 * - 1 站：單點搜尋
 * - 2 站：起點 → 終點
 * - 3~11 站：起點 + 最多 9 個 waypoints + 終點
 */
export function buildGoogleMapsRouteUrl(locations: string[]): string | null {
  const clean: string[] = [];
  for (const raw of locations) {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) continue;
    if (clean.length === 0 || clean[clean.length - 1] !== trimmed) {
      clean.push(trimmed);
    }
  }
  if (clean.length === 0) return null;
  if (clean.length === 1) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clean[0])}`;
  }
  if (clean.length === 2) {
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(clean[0])}&destination=${encodeURIComponent(clean[1])}`;
  }
  const capped = clean.slice(0, 11);
  const origin = encodeURIComponent(capped[0]);
  const destination = encodeURIComponent(capped[capped.length - 1]);
  const waypoints = encodeURIComponent(
    capped
      .slice(1, -1)
      .map((s) => s.replace(/\|/g, ' '))
      .join('|')
  );
  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&waypoints=${waypoints}`;
}

const ACCOMMODATION_KEYWORD_RE = /露營場|營地|飯店|旅館|民宿|住宿|hotel|inn|hostel/i;

/**
 * 將行程分類對應為記帳分類，供「記這站的花費」自動帶入
 */
export function mapItineraryToExpenseCategory(
  category: ItineraryCategory,
  location?: string
): ExpenseCategory {
  if (category === '美食') return '食';
  if (category === '交通' || category === '航班') return '行';
  if (category === '購物') return '其他';
  if (location && ACCOMMODATION_KEYWORD_RE.test(location)) return '住';
  if (category === '景點') return '樂';
  return '其他';
}
