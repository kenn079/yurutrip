import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { UserProfile } from '../types/trip';
import { calculateSettlement, calculateTripTotals } from '../utils/settlement';
import { bindTripToOwner } from '../utils/seedData';
import { parseImportedTrips } from '../utils/storage';

const sampleBackupPath = path.resolve(process.cwd(), 'sample/japan_trip_2026_backup.json');
const sampleBackupRaw = fs.readFileSync(sampleBackupPath, 'utf-8');

describe('Starter demo trip & legacy backup import compatibility', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('still parses legacy sample/japan_trip_2026_backup.json when manually imported via parseImportedTrips', () => {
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
    expect(trip.expenses).toHaveLength(156);

    const totals = calculateTripTotals(trip.expenses, '2026-01-21', trip.exchangeRate);
    expect(totals.grandTotalTWD).toBe(73039);
  });

  it('launches with a generic sample demo trip instead of the personal backup itinerary', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole('heading', { name: '富士山露營小旅行' })).toBeInTheDocument();
    expect(screen.getByText('本栖湖浩庵露營場')).toBeInTheDocument();
    expect(screen.queryByText('台南火車站')).not.toBeInTheDocument();
    expect(screen.queryByText('搭車前往東横INN大阪谷四交差点')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /記帳/ }));
    expect(await screen.findByText('NT$ 3,906')).toBeInTheDocument();
    expect(screen.queryByText('嘉義滷肉雞肉飯')).not.toBeInTheDocument();
  });

  it('rebinds expense paidBy and participants when binding an imported trip to a Google user', () => {
    const imported = parseImportedTrips(sampleBackupRaw)[0];
    const profile: UserProfile = {
      uid: 'google_uid_42',
      email: 'camper@example.com',
      displayName: '志摩凜',
      photoURL: 'https://example.com/rin.jpg',
      friendCode: 'CAMP-4242',
      friends: [],
    };

    const bound = bindTripToOwner(imported, profile);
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
