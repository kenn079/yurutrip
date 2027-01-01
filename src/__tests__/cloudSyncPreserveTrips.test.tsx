import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Trip, UserProfile } from '../types/trip';
import { createNewTrip } from '../utils/seedData';
import { STORAGE_KEYS } from '../utils/storage';

// 模擬真實 Firestore onSnapshot 行為：初始雲端為空，當 saveCloudTrip 寫入時立即觸發訂閱回呼
const fakeCloudState = vi.hoisted(() => {
  const docs = new Map<string, Trip>();
  const listeners = new Set<(trips: Trip[]) => void>();
  const profile: UserProfile = {
    uid: 'user_cloud_1',
    email: 'user1@example.com',
    displayName: '露營玩家',
    photoURL: '',
    friendCode: 'CAMP-1111',
    friends: [],
  };

  const emit = () => {
    const list = Array.from(docs.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    listeners.forEach((cb) => cb(list));
  };

  return {
    docs,
    listeners,
    profile,
    emit,
    reset() {
      docs.clear();
      listeners.clear();
    },
  };
});

vi.mock('../services/firebase', () => ({
  isFirebaseConfigured: true,
  isAppCheckEnabled: false,
  app: {},
  auth: {},
  db: {},
  googleProvider: {},
}));

vi.mock('firebase/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/auth')>();
  return {
    ...actual,
    getRedirectResult: vi.fn(async () => null),
    onAuthStateChanged: (_auth: unknown, cb: (user: unknown) => void) => {
      cb({
        uid: fakeCloudState.profile.uid,
        email: fakeCloudState.profile.email,
        displayName: fakeCloudState.profile.displayName,
        photoURL: fakeCloudState.profile.photoURL,
      });
      return () => {};
    },
  };
});

