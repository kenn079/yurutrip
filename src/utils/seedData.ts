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

export const LEGACY_DEMO_TRIP_ID = 'trip_demo_fuji_camp';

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
 * 解析使用者輸入或貼上的邀請連結，擷取純邀請碼（大寫）
 */
export function extractInviteCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('join=')) {
    try {
      const url = new URL(trimmed);
      const join = url.searchParams.get('join');
      if (join && join.trim()) {
        return join.trim().toUpperCase();
      }
    } catch {
      const match = trimmed.match(/[?&]join=([^&#\s]+)/i);
      if (match?.[1]) {
        return decodeURIComponent(match[1]).trim().toUpperCase();
      }
    }
  }
  return trimmed.toUpperCase();
}

/**
 * 將舊版單行程備份格式（{ tripData: { itinerary, expenses }, rate }）
 * 轉換為新版多行程與旅伴分帳 Trip 結構，供「匯入備份」手動匯入使用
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
  const seenItineraryIds = new Set<string>();
  let itineraryFallbackOffset = 0;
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
          let baseId: string;
          if (typeof rawId === 'string' && rawId.startsWith('it_')) {
            baseId = rawId;
          } else if (rawId !== undefined && rawId !== null && String(rawId).trim() !== '') {
            baseId = `it_${rawId}`;
          } else {
            itineraryFallbackOffset++;
            baseId = `it_${dateKey}_${idx}_${itineraryFallbackOffset}`;
          }
          let id = baseId;
          let suffix = 1;
          while (seenItineraryIds.has(id)) {
            id = `${baseId}_${suffix++}`;
          }
          seenItineraryIds.add(id);
          return {
            id,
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
  const seenExpenseIds = new Set<string>();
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

        let baseId: string;
        if (typeof rawId === 'string' && rawId.startsWith('exp_')) {
          baseId = rawId;
        } else if (rawId !== undefined && rawId !== null && String(rawId).trim() !== '') {
          baseId = `exp_${rawId}`;
        } else {
          fallbackOffset++;
          baseId = `exp_${dateKey}_${fallbackOffset}`;
        }
        let id = baseId;
        let suffix = 1;
        while (seenExpenseIds.has(id)) {
          id = `${baseId}_${suffix++}`;
        }
        seenExpenseIds.add(id);

        expenses.push({
          id,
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
    lodgings: [],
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

/**
 * 首次開啟 App 時顯示的公開範例行程（富士山露營 3 天 2 夜）
 */
export function createStarterDemoTrip(owner?: UserProfile | null): Trip {
  const now = Date.now();
  const meId = owner ? `u_${owner.uid}` : 'member_me';
  const rinId = 'member_demo_rin';
  const nadeshikoId = 'member_demo_nadeshiko';
  const allMembers = [meId, rinId, nadeshikoId];

  return {
    id: generateId('trip_demo'),
    title: '富士山露營小旅行',
    startDate: '2026-08-14',
    endDate: '2026-08-16',
    currency: 'JPY',
    exchangeRate: 0.21,
    translateLang: 'ja',
    flights: [
      {
        id: 'fl_demo_go',
        date: '2026-08-14',
        type: '去程',
        from: 'TPE',
        to: 'NRT',
        dep: '08:30',
        arr: '12:45',
        flightNumber: 'JX800',
      },
      {
        id: 'fl_demo_back',
        date: '2026-08-16',
        type: '回程',
        from: 'NRT',
        to: 'TPE',
        dep: '16:10',
        arr: '18:55',
        flightNumber: 'JX803',
      },
    ],
    lodgings: [
      {
        id: 'lg_demo_koan',
        checkInDate: '2026-08-14',
        checkOutDate: '2026-08-16',
        type: '露營場',
        name: '本栖湖浩庵露營場 湖畔營位',
        checkInTime: '14:00',
        checkOutTime: '10:00',
        address: '浩庵キャンプ場',
        confirmationCode: 'CAMP-204',
      },
    ],
    budgetTWD: 10000,
    itinerary: {
      '2026-08-14': [
        {
          id: 'it_demo_1',
          time: '14:00',
          category: '交通',
          location: '新宿巴士總站',
          note: '搭乘高速巴士前往河口湖',
        },
        {
          id: 'it_demo_2',
          time: '16:00',
          category: '景點',
          location: '本栖湖浩庵露營場',
          note: '搭帳篷、欣賞湖面逆富士夕陽',
        },
        {
          id: 'it_demo_3',
          time: '18:30',
          category: '美食',
          location: '露營咖哩泡麵',
          note: '湖邊晚餐配熱可可看星空 △',
        },
      ],
      '2026-08-15': [
        {
          id: 'it_demo_4',
          time: '07:30',
          category: '景點',
          location: '本栖湖湖畔日出',
          note: '早起散步拍照、手沖咖啡',
        },
        {
          id: 'it_demo_5',
          time: '11:30',
          category: '美食',
          location: '餺飥不動 河口湖店',
          note: '熱呼呼的南瓜餺飥麵',
        },
        {
          id: 'it_demo_6',
          time: '14:00',
          category: '景點',
          location: '新倉山淺間公園',
          note: '五重塔與富士山經典合照',
        },
        {
          id: 'it_demo_7',
          time: '17:00',
          category: '購物',
          location: '河口湖站前伴手禮店',
          note: '富士山餅乾與露營紀念徽章',
        },
        {
          id: 'it_demo_8',
          time: '19:30',
          category: '其他',
          location: '富士眺望之湯 ゆらり',
          note: '泡露天溫泉放鬆一下',
        },
      ],
      '2026-08-16': [
        {
          id: 'it_demo_9',
          time: '09:30',
          category: '美食',
          location: '湖畔早餐鬆餅',
          note: '享用早餐後收拾露營裝備',
        },
        {
          id: 'it_demo_10',
          time: '11:30',
          category: '交通',
          location: '前往成田機場 (NRT)',
          note: '預留時間辦理報到與逛免稅店',
        },
      ],
    },
    expenses: [
      {
        id: 'exp_demo_1',
        date: '2026-08-14',
        type: 'expense',
        category: '行',
        title: '高速巴士車票（3人）',
        amount: 6000,
        currency: 'JPY',
        paidBy: meId,
        splitMode: 'equal',
        participants: allMembers,
        createdAt: now - 4000,
      },
      {
        id: 'exp_demo_2',
        date: '2026-08-14',
        type: 'expense',
        category: '住',
        title: '浩庵露營場營地費',
        amount: 4500,
        currency: 'JPY',
        paidBy: rinId,
        splitMode: 'equal',
        participants: allMembers,
        createdAt: now - 3000,
      },
      {
        id: 'exp_demo_3',
        date: '2026-08-15',
        type: 'expense',
        category: '食',
        title: '餺飥不動午餐',
        amount: 3600,
        currency: 'JPY',
        paidBy: nadeshikoId,
        splitMode: 'equal',
        participants: allMembers,
        createdAt: now - 2000,
      },
      {
        id: 'exp_demo_4',
        date: '2026-08-15',
        type: 'expense',
        category: '樂',
        title: '溫泉泡湯券（3人）',
        amount: 4500,
        currency: 'JPY',
        paidBy: meId,
        splitMode: 'equal',
        participants: allMembers,
        createdAt: now - 1000,
      },
    ],
    members: [
      {
        id: meId,
        name: owner?.displayName || '我',
        uid: owner?.uid ?? null,
        email: owner?.email ?? null,
        photoURL: owner?.photoURL ?? null,
        color: MEMBER_COLORS[0],
      },
      {
        id: rinId,
        name: '凜',
        uid: null,
        color: MEMBER_COLORS[1],
      },
      {
        id: nadeshikoId,
        name: '撫子',
        uid: null,
        color: MEMBER_COLORS[2],
      },
    ],
    memberUids: owner ? [owner.uid] : [],
    ownerUid: owner?.uid ?? null,
    inviteCode: generateInviteCode(),
    createdAt: now,
    updatedAt: now,
  };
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
  } else if (!alreadyBound) {
    nextMembers = [
      ...trip.members,
      {
        id: targetMemberId,
        name: owner.displayName || '我',
        uid: owner.uid,
        email: owner.email,
        photoURL: owner.photoURL,
        color: MEMBER_COLORS[trip.members.length % MEMBER_COLORS.length],
      },
    ];
  }

  const nextId =
    trip.id === LEGACY_DEMO_TRIP_ID && !trip.ownerUid
      ? generateId('trip_demo')
      : trip.id;

  return {
    ...trip,
    id: nextId,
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
    lodgings: [],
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
