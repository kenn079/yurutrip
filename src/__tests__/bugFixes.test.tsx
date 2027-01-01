import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, renderHook, act, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MoneyTab } from '../components/MoneyTab';
import { BottomNav } from '../components/BottomNav';
import { CompanionsTab } from '../components/CompanionsTab';
import { TripFormModal } from '../components/TripFormModal';
import { Trip, UserProfile } from '../types/trip';
import { loadTripsFromStorage, parseImportedTrips, STORAGE_KEYS } from '../utils/storage';
import { bindTripToOwner, createNewTrip, createStarterDemoTrip } from '../utils/seedData';

const firestoreMocks = vi.hoisted(() => ({
  updateDoc: vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}),
  deleteDoc: vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}),
  setDoc: vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}),
  doc: vi.fn((_db: unknown, col: string, id: string) => ({ col, id })),
  arrayRemove: vi.fn((v: unknown) => ({ __arrayRemove: v })),
  arrayUnion: vi.fn((v: unknown) => ({ __arrayUnion: v })),
  writeBatch: vi.fn(() => ({
    update: vi.fn(),
    commit: vi.fn(async () => {}),
  })),
}));

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/firestore')>();
  return {
    ...actual,
    updateDoc: firestoreMocks.updateDoc,
    deleteDoc: firestoreMocks.deleteDoc,
    setDoc: firestoreMocks.setDoc,
    doc: firestoreMocks.doc,
    arrayRemove: firestoreMocks.arrayRemove,
    arrayUnion: firestoreMocks.arrayUnion,
    writeBatch: firestoreMocks.writeBatch,
  };
});

import { deleteOrLeaveCloudTrip } from '../services/cloudSync';
import { useTripStore } from '../hooks/useTripStore';

const authMockState = vi.hoisted(() => ({
  currentUser: null as null | { uid: string; email: string; displayName: string; photoURL: string },
  authCb: null as null | ((u: unknown) => void),
  cloudTripsByUid: new Map<string, Trip[]>(),
  tripListeners: new Map<string, Set<(trips: Trip[]) => void>>(),
}));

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
      authMockState.authCb = cb;
      cb(authMockState.currentUser);
      return () => {
        authMockState.authCb = null;
      };
    },
  };
});

vi.mock('../services/cloudSync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/cloudSync')>();
  return {
    ...actual,
    ensureUserProfile: vi.fn(async (u: { uid: string; email: string; displayName: string; photoURL: string }) => ({
      uid: u.uid,
      email: u.email,
      displayName: u.displayName,
      photoURL: u.photoURL,
      friendCode: 'CAMP-TEST',
      friends: [],
    })),
    subscribeUserProfile: vi.fn((uid: string, cb: (p: UserProfile) => void) => {
      cb({
        uid,
        email: `${uid}@example.com`,
        displayName: `User ${uid}`,
        photoURL: '',
        friendCode: 'CAMP-TEST',
        friends: [],
      });
      return () => {};
    }),
    subscribeFriendRequests: vi.fn((_uid: string, cb: (reqs: never[]) => void) => {
      cb([]);
      return () => {};
    }),
    fetchFriendsProfiles: vi.fn(async () => []),
    updateUserLastActiveTrip: vi.fn(async () => {}),
    subscribeUserTrips: vi.fn((uid: string, cb: (trips: Trip[]) => void) => {
      const set = authMockState.tripListeners.get(uid) ?? new Set();
      set.add(cb);
      authMockState.tripListeners.set(uid, set);
      cb(authMockState.cloudTripsByUid.get(uid) ?? []);
      return () => {
        set.delete(cb);
      };
    }),
    saveCloudTrip: vi.fn(async (trip: Trip) => {
      for (const uid of trip.memberUids) {
        const list = authMockState.cloudTripsByUid.get(uid) ?? [];
        const idx = list.findIndex((t) => t.id === trip.id);
        const next = idx === -1 ? [trip, ...list] : list.map((t, i) => (i === idx ? trip : t));
        authMockState.cloudTripsByUid.set(uid, next);
      }
    }),
  };
});

import App from '../App';

