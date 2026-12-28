import { Trip } from '../types/trip';
import {
  convertLegacyBackupToTrip,
  createStarterJapanTrip,
  upgradeUntouchedStarterTrip,
} from './seedData';

export const STORAGE_KEYS = {
  TRIPS: 'yuru_camp_trips_v1',
  ACTIVE_TRIP_ID: 'yuru_camp_active_trip_id',
  LAST_DAY_BY_TRIP: 'yuru_camp_last_day_by_trip',
  STARTER_DISMISSED: 'yuru_camp_starter_dismissed_v1',
} as const;

export function isStarterTripDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.STARTER_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function markStarterTripDismissed(): void {
  try {
    localStorage.setItem(STORAGE_KEYS.STARTER_DISMISSED, '1');
  } catch {
    // ignore
  }
}

export function isStarterJapanTrip(trip: Trip): boolean {
  return (
    trip.id === 'trip_japan_2026_starter' ||
    (trip.title === '日本寒假之旅' &&
      trip.startDate === '2026-01-21' &&
      trip.endDate === '2026-02-02')
  );
}

export function hasStarterJapanTrip(trips: Trip[]): boolean {
  return trips.some(isStarterJapanTrip);
}

export function loadTripsFromStorage(): Trip[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TRIPS);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;

    let anyChanged = false;
    const trips = (parsed as Trip[]).map((item) => {
      const res = upgradeUntouchedStarterTrip(item);
      if (res.upgraded) anyChanged = true;
      return res.trip;
    });

    // 若使用者未曾主動刪除預設的「日本寒假之旅」（例如先前遭雲端快照覆蓋），自動補回
    if (!isStarterTripDismissed() && !hasStarterJapanTrip(trips)) {
      trips.push(createStarterJapanTrip());
      anyChanged = true;
    }

    if (anyChanged) {
      saveTripsToStorage(trips);
    }
    return trips;
  } catch {
    return null;
  }
}

export function saveTripsToStorage(trips: Trip[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.TRIPS, JSON.stringify(trips));
  } catch {
    // 忽略隱私模式或空間已滿的例外
  }
}

export function loadActiveTripId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.ACTIVE_TRIP_ID);
  } catch {
    return null;
  }
}

export function saveActiveTripId(tripId: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ACTIVE_TRIP_ID, tripId);
  } catch {
    // ignore
  }
}

export function loadLastDayByTrip(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LAST_DAY_BY_TRIP);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function saveLastDayByTrip(map: Record<string, string>): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LAST_DAY_BY_TRIP, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function exportTripsToJson(trips: Trip[]): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      trips,
    },
    null,
    2
  );
}

export function parseImportedTrips(jsonText: string): Trip[] {
  const parsed = JSON.parse(jsonText);

  // 相容舊版單行程備份檔（例如 sample/japan_trip_2026_backup.json）
  const legacyTrip = convertLegacyBackupToTrip(parsed);
  if (legacyTrip) {
    return [legacyTrip];
  }

  const candidates = Array.isArray(parsed) ? parsed : parsed?.trips;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new Error('找不到有效的行程資料');
  }
  const validTrips: Trip[] = [];
  for (const item of candidates) {
    if (
      item &&
      typeof item === 'object' &&
      typeof item.title === 'string' &&
      typeof item.startDate === 'string' &&
      typeof item.endDate === 'string'
    ) {
      validTrips.push({
        id: typeof item.id === 'string' ? item.id : `trip_imp_${Date.now()}_${validTrips.length}`,
        title: item.title,
        startDate: item.startDate,
        endDate: item.endDate,
        currency: item.currency || 'JPY',
        exchangeRate:
          typeof item.exchangeRate === 'number' && item.exchangeRate > 0 ? item.exchangeRate : 0.22,
        translateLang: item.translateLang || 'ja',
        flights: Array.isArray(item.flights) ? item.flights : [],
        itinerary: item.itinerary && typeof item.itinerary === 'object' ? item.itinerary : {},
        expenses: Array.isArray(item.expenses) ? item.expenses : [],
        members:
          Array.isArray(item.members) && item.members.length > 0
            ? item.members
            : [{ id: 'member_me', name: '我', color: '#F59E0B' }],
        memberUids: Array.isArray(item.memberUids) ? item.memberUids : [],
        ownerUid: item.ownerUid ?? null,
        inviteCode:
          typeof item.inviteCode === 'string'
            ? item.inviteCode
            : Math.random().toString(36).slice(2, 8).toUpperCase(),
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
        updatedAt: Date.now(),
      });
    }
  }
  if (validTrips.length === 0) {
    throw new Error('匯入的檔案格式不正確');
  }
  return validTrips;
}
