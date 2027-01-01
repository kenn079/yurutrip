import { User } from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  UpdateData,
  updateDoc,
  where,
  WriteBatch,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  ExpenseRecord,
  FriendRequest,
  ItineraryItem,
  MEMBER_COLORS,
  Trip,
  TripMember,
  UserProfile,
} from '../types/trip';
import { extractInviteCode } from '../utils/seedData';

const syncedInviteCodesCache = new Set<string>();
const migratedTripsCache = new Set<string>();

interface CloudItineraryItemDoc extends ItineraryItem {
  date: string;
  order: number;
}

function cleanForFirestore<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function groupItineraryDocs(docs: CloudItineraryItemDoc[]): Record<string, ItineraryItem[]> {
  const grouped = new Map<string, CloudItineraryItemDoc[]>();
  for (const d of docs) {
    if (!d || typeof d.date !== 'string' || !d.date) continue;
    const list = grouped.get(d.date) ?? [];
    list.push(d);
    grouped.set(d.date, list);
  }
  const result: Record<string, ItineraryItem[]> = {};
  grouped.forEach((list, dateKey) => {
    list.sort((a, b) => {
      const orderDiff = (a.order ?? 0) - (b.order ?? 0);
      if (orderDiff !== 0) return orderDiff;
      return (a.time || '').localeCompare(b.time || '');
    });
    result[dateKey] = list.map(({ date: _d, order: _o, ...item }) => {
      void _d;
      void _o;
      return item;
    });
  });
  return result;
}

function sortExpensesList(expenses: ExpenseRecord[]): ExpenseRecord[] {
  return [...expenses].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

function mergeExpensesById(inline: ExpenseRecord[], sub: ExpenseRecord[]): ExpenseRecord[] {
  const map = new Map<string, ExpenseRecord>();
  for (const e of inline) {
    if (e?.id) map.set(e.id, e);
  }
  for (const e of sub) {
    if (e?.id) map.set(e.id, e);
  }
  return sortExpensesList(Array.from(map.values()));
}

function mergeItineraryMaps(
  inline: Record<string, ItineraryItem[]>,
  sub: Record<string, ItineraryItem[]>
): Record<string, ItineraryItem[]> {
  const result: Record<string, ItineraryItem[]> = {};
  const keys = new Set([...Object.keys(inline || {}), ...Object.keys(sub || {})]);
  const seenInSub = new Set<string>();
  Object.values(sub || {}).forEach((list) => list.forEach((item) => seenInSub.add(item.id)));

  keys.forEach((dateKey) => {
    const subItems = sub[dateKey] || [];
    const inlineItems = (inline[dateKey] || []).filter((item) => !seenInSub.has(item.id));
    if (subItems.length > 0 || inlineItems.length > 0) {
      result[dateKey] = [...subItems, ...inlineItems];
    }
  });
  return result;
}

async function commitChunkedBatch(ops: Array<(batch: WriteBatch) => void>): Promise<void> {
  if (!db || ops.length === 0) return;
  const CHUNK_SIZE = 450;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) op(batch);
    await batch.commit();
  }
}

export async function saveCloudExpense(tripId: string, expense: ExpenseRecord): Promise<void> {
  if (!db || !tripId || !expense.id) return;
  const clean = cleanForFirestore(expense);
  await setDoc(doc(db, 'trips', tripId, 'expenses', expense.id), clean);
}

export async function deleteCloudExpense(tripId: string, expenseId: string): Promise<void> {
  if (!db || !tripId || !expenseId) return;
  await deleteDoc(doc(db, 'trips', tripId, 'expenses', expenseId));
}

export async function saveCloudItineraryItem(
  tripId: string,
  date: string,
  item: ItineraryItem,
  order: number
): Promise<void> {
  if (!db || !tripId || !item.id) return;
  const payload = cleanForFirestore<CloudItineraryItemDoc>({
    ...item,
    date,
    order,
  });
  await setDoc(doc(db, 'trips', tripId, 'itineraryItems', item.id), payload);
}

