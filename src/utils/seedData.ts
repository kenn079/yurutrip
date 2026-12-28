import {
  CURRENCY_MAP,
  CurrencyCode,
  ExpenseCategory,
  ExpenseRecord,
  FlightInfo,
  ItineraryCategory,
  ItineraryItem,
  MEMBER_COLORS,
  TranslateLang,
  Trip,
  TripMember,
  UserProfile,
} from '../types/trip';
import { JAPAN_TRIP_2026_BACKUP } from './japanTrip2026Backup';

const VALID_ITINERARY_CATEGORIES = new Set<ItineraryCategory>([
  '景點',
  '交通',
  '航班',
  '美食',
  '購物',
  '其他',
]);

const VALID_EXPENSE_CATEGORIES = new Set<ExpenseCategory>([
  '食',
  '衣',
  '住',
  '行',
  '育',
  '樂',
  '其他',
]);

const VALID_CURRENCIES = new Set<CurrencyCode>([
  'JPY',
  'KRW',
  'USD',
  'EUR',
  'THB',
  'HKD',
  'SGD',
  'TWD',
]);

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/**
 * 將舊版單行程備份格式（例如 sample/japan_trip_2026_backup.json 的 { tripData: { itinerary, expenses }, rate }）
 * 轉換為新版多行程與旅伴分帳 Trip 結構
 */
