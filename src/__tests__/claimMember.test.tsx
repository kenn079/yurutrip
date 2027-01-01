import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ClaimMemberModal } from '../components/ClaimMemberModal';
import { Trip, UserProfile } from '../types/trip';
import { createStarterDemoTrip } from '../utils/seedData';
import { calculateSettlement } from '../utils/settlement';

const firestoreMocks = vi.hoisted(() => ({
  getDoc: vi.fn(),
  getDocs: vi.fn(async () => ({ docs: [] })),
  updateDoc: vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}),
  arrayUnion: vi.fn((v: unknown) => ({ __arrayUnion: v })),
  doc: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
  collection: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
}));

vi.mock('../services/firebase', () => ({
  isFirebaseConfigured: true,
  isAppCheckEnabled: false,
  app: {},
  auth: {},
  db: {},
  googleProvider: {},
}));

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/firestore')>();
  return {
    ...actual,
    getDoc: firestoreMocks.getDoc,
    getDocs: firestoreMocks.getDocs,
    updateDoc: firestoreMocks.updateDoc,
    arrayUnion: firestoreMocks.arrayUnion,
    doc: firestoreMocks.doc,
    collection: firestoreMocks.collection,
  };
});

import { finalizeJoinedMemberIdentity, joinTripByInviteCode } from '../services/cloudSync';

describe('Virtual companion identity claim flow', () => {
  beforeEach(() => {
    firestoreMocks.getDoc.mockReset();
    firestoreMocks.getDocs.mockReset();
    firestoreMocks.getDocs.mockResolvedValue({ docs: [] });
    firestoreMocks.updateDoc.mockClear();
  });

  it('defers member upsert when virtual members exist and preserves member.id upon claiming', async () => {
    const baseTrip: Trip = {
      ...createStarterDemoTrip(),
      id: 'trip_claim_1',
      ownerUid: 'owner_u',
      memberUids: ['owner_u'],
      inviteCode: 'CLM777',
      members: [
        { id: 'u_owner_u', name: '主揪', uid: 'owner_u', color: '#F59E0B' },
        { id: 'member_demo_rin', name: '凜', uid: null, color: '#3B82F6' },
        { id: 'member_demo_nadeshiko', name: '撫子', uid: null, color: '#F472B6' },
      ],
      expenses: [
        {
          id: 'exp_rin_paid',
          date: '2026-08-14',
          category: '住',
          title: '露營場營位',
          amount: 4500,
          currency: 'JPY',
          paidBy: 'member_demo_rin',
          splitMode: 'equal',
          participants: ['u_owner_u', 'member_demo_rin', 'member_demo_nadeshiko'],
          createdAt: 100,
        },
      ],
    };

    const realRin: UserProfile = {
      uid: 'real_rin_uid',
      email: 'rin@example.com',
      displayName: '凜',
      photoURL: 'https://example.com/rin.png',
      friendCode: 'CAMP-RIN123',
      friends: [],
    };

    firestoreMocks.getDoc.mockImplementation(async (ref: { path: string }) => {
      if (ref.path === 'tripInvites/CLM777') {
        return { exists: () => true, data: () => ({ tripId: 'trip_claim_1', inviteCode: 'CLM777' }) };
      }
      if (ref.path === 'trips/trip_claim_1') {
        return { exists: () => true, data: () => baseTrip };
      }
      return { exists: () => false, data: () => ({}) };
    });

    const joinRes = await joinTripByInviteCode('CLM777', realRin, {
      deferMemberUpsertIfVirtual: true,
    });
    expect(joinRes.alreadyMember).toBe(false);
    expect(joinRes.unclaimedVirtualMembers.map((m) => m.id)).toEqual([
      'member_demo_rin',
      'member_demo_nadeshiko',
    ]);
    // Must NOT have added u_real_rin_uid yet
    expect(firestoreMocks.updateDoc).toHaveBeenCalledTimes(1);

    // Claim virtual member_demo_rin
    const claimed = await finalizeJoinedMemberIdentity('trip_claim_1', realRin, 'member_demo_rin');
    expect(claimed.members).toHaveLength(3); // no duplicate!
    const rinMember = claimed.members.find((m) => m.uid === 'real_rin_uid');
    expect(rinMember?.id).toBe('member_demo_rin');
    expect(rinMember?.email).toBe('rin@example.com');

    // Settlement still attributes the 4500 JPY paidBy to real Rin
    const settlement = calculateSettlement(claimed.expenses, claimed.members, 0.2, 'JPY');
    const rinSummary = settlement.memberSummaries.find((s) => s.memberId === rinMember!.id);
    expect(rinSummary?.paidTWD).toBe(900);
    expect(rinSummary?.shareTWD).toBe(300);

    // Join as new member creates u_real_rin_uid without modifying virtual members
    const joinedNew = await finalizeJoinedMemberIdentity('trip_claim_1', realRin, null);
    expect(joinedNew.members).toHaveLength(4);
    expect(joinedNew.members.some((m) => m.id === 'u_real_rin_uid')).toBe(true);
    expect(joinedNew.members.find((m) => m.id === 'member_demo_rin')?.uid).toBeNull();
  });

  it('renders ClaimMemberModal with name match badge, expense counts, and action callbacks', async () => {
    const user = userEvent.setup();
    const demo = createStarterDemoTrip();
    const virtuals = demo.members.filter((m) => !m.uid);
    const onClaim = vi.fn();
    const onJoinAsNew = vi.fn();

    render(
      <ClaimMemberModal
        open
        tripTitle={demo.title}
        virtualMembers={virtuals}
        expenses={demo.expenses}
        userDisplayName="凜"
        onClaimMember={onClaim}
        onJoinAsNew={onJoinAsNew}
      />
    );

    expect(screen.getByRole('dialog', { name: '選擇你的旅伴身分' })).toBeInTheDocument();
    expect(screen.getByText('名稱相符')).toBeInTheDocument();
    expect(screen.getAllByText(/已有 \d+ 筆分帳紀錄/).length).toBe(virtuals.length);

    await user.click(screen.getByRole('button', { name: /名稱相符/ }));
    expect(onClaim).toHaveBeenCalledWith('member_demo_rin');

    await user.click(screen.getByRole('button', { name: /以新成員「凜」加入/ }));
    expect(onJoinAsNew).toHaveBeenCalledTimes(1);
  });
});
