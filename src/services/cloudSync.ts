import { User } from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import { FriendRequest, MEMBER_COLORS, Trip, TripMember, UserProfile } from '../types/trip';

function makeFriendCodeFromUid(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  const suffix = hash.toString(36).toUpperCase().padStart(4, '0').slice(0, 4);
  return `CAMP-${suffix}`;
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  if (!db) throw new Error('尚未連線雲端同步服務');
  const userRef = doc(db, 'users', user.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    const existing = snap.data() as UserProfile;
    const updated: Partial<UserProfile> = {
      email: (user.email || existing.email || '').toLowerCase(),
      displayName: user.displayName || existing.displayName || '露營旅人',
      photoURL: user.photoURL || existing.photoURL || '',
      friendCode: existing.friendCode || makeFriendCodeFromUid(user.uid),
      updatedAt: Date.now(),
    };
    await setDoc(userRef, updated, { merge: true });
    return {
      ...existing,
      ...updated,
      uid: user.uid,
      friends: Array.isArray(existing.friends) ? existing.friends : [],
    };
  }

  const profile: UserProfile = {
    uid: user.uid,
    email: (user.email || '').toLowerCase(),
    displayName: user.displayName || '露營旅人',
    photoURL: user.photoURL || '',
    friendCode: makeFriendCodeFromUid(user.uid),
    friends: [],
    lastActiveTripId: null,
    updatedAt: Date.now(),
  };
  await setDoc(userRef, profile);
  return profile;
}

export async function updateUserLastActiveTrip(uid: string, tripId: string): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      lastActiveTripId: tripId,
      updatedAt: Date.now(),
    });
  } catch {
    // 非關鍵背景同步，失敗不影響操作
  }
}

export async function findUserByCodeOrEmail(queryText: string): Promise<UserProfile | null> {
  if (!db) throw new Error('尚未連線雲端服務');
  const trimmed = queryText.trim();
  if (!trimmed) return null;

  const usersRef = collection(db, 'users');
  const isEmail = trimmed.includes('@');
  const q = isEmail
    ? query(usersRef, where('email', '==', trimmed.toLowerCase()))
    : query(usersRef, where('friendCode', '==', trimmed.toUpperCase()));

  const snap = await getDocs(q);
  if (snap.empty) return null;
  const first = snap.docs[0];
  return { ...(first.data() as UserProfile), uid: first.id };
}

export async function sendFriendRequest(
  fromProfile: UserProfile,
  targetProfile: UserProfile
): Promise<void> {
  if (!db) throw new Error('尚未連線雲端服務');
  if (fromProfile.uid === targetProfile.uid) {
    throw new Error('不能加自己為好友喔');
  }
  if (fromProfile.friends.includes(targetProfile.uid)) {
    throw new Error('你們已經是好友了');
  }
  const reqId = `${fromProfile.uid}_${targetProfile.uid}`;
  const reqRef = doc(db, 'friendRequests', reqId);
  const payload: FriendRequest = {
    id: reqId,
    fromUid: fromProfile.uid,
    fromName: fromProfile.displayName,
    fromEmail: fromProfile.email,
    fromPhotoURL: fromProfile.photoURL,
    toUid: targetProfile.uid,
    status: 'pending',
    createdAt: Date.now(),
  };
  await setDoc(reqRef, payload);
}

export async function respondToFriendRequest(
  request: FriendRequest,
  accept: boolean,
  currentUid: string
): Promise<void> {
  if (!db) throw new Error('尚未連線雲端服務');
  const reqRef = doc(db, 'friendRequests', request.id);
  if (!accept) {
    await updateDoc(reqRef, { status: 'declined' });
    return;
  }
  const batch = writeBatch(db);
  batch.update(reqRef, { status: 'accepted' });
  batch.update(doc(db, 'users', currentUid), {
    friends: arrayUnion(request.fromUid),
  });
  batch.update(doc(db, 'users', request.fromUid), {
    friends: arrayUnion(currentUid),
  });
  await batch.commit();
}

export function subscribeFriendRequests(
  uid: string,
  callback: (requests: FriendRequest[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) return () => {};
  const q = query(
    collection(db, 'friendRequests'),
    where('toUid', '==', uid),
    where('status', '==', 'pending')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as FriendRequest), id: d.id }));
      items.sort((a, b) => b.createdAt - a.createdAt);
      callback(items);
    },
    (err) => {
      console.warn('[Firestore] subscribeFriendRequests error:', err);
      onError?.(err);
    }
  );
}

export function subscribeUserProfile(
  uid: string,
  callback: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      const data = snap.data() as UserProfile;
      callback({
        ...data,
        uid: snap.id,
        friends: Array.isArray(data.friends) ? data.friends : [],
      });
    },
    (err) => {
      console.warn('[Firestore] subscribeUserProfile error:', err);
      onError?.(err);
    }
  );
}