export async function deleteCloudItineraryItem(tripId: string, itemId: string): Promise<void> {
  if (!db || !tripId || !itemId) return;
  await deleteDoc(doc(db, 'trips', tripId, 'itineraryItems', itemId));
}

export async function syncCloudItineraryDayOrders(
  tripId: string,
  date: string,
  items: ItineraryItem[]
): Promise<void> {
  if (!db || !tripId) return;
  const ops = items.map((item, idx) => (batch: WriteBatch) => {
    const payload = cleanForFirestore<CloudItineraryItemDoc>({
      ...item,
      date,
      order: idx,
    });
    batch.set(doc(db!, 'trips', tripId, 'itineraryItems', item.id), payload, { merge: true });
  });
  await commitChunkedBatch(ops);
}

export async function syncCloudTripSubcollections(trip: Trip): Promise<void> {
  if (!db || !trip.id) return;
  const ops: Array<(batch: WriteBatch) => void> = [];
  for (const exp of trip.expenses || []) {
    if (!exp?.id) continue;
    const clean = cleanForFirestore(exp);
    ops.push((batch) => {
      batch.set(doc(db!, 'trips', trip.id, 'expenses', exp.id), clean);
    });
  }
  for (const [dateKey, list] of Object.entries(trip.itinerary || {})) {
    if (!Array.isArray(list)) continue;
    list.forEach((item, idx) => {
      if (!item?.id) return;
      const payload = cleanForFirestore<CloudItineraryItemDoc>({
        ...item,
        date: dateKey,
        order: idx,
      });
      ops.push((batch) => {
        batch.set(doc(db!, 'trips', trip.id, 'itineraryItems', item.id), payload);
      });
    });
  }
  await commitChunkedBatch(ops);
}

export async function hydrateTripWithSubcollections(tripId: string, rawTrip: Trip): Promise<Trip> {
  if (!db) return rawTrip;
  const [expSnap, itSnap] = await Promise.all([
    getDocs(collection(db, 'trips', tripId, 'expenses')),
    getDocs(collection(db, 'trips', tripId, 'itineraryItems')),
  ]);
  const subExpenses = sortExpensesList(
    expSnap.docs.map((d) => ({ ...(d.data() as ExpenseRecord), id: d.id }))
  );
  const subItinerary = groupItineraryDocs(
    itSnap.docs.map((d) => ({ ...(d.data() as CloudItineraryItemDoc), id: d.id }))
  );

  if (rawTrip.storageVersion === 2) {
    return {
      ...rawTrip,
      id: tripId,
      expenses: subExpenses,
      itinerary: subItinerary,
    };
  }

  return {
    ...rawTrip,
    id: tripId,
    expenses: mergeExpensesById(rawTrip.expenses || [], subExpenses),
    itinerary: mergeItineraryMaps(rawTrip.itinerary || {}, subItinerary),
  };
}

async function migrateLegacyTripSubcollections(rawTrip: Trip): Promise<void> {
  if (!db || !rawTrip.id || rawTrip.storageVersion === 2) return;
  if (migratedTripsCache.has(rawTrip.id)) return;
  migratedTripsCache.add(rawTrip.id);
  try {
    await syncCloudTripSubcollections(rawTrip);
    await updateDoc(doc(db, 'trips', rawTrip.id), {
      storageVersion: 2,
      expenses: [],
      itinerary: {},
    });
  } catch (err) {
    migratedTripsCache.delete(rawTrip.id);
    console.warn('[Firestore] migrateLegacyTripSubcollections error:', err);
  }
}

