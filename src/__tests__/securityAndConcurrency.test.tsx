import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { User } from 'firebase/auth';
import { Trip, UserProfile } from '../types/trip';
import { createStarterDemoTrip } from '../utils/seedData';

const firestoreMocks = vi.hoisted(() => {
  const batchOps: Array<{ type: string; path: string; data?: unknown }> = [];
  return {
    batchOps,
    getDoc: vi.fn(),
    getDocs: vi.fn<(...args: unknown[]) => Promise<{ docs: Array<{ ref: { path: string } }> }>>(
      async () => ({ docs: [] })
    ),
    setDoc: vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}),
    updateDoc: vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}),
    deleteDoc: vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}),
    deleteField: vi.fn(() => ({ __deleteField: true })),
    arrayUnion: vi.fn((v: unknown) => ({ __arrayUnion: v })),
    doc: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
    collection: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
    writeBatch: vi.fn(() => ({
      set: vi.fn((ref: { path: string }, data: unknown) => {
        batchOps.push({ type: 'set', path: ref.path, data });
      }),
      delete: vi.fn((ref: { path: string }) => {
        batchOps.push({ type: 'delete', path: ref.path });
      }),
      commit: vi.fn(async () => {}),
    })),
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

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/firestore')>();
  return {
    ...actual,
    getDoc: firestoreMocks.getDoc,
    getDocs: firestoreMocks.getDocs,
    setDoc: firestoreMocks.setDoc,
    updateDoc: firestoreMocks.updateDoc,
    deleteDoc: firestoreMocks.deleteDoc,
    deleteField: firestoreMocks.deleteField,
    arrayUnion: firestoreMocks.arrayUnion,
    doc: firestoreMocks.doc,
    collection: firestoreMocks.collection,
    writeBatch: firestoreMocks.writeBatch,
  };
});

import {
  deleteOrLeaveCloudTrip,
  ensureUserProfile,
  joinTripByInviteCode,
  rotateTripInviteCode,
  saveCloudExpense,
  saveCloudItineraryItem,
  saveCloudTrip,
  updateUserLastActiveTrip,
} from '../services/cloudSync';