export async function fetchFriendsProfiles(friendUids: string[]): Promise<UserProfile[]> {
  if (!db || friendUids.length === 0) return [];
  const results: UserProfile[] = [];
  await Promise.all(
    friendUids.map(async (fid) => {
      try {
        const snap = await getDoc(doc(db!, 'users', fid));
        if (snap.exists()) {
          results.push({ ...(snap.data() as UserProfile), uid: snap.id });
        }
      } catch {
        // ignore missing profile
      }
    })
  );
  return results;
}

export function subscribeUserTrips(
  uid: string,
  callback: (trips: Trip[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) return () => {};
  const q = query(collection(db, 'trips'), where('memberUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as Trip);
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      callback(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function saveCloudTrip(trip: Trip): Promise<void> {
  if (!db) return;
  const cleanTrip = JSON.parse(JSON.stringify(trip)) as Trip;
  await setDoc(doc(db, 'trips', cleanTrip.id), cleanTrip);
}

export async function deleteOrLeaveCloudTrip(trip: Trip, uid: string): Promise<void> {
  if (!db) return;
  const tripRef = doc(db, 'trips', trip.id);
  if (trip.ownerUid === uid) {
    await deleteDoc(tripRef);
    return;
  }

  const expenses = trip.expenses || [];
  const isMemberReferenced = (memberId: string) =>
    expenses.some(
      (e) =>
        e.paidBy === memberId ||
        (e.participants || []).includes(memberId) ||
        Boolean(e.customSplits && (e.customSplits[memberId] ?? 0) > 0)
    );

  const nextMembers: TripMember[] = [];
  for (const m of trip.members || []) {
    if (m.uid === uid) {
      if (isMemberReferenced(m.id)) {
        nextMembers.push({
          ...m,
          uid: null,
          email: null,
          photoURL: null,
        });
      }
      // 未被支出參照者直接移除
    } else {
      nextMembers.push(m);
    }
  }

  await updateDoc(tripRef, {
    memberUids: arrayRemove(uid),
    members: nextMembers,
    updatedAt: Date.now(),
  });
}

function upsertMemberInList(
  members: TripMember[],
  user: { uid: string; displayName?: string; email?: string; photoURL?: string },
  fallbackName: string
): TripMember[] {
  const targetId = `u_${user.uid}`;
  const existingIdx = members.findIndex((m) => m.id === targetId || m.uid === user.uid);
  if (existingIdx !== -1) {
    return members.map((m, idx) =>
      idx === existingIdx
        ? {
            ...m,
            name: user.displayName || m.name || fallbackName,
            uid: user.uid,
            email: user.email ?? m.email ?? null,
            photoURL: user.photoURL ?? m.photoURL ?? null,
          }
        : m
    );
  }
  const nextColor = MEMBER_COLORS[members.length % MEMBER_COLORS.length];
  return [
    ...members,
    {
      id: targetId,
      name: user.displayName || fallbackName,
      uid: user.uid,
      email: user.email ?? null,
      photoURL: user.photoURL ?? null,
      color: nextColor,
    },
  ];
}

export async function joinTripByInviteCode(
  code: string,
  userProfile: UserProfile
): Promise<Trip> {
  if (!db) throw new Error('請先登入 Google 帳號後再加入行程');
  const normalized = code.trim().toUpperCase();
  if (!normalized) throw new Error('請輸入邀請碼');

  const q = query(collection(db, 'trips'), where('inviteCode', '==', normalized));
  const snap = await getDocs(q);
  if (snap.empty) {
    throw new Error('找不到此邀請碼對應的行程，請確認輸入是否正確');
  }

  const tripDoc = snap.docs[0];
  const trip = tripDoc.data() as Trip;

  if (trip.memberUids.includes(userProfile.uid)) {
    return trip;
  }

  const updatedMembers = upsertMemberInList(trip.members || [], userProfile, '新旅伴');
  const updatedUids = Array.from(new Set([...(trip.memberUids || []), userProfile.uid]));
  const updatedAt = Date.now();

  await updateDoc(tripDoc.ref, {
    members: updatedMembers,
    memberUids: updatedUids,
    updatedAt,
  });

  return {
    ...trip,
    members: updatedMembers,
    memberUids: updatedUids,
    updatedAt,
  };
}

export async function addFriendToTripCloud(trip: Trip, friend: UserProfile): Promise<Trip> {
  const already = trip.memberUids.includes(friend.uid);
  if (already) return trip;

  const updatedMembers = upsertMemberInList(
    trip.members || [],
    friend,
    friend.email || '好友'
  );
  const updated: Trip = {
    ...trip,
    members: updatedMembers,
    memberUids: Array.from(new Set([...(trip.memberUids || []), friend.uid])),
    updatedAt: Date.now(),
  };
  await saveCloudTrip(updated);
  return updated;
}
