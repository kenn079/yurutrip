export type ItineraryCategory = '景點' | '交通' | '航班' | '美食' | '購物' | '其他';
export type ExpenseCategory = '食' | '衣' | '住' | '行' | '育' | '樂' | '其他';
export type CurrencyCode = 'JPY' | 'KRW' | 'USD' | 'EUR' | 'THB' | 'HKD' | 'SGD' | 'TWD';
export type TranslateLang = 'ja' | 'ko' | 'en' | 'th' | 'fr' | 'de' | 'es' | 'vi' | 'none';
export type AppTab = 'schedule' | 'money' | 'companions';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  label: string;
  defaultRate: number;
  suggestedLang: TranslateLang;
}

export const CURRENCY_OPTIONS: CurrencyMeta[] = [
  { code: 'JPY', symbol: '¥', label: '日圓 JPY', defaultRate: 0.22, suggestedLang: 'ja' },
  { code: 'KRW', symbol: '₩', label: '韓元 KRW', defaultRate: 0.023, suggestedLang: 'ko' },
  { code: 'USD', symbol: '$', label: '美元 USD', defaultRate: 32.0, suggestedLang: 'en' },
  { code: 'EUR', symbol: '€', label: '歐元 EUR', defaultRate: 34.5, suggestedLang: 'fr' },
  { code: 'THB', symbol: '฿', label: '泰銖 THB', defaultRate: 0.92, suggestedLang: 'th' },
  { code: 'HKD', symbol: 'HK$', label: '港幣 HKD', defaultRate: 4.1, suggestedLang: 'none' },
  { code: 'SGD', symbol: 'S$', label: '新幣 SGD', defaultRate: 24.0, suggestedLang: 'en' },
  { code: 'TWD', symbol: 'NT$', label: '台幣 TWD', defaultRate: 1, suggestedLang: 'none' },
];

export const CURRENCY_MAP: Record<CurrencyCode, CurrencyMeta> = CURRENCY_OPTIONS.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<CurrencyCode, CurrencyMeta>
);

export const TRANSLATE_LANG_OPTIONS: { code: TranslateLang; label: string }[] = [
  { code: 'ja', label: '日文' },
  { code: 'ko', label: '韓文' },
  { code: 'en', label: '英文' },
  { code: 'th', label: '泰文' },
  { code: 'fr', label: '法文' },
  { code: 'de', label: '德文' },
  { code: 'es', label: '西文' },
  { code: 'vi', label: '越文' },
  { code: 'none', label: '隱藏翻譯鈕' },
];

export interface FlightInfo {
  id: string;
  date: string; // YYYY-MM-DD
  type: string; // 去程 / 回程 / 轉機 / 內陸
  from: string; // e.g. KHH
  to: string;   // e.g. KIX
  dep: string;  // HH:mm
  arr: string;  // HH:mm
  flightNumber?: string;
}

export interface LodgingInfo {
  id: string;
  checkInDate: string; // YYYY-MM-DD
  checkOutDate: string; // YYYY-MM-DD (>= checkInDate)
  type: string; // 飯店 / 民宿 / 露營場 / 溫泉旅館 / 青旅
  name: string;
  checkInTime: string; // HH:mm
  checkOutTime: string; // HH:mm
  address?: string;
  confirmationCode?: string;
}

export interface ItineraryItem {
  id: string;
  time: string; // HH:mm
  category: ItineraryCategory;
  location: string;
  note: string;
}

export interface TripMember {
  id: string;
  name: string;
  uid?: string | null; // null/undefined 代表未登入的虛擬旅伴
  email?: string | null;
  photoURL?: string | null;
  color: string;
}

export interface ExpenseRecord {
  id: string;
  date: string; // YYYY-MM-DD
  type?: 'expense' | 'settlement';
  category: ExpenseCategory;
  title: string;
  amount: number;
  currency: CurrencyCode;
  paidBy: string; // TripMember.id
  splitMode: 'equal' | 'custom';
  participants: string[]; // TripMember.id[]（結算紀錄中 participants[0] 為收款人）
  customSplits?: Record<string, number>; // 以該筆交易的幣別儲存每人分攤金額
  createdAt: number;
}