describe('Step 1 security hardening tests', () => {
  beforeEach(() => {
    firestoreMocks.batchOps.length = 0;
    firestoreMocks.getDoc.mockReset();
    firestoreMocks.getDocs.mockReset();
    firestoreMocks.getDocs.mockResolvedValue({ docs: [] });
    firestoreMocks.setDoc.mockClear();
    firestoreMocks.updateDoc.mockClear();
    firestoreMocks.deleteDoc.mockClear();
    firestoreMocks.deleteField.mockClear();
    firestoreMocks.arrayUnion.mockClear();
    firestoreMocks.doc.mockClear();
    firestoreMocks.collection.mockClear();
    firestoreMocks.writeBatch.mockClear();
  });

  it('stores lastActiveTripId under users/{uid}/private/preferences and scrubs legacy public field', async () => {
    await updateUserLastActiveTrip('user_sec_1', 'trip_secret_99');
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'users/user_sec_1/private/preferences' },
      expect.objectContaining({ lastActiveTripId: 'trip_secret_99' }),
      { merge: true }
    );

    firestoreMocks.setDoc.mockClear();

    firestoreMocks.getDoc.mockImplementation(async (ref: { path: string }) => {
      if (ref.path === 'users/user_sec_1') {
        return {
          exists: () => true,
          data: () => ({
            uid: 'user_sec_1',
            email: 'sec@example.com',
            displayName: 'Sec User',
            photoURL: '',
            friendCode: 'CAMP-SEC234',
            friends: [],
            lastActiveTripId: 'legacy_trip_42',
          }),
        };
      }
      return { exists: () => false, data: () => ({}) };
    });

    const profile = await ensureUserProfile({
      uid: 'user_sec_1',
      email: 'sec@example.com',
      displayName: 'Sec User',
      photoURL: '',
    } as User);

    expect(profile.lastActiveTripId).toBe('legacy_trip_42');
    expect(firestoreMocks.deleteField).toHaveBeenCalled();
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'users/user_sec_1' },
      expect.objectContaining({ lastActiveTripId: { __deleteField: true } }),
      { merge: true }
    );
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'users/user_sec_1/private/preferences' },
      expect.objectContaining({ lastActiveTripId: 'legacy_trip_42' }),
      { merge: true }
    );
  });

  it('sends UID-bound lastJoinProof when joining a trip via invite code and rejects missing invite index', async () => {
    const trip: Trip = {
      ...createStarterDemoTrip(),
      id: 'trip_join_1',
      inviteCode: 'JOIN88',
      ownerUid: 'owner_1',
      memberUids: ['owner_1'],
      members: [{ id: 'u_owner_1', name: '主揪', uid: 'owner_1', color: '#F59E0B' }],
    };
    const joiner: UserProfile = {
      uid: 'joiner_2',
      email: 'j@example.com',
      displayName: '新旅伴',
      photoURL: '',
      friendCode: 'CAMP-JOIN22',
      friends: [],
    };

    firestoreMocks.getDoc.mockImplementation(async (ref: { path: string }) => {
      if (ref.path === 'tripInvites/JOIN88') {
        return { exists: () => true, data: () => ({ tripId: 'trip_join_1', inviteCode: 'JOIN88' }) };
      }
      if (ref.path === 'trips/trip_join_1') {
        return { exists: () => true, data: () => trip };
      }
      return { exists: () => false, data: () => ({}) };
    });

    await joinTripByInviteCode('join88', joiner);

    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { path: 'trips/trip_join_1' },
      expect.objectContaining({
        memberUids: { __arrayUnion: 'joiner_2' },
        lastJoinProof: 'JOIN88_joiner_2',
      })
    );

    // Missing invite code must fail closed without querying trips directly
    firestoreMocks.getDoc.mockResolvedValue({ exists: () => false, data: () => ({}) });
    await expect(joinTripByInviteCode('BADCOD', joiner)).rejects.toThrow(/找不到此邀請碼/);
  });

  it('rotates inviteCode by creating new tripInvites doc and deleting old doc', async () => {
    await rotateTripInviteCode('trip_r1', 'OLDCOD', 'NEWCOD', 'owner_1');
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'tripInvites/NEWCOD' },
      expect.objectContaining({
        tripId: 'trip_r1',
        inviteCode: 'NEWCOD',
        ownerUid: 'owner_1',
      })
    );
    expect(firestoreMocks.deleteDoc).toHaveBeenCalledWith({ path: 'tripInvites/OLDCOD' });

    firestoreMocks.setDoc.mockClear();
    firestoreMocks.deleteDoc.mockClear();
    firestoreMocks.updateDoc.mockClear();

    const updatedTrip: Trip = {
      ...createStarterDemoTrip(),
      id: 'trip_r2',
      inviteCode: 'ROT999',
      ownerUid: 'owner_1',
      memberUids: ['owner_1'],
      members: [{ id: 'u_owner_1', name: '主揪', uid: 'owner_1', color: '#F59E0B' }],
    };
    await saveCloudTrip(
      updatedTrip,
      {
        members: updatedTrip.members,
        memberUids: updatedTrip.memberUids,
        inviteCode: 'ROT999',
        updatedAt: Date.now(),
      },
      { previousInviteCode: 'OLD111' }
    );
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { path: 'trips/trip_r2' },
      expect.objectContaining({ inviteCode: 'ROT999' })
    );
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'tripInvites/ROT999' },
      expect.objectContaining({ tripId: 'trip_r2', inviteCode: 'ROT999' })
    );
    expect(firestoreMocks.deleteDoc).toHaveBeenCalledWith({ path: 'tripInvites/OLD111' });
  });

  it('enforces lastJoinProof and private user preferences in firestore.rules', () => {
    const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rules).toContain('match /private/{docId}');
    expect(rules).toContain("request.resource.data.lastJoinProof == resource.data.inviteCode + '_' + request.auth.uid");
    expect(rules).toContain('getAfter(/databases/$(database)/documents/trips/$(request.resource.data.tripId)).data.inviteCode == inviteCode');
    expect(rules).toContain('match /expenses/{expenseId}');
    expect(rules).toContain('match /itineraryItems/{itemId}');
  });

  it('writes concurrent expenses and itinerary items to independent subcollection docs without overwriting parent arrays', async () => {
    const expA = {
      id: 'exp_A',
      date: '2026-08-14',
      category: '食' as const,
      title: '拉麵',
      amount: 1200,
      currency: 'JPY' as const,
      paidBy: 'u_1',
      splitMode: 'equal' as const,
      participants: ['u_1', 'u_2'],
      createdAt: 100,
    };
    const expB = {
      id: 'exp_B',
      date: '2026-08-14',
      category: '行' as const,
      title: '電車',
      amount: 500,
      currency: 'JPY' as const,
      paidBy: 'u_2',
      splitMode: 'equal' as const,
      participants: ['u_1', 'u_2'],
      createdAt: 200,
    };

    await Promise.all([
      saveCloudExpense('trip_sub_1', expA),
      saveCloudExpense('trip_sub_1', expB),
    ]);

    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'trips/trip_sub_1/expenses/exp_A' },
      expA
    );
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'trips/trip_sub_1/expenses/exp_B' },
      expB
    );
    expect(firestoreMocks.updateDoc).not.toHaveBeenCalled();

    await saveCloudItineraryItem(
      'trip_sub_1',
      '2026-08-14',
      { id: 'it_1', time: '09:00', category: '景點', location: '富士山', note: '' },
      0
    );
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'trips/trip_sub_1/itineraryItems/it_1' },
      expect.objectContaining({ id: 'it_1', date: '2026-08-14', order: 0 })
    );

    // Full saveCloudTrip writes empty inline arrays & storageVersion: 2 on parent, and syncs subcollections via batch
    firestoreMocks.setDoc.mockClear();
    const trip = { ...createStarterDemoTrip(), id: 'trip_full_2' };
    await saveCloudTrip(trip);
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'trips/trip_full_2' },
      expect.objectContaining({ storageVersion: 2, expenses: [], itinerary: {} })
    );
    expect(
      firestoreMocks.batchOps.some((op) => op.path.startsWith('trips/trip_full_2/expenses/'))
    ).toBe(true);
    expect(
      firestoreMocks.batchOps.some((op) => op.path.startsWith('trips/trip_full_2/itineraryItems/'))
    ).toBe(true);

    // Owner delete cleans up subcollection docs before deleting parent
    firestoreMocks.batchOps.length = 0;
    firestoreMocks.getDocs.mockImplementation(async (...args: unknown[]) => {
      const colRef = args[0] as { path: string };
      if (colRef.path === 'trips/trip_full_2/expenses') {
        return { docs: [{ ref: { path: 'trips/trip_full_2/expenses/exp_demo_1' } }] };
      }
      if (colRef.path === 'trips/trip_full_2/itineraryItems') {
        return { docs: [{ ref: { path: 'trips/trip_full_2/itineraryItems/it_demo_1' } }] };
      }
      return { docs: [] };
    });
    const ownedTrip = { ...trip, ownerUid: 'owner_del', memberUids: ['owner_del'] };
    await deleteOrLeaveCloudTrip(ownedTrip, 'owner_del');
    expect(firestoreMocks.batchOps).toContainEqual({
      type: 'delete',
      path: 'trips/trip_full_2/expenses/exp_demo_1',
    });
    expect(firestoreMocks.batchOps).toContainEqual({
      type: 'delete',
      path: 'trips/trip_full_2/itineraryItems/it_demo_1',
    });
    expect(firestoreMocks.deleteDoc).toHaveBeenCalledWith({ path: 'trips/trip_full_2' });
  });
});