vi.mock('../services/cloudSync', () => ({
  ensureUserProfile: vi.fn(async () => fakeCloudState.profile),
  subscribeUserProfile: vi.fn((_uid: string, cb: (p: UserProfile) => void) => {
    cb(fakeCloudState.profile);
    return () => {};
  }),
  subscribeFriendRequests: vi.fn((_uid: string, cb: (reqs: never[]) => void) => {
    cb([]);
    return () => {};
  }),
  fetchFriendsProfiles: vi.fn(async () => []),
  updateUserLastActiveTrip: vi.fn(async () => {}),
  subscribeUserTrips: vi.fn((_uid: string, cb: (trips: Trip[]) => void) => {
    fakeCloudState.listeners.add(cb);
    fakeCloudState.emit();
    return () => {
      fakeCloudState.listeners.delete(cb);
    };
  }),
  saveCloudTrip: vi.fn(async (trip: Trip, patch?: Record<string, unknown>) => {
    const existing = fakeCloudState.docs.get(trip.id);
    if (patch && existing) {
      const next = JSON.parse(JSON.stringify(existing)) as Trip;
      for (const [k, v] of Object.entries(patch)) {
        if (k === 'expenses' || k === 'itinerary' || k.startsWith('itinerary.')) continue;
        (next as unknown as Record<string, unknown>)[k] = JSON.parse(JSON.stringify(v));
      }
      fakeCloudState.docs.set(trip.id, next);
    } else {
      fakeCloudState.docs.set(trip.id, JSON.parse(JSON.stringify(trip)) as Trip);
    }
    // 模擬真實 Firestore persistentLocalCache 行為：
    // 在網路寫入尚未 resolve 前，立刻先觸發一次本機樂觀 onSnapshot！
    fakeCloudState.emit();
    await new Promise((resolve) => setTimeout(resolve, 10));
  }),
  saveCloudExpense: vi.fn(async (tripId: string, expense: Trip['expenses'][number]) => {
    const existing = fakeCloudState.docs.get(tripId);
    if (existing) {
      const next = JSON.parse(JSON.stringify(existing)) as Trip;
      const idx = next.expenses.findIndex((e) => e.id === expense.id);
      if (idx !== -1) next.expenses[idx] = expense;
      else next.expenses.unshift(expense);
      fakeCloudState.docs.set(tripId, next);
      fakeCloudState.emit();
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }),
  deleteCloudExpense: vi.fn(async (tripId: string, expenseId: string) => {
    const existing = fakeCloudState.docs.get(tripId);
    if (existing) {
      const next = JSON.parse(JSON.stringify(existing)) as Trip;
      next.expenses = next.expenses.filter((e) => e.id !== expenseId);
      fakeCloudState.docs.set(tripId, next);
      fakeCloudState.emit();
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }),
  saveCloudItineraryItem: vi.fn(async (tripId: string, date: string, item: Trip['itinerary'][string][number]) => {
    const existing = fakeCloudState.docs.get(tripId);
    if (existing) {
      const next = JSON.parse(JSON.stringify(existing)) as Trip;
      const list = [...(next.itinerary[date] || [])];
      const idx = list.findIndex((i) => i.id === item.id);
      if (idx !== -1) list[idx] = item;
      else list.push(item);
      next.itinerary[date] = list;
      fakeCloudState.docs.set(tripId, next);
      fakeCloudState.emit();
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }),
  deleteCloudItineraryItem: vi.fn(async (tripId: string, itemId: string) => {
    const existing = fakeCloudState.docs.get(tripId);
    if (existing) {
      const next = JSON.parse(JSON.stringify(existing)) as Trip;
      for (const k of Object.keys(next.itinerary)) {
        next.itinerary[k] = next.itinerary[k].filter((i) => i.id !== itemId);
      }
      fakeCloudState.docs.set(tripId, next);
      fakeCloudState.emit();
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }),
  syncCloudItineraryDayOrders: vi.fn(async (tripId: string, date: string, items: Trip['itinerary'][string]) => {
    const existing = fakeCloudState.docs.get(tripId);
    if (existing) {
      const next = JSON.parse(JSON.stringify(existing)) as Trip;
      const ids = new Set(items.map((i) => i.id));
      for (const k of Object.keys(next.itinerary)) {
        if (k !== date) {
          next.itinerary[k] = next.itinerary[k].filter((i) => !ids.has(i.id));
        }
      }
      next.itinerary[date] = JSON.parse(JSON.stringify(items));
      fakeCloudState.docs.set(tripId, next);
      fakeCloudState.emit();
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }),
  syncCloudTripSubcollections: vi.fn(async () => {}),
  rotateTripInviteCode: vi.fn(async () => {}),
  deleteOrLeaveCloudTrip: vi.fn(async (trip: Trip) => {
    fakeCloudState.docs.delete(trip.id);
    fakeCloudState.emit();
  }),
  addFriendToTripCloud: vi.fn(),
  findUserByCodeOrEmail: vi.fn(),
  sendFriendRequest: vi.fn(),
  respondToFriendRequest: vi.fn(),
  joinTripByInviteCode: vi.fn(),
  finalizeJoinedMemberIdentity: vi.fn(),
}));

import App from '../App';

describe('Creating a new trip preserves all previous trips across local and cloud sync', () => {
  beforeEach(() => {
    localStorage.clear();
    fakeCloudState.reset();
  });

  it('keeps previous starter/local trips when creating a new trip while signed in to Google', async () => {
    const user = userEvent.setup();
    render(<App />);

    // 確認一開始有範例行程「富士山露營小旅行」與「本栖湖浩庵露營場」
    expect(screen.getByRole('heading', { name: '富士山露營小旅行' })).toBeInTheDocument();
    expect(screen.getByText('本栖湖浩庵露營場')).toBeInTheDocument();

    // 點擊頂部標題打開行程清單 -> 新增行程「1」
    await user.click(screen.getByRole('button', { name: '切換或管理行程' }));
    const switcher1 = screen.getByRole('dialog', { name: '我的行程清單' });
    await user.click(within(switcher1).getByRole('button', { name: '新增行程' }));

    await user.type(screen.getByPlaceholderText('例如：北海道露營團'), '1');
    await user.click(screen.getByRole('button', { name: '建立行程' }));

    // 建立後自動切換至新行程「1」
    expect(screen.getByRole('heading', { name: '1' })).toBeInTheDocument();

    // 重新打開「我的行程清單」，原本的「富士山露營小旅行」必須還在！
    await user.click(screen.getByRole('button', { name: '切換或管理行程' }));
    const switcher2 = screen.getByRole('dialog', { name: '我的行程清單' });
    expect(within(switcher2).getByText('1')).toBeInTheDocument();
    expect(within(switcher2).getByText('富士山露營小旅行')).toBeInTheDocument();

    // 點回「富士山露營小旅行」，確認原本行程資料完好無損
    await user.click(within(switcher2).getByText('富士山露營小旅行'));
    expect(screen.getByRole('heading', { name: '富士山露營小旅行', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('本栖湖浩庵露營場')).toBeInTheDocument();
  });

  it('does not inject the old personal backup trip when user already has saved trips', async () => {
    const user = userEvent.setup();
    const onlyTripOne = createNewTrip(
      {
        title: '1',
        startDate: '2026-07-10',
        endDate: '2026-07-14',
        currency: 'JPY',
      },
      fakeCloudState.profile
    );
    fakeCloudState.docs.set(onlyTripOne.id, onlyTripOne);
    localStorage.setItem(STORAGE_KEYS.TRIPS, JSON.stringify([onlyTripOne]));
    localStorage.setItem(STORAGE_KEYS.ACTIVE_TRIP_ID, onlyTripOne.id);

    render(<App />);

    await user.click(screen.getByRole('button', { name: '切換或管理行程' }));
    const switcher = screen.getByRole('dialog', { name: '我的行程清單' });
    expect(within(switcher).getByText('1')).toBeInTheDocument();
    expect(within(switcher).queryByText('日本寒假之旅')).not.toBeInTheDocument();
  });

  it('never duplicates newly added itinerary, flight, expense, or companion on optimistic onSnapshot replay', async () => {
    const flushAsync = (ms = 35) =>
      act(async () => {
        await new Promise((resolve) => setTimeout(resolve, ms));
      });
    const user = userEvent.setup();
    render(<App />);

    // 等候範例行程自動同步上雲端
    expect(await screen.findByRole('heading', { name: '富士山露營小旅行' })).toBeInTheDocument();
    await flushAsync();

    // 1. 新增行程「晴空塔夜景」-> 即使 saveCloudTrip 途中觸發樂觀 onSnapshot，也只能出現 1 筆
    await user.click(screen.getByRole('button', { name: '新增行程' }));
    await user.type(screen.getByPlaceholderText('例如：本栖湖'), '晴空塔夜景');
    await user.click(screen.getByRole('button', { name: '新增' }));
    await flushAsync();
    expect(screen.getAllByText('晴空塔夜景')).toHaveLength(1);

    // 2. 新增航班「CI100」-> 只能出現 1 筆
    await user.click(screen.getByRole('button', { name: /\+ 卡片/ }));
    await user.type(screen.getByPlaceholderText(/BR132/), 'CI100');
    await user.click(screen.getByRole('button', { name: '儲存' }));
    await flushAsync();
    expect(screen.getAllByText('CI100')).toHaveLength(1);

    // 3. 新增旅伴「千明」-> 只能出現 1 筆
    await user.click(screen.getByRole('button', { name: '旅伴' }));
    await user.type(
      await screen.findByPlaceholderText('新增旅伴暱稱（免登入即可分帳）'),
      '千明'
    );
    await user.click(screen.getByRole('button', { name: /加入$/ }));
    await flushAsync();
    expect(screen.getAllByText('千明')).toHaveLength(1);

    // 4. 新增支出「露營木材」-> 只能出現 1 筆
    await user.click(screen.getByRole('button', { name: /記帳/ }));
    await user.type(
      await screen.findByPlaceholderText('品項名稱（例如：章魚燒、車票）'),
      '露營木材'
    );
    await user.type(screen.getByPlaceholderText(/金額/), '800');
    await user.click(screen.getByRole('button', { name: '加入紀錄' }));
    await flushAsync();
    expect(screen.getAllByText('露營木材')).toHaveLength(1);
  });
});