const FRIEND_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function fnv1a32(input: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function makeFriendCodeFromUid(uid: string, salt = 0): string {
  const source = `${uid}:${salt}`;
  const h1 = fnv1a32(source, 2166136261);
  const h2 = fnv1a32(`yuru:${source}`, 374761393);
  let code = '';
  let state = h1;
  for (let i = 0; i < 6; i++) {
    if (i === 3) state = h2;
    const idx = state % FRIEND_CODE_CHARS.length;
    code += FRIEND_CODE_CHARS[idx];
    state = Math.floor(state / FRIEND_CODE_CHARS.length) ^ ((h1 >>> (i * 3)) & 0xff);
    state = Math.abs(state) >>> 0;
  }
  return `CAMP-${code}`;
}

async function generateUniqueFriendCode(uid: string): Promise<string> {
  if (!db) return makeFriendCodeFromUid(uid, 0);
  const usersRef = collection(db, 'users');
  for (let salt = 0; salt < 3; salt++) {
    const candidate = makeFriendCodeFromUid(uid, salt);
    try {
      const snap = await getDocs(query(usersRef, where('friendCode', '==', candidate), limit(1)));
      if (snap.empty) return candidate;
    } catch {
      return candidate;
    }
  }
  return makeFriendCodeFromUid(`${uid}_${Date.now()}`, 0);
}

function getUserPrivatePrefsRef(uid: string) {
  return doc(db!, 'users', uid, 'private', 'preferences');
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  if (!db) throw new Error('尚未連線雲端同步服務');
  const userRef = doc(db, 'users', user.uid);
  const prefsRef = getUserPrivatePrefsRef(user.uid);
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  const buildFallbackProfile = (): UserProfile => ({
    uid: user.uid,
    email: (user.email || '').toLowerCase(),
    displayName: user.displayName || '露營旅人',
    photoURL: user.photoURL || '',
    friendCode: makeFriendCodeFromUid(user.uid),
    friends: [],
    lastActiveTripId: null,
    updatedAt: Date.now(),
  });

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    if (isOffline) {
      const fallback = buildFallbackProfile();
      const { lastActiveTripId: _privateTripId, ...publicFallback } = fallback;
      void _privateTripId;
      void setDoc(userRef, publicFallback, { merge: true }).catch(() => {});
      return fallback;
    }
    throw err;
  }

  let privateLastActiveTripId: string | null = null;
  try {
    const prefsSnap = await getDoc(prefsRef);
    if (prefsSnap.exists()) {
      const prefsData = prefsSnap.data() as { lastActiveTripId?: string | null };
      privateLastActiveTripId =
        typeof prefsData.lastActiveTripId === 'string' ? prefsData.lastActiveTripId : null;
    }
  } catch {
    // 離線或尚未建立私人偏好文件時略過
  }

  if (snap.exists()) {
    const existing = snap.data() as UserProfile & { lastActiveTripId?: string | null };
    const hasLegacyPublicTripId = existing.lastActiveTripId !== undefined;
    const legacyTripId =
      typeof existing.lastActiveTripId === 'string' ? existing.lastActiveTripId : null;
    const resolvedLastActiveTripId = privateLastActiveTripId ?? legacyTripId;

    const updated: Record<string, unknown> = {
      email: (user.email || existing.email || '').toLowerCase(),
      displayName: user.displayName || existing.displayName || '露營旅人',
      photoURL: user.photoURL || existing.photoURL || '',
      friendCode: existing.friendCode || makeFriendCodeFromUid(user.uid),
      updatedAt: Date.now(),
    };
    if (hasLegacyPublicTripId) {
      updated.lastActiveTripId = deleteField();
    }

    if (isOffline) {
      void setDoc(userRef, updated, { merge: true }).catch(() => {});
    } else {
      await setDoc(userRef, updated, { merge: true });
      if (!privateLastActiveTripId && legacyTripId) {
        try {
          await setDoc(
            prefsRef,
            { lastActiveTripId: legacyTripId, updatedAt: Date.now() },
            { merge: true }
          );
        } catch {
          // 遷移私人偏好失敗不阻擋登入
        }
      }
    }

    const { lastActiveTripId: _ignored, ...restExisting } = existing;
    void _ignored;
    return {
      ...restExisting,
      email: updated.email as string,
      displayName: updated.displayName as string,
      photoURL: updated.photoURL as string,
      friendCode: updated.friendCode as string,
      updatedAt: updated.updatedAt as number,
      uid: user.uid,
      friends: Array.isArray(existing.friends) ? existing.friends : [],
      lastActiveTripId: resolvedLastActiveTripId,
    };
  }

  const friendCode = isOffline
    ? makeFriendCodeFromUid(user.uid)
    : await generateUniqueFriendCode(user.uid);
  const publicProfile = {
    uid: user.uid,
    email: (user.email || '').toLowerCase(),
    displayName: user.displayName || '露營旅人',
    photoURL: user.photoURL || '',
    friendCode,
    friends: [] as string[],
    updatedAt: Date.now(),
  };
  if (isOffline) {
    void setDoc(userRef, publicProfile).catch(() => {});
  } else {
    await setDoc(userRef, publicProfile);
  }
  return {
    ...publicProfile,
    lastActiveTripId: privateLastActiveTripId,
  };
}

