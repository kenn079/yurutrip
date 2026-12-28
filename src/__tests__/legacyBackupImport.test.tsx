import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { UserProfile } from '../types/trip';
import { calculateSettlement, calculateTripTotals } from '../utils/settlement';
import { bindTripToOwner, createStarterJapanTrip } from '../utils/seedData';
import { parseImportedTrips, STORAGE_KEYS } from '../utils/storage';

const sampleBackupPath = path.resolve(process.cwd(), 'sample/japan_trip_2026_backup.json');
const sampleBackupRaw = fs.readFileSync(sampleBackupPath, 'utf-8');

describe('Legacy Japan Trip 2026 backup restoration & compatibility', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('parses legacy sample/japan_trip_2026_backup.json directly via parseImportedTrips', () => {
    const imported = parseImportedTrips(sampleBackupRaw);
    expect(imported).toHaveLength(1);

    const trip = imported[0];
    expect(trip.title).toBe('日本寒假之旅');
    expect(trip.startDate).toBe('2026-01-21');
    expect(trip.endDate).toBe('2026-02-02');
    expect(trip.currency).toBe('JPY');
    expect(trip.exchangeRate).toBe(0.202);
    expect(trip.flights).toHaveLength(2);

    const allItineraryItems = Object.values(trip.itinerary).flat();
    expect(allItineraryItems).toHaveLength(60);
    expect(allItineraryItems.every((item) => typeof item.id === 'string' && item.id.length > 0)).toBe(true);
    expect(trip.itinerary['2026-01-21'][0]).toMatchObject({
      time: '10:00',
      category: '交通',
      location: '台南火車站',
      note: '去小港機場',
    });
    expect(trip.itinerary['2026-01-26'][4]).toMatchObject({
      time: '11:30',
      location: 'ほうとう不動 東恋路',
    });

    expect(trip.expenses).toHaveLength(156);
    expect(trip.expenses.every((exp) => exp.paidBy === trip.members[0].id)).toBe(true);
    expect(trip.expenses.every((exp) => exp.participants.includes(trip.members[0].id))).toBe(true);

    const totals = calculateTripTotals(trip.expenses, '2026-01-21', trip.exchangeRate);
    expect(totals.grandTotalTWD).toBe(73039);
  });

  it('preloads full 2026 Japan backup on fresh app launch without manual import', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText('台南火車站')).toBeInTheDocument();
    expect(screen.getByText('搭車前往東横INN大阪谷四交差点')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /記帳/ }));
    expect(await screen.findByText('NT$ 73,039')).toBeInTheDocument();
    expect(screen.getByText('嘉義滷肉雞肉飯')).toBeInTheDocument();
  });

  it('auto-upgrades an untouched placeholder starter trip in localStorage while preserving edited trips', () => {
    // 模擬先前已開啟過舊版空白預設行程的 localStorage 狀態
    const untouchedPlaceholder = {
      id: 'trip_japan_2026_starter',
      title: '日本寒假之旅',
      startDate: '2026-01-21',
      endDate: '2026-02-02',
      currency: 'JPY',
      exchangeRate: 0.22,
      translateLang: 'ja',
      flights: [
        {
          id: 'fl_go_2026',
          date: '2026-01-21',
          type: '去程',
          from: 'KHH',
          to: 'KIX',
          dep: '14:45',
          arr: '18:30',
        },
      ],
      itinerary: {
        '2026-01-21': [
          {
            id: 'it_starter_1',
            time: '19:30',
            category: '交通',
            location: '搭車前往大阪市區',
            note: '南海電鐵或 Haruka',
          },
        ],
        '2026-02-02': [
          {
            id: 'it_starter_2',
            time: '08:00',
            category: '交通',
            location: '前往成田機場 (NRT)',
            note: '預留時間辦理登機',
          },
        ],
      },
      expenses: [],
      members: [{ id: 'member_me', name: '我', uid: null, color: '#F59E0B' }],
      memberUids: [],
      ownerUid: null,
      inviteCode: 'KEEP99',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    };

    localStorage.setItem(STORAGE_KEYS.TRIPS, JSON.stringify([untouchedPlaceholder]));

    const { unmount } = render(<App />);
    expect(screen.getByText('台南火車站')).toBeInTheDocument();
    unmount();

    // 若使用者已經自行修改過行程，不應覆蓋使用者的修改
    const userModified = {
      ...untouchedPlaceholder,
      itinerary: {
        '2026-01-21': [
          {
            id: 'it_custom_1',
            time: '12:00',
            category: '美食',
            location: '我自己改的拉麵店',
            note: '',
          },
        ],
      },
    };
    localStorage.setItem(STORAGE_KEYS.TRIPS, JSON.stringify([userModified]));
    render(<App />);
    expect(screen.getByText('我自己改的拉麵店')).toBeInTheDocument();
    expect(screen.queryByText('台南火車站')).not.toBeInTheDocument();
  });

  it('rebinds expense paidBy and participants when binding a local/imported trip to a Google user', () => {
    const starter = createStarterJapanTrip();
    const profile: UserProfile = {
      uid: 'google_uid_42',
      email: 'camper@example.com',
      displayName: '志摩凜',
      photoURL: 'https://example.com/rin.jpg',
      friendCode: 'CAMP-4242',
      friends: [],
    };

    const bound = bindTripToOwner(starter, profile);
    expect(bound.ownerUid).toBe('google_uid_42');
    expect(bound.memberUids).toContain('google_uid_42');
    expect(bound.members[0].id).toBe('u_google_uid_42');
    expect(bound.members[0].name).toBe('志摩凜');
    expect(bound.expenses).toHaveLength(156);
    expect(bound.expenses.every((e) => e.paidBy === 'u_google_uid_42')).toBe(true);
    expect(bound.expenses.every((e) => e.participants[0] === 'u_google_uid_42')).toBe(true);

    const settlement = calculateSettlement(bound.expenses, bound.members, bound.exchangeRate);
    expect(settlement.memberSummaries).toHaveLength(1);
    expect(settlement.memberSummaries[0]).toMatchObject({
      memberId: 'u_google_uid_42',
      paidTWD: 73039,
      shareTWD: 73039,
      netTWD: 0,
    });
  });
});