export interface Trip {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  currency: CurrencyCode;
  exchangeRate: number; // 1 外幣 = ? TWD（TWD 時固定為 1）
  customRates?: Partial<Record<CurrencyCode, number>>; // 非主幣別的自訂匯率
  translateLang: TranslateLang;
  flights: FlightInfo[];
  lodgings?: LodgingInfo[];
  budgetTWD?: number | null;
  itinerary: Record<string, ItineraryItem[]>;
  expenses: ExpenseRecord[];
  members: TripMember[];
  memberUids: string[];
  ownerUid: string | null;
  inviteCode: string;
  storageVersion?: number; // 2 = expenses/itinerary stored in Firestore subcollections
  createdAt: number;
  updatedAt: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  friendCode: string; // e.g. CAMP-4K9A
  friends: string[];  // uid[]
  lastActiveTripId?: string | null;
  updatedAt?: number;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  fromName: string;
  fromEmail: string;
  fromPhotoURL: string;
  toUid: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: number;
}

export const MEMBER_COLORS = [
  '#F59E0B', // 夕陽橘
  '#3B82F6', // 志摩凜藍
  '#F472B6', // 撫子粉
  '#10B981', // 森林綠
  '#8B5CF6', // 薰衣草紫
  '#EF4444', // 露營紅
  '#06B6D4', // 湖水青
  '#EC4899', // 櫻花粉
];

export const ITINERARY_CATEGORIES: { value: ItineraryCategory; emoji: string; label: string }[] = [
  { value: '景點', emoji: '⛩️', label: '景點' },
  { value: '交通', emoji: '🚅', label: '交通' },
  { value: '航班', emoji: '✈️', label: '航班' },
  { value: '美食', emoji: '🍜', label: '美食' },
  { value: '購物', emoji: '🛍️', label: '購物' },
  { value: '其他', emoji: '🔖', label: '其他' },
];

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; emoji: string }[] = [
  { value: '食', emoji: '🍜' },
  { value: '衣', emoji: '👕' },
  { value: '住', emoji: '🏨' },
  { value: '行', emoji: '🚅' },
  { value: '育', emoji: '🎫' },
  { value: '樂', emoji: '🎡' },
  { value: '其他', emoji: '💸' },
];

export const EXPENSE_CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  食: '#F97316',
  衣: '#EC4899',
  住: '#10B981',
  行: '#3B82F6',
  育: '#8B5CF6',
  樂: '#F59E0B',
  其他: '#64748B',
};

export function getExpenseEmoji(cat: ExpenseCategory): string {
  return EXPENSE_CATEGORIES.find((c) => c.value === cat)?.emoji ?? '💸';
}

export function getCategoryBorderClass(cat: ItineraryCategory): string {
  const map: Record<ItineraryCategory, string> = {
    景點: 'border-green-300',
    交通: 'border-blue-300',
    航班: 'border-purple-300',
    美食: 'border-orange-300',
    購物: 'border-pink-300',
    其他: 'border-slate-300',
  };
  return map[cat] ?? 'border-slate-300';
}

export function getCategoryBadgeClass(cat: ItineraryCategory): string {
  const map: Record<ItineraryCategory, string> = {
    景點: 'bg-green-100 text-green-600 border border-green-200',
    交通: 'bg-blue-100 text-blue-600 border border-blue-200',
    航班: 'bg-purple-100 text-purple-600 border border-purple-200',
    美食: 'bg-orange-100 text-orange-600 border border-orange-200',
    購物: 'bg-pink-100 text-pink-600 border border-pink-200',
    其他: 'bg-gray-100 text-gray-500 border border-gray-200',
  };
  return map[cat] ?? 'bg-slate-100 text-slate-500 border border-slate-200';
}

export function getCurrencySymbol(code: CurrencyCode): string {
  return CURRENCY_MAP[code]?.symbol ?? code;
}