export async function updateUserLastActiveTrip(uid: string, tripId: string): Promise<void> {
  if (!db) return;
  try {
    await setDoc(
      getUserPrivatePrefsRef(uid),
      {
        lastActiveTripId: tripId,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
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
    ? query(usersRef, where('email', '==', trimmed.toLowerCase()), limit(1))
    : query(usersRef, where('friendCode', '==', trimmed.toUpperCase()), limit(1));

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

async function syncTripInviteIndex(trip: Trip): Promise<void> {
  if (!db || !trip.inviteCode || !trip.id) return;
  try {
    await setDoc(doc(db, 'tripInvites', trip.inviteCode.toUpperCase()), {
      tripId: trip.id,
      inviteCode: trip.inviteCode.toUpperCase(),
      ownerUid: trip.ownerUid ?? null,
      updatedAt: Date.now(),
    });
    syncedInviteCodesCache.add(`${trip.inviteCode.toUpperCase()}:${trip.id}`);
  } catch (err) {
    console.warn('[Firestore] syncTripInviteIndex error:', err);
  }
}

export function subscribeUserTrips(
  uid: string,
  callback: (trips: Trip[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) return () => {};
  const q = query(collection(db, 'trips'), where('memberUids', 'array-contains', uid));

  interface SubListenerEntry {
    unsubExpenses: Unsubscribe;
    unsubItinerary: Unsubscribe;
    expenses: ExpenseRecord[] | null;
    itinerary: Record<string, ItineraryItem[]> | null;
  }

  let parentTrips: Trip[] = [];
  const subListeners = new Map<string, SubListenerEntry>();

  const emitCombined = () => {
    const combined = parentTrips.map((t) => {
      const sub = subListeners.get(t.id);
      if (t.storageVersion === 2) {
        return {
          ...t,
          expenses: sub?.expenses ?? [],
          itinerary: sub?.itinerary ?? {},
        };
      }
      return {
        ...t,
        expenses: sub?.expenses
          ? mergeExpensesById(t.expenses || [], sub.expenses)
          : t.expenses || [],
        itinerary: sub?.itinerary
          ? mergeItineraryMaps(t.itinerary || {}, sub.itinerary)
          : t.itinerary || {},
      };
    });
    combined.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    callback(combined);
  };

  const cleanupSubListener = (tripId: string) => {
    const entry = subListeners.get(tripId);
    if (!entry) return;
    entry.unsubExpenses();
    entry.unsubItinerary();
    subListeners.delete(tripId);
  };

  const unsubParent = onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as Trip), id: d.id }));
      parentTrips = list;

      const activeIds = new Set(list.map((t) => t.id));
      Array.from(subListeners.keys()).forEach((tripId) => {
        if (!activeIds.has(tripId)) {
          cleanupSubListener(tripId);
        }
      });

      for (const t of list) {
        if (t.ownerUid === uid && t.inviteCode) {
          const cacheKey = `${t.inviteCode.toUpperCase()}:${t.id}`;
          if (!syncedInviteCodesCache.has(cacheKey)) {
            syncedInviteCodesCache.add(cacheKey);
            void syncTripInviteIndex(t);
          }
        }

        const hasInlineLegacyData =
          t.storageVersion !== 2 &&
          ((t.expenses && t.expenses.length > 0) ||
            (t.itinerary && Object.values(t.itinerary).some((arr) => arr && arr.length > 0)));
        if (hasInlineLegacyData) {
          void migrateLegacyTripSubcollections(t);
        }

        if (!subListeners.has(t.id)) {
          const entry: SubListenerEntry = {
            unsubExpenses: () => {},
            unsubItinerary: () => {},
            expenses: null,
            itinerary: null,
          };
          entry.unsubExpenses = onSnapshot(
            collection(db!, 'trips', t.id, 'expenses'),
            (expSnap) => {
              entry.expenses = sortExpensesList(
                expSnap.docs.map((d) => ({ ...(d.data() as ExpenseRecord), id: d.id }))
              );
              emitCombined();
            },
            (err) => {
              console.warn('[Firestore] subscribe expenses error:', err);
            }
          );
          entry.unsubItinerary = onSnapshot(
            collection(db!, 'trips', t.id, 'itineraryItems'),
            (itSnap) => {
              entry.itinerary = groupItineraryDocs(
                itSnap.docs.map((d) => ({ ...(d.data() as CloudItineraryItemDoc), id: d.id }))
              );
              emitCombined();
            },
            (err) => {
              console.warn('[Firestore] subscribe itineraryItems error:', err);
            }
          );
          subListeners.set(t.id, entry);
        }
      }

      emitCombined();
    },
    (err) => {
      if (onError) onError(err);
    }
  );

  return () => {
    unsubParent();
    Array.from(subListeners.keys()).forEach((tripId) => cleanupSubListener(tripId));
  };
}

