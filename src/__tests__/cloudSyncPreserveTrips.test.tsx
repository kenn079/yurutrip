import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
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
  saveCloudTrip: vi.fn(async (trip: Trip) => {
    fakeCloudState.docs.set(trip.id, JSON.parse(JSON.stringify(trip)) as Trip);
    fakeCloudState.emit();
  }),
  deleteOrLeaveCloudTrip: vi.fn(async (trip: Trip) => {
    fakeCloudState.docs.delete(trip.id);
    fakeCloudState.emit();
  }),
  addFriendToTripCloud: vi.fn(),
  findUserByCodeOrEmail: vi.fn(),
  sendFriendRequest: vi.fn(),
  respondToFriendRequest: vi.fn(),
  joinTripByInviteCode: vi.fn(),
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
});
