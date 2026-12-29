import {
  CURRENCY_MAP,
  CurrencyCode,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  ExpenseRecord,
  FlightInfo,
  ITINERARY_CATEGORIES,
  ItineraryCategory,
  ItineraryItem,
  LodgingInfo,
  MEMBER_COLORS,
  TRANSLATE_LANG_OPTIONS,
  TranslateLang,
  Trip,
  TripMember,
} from '../types/trip';
import { convertLegacyBackupToTrip } from './seedData';

export const STORAGE_KEYS = {
  TRIPS: 'yuru_camp_trips_v1',
  ACTIVE_TRIP_ID: 'yuru_camp_active_trip_id',
  LAST_DAY_BY_TRIP: 'yuru_camp_last_day_by_trip',
} as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_LANGS = new Set<TranslateLang>(TRANSLATE_LANG_OPTIONS.map((o) => o.code));
const VALID_EXPENSE_CATS = new Set<ExpenseCategory>(EXPENSE_CATEGORIES.map((c) => c.value));
const VALID_ITINERARY_CATS = new Set<ItineraryCategory>(ITINERARY_CATEGORIES.map((c) => c.value));

export function normalizeTrip(raw: unknown, fallbackIndex = 0): Trip | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const item = raw as Record<string, unknown>;

  if (
    typeof item.title !== 'string' ||
    !item.title.trim() ||
    typeof item.startDate !== 'string' ||
    !DATE_RE.test(item.startDate) ||
    typeof item.endDate !== 'string' ||
    !DATE_RE.test(item.endDate)
  ) {
    return null;
  }

  const startDate = item.startDate;
  const endDate = item.endDate < startDate ? startDate : item.endDate;

  const rawCurrency = item.currency as CurrencyCode;
  const currency: CurrencyCode =
    typeof rawCurrency === 'string' && rawCurrency in CURRENCY_MAP ? rawCurrency : 'JPY';
  const currencyMeta = CURRENCY_MAP[currency];

  const rawLang = item.translateLang as TranslateLang;
  const translateLang: TranslateLang =
    typeof rawLang === 'string' && VALID_LANGS.has(rawLang) ? rawLang : currencyMeta.suggestedLang;

  const exchangeRate =
    currency === 'TWD'
      ? 1
      : typeof item.exchangeRate === 'number' &&
          Number.isFinite(item.exchangeRate) &&
          item.exchangeRate > 0
        ? item.exchangeRate
        : currencyMeta.defaultRate;

  let customRates: Partial<Record<CurrencyCode, number>> | undefined;
  if (item.customRates && typeof item.customRates === 'object' && !Array.isArray(item.customRates)) {
    const cleanedRates: Partial<Record<CurrencyCode, number>> = {};
    for (const [k, v] of Object.entries(item.customRates as Record<string, unknown>)) {
      if (k in CURRENCY_MAP && k !== 'TWD') {
        const num = Number(v);
        if (Number.isFinite(num) && num > 0) {
          cleanedRates[k as CurrencyCode] = num;
        }
      }
    }
    if (Object.keys(cleanedRates).length > 0) {
      customRates = cleanedRates;
    }
  }

  const rawMembers = Array.isArray(item.members) ? item.members : [];
  const members: TripMember[] = [];
  const seenMemberIds = new Set<string>();
  for (const m of rawMembers) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) continue;
    const rec = m as Record<string, unknown>;
    if (typeof rec.id !== 'string' || !rec.id.trim() || typeof rec.name !== 'string' || !rec.name.trim()) {
      continue;
    }
    const id = rec.id.trim();
    if (seenMemberIds.has(id)) continue;
    seenMemberIds.add(id);
    members.push({
      id,
      name: rec.name.trim(),
      uid: typeof rec.uid === 'string' && rec.uid ? rec.uid : null,
      email: typeof rec.email === 'string' ? rec.email : null,
      photoURL: typeof rec.photoURL === 'string' ? rec.photoURL : null,
      color:
        typeof rec.color === 'string' && rec.color.trim()
          ? rec.color
          : MEMBER_COLORS[members.length % MEMBER_COLORS.length],
    });
  }
  if (members.length === 0) {
    members.push({ id: 'member_me', name: '我', uid: null, color: MEMBER_COLORS[0] });
  }

  const flights: FlightInfo[] = [];
  if (Array.isArray(item.flights)) {
    const seenFlightIds = new Set<string>();
    for (const f of item.flights) {
      if (!f || typeof f !== 'object' || Array.isArray(f)) continue;
      const rec = f as Record<string, unknown>;
      if (
        typeof rec.id !== 'string' ||
        !rec.id.trim() ||
        typeof rec.date !== 'string' ||
        !DATE_RE.test(rec.date) ||
        typeof rec.from !== 'string' ||
        !rec.from.trim() ||
        typeof rec.to !== 'string' ||
        !rec.to.trim()
      ) {
        continue;
      }
      const id = rec.id.trim();
      if (seenFlightIds.has(id)) continue;
      seenFlightIds.add(id);
      flights.push({
        id,
        date: rec.date,
        type: typeof rec.type === 'string' && rec.type.trim() ? rec.type : '去程',
        from: rec.from.trim().toUpperCase(),
        to: rec.to.trim().toUpperCase(),
        dep: typeof rec.dep === 'string' && rec.dep ? rec.dep : '00:00',
        arr: typeof rec.arr === 'string' && rec.arr ? rec.arr : '00:00',
        ...(typeof rec.flightNumber === 'string' && rec.flightNumber.trim()
          ? { flightNumber: rec.flightNumber.trim() }
          : {}),
      });
    }
  }

  const lodgings: LodgingInfo[] = [];
  if (Array.isArray(item.lodgings)) {
    const seenLodgingIds = new Set<string>();
    for (const l of item.lodgings) {
      if (!l || typeof l !== 'object' || Array.isArray(l)) continue;
      const rec = l as Record<string, unknown>;
      if (
        typeof rec.id !== 'string' ||
        !rec.id.trim() ||
        typeof rec.name !== 'string' ||
        !rec.name.trim() ||
        typeof rec.checkInDate !== 'string' ||
        !DATE_RE.test(rec.checkInDate)
      ) {
        continue;
      }
      const id = rec.id.trim();
      if (seenLodgingIds.has(id)) continue;
      seenLodgingIds.add(id);
      const checkInDate = rec.checkInDate;
      const rawOut =
        typeof rec.checkOutDate === 'string' && DATE_RE.test(rec.checkOutDate)
          ? rec.checkOutDate
          : checkInDate;
      const checkOutDate = rawOut < checkInDate ? checkInDate : rawOut;
      lodgings.push({
        id,
        checkInDate,
        checkOutDate,
        type: typeof rec.type === 'string' && rec.type.trim() ? rec.type.trim() : '飯店',
        name: rec.name.trim(),
        checkInTime:
          typeof rec.checkInTime === 'string' && rec.checkInTime.trim()
            ? rec.checkInTime.trim()
            : '15:00',
        checkOutTime:
          typeof rec.checkOutTime === 'string' && rec.checkOutTime.trim()
            ? rec.checkOutTime.trim()
            : '11:00',
        ...(typeof rec.address === 'string' && rec.address.trim()
          ? { address: rec.address.trim() }
          : {}),
        ...(typeof rec.confirmationCode === 'string' && rec.confirmationCode.trim()
          ? { confirmationCode: rec.confirmationCode.trim() }
          : {}),
      });
    }
  }

  let budgetTWD: number | null | undefined;
  if (item.budgetTWD === null) {
    budgetTWD = null;
  } else if (
    typeof item.budgetTWD === 'number' &&
    Number.isFinite(item.budgetTWD) &&
    item.budgetTWD > 0
  ) {
    budgetTWD = Math.round(item.budgetTWD);
  }

  const itinerary: Record<string, ItineraryItem[]> = {};
  if (item.itinerary && typeof item.itinerary === 'object' && !Array.isArray(item.itinerary)) {
    const rawIt = item.itinerary as Record<string, unknown>;
    const seenItIds = new Set<string>();
    for (const [dateKey, list] of Object.entries(rawIt)) {
      if (!DATE_RE.test(dateKey) || !Array.isArray(list)) continue;
      const validList: ItineraryItem[] = [];
      for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const rec = entry as Record<string, unknown>;
        const baseId =
          typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `it_${dateKey}_${i}`;
        let id = baseId;
        let suffix = 1;
        while (seenItIds.has(id)) {
          id = `${baseId}_${suffix++}`;
        }
        seenItIds.add(id);
        const cat = rec.category as ItineraryCategory;
        validList.push({
          id,
          time: typeof rec.time === 'string' && rec.time.trim() ? rec.time.trim() : '10:00',
          category: VALID_ITINERARY_CATS.has(cat) ? cat : '其他',
          location: typeof rec.location === 'string' && rec.location.trim() ? rec.location.trim() : '未命名行程',
          note: typeof rec.note === 'string' ? rec.note : '',
        });
      }
      itinerary[dateKey] = validList;
    }
  }

  const expenses: ExpenseRecord[] = [];
  if (Array.isArray(item.expenses)) {
    const seenExpIds = new Set<string>();
    const now = Date.now();
    for (let i = 0; i < item.expenses.length; i++) {
      const e = item.expenses[i];
      if (!e || typeof e !== 'object' || Array.isArray(e)) continue;
      const rec = e as Record<string, unknown>;
      const amount = Number(rec.amount);
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const baseId =
        typeof rec.id === 'string' && rec.id.trim()
          ? rec.id.trim()
          : `exp_norm_${now}_${fallbackIndex}_${i}`;
      let id = baseId;
      let suffix = 1;
      while (seenExpIds.has(id)) {
        id = `${baseId}_${suffix++}`;
      }
      seenExpIds.add(id);

      const expCurrencyRaw = rec.currency as CurrencyCode;
      const expCurrency: CurrencyCode =
        typeof expCurrencyRaw === 'string' && expCurrencyRaw in CURRENCY_MAP
          ? expCurrencyRaw
          : currency;
      const expCat = rec.category as ExpenseCategory;
      const participants = Array.isArray(rec.participants)
        ? rec.participants.filter((p): p is string => typeof p === 'string' && p.length > 0)
        : [];
      const splitMode: 'equal' | 'custom' = rec.splitMode === 'custom' ? 'custom' : 'equal';
      let customSplits: Record<string, number> | undefined;
      if (rec.customSplits && typeof rec.customSplits === 'object' && !Array.isArray(rec.customSplits)) {
        const cleaned: Record<string, number> = {};
        for (const [k, v] of Object.entries(rec.customSplits as Record<string, unknown>)) {
          const num = Number(v);
          if (Number.isFinite(num) && num > 0) {
            cleaned[k] = num;
          }
        }
        if (Object.keys(cleaned).length > 0) {
          customSplits = cleaned;
        }
      }

      const paidBy =
        typeof rec.paidBy === 'string' && rec.paidBy.trim() ? rec.paidBy.trim() : members[0].id;
      const date =
        typeof rec.date === 'string' && DATE_RE.test(rec.date) ? rec.date : startDate;

      expenses.push({
        id,
        date,
        type: rec.type === 'settlement' ? 'settlement' : 'expense',
        category: VALID_EXPENSE_CATS.has(expCat) ? expCat : '其他',
        title: typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : '支出項目',
        amount,
        currency: expCurrency,
        paidBy,
        splitMode,
        participants,
        ...(customSplits ? { customSplits } : {}),
        createdAt:
          typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt)
            ? rec.createdAt
            : now + i,
      });
    }
  }

  const now = Date.now();
  return {
    id:
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : `trip_imp_${now}_${fallbackIndex}`,
    title: item.title.trim(),
    startDate,
    endDate,
    currency,
    exchangeRate,
    ...(customRates ? { customRates } : {}),
    translateLang,
    flights,
    lodgings,
    ...(budgetTWD !== undefined ? { budgetTWD } : {}),
    itinerary,
    expenses,
    members,
    memberUids: Array.isArray(item.memberUids)
      ? Array.from(new Set(item.memberUids.filter((u): u is string => typeof u === 'string' && u.length > 0)))
      : [],
    ownerUid: typeof item.ownerUid === 'string' && item.ownerUid ? item.ownerUid : null,
    inviteCode:
      typeof item.inviteCode === 'string' && item.inviteCode.trim()
        ? item.inviteCode.trim().toUpperCase()
        : Math.random().toString(36).slice(2, 8).toUpperCase(),
    createdAt:
      typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : now,
    updatedAt:
      typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : now,
  };
}

export function loadTripsFromStorage(): Trip[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TRIPS);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const valid = parsed
      .map((item, idx) => normalizeTrip(item, idx))
      .filter((t): t is Trip => t !== null);
    return valid.length > 0 ? valid : null;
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

  // 相容舊版單行程備份檔（{ tripData: { itinerary, expenses }, rate }）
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
    const normalized = normalizeTrip(item, validTrips.length);
    if (normalized) {
      validTrips.push({ ...normalized, updatedAt: Date.now() });
    }
  }
  if (validTrips.length === 0) {
    throw new Error('匯入的檔案格式不正確');
  }
  return validTrips;
}