export async function rotateTripInviteCode(
  tripId: string,
  oldInviteCode: string,
  newInviteCode: string,
  ownerUid: string | null
): Promise<void> {
  if (!db) return;
  const normalizedOld = oldInviteCode.trim().toUpperCase();
  const normalizedNew = newInviteCode.trim().toUpperCase();
  if (!normalizedNew || !tripId) return;

  await setDoc(doc(db, 'tripInvites', normalizedNew), {
    tripId,
    inviteCode: normalizedNew,
    ownerUid: ownerUid ?? null,
    updatedAt: Date.now(),
  });
  syncedInviteCodesCache.add(`${normalizedNew}:${tripId}`);

  if (normalizedOld && normalizedOld !== normalizedNew) {
    try {
      await deleteDoc(doc(db, 'tripInvites', normalizedOld));
      syncedInviteCodesCache.delete(`${normalizedOld}:${tripId}`);
    } catch (err) {
      console.warn('[Firestore] delete old tripInvite error:', err);
    }
  }
}

export async function saveCloudTrip(
  trip: Trip,
  patch?: Record<string, unknown>,
  options?: { previousInviteCode?: string }
): Promise<void> {
  if (!db) return;
  const tripRef = doc(db, 'trips', trip.id);
  if (patch && Object.keys(patch).length > 0) {
    const cleanPatch = cleanForFirestore(patch) as Record<string, unknown>;
    // 禁止以 patch 覆寫父文件的整包 expenses 或 itinerary 陣列
    delete cleanPatch.expenses;
    delete cleanPatch.itinerary;
    Object.keys(cleanPatch).forEach((k) => {
      if (k.startsWith('itinerary.')) delete cleanPatch[k];
    });
    if (Object.keys(cleanPatch).length === 0) return;

    try {
      await updateDoc(tripRef, cleanPatch as UpdateData<DocumentData>);
      if (
        options?.previousInviteCode &&
        trip.inviteCode &&
        options.previousInviteCode.toUpperCase() !== trip.inviteCode.toUpperCase()
      ) {
        await rotateTripInviteCode(
          trip.id,
          options.previousInviteCode,
          trip.inviteCode,
          trip.ownerUid
        );
      }
      return;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'not-found') {
        throw err;
      }
    }
  }
  const cleanTrip = cleanForFirestore(trip);
  const parentDoc: Trip = {
    ...cleanTrip,
    expenses: [],
    itinerary: {},
    storageVersion: 2,
  };
  await setDoc(tripRef, parentDoc);
  await syncCloudTripSubcollections(cleanTrip);
  if (
    options?.previousInviteCode &&
    cleanTrip.inviteCode &&
    options.previousInviteCode.toUpperCase() !== cleanTrip.inviteCode.toUpperCase()
  ) {
    await rotateTripInviteCode(
      cleanTrip.id,
      options.previousInviteCode,
      cleanTrip.inviteCode,
      cleanTrip.ownerUid
    );
  } else {
    await syncTripInviteIndex(cleanTrip);
  }
}

