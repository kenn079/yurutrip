import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, renderHook, act, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Header } from '../components/Header';
import { MoneyTab } from '../components/MoneyTab';
import { CompanionsTab } from '../components/CompanionsTab';
import { Trip, UserProfile } from '../types/trip';
import { generateTripDates, diffDays, shiftDateString, getDefaultTripDateRange } from '../utils/date';
import {
  bindTripToOwner,
  createStarterDemoTrip,
  extractInviteCode,
  LEGACY_DEMO_TRIP_ID,
} from '../utils/seedData';
import { calculateSettlement, toTWD } from '../utils/settlement';
import { makeFriendCodeFromUid } from '../services/cloudSync';
import { useTripStore } from '../hooks/useTripStore';
import App from '../App';

describe('Phase 1-3 comprehensive audit regression tests', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('generates unique demo trip IDs and migrates legacy hardcoded demo ID on bindTripToOwner', () => {
    const demo1 = createStarterDemoTrip();
    const demo2 = createStarterDemoTrip();
    expect(demo1.id).not.toBe(LEGACY_DEMO_TRIP_ID);
    expect(demo1.id).not.toBe(demo2.id);

    const legacyTrip: Trip = {
      ...demo1,
      id: LEGACY_DEMO_TRIP_ID,
      ownerUid: null,
      memberUids: [],
    };
    const owner: UserProfile = {
      uid: 'new_owner_1',
      email: 'owner@example.com',
      displayName: '露營者',
      photoURL: '',
      friendCode: 'CAMP-ABC234',
      friends: [],
    };
    const bound = bindTripToOwner(legacyTrip, owner);
    expect(bound.id).not.toBe(LEGACY_DEMO_TRIP_ID);
    expect(bound.ownerUid).toBe('new_owner_1');
    expect(bound.memberUids).toContain('new_owner_1');
  });

  it('renders icon-only sync status badges in Header with accessible labels and empty visible text', () => {
    const trip = createStarterDemoTrip();
    const dates = generateTripDates(trip.startDate, trip.endDate);

    const { rerender } = render(
      <Header
        trip={trip}
        dates={dates}
        currentDayIndex={0}
        syncStatus="synced"
        onSelectDate={vi.fn()}
        onOpenTripSwitcher={vi.fn()}
        onOpenTripSettings={vi.fn()}
      />
    );
    const syncedBadge = screen.getByRole('status', { name: '雲端已同步' });
    expect(syncedBadge.textContent?.trim()).toBe('');

    rerender(
      <Header
        trip={trip}
        dates={dates}
        currentDayIndex={0}
        syncStatus="syncing"
        onSelectDate={vi.fn()}
        onOpenTripSwitcher={vi.fn()}
        onOpenTripSettings={vi.fn()}
      />
    );
    const syncingBadge = screen.getByRole('status', { name: '雲端同步中' });
    expect(syncingBadge.textContent?.trim()).toBe('');

    rerender(
      <Header
        trip={trip}
        dates={dates}
        currentDayIndex={0}
        syncStatus="error"
        onSelectDate={vi.fn()}
        onOpenTripSwitcher={vi.fn()}
        onOpenTripSettings={vi.fn()}
      />
    );
    const errorBadge = screen.getByRole('status', { name: '雲端同步異常' });
    expect(errorBadge.textContent?.trim()).toBe('');
  });

  it('extracts invite codes from both plain codes and full URLs', () => {
    expect(extractInviteCode(' ab12cd ')).toBe('AB12CD');
    expect(extractInviteCode('https://yurutrip.example.com/?join=zx98yw')).toBe('ZX98YW');
    expect(extractInviteCode('https://yurutrip.example.com/app?foo=1&join=k7m3p2#hash')).toBe('K7M3P2');
  });

  it('disables invite code copy in local mode and hides remove button for Google members from non-owners', () => {
    const ownerProfile: UserProfile = {
      uid: 'owner_u',
      email: 'owner@example.com',
      displayName: '房主',
      photoURL: '',
      friendCode: 'CAMP-OWN123',
      friends: [],
    };
    const guestProfile: UserProfile = {
      uid: 'guest_u',
      email: 'guest@example.com',
      displayName: '客人',
      photoURL: '',
      friendCode: 'CAMP-GST456',
      friends: [],
    };
    const localTrip = createStarterDemoTrip();

    const { rerender } = render(
      <CompanionsTab
        trip={localTrip}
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

    expect(screen.getByRole('button', { name: '複製代碼' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '複製連結' })).toBeDisabled();
    expect(screen.getByText(/邀請碼與連結才會生效/)).toBeInTheDocument();

    const sharedTrip: Trip = {
      ...localTrip,
      ownerUid: ownerProfile.uid,
      memberUids: [ownerProfile.uid, guestProfile.uid, 'other_u'],
      members: [
        { id: 'u_owner_u', name: '房主', uid: ownerProfile.uid, color: '#F59E0B' },
        { id: 'u_guest_u', name: '客人', uid: guestProfile.uid, color: '#3B82F6' },
        { id: 'u_other_u', name: '其他成員', uid: 'other_u', color: '#10B981' },
      ],
      expenses: [],
    };

    rerender(
      <CompanionsTab
        trip={sharedTrip}
        isCloudMode
        userProfile={guestProfile}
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

    expect(screen.getByRole('button', { name: '複製代碼' })).not.toBeDisabled();
    expect(screen.getByText('建立者')).toBeInTheDocument();
    // Guest must NOT see remove button on any Google-linked member
    expect(screen.queryByRole('button', { name: '移除旅伴' })).not.toBeInTheDocument();
  });

  it('shifts dates when shiftDates is true and clamps out-of-range items when shortened', async () => {
    const onToast = vi.fn();
    const { result } = renderHook(() => useTripStore(onToast));
    await waitFor(() => expect(result.current.authReady).toBe(true));

    const origStart = result.current.activeTrip.startDate; // 2026-08-14
    const origEnd = result.current.activeTrip.endDate; // 2026-08-16
    expect(diffDays(origStart, '2026-08-17')).toBe(3);
    expect(shiftDateString('2026-08-14', 3)).toBe('2026-08-17');

    // Shift +3 days
    act(() => {
      result.current.updateTripSettings({
        title: result.current.activeTrip.title,
        startDate: '2026-08-17',
        endDate: '2026-08-19',
        currency: 'JPY',
        exchangeRate: 0.21,
        translateLang: 'ja',
        shiftDates: true,
      });
    });
    expect(Object.keys(result.current.activeTrip.itinerary).sort()).toEqual([
      '2026-08-17',
      '2026-08-18',
      '2026-08-19',
    ]);
    expect(result.current.activeTrip.flights.map((f) => f.date)).toEqual([
      '2026-08-17',
      '2026-08-19',
    ]);
    expect(origEnd).toBe('2026-08-16');

    // Shorten range to a single day without shifting -> all items clamped to 2026-08-17
    const totalItemsBefore = Object.values(result.current.activeTrip.itinerary).flat().length;
    act(() => {
      result.current.updateTripSettings({
        title: result.current.activeTrip.title,
        startDate: '2026-08-17',
        endDate: '2026-08-17',
        currency: 'JPY',
        exchangeRate: 0.21,
        translateLang: 'ja',
        shiftDates: false,
      });
    });
    expect(Object.keys(result.current.activeTrip.itinerary)).toEqual(['2026-08-17']);
    expect(result.current.activeTrip.itinerary['2026-08-17']).toHaveLength(totalItemsBefore);
    expect(result.current.activeTrip.flights.every((f) => f.date === '2026-08-17')).toBe(true);
    expect(result.current.activeTrip.expenses.every((e) => e.date === '2026-08-17')).toBe(true);
  });

  it('remaps customSplits on member ID rebinding, clears form on trip switch, and edits secondary currency rates', async () => {
    const user = userEvent.setup();
    const trip1 = createStarterDemoTrip();
    // Include a secondary USD expense
    trip1.expenses.unshift({
      id: 'exp_usd_1',
      date: trip1.startDate,
      category: '樂',
      title: '海外訂票',
      amount: 100,
      currency: 'USD',
      paidBy: trip1.members[0].id,
      splitMode: 'equal',
      participants: [trip1.members[0].id],
      createdAt: Date.now() + 5000,
    });

    const onUpdateCustomRate = vi.fn();
    const onSaveExpense = vi.fn();

    const { rerender } = render(
      <MoneyTab
        trip={trip1}
        selectedDate={trip1.startDate}
        onUpdateExchangeRate={vi.fn()}
        onUpdateCustomRate={onUpdateCustomRate}
        onSaveExpense={onSaveExpense}
        onDeleteExpense={vi.fn()}
        onMarkTransferSettled={vi.fn()}
        onToast={vi.fn()}
      />
    );

    // Secondary USD rate control is shown and updates properly
    const usdRateInput = screen.getByLabelText('USD 匯率') as HTMLInputElement;
    expect(usdRateInput.value).toBe('32');
    fireEvent.focus(usdRateInput);
    fireEvent.change(usdRateInput, { target: { value: '33.5' } });
    expect(onUpdateCustomRate).toHaveBeenLastCalledWith('USD', 33.5);
    expect(toTWD(100, 'USD', 0.21, 'JPY', { USD: 33.5 })).toBeCloseTo(3350);

    // Switch to custom split & enter amount for member_me
    await user.type(screen.getByPlaceholderText('品項名稱（例如：章魚燒、車票）'), '露營椅');
    await user.type(screen.getByPlaceholderText(/金額/), '500');
    await user.click(screen.getByRole('button', { name: '自訂' }));
    const customInputs = screen.getAllByPlaceholderText('0') as HTMLInputElement[];
    fireEvent.change(customInputs[0], { target: { value: '500' } });

    // Rebind member_me -> u_google_1 (same member count)
    const owner: UserProfile = {
      uid: 'google_1',
      email: 'g@example.com',
      displayName: 'Google 旅伴',
      photoURL: '',
      friendCode: 'CAMP-ZZZ999',
      friends: [],
    };
    const reboundTrip = bindTripToOwner(trip1, owner);
    rerender(
      <MoneyTab
        trip={reboundTrip}
        selectedDate={reboundTrip.startDate}
        onUpdateExchangeRate={vi.fn()}
        onUpdateCustomRate={onUpdateCustomRate}
        onSaveExpense={onSaveExpense}
        onDeleteExpense={vi.fn()}
        onMarkTransferSettled={vi.fn()}
        onToast={vi.fn()}
      />
    );

    // Submit should succeed using remapped u_google_1 key in customSplits
    await user.click(screen.getByRole('button', { name: '加入紀錄' }));
    expect(onSaveExpense).toHaveBeenCalledTimes(1);
    expect(onSaveExpense.mock.calls[0][0].customSplits).toEqual({ u_google_1: 500 });

    // Type something, then switch trip -> title & amount must clear cleanly
    await user.type(screen.getByPlaceholderText('品項名稱（例如：章魚燒、車票）'), '舊行程殘留');
    const trip2 = { ...createStarterDemoTrip(), id: 'trip_other_2', title: '另一趟' };
    rerender(
      <MoneyTab
        trip={trip2}
        selectedDate={trip2.startDate}
        onUpdateExchangeRate={vi.fn()}
        onUpdateCustomRate={onUpdateCustomRate}
        onSaveExpense={onSaveExpense}
        onDeleteExpense={vi.fn()}
        onMarkTransferSettled={vi.fn()}
        onToast={vi.fn()}
      />
    );
    expect(
      (screen.getByPlaceholderText('品項名稱（例如：章魚燒、車票）') as HTMLInputElement).value
    ).toBe('');
  });

  it('stores single foreign-currency settlements in native currency so changing exchangeRate preserves settled balance', async () => {
    const onToast = vi.fn();
    const { result } = renderHook(() => useTripStore(onToast));
    await waitFor(() => expect(result.current.authReady).toBe(true));

    // Starter demo trip is JPY-only
    const initialSettlement = calculateSettlement(
      result.current.activeTrip.expenses,
      result.current.activeTrip.members,
      result.current.activeTrip.exchangeRate,
      result.current.activeTrip.currency
    );
    expect(initialSettlement.transfers.length).toBeGreaterThan(0);

    act(() => {
      for (const tr of initialSettlement.transfers) {
        result.current.markTransferSettled(tr.fromId, tr.toId, tr.amountTWD);
      }
    });

    const settledRecord = result.current.activeTrip.expenses.find((e) => e.type === 'settlement');
    expect(settledRecord?.currency).toBe('JPY');

    // Change exchange rate drastically -> settled balance must remain 0!
    act(() => {
      result.current.updateExchangeRate(0.28);
    });
    const afterRateChange = calculateSettlement(
      result.current.activeTrip.expenses,
      result.current.activeTrip.members,
      0.28,
      result.current.activeTrip.currency
    );
    expect(afterRateChange.transfers).toHaveLength(0);
    expect(afterRateChange.memberSummaries.every((s) => s.netTWD === 0)).toBe(true);
  });

  it('supports undo toast when deleting an expense in App', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /記帳/ }));
    expect(await screen.findByText('高速巴士車票（3人）')).toBeInTheDocument();

    const deleteButtons = screen.getAllByRole('button', { name: '刪除支出' });
    await user.click(deleteButtons[0]);

    // First item sorted by createdAt desc on 2026-08-14 is 浩庵露營場營地費
    const undoBtn = await screen.findByRole('button', { name: '復原' });
    expect(screen.queryByText('浩庵露營場營地費')).not.toBeInTheDocument();

    await user.click(undoBtn);
    expect(await screen.findByText('浩庵露營場營地費')).toBeInTheDocument();
  });

  it('generates 6-char unambiguous CAMP-XXXXXX friend codes and dynamic default trip dates', () => {
    const code = makeFriendCodeFromUid('uid_sample_12345');
    expect(code).toMatch(/^CAMP-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);

    const range = getDefaultTripDateRange(5);
    expect(diffDays(range.startDate, range.endDate)).toBe(4);
  });
});