export function convertLegacyBackupToTrip(
  raw: unknown,
  options?: {
    id?: string;
    title?: string;
    owner?: UserProfile | null;
    existingTrip?: Trip;
  }
): Trip | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const root = raw as Record<string, unknown>;

  // 若已具備新版 Trip 結構（startDate / endDate 為字串），交由新版解析器處理
  if (typeof root.startDate === 'string' && typeof root.endDate === 'string') {
    return null;
  }

  const dataNode =
    root.tripData && typeof root.tripData === 'object' && !Array.isArray(root.tripData)
      ? (root.tripData as Record<string, unknown>)
      : root;

  const rawItinerary =
    dataNode.itinerary && typeof dataNode.itinerary === 'object' && !Array.isArray(dataNode.itinerary)
      ? (dataNode.itinerary as Record<string, unknown>)
      : null;
  const rawExpenses =
    dataNode.expenses && typeof dataNode.expenses === 'object' && !Array.isArray(dataNode.expenses)
      ? (dataNode.expenses as Record<string, unknown>)
      : null;

  if (!rawItinerary && !rawExpenses) return null;

  const dateKeys = new Set<string>();
  if (rawItinerary) {
    Object.keys(rawItinerary).forEach((k) => {
      if (DATE_KEY_RE.test(k)) dateKeys.add(k);
    });
  }
  if (rawExpenses) {
    Object.keys(rawExpenses).forEach((k) => {
      if (DATE_KEY_RE.test(k)) dateKeys.add(k);
    });
  }
  if (dateKeys.size === 0) return null;

  const sortedDates = Array.from(dateKeys).sort();
  const startDate = sortedDates[0];
  const endDate = sortedDates[sortedDates.length - 1];

  const existing = options?.existingTrip;
  const owner = options?.owner;
  const defaultMember: TripMember = {
    id: owner ? `u_${owner.uid}` : 'member_me',
    name: owner?.displayName || '我',
    uid: owner?.uid ?? null,
    email: owner?.email ?? null,
    photoURL: owner?.photoURL ?? null,
    color: MEMBER_COLORS[0],
  };

  const members =
    existing && existing.members && existing.members.length > 0
      ? existing.members
      : [defaultMember];
  const primaryMemberId = members[0].id;

  const itinerary: Record<string, ItineraryItem[]> = {};
  if (rawItinerary) {
    for (const dateKey of Object.keys(rawItinerary).sort()) {
      if (!DATE_KEY_RE.test(dateKey)) continue;
      const list = rawItinerary[dateKey];
      if (!Array.isArray(list)) continue;
      itinerary[dateKey] = list
        .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
        .map((entry, idx) => {
          const cat = entry.category as ItineraryCategory;
          const rawId = entry.id;
          return {
            id:
              typeof rawId === 'string' && rawId.startsWith('it_')
                ? rawId
                : `it_${rawId ?? `${dateKey}_${idx}`}`,
            time:
              typeof entry.time === 'string' && entry.time.trim()
                ? entry.time.trim()
                : '10:00',
            category: VALID_ITINERARY_CATEGORIES.has(cat) ? cat : '其他',
            location: String(entry.location ?? '').trim() || '未命名行程',
            note: typeof entry.note === 'string' ? entry.note : '',
          };
        });
    }
  }

  const expenses: ExpenseRecord[] = [];
  if (rawExpenses) {
    let fallbackOffset = 0;
    for (const dateKey of Object.keys(rawExpenses).sort()) {
      if (!DATE_KEY_RE.test(dateKey)) continue;
      const list = rawExpenses[dateKey];
      if (!Array.isArray(list)) continue;
      for (const rawExp of list) {
        if (!rawExp || typeof rawExp !== 'object') continue;
        const entry = rawExp as Record<string, unknown>;
        const amount = Number(entry.amount);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const cat = entry.category as ExpenseCategory;
        const curr = entry.currency as CurrencyCode;
        const rawId = entry.id;
        const createdAt =
          typeof rawId === 'number' && rawId > 1_000_000_000_000
            ? rawId
            : Date.now() + fallbackOffset++;

        expenses.push({
          id:
            typeof rawId === 'string' && rawId.startsWith('exp_')
              ? rawId
              : `exp_${rawId ?? `${dateKey}_${fallbackOffset}`}`,
          date: dateKey,
          type: 'expense',
          category: VALID_EXPENSE_CATEGORIES.has(cat) ? cat : '其他',
          title: String(entry.title ?? '').trim() || '支出項目',
          amount,
          currency: VALID_CURRENCIES.has(curr) ? curr : 'JPY',
          paidBy: primaryMemberId,
          splitMode: 'equal',
          participants: [primaryMemberId],
          createdAt,
        });
      }
    }
  }

  const defaultJapan2026Flights: FlightInfo[] =
    startDate === '2026-01-21' && endDate === '2026-02-02'
      ? [
          {
            id: 'fl_go_2026',
            date: '2026-01-21',
            type: '去程',
            from: 'KHH',
            to: 'KIX',
            dep: '14:45',
            arr: '18:30',
          },
          {
            id: 'fl_back_2026',
            date: '2026-02-02',
            type: '回程',
            from: 'NRT',
            to: 'TPE',
            dep: '10:55',
            arr: '14:20',
          },
        ]
      : [];

  const rawRate = typeof root.rate === 'number' ? root.rate : Number(root.rate);
  const exchangeRate = Number.isFinite(rawRate) && rawRate > 0 ? rawRate : 0.22;
  const now = Date.now();

  return {
    id: existing?.id ?? options?.id ?? generateId('trip_imp'),
    title:
      options?.title ??
      existing?.title ??
      (typeof root.title === 'string' && root.title.trim() ? root.title.trim() : '日本寒假之旅'),
    startDate,
    endDate,
    currency: 'JPY',
    exchangeRate,
    translateLang: 'ja',
    flights: Array.isArray(root.flights) ? (root.flights as FlightInfo[]) : defaultJapan2026Flights,
    itinerary,
    expenses,
    members,
    memberUids: existing?.memberUids ?? (owner ? [owner.uid] : []),
    ownerUid: existing?.ownerUid ?? owner?.uid ?? null,
    inviteCode: existing?.inviteCode ?? generateInviteCode(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

export function createStarterJapanTrip(owner?: UserProfile | null): Trip {
  return convertLegacyBackupToTrip(JAPAN_TRIP_2026_BACKUP, {
    id: 'trip_japan_2026_starter',
    title: '日本寒假之旅',
    owner,
  })!;
}

/**
 * 判斷是否為尚未編輯過的舊版兩筆空白預設行程；若是則可安全自動升級為完整備份資料
 */
export function isUntouchedStarterTrip(trip: Trip): boolean {
  if (trip.id !== 'trip_japan_2026_starter') return false;
  if ((trip.expenses?.length ?? 0) > 0) return false;
  const items = Object.values(trip.itinerary || {}).flat();
  if (items.length === 0 || items.length > 2) return false;
  return items.every(
    (item) =>
      (item.id === 'it_starter_1' && item.location === '搭車前往大阪市區') ||
      (item.id === 'it_starter_2' && item.location === '前往成田機場 (NRT)')
  );
}

export function upgradeUntouchedStarterTrip(trip: Trip): { trip: Trip; upgraded: boolean } {
  if (!isUntouchedStarterTrip(trip)) {
    return { trip, upgraded: false };
  }
  const converted = convertLegacyBackupToTrip(JAPAN_TRIP_2026_BACKUP, {
    existingTrip: trip,
  });
  return converted ? { trip: converted, upgraded: true } : { trip, upgraded: false };
}

/**
 * 將本機或匯入行程綁定至登入的 Google 使用者，並同步更新原本預設旅伴的支出付款/分攤 ID
 */
export function bindTripToOwner(trip: Trip, owner: UserProfile): Trip {
  const targetMemberId = `u_${owner.uid}`;
  const alreadyBound = trip.members.some(
    (m) => m.uid === owner.uid || m.id === targetMemberId
  );

  let nextMembers = trip.members;
  let nextExpenses = trip.expenses || [];

  if (!alreadyBound && trip.members.length > 0 && !trip.members[0].uid) {
    const oldMemberId = trip.members[0].id;
    nextMembers = trip.members.map((m, idx) =>
      idx === 0
        ? {
            ...m,
            id: targetMemberId,
            name: owner.displayName || m.name,
            uid: owner.uid,
            email: owner.email,
            photoURL: owner.photoURL,
          }
        : m
    );
    nextExpenses = nextExpenses.map((exp) => {
      let nextCustomSplits = exp.customSplits;
      if (exp.customSplits && oldMemberId in exp.customSplits) {
        const copy = { ...exp.customSplits };
        copy[targetMemberId] = (copy[targetMemberId] ?? 0) + copy[oldMemberId];
        delete copy[oldMemberId];
        nextCustomSplits = copy;
      }
      return {
        ...exp,
        paidBy: exp.paidBy === oldMemberId ? targetMemberId : exp.paidBy,
        participants: (exp.participants || []).map((pid) =>
          pid === oldMemberId ? targetMemberId : pid
        ),
        ...(nextCustomSplits ? { customSplits: nextCustomSplits } : {}),
      };
    });
  }

  return {
    ...trip,
    ownerUid: trip.ownerUid ?? owner.uid,
    memberUids: Array.from(new Set([...(trip.memberUids || []), owner.uid])),
    members: nextMembers,
    expenses: nextExpenses,
    updatedAt: Date.now(),
  };
}

export interface CreateTripInput {
  title: string;
  startDate: string;
  endDate: string;
  currency: CurrencyCode;
  exchangeRate?: number;
  translateLang?: TranslateLang;
}

export function createNewTrip(input: CreateTripInput, owner?: UserProfile | null): Trip {
  const now = Date.now();
  const currencyMeta = CURRENCY_MAP[input.currency];
  const meMember: TripMember = {
    id: owner ? `u_${owner.uid}` : 'member_me',
    name: owner?.displayName || '我',
    uid: owner?.uid ?? null,
    email: owner?.email ?? null,
    photoURL: owner?.photoURL ?? null,
    color: MEMBER_COLORS[0],
  };

  return {
    id: generateId('trip'),
    title: input.title.trim() || '新旅行計畫',
    startDate: input.startDate,
    endDate: input.endDate < input.startDate ? input.startDate : input.endDate,
    currency: input.currency,
    exchangeRate:
      input.currency === 'TWD'
        ? 1
        : input.exchangeRate && input.exchangeRate > 0
          ? input.exchangeRate
          : currencyMeta.defaultRate,
    translateLang: input.translateLang ?? currencyMeta.suggestedLang,
    flights: [],
    itinerary: {},
    expenses: [],
    members: [meMember],
    memberUids: owner ? [owner.uid] : [],
    ownerUid: owner?.uid ?? null,
    inviteCode: generateInviteCode(),
    createdAt: now,
    updatedAt: now,
  };
}