export async function deleteOrLeaveCloudTrip(trip: Trip, uid: string): Promise<void> {
  if (!db) return;
  const tripRef = doc(db, 'trips', trip.id);
  if (trip.ownerUid === uid) {
    // Firestore 不會自動連帶刪除子集合，先分批清理 expenses 與 itineraryItems
    try {
      const [expSnap, itSnap] = await Promise.all([
        getDocs(collection(db, 'trips', trip.id, 'expenses')),
        getDocs(collection(db, 'trips', trip.id, 'itineraryItems')),
      ]);
      const ops: Array<(batch: WriteBatch) => void> = [];
      expSnap.docs.forEach((d) => {
        ops.push((batch) => batch.delete(d.ref));
      });
      itSnap.docs.forEach((d) => {
        ops.push((batch) => batch.delete(d.ref));
      });
      await commitChunkedBatch(ops);
    } catch (err) {
      console.warn('[Firestore] cleanup subcollections error:', err);
    }
    await deleteDoc(tripRef);
    if (trip.inviteCode) {
      try {
        await deleteDoc(doc(db, 'tripInvites', trip.inviteCode.toUpperCase()));
        syncedInviteCodesCache.delete(`${trip.inviteCode.toUpperCase()}:${trip.id}`);
      } catch {
        // 清理邀請碼索引失敗不影響已完成的行程刪除
      }
    }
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

export interface JoinTripResult {
  trip: Trip;
  unclaimedVirtualMembers: TripMember[];
  alreadyMember: boolean;
}

export async function joinTripByInviteCode(
  code: string,
  userProfile: UserProfile,
  options?: { deferMemberUpsertIfVirtual?: boolean }
): Promise<JoinTripResult> {
  if (!db) throw new Error('請先登入 Google 帳號後再加入行程');
  const normalized = extractInviteCode(code);
  if (!normalized) throw new Error('請輸入邀請碼');

  // 僅透過 tripInvites 索引單筆查詢，並於更新時帶上綁定 UID 的邀請碼證明（lastJoinProof）
  const inviteSnap = await getDoc(doc(db, 'tripInvites', normalized));
  if (!inviteSnap.exists()) {
    throw new Error('找不到此邀請碼對應的行程，請確認輸入是否正確');
  }
  const tripId = (inviteSnap.data() as { tripId?: string }).tripId;
  if (!tripId) {
    throw new Error('找不到此邀請碼對應的行程，請確認輸入是否正確');
  }

  const tripRef = doc(db, 'trips', tripId);
  const now = Date.now();
  // 第一步：原子追加自己的 UID 至 memberUids 並附上 lastJoinProof 以通過 Firestore 規則驗證
  try {
    await updateDoc(tripRef, {
      memberUids: arrayUnion(userProfile.uid),
      lastJoinProof: `${normalized}_${userProfile.uid}`,
      updatedAt: now,
    });
  } catch (joinErr) {
    // 若已在 memberUids 中，size == size + 1 規則可能拒絕無變化更新，繼續嘗試讀取確認是否已為成員
    const codeStr = (joinErr as { code?: string })?.code;
    if (codeStr !== 'permission-denied') {
      throw joinErr;
    }
  }

  // 第二步：以成員身分讀取行程資料並補齊子集合明細
  let tripSnap;
  try {
    tripSnap = await getDoc(tripRef);
  } catch {
    throw new Error('邀請碼驗證失敗或已失效，請向主揪確認最新邀請碼');
  }
  if (!tripSnap.exists()) {
    throw new Error('找不到此邀請碼對應的行程，請確認輸入是否正確');
  }
  const rawTrip = { ...(tripSnap.data() as Trip), id: tripId };
  const trip = await hydrateTripWithSubcollections(tripId, rawTrip);
  const updatedUids = Array.from(new Set([...(trip.memberUids || []), userProfile.uid]));
  const alreadyMember = (trip.members || []).some(
    (m) => m.uid === userProfile.uid || m.id === `u_${userProfile.uid}`
  );
  const unclaimedVirtualMembers = (trip.members || []).filter((m) => !m.uid);

  if (
    options?.deferMemberUpsertIfVirtual &&
    !alreadyMember &&
    unclaimedVirtualMembers.length > 0
  ) {
    return {
      trip: {
        ...trip,
        memberUids: updatedUids,
        updatedAt: Date.now(),
      },
      unclaimedVirtualMembers,
      alreadyMember: false,
    };
  }

  const updatedMembers = upsertMemberInList(trip.members || [], userProfile, '新旅伴');
  const updatedAt = Date.now();

  // 第三步：更新成員清單中的個人顯示資料
  await updateDoc(tripRef, {
    members: updatedMembers,
    updatedAt,
  });

  return {
    trip: {
      ...trip,
      members: updatedMembers,
      memberUids: updatedUids,
      updatedAt,
    },
    unclaimedVirtualMembers: [],
    alreadyMember,
  };
}

export async function finalizeJoinedMemberIdentity(
  tripId: string,
  userProfile: UserProfile,
  claimMemberId: string | null
): Promise<Trip> {
  if (!db) throw new Error('尚未連線雲端同步服務');
  const tripRef = doc(db, 'trips', tripId);
  const tripSnap = await getDoc(tripRef);
  if (!tripSnap.exists()) {
    throw new Error('找不到對應的行程');
  }
  const rawTrip = { ...(tripSnap.data() as Trip), id: tripId };
  const trip = await hydrateTripWithSubcollections(tripId, rawTrip);
  const currentMembers = trip.members || [];

  let nextMembers: TripMember[];
  if (claimMemberId) {
    const target = currentMembers.find((m) => m.id === claimMemberId);
    if (!target) {
      throw new Error('找不到要認領的旅伴');
    }
    if (target.uid && target.uid !== userProfile.uid) {
      throw new Error('此旅伴已被其他成員認領，請重新選擇');
    }
    // 保留原 member.id 與 color，僅綁上 Google 帳號資訊，即可無痛繼承全部歷史墊付與分攤紀錄
    nextMembers = currentMembers.map((m) =>
      m.id === claimMemberId
        ? {
            ...m,
            name: userProfile.displayName || m.name,
            uid: userProfile.uid,
            email: userProfile.email ?? m.email ?? null,
            photoURL: userProfile.photoURL ?? m.photoURL ?? null,
          }
        : m
    );
  } else {
    nextMembers = upsertMemberInList(currentMembers, userProfile, '新旅伴');
  }

  const updatedUids = Array.from(new Set([...(trip.memberUids || []), userProfile.uid]));
  const updatedAt = Date.now();
  await updateDoc(tripRef, {
    members: nextMembers,
    updatedAt,
  });

  return {
    ...trip,
    members: nextMembers,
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