describe('YuruTrip bug-fix regression tests', () => {
  beforeEach(() => {
    localStorage.clear();
    firestoreMocks.updateDoc.mockClear();
    firestoreMocks.deleteDoc.mockClear();
    authMockState.currentUser = null;
    authMockState.cloudTripsByUid.clear();
    authMockState.tripListeners.clear();
    window.history.replaceState({}, '', '/');
  });

  it('allows smooth decimal exchange rate editing in MoneyTab without snapping back', async () => {
    const trip = createStarterDemoTrip();
    const onUpdateRate = vi.fn();
    render(
      <MoneyTab
        trip={trip}
        selectedDate={trip.startDate}
        onUpdateExchangeRate={onUpdateRate}
        onSaveExpense={vi.fn()}
        onDeleteExpense={vi.fn()}
        onMarkTransferSettled={vi.fn()}
        onToast={vi.fn()}
      />
    );

    const rateInput = screen.getByDisplayValue('0.21') as HTMLInputElement;
    fireEvent.focus(rateInput);
    fireEvent.change(rateInput, { target: { value: '' } });
    expect(rateInput.value).toBe('');
    expect(onUpdateRate).not.toHaveBeenCalled();

    fireEvent.change(rateInput, { target: { value: '0.2' } });
    expect(rateInput.value).toBe('0.2');
    expect(onUpdateRate).toHaveBeenLastCalledWith(0.2);

    fireEvent.change(rateInput, { target: { value: '0.205' } });
    expect(rateInput.value).toBe('0.205');
    expect(onUpdateRate).toHaveBeenLastCalledWith(0.205);
  });

  it('resyncs paidBy and participants when members[0].id changes with the same member count', async () => {
    const user = userEvent.setup();
    const trip = createStarterDemoTrip();
    const onSaveExpense = vi.fn();

    const { rerender } = render(
      <MoneyTab
        trip={trip}
        selectedDate={trip.startDate}
        onUpdateExchangeRate={vi.fn()}
        onSaveExpense={onSaveExpense}
        onDeleteExpense={vi.fn()}
        onMarkTransferSettled={vi.fn()}
        onToast={vi.fn()}
      />
    );

    const owner: UserProfile = {
      uid: 'u99',
      email: 'u99@example.com',
      displayName: '志摩凜',
      photoURL: '',
      friendCode: 'CAMP-9999',
      friends: [],
    };
    const reboundTrip = bindTripToOwner(trip, owner);
    expect(reboundTrip.members).toHaveLength(trip.members.length);
    expect(reboundTrip.members[0].id).toBe('u_u99');

    rerender(
      <MoneyTab
        trip={reboundTrip}
        selectedDate={reboundTrip.startDate}
        onUpdateExchangeRate={vi.fn()}
        onSaveExpense={onSaveExpense}
        onDeleteExpense={vi.fn()}
        onMarkTransferSettled={vi.fn()}
        onToast={vi.fn()}
      />
    );

    await user.type(screen.getByPlaceholderText('品項名稱（例如：章魚燒、車票）'), '露營燈');
    await user.type(screen.getByPlaceholderText(/金額/), '1000');
    await user.click(screen.getByRole('button', { name: '加入紀錄' }));

    expect(onSaveExpense).toHaveBeenCalledTimes(1);
    const saved = onSaveExpense.mock.calls[0][0];
    expect(saved.paidBy).toBe('u_u99');
    expect(saved.participants).toContain('u_u99');
    expect(saved.participants).not.toContain('member_me');
  });

  it('resets edit mode when deleting the expense currently being edited and rejects negative custom splits', async () => {
    const user = userEvent.setup();
    const trip = createStarterDemoTrip();
    const onDeleteExpense = vi.fn();
    const onSaveExpense = vi.fn();
    const onToast = vi.fn();

    render(
      <MoneyTab
        trip={trip}
        selectedDate="2026-08-14"
        onUpdateExchangeRate={vi.fn()}
        onSaveExpense={onSaveExpense}
        onDeleteExpense={onDeleteExpense}
        onMarkTransferSettled={vi.fn()}
        onToast={onToast}
      />
    );

    // Click edit on first expense
    const editButtons = screen.getAllByRole('button', { name: '編輯支出' });
    await user.click(editButtons[0]);
    expect(screen.getByRole('button', { name: '儲存修改' })).toBeInTheDocument();

    // Delete that same expense -> form must exit edit mode
    const deleteButtons = screen.getAllByRole('button', { name: '刪除支出' });
    await user.click(deleteButtons[0]);
    expect(onDeleteExpense).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '加入紀錄' })).toBeInTheDocument();

    // Reject negative custom split
    await user.type(screen.getByPlaceholderText('品項名稱（例如：章魚燒、車票）'), '負數測試');
    await user.type(screen.getByPlaceholderText(/金額/), '500');
    await user.click(screen.getByRole('button', { name: '自訂' }));
    const customInputs = screen.getAllByPlaceholderText('0');
    fireEvent.change(customInputs[0], { target: { value: '-100' } });
    fireEvent.change(customInputs[1], { target: { value: '600' } });
    const form = screen.getByRole('button', { name: '加入紀錄' }).closest('form')!;
    fireEvent.submit(form);

    expect(onSaveExpense).not.toHaveBeenCalled();
    expect(onToast).toHaveBeenCalledWith('分攤金額不可為負數', 'error');
  });

  it('sanitizes corrupted or partial trip JSON in parseImportedTrips and loadTripsFromStorage', () => {
    const dirtyJson = JSON.stringify({
      trips: [
        {
          id: 't_bad',
          title: '髒資料測試',
          startDate: '2026-09-10',
          endDate: '2026-09-05', // reversed
          currency: 'INVALID_CURR',
          translateLang: 'xx',
          exchangeRate: -5,
          members: [{ id: 'm1', name: '小明' }, { id: 'm1', name: '重複' }, null],
          expenses: [
            { id: 'e1', title: '拉麵', amount: 1200, currency: 'BAD', paidBy: 'm1' },
            { id: 'e1', title: '點心', amount: 300, currency: 'TWD', paidBy: 'm1', participants: ['m1'] },
            { id: 'e_zero', title: '無效', amount: 0 },
          ],
        },
      ],
    });

    const parsed = parseImportedTrips(dirtyJson);
    expect(parsed).toHaveLength(1);
    const trip = parsed[0];
    expect(trip.endDate).toBe('2026-09-10');
    expect(trip.currency).toBe('JPY');
    expect(trip.exchangeRate).toBe(0.22);
    expect(trip.translateLang).toBe('ja');
    expect(trip.members).toHaveLength(1);
    expect(trip.expenses).toHaveLength(2);
    expect(trip.expenses[0].participants).toEqual([]);
    expect(trip.expenses[0].id).not.toBe(trip.expenses[1].id);

    localStorage.setItem(STORAGE_KEYS.TRIPS, JSON.stringify([{ broken: true }, parsed[0]]));
    const loaded = loadTripsFromStorage();
    expect(loaded).toHaveLength(1);
    expect(loaded![0].title).toBe('髒資料測試');
  });

  it('auto-switches to CompanionsTab when ?join=CODE is in the URL', async () => {
    window.history.replaceState({}, '', '/?join=JOIN99');
    render(<App />);
    expect(await screen.findByText(/收到共編行程邀請碼：JOIN99/)).toBeInTheDocument();
  });

  it('detaches foreign ownership and regenerates inviteCode on duplicateTrip and importTrips', () => {
    const onToast = vi.fn();
    const { result } = renderHook(() => useTripStore(onToast));

    const foreignTrip: Trip = {
      ...createNewTrip({
        title: '別人的行程',
        startDate: '2026-10-01',
        endDate: '2026-10-03',
        currency: 'JPY',
      }),
      id: 'foreign_trip_1',
      ownerUid: 'other_owner',
      memberUids: ['other_owner', 'other_friend'],
      inviteCode: 'OLDCOD',
      members: [
        { id: 'u_other_owner', name: '原建立者', uid: 'other_owner', email: 'a@b.com', photoURL: 'x', color: '#F59E0B' },
        { id: 'u_other_friend', name: '原旅伴', uid: 'other_friend', email: 'c@d.com', photoURL: 'y', color: '#3B82F6' },
      ],
    };

    act(() => {
      result.current.importTrips([foreignTrip]);
    });

    const imported = result.current.trips.find((t) => t.title === '別人的行程')!;
    expect(imported.ownerUid).toBeNull();
    expect(imported.memberUids).toEqual([]);
    expect(imported.inviteCode).not.toBe('OLDCOD');
    expect(imported.members.every((m) => m.uid === null)).toBe(true);

    act(() => {
      result.current.duplicateTrip(imported.id);
    });
    const dup = result.current.trips.find((t) => t.title === '別人的行程 (複製)')!;
    expect(dup.ownerUid).toBeNull();
    expect(dup.memberUids).toEqual([]);
    expect(dup.inviteCode).not.toBe(imported.inviteCode);
  });

  it('keeps leaving member as virtual companion in deleteOrLeaveCloudTrip when referenced by expenses', async () => {
    const sharedTrip: Trip = {
      ...createStarterDemoTrip(),
      id: 'shared_trip_1',
      ownerUid: 'owner_uid',
      memberUids: ['owner_uid', 'guest_uid'],
      members: [
        { id: 'u_owner_uid', name: '房主', uid: 'owner_uid', color: '#F59E0B' },
        { id: 'u_guest_uid', name: '客人', uid: 'guest_uid', color: '#3B82F6' },
      ],
      expenses: [
        {
          id: 'exp_1',
          date: '2026-08-14',
          category: '食',
          title: '晚餐',
          amount: 1000,
          currency: 'TWD',
          paidBy: 'u_guest_uid',
          splitMode: 'equal',
          participants: ['u_owner_uid', 'u_guest_uid'],
          createdAt: 1,
        },
      ],
    };

    await deleteOrLeaveCloudTrip(sharedTrip, 'guest_uid');
    expect(firestoreMocks.deleteDoc).not.toHaveBeenCalled();
    expect(firestoreMocks.updateDoc).toHaveBeenCalledTimes(1);
    const updatePayload = firestoreMocks.updateDoc.mock.calls[0][1] as { members: Trip['members'] };
    const guestAfter = updatePayload.members.find((m) => m.id === 'u_guest_uid');
    expect(guestAfter).toBeDefined();
    expect(guestAfter!.uid).toBeNull();
    expect(guestAfter!.name).toBe('客人');
  });

  it('does not leak User A cloud trips into User B session and blocks owner self-removal', async () => {
    const userA = {
      uid: 'user_a',
      email: 'a@example.com',
      displayName: 'User A',
      photoURL: '',
    };
    const tripA = createNewTrip(
      { title: 'A 的秘密行程', startDate: '2026-11-01', endDate: '2026-11-03', currency: 'JPY' },
      { ...userA, friendCode: 'CAMP-AAAA', friends: [] }
    );
    tripA.members.push({ id: 'mem_virtual', name: '小美', uid: null, color: '#3B82F6' });

    localStorage.setItem(STORAGE_KEYS.TRIPS, JSON.stringify([tripA]));
    localStorage.setItem(STORAGE_KEYS.ACTIVE_TRIP_ID, tripA.id);
    authMockState.currentUser = userA;
    authMockState.cloudTripsByUid.set('user_a', [tripA]);
    authMockState.cloudTripsByUid.set('user_b', []);

    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'A 的秘密行程' })).toBeInTheDocument();

    // Check owner self-removal button is hidden in CompanionsTab
    await user.click(screen.getByRole('button', { name: '旅伴' }));
    const ownerRow = (await screen.findByText('User A')).closest('div.flex.items-center.justify-between');
    expect(ownerRow).toBeTruthy();
    expect(within(ownerRow as HTMLElement).queryByRole('button', { name: '移除旅伴' })).not.toBeInTheDocument();

    // Sign out User A and sign in User B (0 cloud trips)
    await act(async () => {
      authMockState.authCb?.(null);
    });
    await act(async () => {
      authMockState.authCb?.({
        uid: 'user_b',
        email: 'b@example.com',
        displayName: 'User B',
        photoURL: '',
      });
    });

    expect(await screen.findByRole('heading', { name: '富士山露營小旅行' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'A 的秘密行程' })).not.toBeInTheDocument();
  });

  it('renders BottomNav as a centered floating liquid-glass sliding-pill icon-only dock without money badge', () => {
    const onChangeTab = vi.fn();
    const { rerender } = render(
      <BottomNav
        currentTab="schedule"
        onChangeTab={onChangeTab}
        pendingFriendRequests={2}
      />
    );

    const nav = screen.getByRole('navigation', { name: '主導覽' });
    const wrapper = nav.closest('.fixed')!;
    expect(wrapper.className).toContain('justify-center');
    expect(wrapper.className).not.toContain('justify-start');
    expect(nav.className).toContain('rounded-full');
    expect(nav.className).toContain('liquid-glass');

    const pill = nav.querySelector('.liquid-glass-pill') as HTMLElement;
    expect(pill).toBeTruthy();
    expect(pill.style.transform).toBe('translateX(0%)');

    const scheduleBtn = screen.getByRole('button', { name: '行程' });
    const moneyBtn = screen.getByRole('button', { name: '記帳' });
    const companionsBtn = screen.getByRole('button', { name: '旅伴' });

    expect(scheduleBtn.textContent?.trim()).toBe('');
    expect(moneyBtn.textContent?.trim()).toBe('');
    // Companions keeps its friend-request count dot, but no label text
    expect(companionsBtn.textContent?.trim()).toBe('2');

    rerender(
      <BottomNav
        currentTab="money"
        onChangeTab={onChangeTab}
        pendingFriendRequests={2}
      />
    );
    expect(pill.style.transform).toBe('translateX(100%)');

    rerender(
      <BottomNav
        currentTab="companions"
        onChangeTab={onChangeTab}
        pendingFriendRequests={2}
      />
    );
    expect(pill.style.transform).toBe('translateX(200%)');
  });

  it('removes Google sign-in section from CompanionsTab and shows compact friend code when signed in', () => {
    const trip = createStarterDemoTrip();
    const { rerender } = render(
      <CompanionsTab
        trip={trip}
        isCloudMode={false}
        userProfile={null}
        friends={[]}
        friendRequests={[]}
        pendingJoinCode={null}
        onClearPendingJoinCode={vi.fn()}
        onAddVirtualMember={vi.fn()}
        onUpdateMemberName={vi.fn()}
        onRemoveMember={vi.fn()}
        onAddFriendToTrip={vi.fn()}
        onSendFriendRequest={vi.fn(async () => false)}
        onRespondFriendRequest={vi.fn()}
        onJoinByInviteCode={vi.fn(async () => null)}
        onToast={vi.fn()}
      />
    );

    expect(screen.queryByText('Google 帳號與同步')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /使用 Google 帳號登入/ })).not.toBeInTheDocument();
    expect(screen.getByText(/於「行程設定」登入 Google 帳號後/)).toBeInTheDocument();

    const profile: UserProfile = {
      uid: 'u_friend_code',
      email: 'camp@example.com',
      displayName: '露營玩家',
      photoURL: '',
      friendCode: 'CAMP-8888',
      friends: [],
    };
    rerender(
      <CompanionsTab
        trip={trip}
        isCloudMode
        userProfile={profile}
        friends={[]}
        friendRequests={[]}
        pendingJoinCode={null}
        onClearPendingJoinCode={vi.fn()}
        onAddVirtualMember={vi.fn()}
        onUpdateMemberName={vi.fn()}
        onRemoveMember={vi.fn()}
        onAddFriendToTrip={vi.fn()}
        onSendFriendRequest={vi.fn(async () => false)}
        onRespondFriendRequest={vi.fn()}
        onJoinByInviteCode={vi.fn(async () => null)}
        onToast={vi.fn()}
      />
    );

    expect(screen.queryByText('Google 帳號與同步')).not.toBeInTheDocument();
    expect(screen.getByText('我的好友代碼')).toBeInTheDocument();
    expect(screen.getByText('CAMP-8888')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '複製' })).toBeInTheDocument();
  });

  it('shows compact Google 登入 button when signed out and logged-in icon button when signed in inside TripFormModal edit mode', async () => {
    const user = userEvent.setup();
    const trip = createStarterDemoTrip();
    const onSignInGoogle = vi.fn();
    const onSignOutGoogle = vi.fn();

    const { rerender } = render(
      <TripFormModal
        open
        mode="edit"
        initialTrip={trip}
        isCloudMode={false}
        userProfile={null}
        onSignInGoogle={onSignInGoogle}
        onSignOutGoogle={onSignOutGoogle}
        onSubmit={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('Google 帳號同步')).toBeInTheDocument();
    const loginBtn = screen.getByRole('button', { name: '登入' });
    await user.click(loginBtn);
    expect(onSignInGoogle).toHaveBeenCalledTimes(1);

    const profile: UserProfile = {
      uid: 'u_signed',
      email: 'rin@example.com',
      displayName: '志摩凜',
      photoURL: '',
      friendCode: 'CAMP-7777',
      friends: [],
    };

    rerender(
      <TripFormModal
        open
        mode="edit"
        initialTrip={trip}
        isCloudMode
        userProfile={profile}
        onSignInGoogle={onSignInGoogle}
        onSignOutGoogle={onSignOutGoogle}
        onSubmit={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: '登入' })).not.toBeInTheDocument();
    const loggedInIconBtn = screen.getByRole('button', { name: '已登入 Google 帳號' });
    expect(loggedInIconBtn.textContent?.trim()).toBe('');

    await user.click(loggedInIconBtn);
    expect(screen.getByText('志摩凜')).toBeInTheDocument();
    expect(screen.getByText('CAMP-7777')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '登出' }));
    expect(onSignOutGoogle).toHaveBeenCalledTimes(1);
  });
});
