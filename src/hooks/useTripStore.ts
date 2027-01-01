import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../services/firebase';
import {
  addFriendToTripCloud,
  deleteCloudExpense,
  deleteCloudItineraryItem,
  deleteOrLeaveCloudTrip,
  ensureUserProfile,
  fetchFriendsProfiles,
  finalizeJoinedMemberIdentity,
  findUserByCodeOrEmail,
  joinTripByInviteCode,
  respondToFriendRequest,
  saveCloudExpense,
  saveCloudItineraryItem,
  saveCloudTrip,
  sendFriendRequest,
  subscribeFriendRequests,
  subscribeUserProfile,
  subscribeUserTrips,
  syncCloudItineraryDayOrders,
  syncCloudTripSubcollections,
  updateUserLastActiveTrip,
} from '../services/cloudSync';
import {
  CurrencyCode,
  ExpenseRecord,
  FlightInfo,
  FriendRequest,
  ItineraryItem,
  LodgingInfo,
  MEMBER_COLORS,
  TranslateLang,
  Trip,
  TripMember,
  UserProfile,
} from '../types/trip';
import { diffDays, formatShortDate, generateTripDates, shiftDateString } from '../utils/date';
import {
  insertItineraryItemByTime,
  isItinerarySortedByTime,
  sortItineraryItemsByTime,
} from '../utils/itinerary';
import { calculateSettlement } from '../utils/settlement';
import { formatAuthError, isInAppBrowser } from '../utils/authHelper';
import {
  bindTripToOwner,
  createNewTrip,
  createStarterDemoTrip,
  CreateTripInput,
  generateId,
  generateInviteCode,
} from '../utils/seedData';
import {
  loadActiveTripId,
  loadLastDayByTrip,
  loadTripsFromStorage,
  saveActiveTripId,
  saveLastDayByTrip,
  saveTripsToStorage,
} from '../utils/storage';

let lastMutationTs = 0;
function nextMonotonicNow(): number {
  const now = Date.now();
  lastMutationTs = now > lastMutationTs ? now : lastMutationTs + 1;
  return lastMutationTs;
}

function clampDateInRange(dateStr: string, start: string, end: string): string {
  if (dateStr < start) return start;
  if (dateStr > end) return end;
  return dateStr;
}

function isPureLocalTrip(trip: Trip): boolean {
  return !trip.ownerUid && (!trip.memberUids || trip.memberUids.length === 0);
}

function detachForeignOwnership(trip: Trip, currentUser: UserProfile | null): Trip {
  const currentUid = currentUser?.uid ?? null;
  const members = (trip.members || []).map((m) => {
    if (m.uid && m.uid !== currentUid) {
      return {
        ...m,
        uid: null,
        email: null,
        photoURL: null,
      };
    }
    return m;
  });
  return {
    ...trip,
    members,
    ownerUid: currentUid,
    memberUids: currentUid ? [currentUid] : [],
    inviteCode: generateInviteCode(),
  };
}

interface InitialState {
  trips: Trip[];
  activeTripId: string;
  lastDayByTrip: Record<string, string>;
}

function getInitialState(): InitialState {
  const storedTrips = loadTripsFromStorage();
  const trips = storedTrips && storedTrips.length > 0 ? storedTrips : [createStarterDemoTrip()];
  const rememberedId = loadActiveTripId();
  const validTrip = trips.find((t) => t.id === rememberedId) ?? trips[0];
  const lastDayByTrip = loadLastDayByTrip();
  return {
    trips,
    activeTripId: validTrip.id,
    lastDayByTrip,
  };
}

function clampDateToTrip(trip: Trip, candidateDate?: string): string {
  const dates = generateTripDates(trip.startDate, trip.endDate);
  if (candidateDate && dates.some((d) => d.fullDate === candidateDate)) {
    return candidateDate;
  }
  return dates[0].fullDate;
}

export function useTripStore(
  onToast: (
    msg: string,
    tone?: 'success' | 'error' | 'info',
    action?: { label: string; onClick: () => void }
  ) => void
) {
  const initialRef = useRef<InitialState | null>(null);
  if (!initialRef.current) {
    initialRef.current = getInitialState();
  }

  const [trips, setTrips] = useState<Trip[]>(initialRef.current.trips);
  const [activeTripId, setActiveTripId] = useState<string>(initialRef.current.activeTripId);
  const [lastDayByTrip, setLastDayByTrip] = useState<Record<string, string>>(
    initialRef.current.lastDayByTrip
  );

  // 追蹤最新 trips / activeTripId 避免快速連續操作或非同步回呼讀到舊 closure
  const tripsRef = useRef<Trip[]>(trips);
  tripsRef.current = trips;
  const activeTripIdRef = useRef<string>(activeTripId);
  activeTripIdRef.current = activeTripId;
  const inFlightSavesRef = useRef<number>(0);

  // Firebase Auth & Social state
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!isFirebaseConfigured);
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [syncStatus, setSyncStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(null);
  const [pendingIdentityClaim, setPendingIdentityClaim] = useState<{
    trip: Trip;
    virtualMembers: TripMember[];
  } | null>(null);
  const [isClaimingIdentity, setIsClaimingIdentity] = useState<boolean>(false);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const isInAppBrowserEnv = useMemo(() => isInAppBrowser(), []);

  // 追蹤尚未被雲端快照確認的行程 ID 與本階段主動刪除的行程 ID，避免 onSnapshot 覆蓋尚未同步的行程
  const unsyncedCloudIdsRef = useRef<Set<string>>(new Set());
  const deletedTripIdsRef = useRef<Set<string>>(new Set());
  const pendingOverlaysRef = useRef<
    Map<string, Array<{ id: number; updatedAt: number; apply: (t: Trip) => Trip }>>
  >(new Map());
  const overlaySeqRef = useRef<number>(0);

  const registerOverlay = useCallback(
    (tripId: string, updatedAt: number, apply: (t: Trip) => Trip): number => {
      const id = ++overlaySeqRef.current;
      const list = pendingOverlaysRef.current.get(tripId) ?? [];
      list.push({ id, updatedAt, apply });
      pendingOverlaysRef.current.set(tripId, list);
      return id;
    },
    []
  );

  const clearOverlay = useCallback((tripId: string, overlayId: number) => {
    const list = pendingOverlaysRef.current.get(tripId);
    if (!list) return;
    const next = list.filter((entry) => entry.id !== overlayId);
    if (next.length === 0) {
      pendingOverlaysRef.current.delete(tripId);
    } else {
      pendingOverlaysRef.current.set(tripId, next);
    }
  }, []);

  const purgeCloudTripsToLocal = useCallback(() => {
    const current = tripsRef.current;
    const hasCloudTrips = current.some((t) => !isPureLocalTrip(t));
    if (!hasCloudTrips) return;
    const localOnly = current.filter((t) => isPureLocalTrip(t));
    const nextTrips = localOnly.length > 0 ? localOnly : [createStarterDemoTrip()];
    tripsRef.current = nextTrips;
    setTrips(nextTrips);
    saveTripsToStorage(nextTrips);
    const prevActive = activeTripIdRef.current;
    const nextActiveId = nextTrips.some((t) => t.id === prevActive)
      ? prevActive
      : nextTrips[0].id;
    activeTripIdRef.current = nextActiveId;
    setActiveTripId(nextActiveId);
    saveActiveTripId(nextActiveId);
  }, []);

  const isCloudMode = Boolean(isFirebaseConfigured && userProfile);

  // 當前行程（永遠有值，直接呈現記憶中的行程）
  const activeTrip = useMemo(() => {
    return trips.find((t) => t.id === activeTripId) ?? trips[0];
  }, [trips, activeTripId]);

  const tripDates = useMemo(() => {
    return generateTripDates(activeTrip.startDate, activeTrip.endDate);
  }, [activeTrip.startDate, activeTrip.endDate]);

  const selectedDate = useMemo(() => {
    return clampDateToTrip(activeTrip, lastDayByTrip[activeTrip.id]);
  }, [activeTrip, lastDayByTrip]);

  const currentDayIndex = useMemo(() => {
    const idx = tripDates.findIndex((d) => d.fullDate === selectedDate);
    return idx >= 0 ? idx : 0;
  }, [tripDates, selectedDate]);

  // 同步更新文件標題與 localStorage
  useEffect(() => {
    if (activeTrip) {
      document.title = `${activeTrip.title} △`;
      saveActiveTripId(activeTrip.id);
    }
  }, [activeTrip]);

  useEffect(() => {
    saveTripsToStorage(trips);
  }, [trips]);

  useEffect(() => {
    saveLastDayByTrip(lastDayByTrip);
  }, [lastDayByTrip]);

  // 偵測網址列邀請碼 ?join=XXXXXX
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const join = params.get('join');
      if (join && join.trim()) {
        setPendingJoinCode(join.trim().toUpperCase());
        params.delete('join');
        const nextUrl =
          window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // ignore
    }
  }, []);

  // 監聽 Firebase Auth 狀態，並處理手機轉址登入（signInWithRedirect）回來的結果
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }

    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          setAuthError(null);
          onToast('Google 登入成功 △', 'success');
        }
      })
      .catch((err: unknown) => {
        const code = (err as { code?: string })?.code;
        if (code === 'auth/operation-not-supported-in-this-environment') {
          return;
        }
        console.error('[Firebase Redirect Auth Error]', err);
        const formatted = formatAuthError(err);
        setAuthError(formatted.message);
        onToast(formatted.message, 'error');
      });

    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        unsyncedCloudIdsRef.current.clear();
        deletedTripIdsRef.current.clear();
        pendingOverlaysRef.current.clear();
        purgeCloudTripsToLocal();
        setUserProfile(null);
        setFriends([]);
        setFriendRequests([]);
        setSyncStatus('local');
        setAuthReady(true);
        return;
      }
      try {
        setSyncStatus('syncing');
        setAuthError(null);
        const profile = await ensureUserProfile(user);
        setUserProfile(profile);
        setSyncStatus('synced');
      } catch (err) {
        console.error(err);
        setSyncStatus('error');
        const msg = '無法載入雲端帳號資料，請檢查網路或 Firestore 權限設定';
        setAuthError(msg);
        onToast(msg, 'error');
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 登入後即時訂閱個人資料、好友邀請與雲端行程
  useEffect(() => {
    if (!userProfile || !isFirebaseConfigured) return;

    const uid = userProfile.uid;
    const unsubProfile = subscribeUserProfile(uid, (p) => {
      if (p) {
        setUserProfile((prev) => ({
          ...p,
          lastActiveTripId: prev?.lastActiveTripId ?? null,
        }));
      }
    });

    const unsubReqs = subscribeFriendRequests(uid, (reqs) => {
      setFriendRequests(reqs);
    });

    const unsubTrips = subscribeUserTrips(
      uid,
      (cloudTrips) => {
        const overlaidCloudTrips = cloudTrips.map((ct) => {
          const overlays = pendingOverlaysRef.current.get(ct.id);
          if (!overlays || overlays.length === 0) return ct;
          let result = ct;
          for (const entry of overlays) {
            if ((result.updatedAt || 0) < entry.updatedAt) {
              result = entry.apply(result);
            }
          }
          return result;
        });

        const cloudIds = new Set(overlaidCloudTrips.map((t) => t.id));
        cloudIds.forEach((id) => unsyncedCloudIdsRef.current.delete(id));

        const prev = tripsRef.current;
        const preservedLocal = prev.filter(
          (p) =>
            !cloudIds.has(p.id) &&
            !deletedTripIdsRef.current.has(p.id) &&
            (isPureLocalTrip(p) ||
              (unsyncedCloudIdsRef.current.has(p.id) && p.memberUids.includes(uid)))
        );

        const dedupMap = new Map<string, Trip>();
        for (const t of [...overlaidCloudTrips, ...preservedLocal]) {
          if (!dedupMap.has(t.id)) {
            dedupMap.set(t.id, t);
          }
        }
        let merged = Array.from(dedupMap.values());
        if (merged.length === 0) {
          const ownOrLocalPrev = prev.filter(
            (p) =>
              !deletedTripIdsRef.current.has(p.id) &&
              (isPureLocalTrip(p) || p.memberUids.includes(uid))
          );
          merged = ownOrLocalPrev.length > 0 ? ownOrLocalPrev : [createStarterDemoTrip(userProfile)];
        }

        tripsRef.current = merged;
        setTrips(merged);

        const prevActive = activeTripIdRef.current;
        let nextActiveId = prevActive;
        if (!merged.some((t) => t.id === prevActive)) {
          const remembered = loadActiveTripId();
          if (remembered && merged.some((t) => t.id === remembered)) {
            nextActiveId = remembered;
          } else if (
            userProfile.lastActiveTripId &&
            merged.some((t) => t.id === userProfile.lastActiveTripId)
          ) {
            nextActiveId = userProfile.lastActiveTripId;
          } else {
            nextActiveId = merged[0].id;
          }
        }
        activeTripIdRef.current = nextActiveId;
        setActiveTripId(nextActiveId);

        if (inFlightSavesRef.current === 0) {
          setSyncStatus('synced');
        }
      },
      () => {
        setSyncStatus('error');
      }
    );

    return () => {
      unsubProfile();
      unsubReqs();
      unsubTrips();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile?.uid]);

  // 好友清單 UIDs 改變時同步抓取好友資料
  const friendsKey = userProfile?.friends?.join(',') ?? '';
  useEffect(() => {
    if (!userProfile || !userProfile.friends || userProfile.friends.length === 0) {
      setFriends([]);
      return;
    }
    let cancelled = false;
    fetchFriendsProfiles(userProfile.friends).then((list) => {
      if (!cancelled) setFriends(list);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile?.uid, friendsKey]);

  // 登入雲端模式下，自動將尚未綁定帳號的本機行程綁定並同步上雲端，避免新舊行程分流遺失
  useEffect(() => {
    if (!isCloudMode || !userProfile) return;
    const localOnly = trips.filter(
      (t) => isPureLocalTrip(t) && !deletedTripIdsRef.current.has(t.id)
    );
    if (localOnly.length === 0) return;

    const boundMap = new Map<string, Trip>();
    const renamedIds = new Map<string, string>();
    for (const t of localOnly) {
      const bound = bindTripToOwner(t, userProfile);
      boundMap.set(t.id, bound);
      if (bound.id !== t.id) {
        renamedIds.set(t.id, bound.id);
      }
      unsyncedCloudIdsRef.current.add(bound.id);
    }

    const nextTrips = trips.map((t) => boundMap.get(t.id) ?? t);
    tripsRef.current = nextTrips;
    setTrips(nextTrips);

    if (renamedIds.size > 0) {
      const currentActive = activeTripIdRef.current;
      if (renamedIds.has(currentActive)) {
        const nextActive = renamedIds.get(currentActive)!;
        activeTripIdRef.current = nextActive;
        setActiveTripId(nextActive);
        saveActiveTripId(nextActive);
      }
      setLastDayByTrip((prev) => {
        let changed = false;
        const copy = { ...prev };
        renamedIds.forEach((newId, oldId) => {
          if (oldId in copy) {
            copy[newId] = copy[oldId];
            delete copy[oldId];
            changed = true;
          }
        });
        return changed ? copy : prev;
      });
    }

    inFlightSavesRef.current += boundMap.size;
    setSyncStatus('syncing');
    boundMap.forEach((bound) => {
      let hadError = false;
      void saveCloudTrip(bound)
        .catch((err) => {
          hadError = true;
          console.error(err);
          setSyncStatus('error');
          onToast('本機行程自動同步上雲端失敗，請稍後重試', 'error');
        })
        .finally(() => {
          inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
          if (!hadError && inFlightSavesRef.current === 0) {
            setSyncStatus('synced');
          }
        });
    });
  }, [trips, isCloudMode, userProfile, onToast]);

  const persistTrip = useCallback(
    async (
      updatedTrip: Trip,
      options?: {
        oldTripId?: string;
        patch?: Record<string, unknown>;
        overlay?: (t: Trip) => Trip;
        previousInviteCode?: string;
      }
    ) => {
      const needsBinding = isCloudMode && userProfile && isPureLocalTrip(updatedTrip);
      const finalTrip = needsBinding ? bindTripToOwner(updatedTrip, userProfile) : updatedTrip;
      const matchId = options?.oldTripId ?? updatedTrip.id;

      if (isCloudMode && userProfile && finalTrip.memberUids.includes(userProfile.uid)) {
        unsyncedCloudIdsRef.current.add(finalTrip.id);
      }

      const prevList = tripsRef.current;
      const idx = prevList.findIndex((t) => t.id === matchId || t.id === finalTrip.id);
      const nextList =
        idx === -1
          ? [finalTrip, ...prevList]
          : prevList.map((item, i) => (i === idx ? finalTrip : item));
      tripsRef.current = nextList;
      setTrips(nextList);

      if (matchId !== finalTrip.id) {
        if (activeTripIdRef.current === matchId) {
          activeTripIdRef.current = finalTrip.id;
          setActiveTripId(finalTrip.id);
          saveActiveTripId(finalTrip.id);
        }
        setLastDayByTrip((prev) => {
          if (!(matchId in prev)) return prev;
          const copy = { ...prev };
          copy[finalTrip.id] = copy[matchId];
          delete copy[matchId];
          return copy;
        });
      }

      if (isCloudMode && finalTrip.memberUids.includes(userProfile!.uid)) {
        const usePatch = !needsBinding && matchId === finalTrip.id ? options?.patch : undefined;
        const overlayId =
          usePatch && options?.overlay
            ? registerOverlay(finalTrip.id, finalTrip.updatedAt || nextMonotonicNow(), options.overlay)
            : null;
        inFlightSavesRef.current += 1;
        setSyncStatus('syncing');
        let hadError = false;
        try {
          await saveCloudTrip(finalTrip, usePatch, {
            previousInviteCode: options?.previousInviteCode,
          });
        } catch (err) {
          hadError = true;
          console.error(err);
          setSyncStatus('error');
          onToast('雲端同步失敗，請檢查網路或權限設定', 'error');
        } finally {
          if (overlayId !== null) {
            clearOverlay(finalTrip.id, overlayId);
          }
          inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
          if (!hadError && inFlightSavesRef.current === 0) {
            setSyncStatus('synced');
          }
        }
      }
    },
    [isCloudMode, userProfile, onToast, registerOverlay, clearOverlay]
  );

  const mutateActiveTrip = useCallback(
    (
      updater: (trip: Trip) => Trip,
      buildPatch?: (nextTrip: Trip, prevTrip: Trip) => Record<string, unknown>,
      options?: { previousInviteCode?: string }
    ) => {
      const currentList = tripsRef.current;
      const currentActive =
        currentList.find((t) => t.id === activeTripIdRef.current) ?? currentList[0];
      if (!currentActive) return;
      const updatedAt = nextMonotonicNow();
      const next: Trip = {
        ...updater(currentActive),
        updatedAt,
      };
      const patch = buildPatch
        ? { ...buildPatch(next, currentActive), updatedAt }
        : undefined;
      void persistTrip(next, {
        oldTripId: currentActive.id,
        patch,
        overlay: patch ? (t) => ({ ...updater(t), updatedAt }) : undefined,
        previousInviteCode: options?.previousInviteCode,
      });
    },
    [persistTrip]
  );

  const runCloudSubcollectionOp = useCallback(
    async (
      tripId: string,
      updatedAt: number,
      overlay: (t: Trip) => Trip,
      op: () => Promise<void>
    ) => {
      const overlayId = registerOverlay(tripId, updatedAt, overlay);
      inFlightSavesRef.current += 1;
      setSyncStatus('syncing');
      let hadError = false;
      try {
        await op();
      } catch (err) {
        hadError = true;
        console.error(err);
        setSyncStatus('error');
        onToast('雲端同步失敗，請檢查網路或權限設定', 'error');
      } finally {
        clearOverlay(tripId, overlayId);
        inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
        if (!hadError && inFlightSavesRef.current === 0) {
          setSyncStatus('synced');
        }
      }
    },
    [registerOverlay, clearOverlay, onToast]
  );

  const applyLocalTripMutation = useCallback(
    (
      tripId: string,
      updater: (trip: Trip) => Trip
    ): { prevTrip: Trip; nextTrip: Trip; updatedAt: number; needsBinding: boolean } | null => {
      const currentList = tripsRef.current;
      const currentTrip = currentList.find((t) => t.id === tripId) ?? currentList[0];
      if (!currentTrip) return null;
      const updatedAt = nextMonotonicNow();
      const rawNext: Trip = {
        ...updater(currentTrip),
        updatedAt,
      };
      const needsBinding = isCloudMode && Boolean(userProfile) && isPureLocalTrip(rawNext);
      const nextTrip = needsBinding ? bindTripToOwner(rawNext, userProfile!) : rawNext;
      if (isCloudMode && userProfile && nextTrip.memberUids.includes(userProfile.uid)) {
        unsyncedCloudIdsRef.current.add(nextTrip.id);
      }
      const nextList = currentList.map((item) =>
        item.id === currentTrip.id || item.id === nextTrip.id ? nextTrip : item
      );
      tripsRef.current = nextList;
      setTrips(nextList);

      if (currentTrip.id !== nextTrip.id) {
        if (activeTripIdRef.current === currentTrip.id) {
          activeTripIdRef.current = nextTrip.id;
          setActiveTripId(nextTrip.id);
          saveActiveTripId(nextTrip.id);
        }
        setLastDayByTrip((prev) => {
          if (!(currentTrip.id in prev)) return prev;
          const copy = { ...prev };
          copy[nextTrip.id] = copy[currentTrip.id];
          delete copy[currentTrip.id];
          return copy;
        });
      }
      return { prevTrip: currentTrip, nextTrip, updatedAt, needsBinding };
    },
    [isCloudMode, userProfile]
  );

  // ---------- 行程切換與管理 ----------

  const selectTrip = useCallback(
    (tripId: string) => {
      activeTripIdRef.current = tripId;
      setActiveTripId(tripId);
      saveActiveTripId(tripId);
      if (isCloudMode && userProfile) {
        void updateUserLastActiveTrip(userProfile.uid, tripId);
      }
    },
    [isCloudMode, userProfile]
  );

  const selectDate = useCallback(
    (dateStr: string) => {
      setLastDayByTrip((prev) => ({
        ...prev,
        [activeTrip.id]: dateStr,
      }));
    },
    [activeTrip.id]
  );

  const createTrip = useCallback(
    (input: CreateTripInput) => {
      const created = createNewTrip(input, userProfile);
      if (isCloudMode && userProfile) {
        unsyncedCloudIdsRef.current.add(created.id);
      }
      const nextTrips = [created, ...tripsRef.current];
      tripsRef.current = nextTrips;
      setTrips(nextTrips);
      activeTripIdRef.current = created.id;
      setActiveTripId(created.id);
      saveActiveTripId(created.id);
      setLastDayByTrip((prev) => ({
        ...prev,
        [created.id]: created.startDate,
      }));
      if (isCloudMode && userProfile) {
        inFlightSavesRef.current += 1;
        setSyncStatus('syncing');
        let hadError = false;
        void saveCloudTrip(created)
          .catch(() => {
            hadError = true;
            setSyncStatus('error');
            onToast('雲端建立行程失敗，已暫存於本機', 'error');
          })
          .finally(() => {
            inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
            if (!hadError && inFlightSavesRef.current === 0) {
              setSyncStatus('synced');
            }
          });
        void updateUserLastActiveTrip(userProfile.uid, created.id);
      }
      onToast(`已建立「${created.title}」△`, 'success');
      return created;
    },
    [isCloudMode, userProfile, onToast]
  );

  const updateTripSettings = useCallback(
    (patch: {
      title: string;
      startDate: string;
      endDate: string;
      currency: CurrencyCode;
      exchangeRate: number;
      translateLang: TranslateLang;
      shiftDates?: boolean;
    }) => {
      const currentTrip =
        tripsRef.current.find((t) => t.id === activeTripIdRef.current) ?? tripsRef.current[0];
      const nextStart = patch.startDate;
      const nextEnd = patch.endDate < patch.startDate ? patch.startDate : patch.endDate;
      const delta = currentTrip && patch.shiftDates ? diffDays(currentTrip.startDate, nextStart) : 0;

      const datesChanged = Boolean(
        currentTrip &&
          (patch.startDate !== currentTrip.startDate ||
            nextEnd !== currentTrip.endDate ||
            Boolean(patch.shiftDates))
      );

      mutateActiveTrip(
        (t) => {
          const targetStart = patch.startDate;
          const targetEnd = patch.endDate < patch.startDate ? patch.startDate : patch.endDate;
          const shiftDelta = patch.shiftDates ? diffDays(t.startDate, targetStart) : 0;

          const remapDate = (d: string) =>
            clampDateInRange(
              shiftDelta !== 0 ? shiftDateString(d, shiftDelta) : d,
              targetStart,
              targetEnd
            );

          const nextFlights = (t.flights || []).map((f) => ({
            ...f,
            date: remapDate(f.date),
          }));

          const nextLodgings = (t.lodgings || []).map((l) => {
            const mappedIn = remapDate(l.checkInDate);
            const rawMappedOut = remapDate(l.checkOutDate);
            return {
              ...l,
              checkInDate: mappedIn,
              checkOutDate: rawMappedOut < mappedIn ? mappedIn : rawMappedOut,
            };
          });

          const nextItinerary: Record<string, ItineraryItem[]> = {};
          const sortedItKeys = Object.keys(t.itinerary || {}).sort();
          for (const key of sortedItKeys) {
            const list = t.itinerary[key] || [];
            if (list.length === 0) continue;
            const mappedKey = remapDate(key);
            nextItinerary[mappedKey] = [...(nextItinerary[mappedKey] || []), ...list];
          }

          const nextExpenses = (t.expenses || []).map((e) => ({
            ...e,
            date: remapDate(e.date),
          }));

          return {
            ...t,
            title: patch.title.trim() || t.title,
            startDate: targetStart,
            endDate: targetEnd,
            currency: patch.currency,
            exchangeRate:
              patch.currency === 'TWD'
                ? 1
                : patch.exchangeRate > 0
                  ? patch.exchangeRate
                  : t.exchangeRate,
            translateLang: patch.translateLang,
            flights: nextFlights,
            lodgings: nextLodgings,
            itinerary: nextItinerary,
            expenses: nextExpenses,
          };
        },
        (next) => {
          if (datesChanged && isCloudMode && userProfile && next.memberUids.includes(userProfile.uid)) {
            void syncCloudTripSubcollections(next).catch((err) => {
              console.error(err);
              onToast('日期變更後的雲端明細同步失敗，請稍後重試', 'error');
            });
          }
          return {
            title: next.title,
            startDate: next.startDate,
            endDate: next.endDate,
            currency: next.currency,
            exchangeRate: next.exchangeRate,
            translateLang: next.translateLang,
            flights: next.flights,
            lodgings: next.lodgings || [],
          };
        }
      );

      if (currentTrip) {
        setLastDayByTrip((prev) => {
          const prevSelected = prev[currentTrip.id] ?? currentTrip.startDate;
          const mapped = clampDateInRange(
            delta !== 0 ? shiftDateString(prevSelected, delta) : prevSelected,
            nextStart,
            nextEnd
          );
          if (prev[currentTrip.id] === mapped) return prev;
          return { ...prev, [currentTrip.id]: mapped };
        });
      }

      onToast('行程設定已更新', 'success');
    },
    [mutateActiveTrip, onToast]
  );

  const updateExchangeRate = useCallback(
    (rate: number) => {
      if (!Number.isFinite(rate) || rate <= 0) return;
      mutateActiveTrip(
        (t) => ({ ...t, exchangeRate: rate }),
        (next) => ({ exchangeRate: next.exchangeRate })
      );
    },
    [mutateActiveTrip]
  );

  const updateCustomCurrencyRate = useCallback(
    (code: CurrencyCode, rate: number) => {
      if (code === 'TWD' || !Number.isFinite(rate) || rate <= 0) return;
      mutateActiveTrip(
        (t) => ({
          ...t,
          customRates: {
            ...(t.customRates || {}),
            [code]: rate,
          },
        }),
        (next) => ({ customRates: next.customRates ?? {} })
      );
    },
    [mutateActiveTrip]
  );

  const duplicateTrip = useCallback(
    (tripId: string) => {
      const source = tripsRef.current.find((t) => t.id === tripId);
      if (!source) return;
      const now = Date.now();
      const rawCopy: Trip = {
        ...JSON.parse(JSON.stringify(source)),
        id: generateId('trip'),
        title: `${source.title} (複製)`,
        createdAt: now,
        updatedAt: now,
      };
      const detached = detachForeignOwnership(rawCopy, userProfile);
      const copy = userProfile ? bindTripToOwner(detached, userProfile) : detached;
      void persistTrip(copy);
      selectTrip(copy.id);
      onToast(`已複製為「${copy.title}」`, 'success');
    },
    [userProfile, persistTrip, selectTrip, onToast]
  );

  const deleteOrLeaveTrip = useCallback(
    async (tripId: string) => {
      const previousTrips = tripsRef.current;
      const previousActiveId = activeTripIdRef.current;
      const target = previousTrips.find((t) => t.id === tripId);
      if (!target) return;

      if (previousTrips.length <= 1) {
        onToast('至少需要保留一趟行程喔', 'info');
        return;
      }

      deletedTripIdsRef.current.add(tripId);
      unsyncedCloudIdsRef.current.delete(tripId);

      const remaining = previousTrips.filter((t) => t.id !== tripId);
      tripsRef.current = remaining;
      setTrips(remaining);
      setLastDayByTrip((prev) => {
        if (!(tripId in prev)) return prev;
        const copy = { ...prev };
        delete copy[tripId];
        return copy;
      });
      if (previousActiveId === tripId) {
        selectTrip(remaining[0].id);
      }

      if (isCloudMode && userProfile && target.memberUids.includes(userProfile.uid)) {
        try {
          await deleteOrLeaveCloudTrip(target, userProfile.uid);
        } catch {
          deletedTripIdsRef.current.delete(tripId);
          tripsRef.current = previousTrips;
          setTrips(previousTrips);
          if (previousActiveId === tripId) {
            selectTrip(previousActiveId);
          }
          onToast('雲端刪除/退出失敗，已還原行程', 'error');
          return;
        }
      }
      const isLeavingGuest =
        isCloudMode &&
        Boolean(userProfile) &&
        target.memberUids.includes(userProfile!.uid) &&
        Boolean(target.ownerUid) &&
        target.ownerUid !== userProfile!.uid;
      onToast(isLeavingGuest ? `已退出「${target.title}」` : `已移除「${target.title}」`, 'info');
    },
    [selectTrip, isCloudMode, userProfile, onToast]
  );

  const importTrips = useCallback(
    (imported: Trip[]) => {
      const usedIds = new Set(tripsRef.current.map((t) => t.id));
      const normalized = imported.map((t) => {
        const uniqueId = usedIds.has(t.id) ? generateId('trip') : t.id;
        usedIds.add(uniqueId);
        const withUniqueId: Trip = {
          ...t,
          id: uniqueId,
          updatedAt: Date.now(),
        };
        const detached = detachForeignOwnership(withUniqueId, userProfile);
        const finalTrip = userProfile ? bindTripToOwner(detached, userProfile) : detached;
        if (isCloudMode && userProfile) {
          unsyncedCloudIdsRef.current.add(finalTrip.id);
        }
        return finalTrip;
      });
      const nextTrips = [...normalized, ...tripsRef.current];
      tripsRef.current = nextTrips;
      setTrips(nextTrips);
      selectTrip(normalized[0].id);
      if (isCloudMode) {
        inFlightSavesRef.current += normalized.length;
        setSyncStatus('syncing');
        normalized.forEach((t) => {
          let hadError = false;
          void saveCloudTrip(t)
            .catch((err) => {
              hadError = true;
              console.error(err);
              setSyncStatus('error');
              onToast(`匯入行程「${t.title}」雲端同步失敗`, 'error');
            })
            .finally(() => {
              inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
              if (!hadError && inFlightSavesRef.current === 0) {
                setSyncStatus('synced');
              }
            });
        });
      }
      onToast(`已匯入 ${normalized.length} 趟行程`, 'success');
    },
    [userProfile, isCloudMode, selectTrip, onToast]
  );

  // ---------- 航班 ----------

  const saveFlight = useCallback(
    (flight: Omit<FlightInfo, 'id'> & { id?: string }) => {
      const resolvedId = flight.id || generateId('fl');
      const nextFlight: FlightInfo = { ...flight, id: resolvedId };
      mutateActiveTrip(
        (t) => {
          const list = [...(t.flights || [])];
          const idx = list.findIndex((f) => f.id === resolvedId);
          if (idx !== -1) {
            list[idx] = nextFlight;
          } else {
            list.push(nextFlight);
          }
          return { ...t, flights: list };
        },
        (next) => ({ flights: next.flights })
      );
      onToast(flight.id ? '航班已更新' : '已新增航班卡', 'success');
    },
    [mutateActiveTrip, onToast]
  );

  const deleteFlight = useCallback(
    (flightId: string) => {
      const currentTrip =
        tripsRef.current.find((t) => t.id === activeTripIdRef.current) ?? tripsRef.current[0];
      if (!currentTrip) return;
      const targetTripId = currentTrip.id;
      const flights = currentTrip.flights || [];
      const idx = flights.findIndex((f) => f.id === flightId);
      const removed = idx >= 0 ? flights[idx] : null;
      mutateActiveTrip(
        (t) => ({
          ...t,
          flights: (t.flights || []).filter((f) => f.id !== flightId),
        }),
        (next) => ({ flights: next.flights })
      );
      if (removed) {
        onToast('已刪除航班', 'info', {
          label: '復原',
          onClick: () => {
            const target = tripsRef.current.find((t) => t.id === targetTripId);
            if (!target) return;
            const list = [...(target.flights || [])];
            if (list.some((f) => f.id === removed.id)) return;
            list.splice(Math.min(idx, list.length), 0, removed);
            const updatedAt = nextMonotonicNow();
            void persistTrip(
              { ...target, flights: list, updatedAt },
              {
                oldTripId: targetTripId,
                patch: { flights: list, updatedAt },
                overlay: (t) => {
                  const nextList = [...(t.flights || [])];
                  if (nextList.some((f) => f.id === removed.id)) return t;
                  nextList.splice(Math.min(idx, nextList.length), 0, removed);
                  return { ...t, flights: nextList, updatedAt };
                },
              }
            );
          },
        });
      } else {
        onToast('已刪除航班', 'info');
      }
    },
    [mutateActiveTrip, persistTrip, onToast]
  );

  // ---------- 住宿 ----------

  const saveLodging = useCallback(
    (lodging: Omit<LodgingInfo, 'id'> & { id?: string }) => {
      const resolvedId = lodging.id || generateId('lg');
      const safeCheckOut =
        lodging.checkOutDate < lodging.checkInDate ? lodging.checkInDate : lodging.checkOutDate;
      const nextLodging: LodgingInfo = {
        ...lodging,
        id: resolvedId,
        checkOutDate: safeCheckOut,
      };
      mutateActiveTrip(
        (t) => {
          const list = [...(t.lodgings || [])];
          const idx = list.findIndex((l) => l.id === resolvedId);
          if (idx !== -1) {
            list[idx] = nextLodging;
          } else {
            list.push(nextLodging);
          }
          return { ...t, lodgings: list };
        },
        (next) => ({ lodgings: next.lodgings || [] })
      );
      onToast(lodging.id ? '住宿卡已更新' : '已新增住宿卡', 'success');
    },
    [mutateActiveTrip, onToast]
  );

  const deleteLodging = useCallback(
    (lodgingId: string) => {
      const currentTrip =
        tripsRef.current.find((t) => t.id === activeTripIdRef.current) ?? tripsRef.current[0];
      if (!currentTrip) return;
      const targetTripId = currentTrip.id;
      const lodgings = currentTrip.lodgings || [];
      const idx = lodgings.findIndex((l) => l.id === lodgingId);
      const removed = idx >= 0 ? lodgings[idx] : null;
      mutateActiveTrip(
        (t) => ({
          ...t,
          lodgings: (t.lodgings || []).filter((l) => l.id !== lodgingId),
        }),
        (next) => ({ lodgings: next.lodgings || [] })
      );
      if (removed) {
        onToast('已刪除住宿卡', 'info', {
          label: '復原',
          onClick: () => {
            const target = tripsRef.current.find((t) => t.id === targetTripId);
            if (!target) return;
            const list = [...(target.lodgings || [])];
            if (list.some((l) => l.id === removed.id)) return;
            list.splice(Math.min(idx, list.length), 0, removed);
            const updatedAt = nextMonotonicNow();
            void persistTrip(
              { ...target, lodgings: list, updatedAt },
              {
                oldTripId: targetTripId,
                patch: { lodgings: list, updatedAt },
                overlay: (t) => {
                  const nextList = [...(t.lodgings || [])];
                  if (nextList.some((l) => l.id === removed.id)) return t;
                  nextList.splice(Math.min(idx, nextList.length), 0, removed);
                  return { ...t, lodgings: nextList, updatedAt };
                },
              }
            );
          },
        });
      } else {
        onToast('已刪除住宿卡', 'info');
      }
    },
    [mutateActiveTrip, persistTrip, onToast]
  );

  const updateTripBudget = useCallback(
    (budgetTWD: number | null) => {
      const nextBudget =
        budgetTWD !== null && Number.isFinite(budgetTWD) && budgetTWD > 0
          ? Math.round(budgetTWD)
          : null;
      mutateActiveTrip(
        (t) => ({ ...t, budgetTWD: nextBudget }),
        (next) => ({ budgetTWD: next.budgetTWD ?? null })
      );
      onToast(nextBudget ? '已更新旅程預算 △' : '已清除旅程預算', 'success');
    },
    [mutateActiveTrip, onToast]
  );

  // ---------- 行程節點 ----------

  const saveItineraryItem = useCallback(
    (item: Omit<ItineraryItem, 'id'> & { id?: string; targetDate?: string }) => {
      const sourceDate = selectedDate;
      const destDate = item.targetDate || sourceDate;
      const isMovingDate = Boolean(item.id && destDate !== sourceDate);
      const resolvedId = item.id || generateId('it');
      const resolvedItem: ItineraryItem = {
        id: resolvedId,
        time: item.time,
        category: item.category,
        location: item.location,
        note: item.note,
      };

      const updater = (t: Trip): Trip => {
        if (!item.id) {
          const destWithoutDup = (t.itinerary[destDate] || []).filter(
            (i) => i.id !== resolvedId
          );
          const destList = insertItineraryItemByTime(destWithoutDup, resolvedItem);
          return {
            ...t,
            itinerary: {
              ...t.itinerary,
              [destDate]: destList,
            },
          };
        }

        if (destDate !== sourceDate) {
          const nextSource = (t.itinerary[sourceDate] || []).filter(
            (i) => i.id !== resolvedItem.id
          );
          const destWithoutDup = (t.itinerary[destDate] || []).filter(
            (i) => i.id !== resolvedItem.id
          );
          const nextDest = insertItineraryItemByTime(destWithoutDup, resolvedItem);
          return {
            ...t,
            itinerary: {
              ...t.itinerary,
              [sourceDate]: nextSource,
              [destDate]: nextDest,
            },
          };
        }

        const dayList = [...(t.itinerary[sourceDate] || [])];
        const idx = dayList.findIndex((i) => i.id === resolvedItem.id);
        if (idx === -1) {
          return {
            ...t,
            itinerary: {
              ...t.itinerary,
              [sourceDate]: insertItineraryItemByTime(dayList, resolvedItem),
            },
          };
        }
        const oldItem = dayList[idx];
        if (oldItem.time !== resolvedItem.time) {
          const withoutOld = dayList.filter((i) => i.id !== resolvedItem.id);
          return {
            ...t,
            itinerary: {
              ...t.itinerary,
              [sourceDate]: insertItineraryItemByTime(withoutOld, resolvedItem),
            },
          };
        }
        dayList[idx] = resolvedItem;
        return {
          ...t,
          itinerary: {
            ...t.itinerary,
            [sourceDate]: dayList,
          },
        };
      };

      const applied = applyLocalTripMutation(activeTripIdRef.current, updater);
      if (applied && isCloudMode && userProfile && applied.nextTrip.memberUids.includes(userProfile.uid)) {
        const { prevTrip, nextTrip, updatedAt, needsBinding } = applied;
        if (needsBinding || prevTrip.id !== nextTrip.id) {
          void persistTrip(nextTrip, { oldTripId: prevTrip.id });
        } else {
          const prevDayList = prevTrip.itinerary[sourceDate] || [];
          const prevIdx = item.id ? prevDayList.findIndex((i) => i.id === resolvedId) : -1;
          const timeUnchangedEdit =
            Boolean(item.id) &&
            !isMovingDate &&
            prevIdx !== -1 &&
            prevDayList[prevIdx].time === resolvedItem.time;
          void runCloudSubcollectionOp(
            nextTrip.id,
            updatedAt,
            (t) => ({ ...updater(t), updatedAt }),
            async () => {
              if (timeUnchangedEdit) {
                await saveCloudItineraryItem(nextTrip.id, destDate, resolvedItem, prevIdx);
              } else if (isMovingDate) {
                await Promise.all([
                  syncCloudItineraryDayOrders(
                    nextTrip.id,
                    sourceDate,
                    nextTrip.itinerary[sourceDate] || []
                  ),
                  syncCloudItineraryDayOrders(
                    nextTrip.id,
                    destDate,
                    nextTrip.itinerary[destDate] || []
                  ),
                ]);
              } else {
                await syncCloudItineraryDayOrders(
                  nextTrip.id,
                  destDate,
                  nextTrip.itinerary[destDate] || []
                );
              }
            }
          );
        }
      }
      if (isMovingDate) {
        onToast(`已將「${item.location}」移至 ${formatShortDate(destDate)} △`, 'success');
      } else {
        onToast(item.id ? '行程已儲存' : '已新增行程 △', 'success');
      }
    },
    [
      applyLocalTripMutation,
      isCloudMode,
      userProfile,
      persistTrip,
      runCloudSubcollectionOp,
      selectedDate,
      onToast,
    ]
  );

  const sortDayItineraryByTime = useCallback(
    (dateStr?: string) => {
      const targetDate = dateStr ?? selectedDate;
      const currentTrip =
        tripsRef.current.find((t) => t.id === activeTripIdRef.current) ?? tripsRef.current[0];
      if (!currentTrip) return;
      const dayList = currentTrip.itinerary[targetDate] || [];
      if (dayList.length < 2 || isItinerarySortedByTime(dayList)) {
        onToast('目前行程已依時間排序囉', 'info');
        return;
      }
      const sorted = sortItineraryItemsByTime(dayList);
      const updater = (t: Trip): Trip => ({
        ...t,
        itinerary: {
          ...t.itinerary,
          [targetDate]: sortItineraryItemsByTime(t.itinerary[targetDate] || sorted),
        },
      });
      const applied = applyLocalTripMutation(currentTrip.id, updater);
      if (applied && isCloudMode && userProfile && applied.nextTrip.memberUids.includes(userProfile.uid)) {
        const { prevTrip, nextTrip, updatedAt, needsBinding } = applied;
        if (needsBinding || prevTrip.id !== nextTrip.id) {
          void persistTrip(nextTrip, { oldTripId: prevTrip.id });
        } else {
          void runCloudSubcollectionOp(
            nextTrip.id,
            updatedAt,
            (t) => ({ ...updater(t), updatedAt }),
            () =>
              syncCloudItineraryDayOrders(
                nextTrip.id,
                targetDate,
                nextTrip.itinerary[targetDate] || []
              )
          );
        }
      }
      onToast('已依時間排序行程 △', 'success');
    },
    [
      applyLocalTripMutation,
      isCloudMode,
      userProfile,
      persistTrip,
      runCloudSubcollectionOp,
      selectedDate,
      onToast,
    ]
  );

  const moveItineraryItemToDate = useCallback(
    (itemId: string, toDate: string, fromDate?: string) => {
      const sourceDate = fromDate ?? selectedDate;
      if (sourceDate === toDate) return;
      const currentTrip =
        tripsRef.current.find((t) => t.id === activeTripIdRef.current) ?? tripsRef.current[0];
      if (!currentTrip) return;
      const targetTripId = currentTrip.id;
      const sourceList = currentTrip.itinerary[sourceDate] || [];
      const idx = sourceList.findIndex((i) => i.id === itemId);
      if (idx === -1) return;
      const movingItem = sourceList[idx];

      const updater = (t: Trip): Trip => {
        const nextSource = (t.itinerary[sourceDate] || []).filter((i) => i.id !== itemId);
        const destWithoutDup = (t.itinerary[toDate] || []).filter((i) => i.id !== itemId);
        const nextDest = insertItineraryItemByTime(destWithoutDup, movingItem);
        return {
          ...t,
          itinerary: {
            ...t.itinerary,
            [sourceDate]: nextSource,
            [toDate]: nextDest,
          },
        };
      };

      const applied = applyLocalTripMutation(targetTripId, updater);
      if (applied && isCloudMode && userProfile && applied.nextTrip.memberUids.includes(userProfile.uid)) {
        const { prevTrip, nextTrip, updatedAt, needsBinding } = applied;
        if (needsBinding || prevTrip.id !== nextTrip.id) {
          void persistTrip(nextTrip, { oldTripId: prevTrip.id });
        } else {
          void runCloudSubcollectionOp(
            nextTrip.id,
            updatedAt,
            (t) => ({ ...updater(t), updatedAt }),
            () =>
              Promise.all([
                syncCloudItineraryDayOrders(
                  nextTrip.id,
                  sourceDate,
                  nextTrip.itinerary[sourceDate] || []
                ),
                syncCloudItineraryDayOrders(
                  nextTrip.id,
                  toDate,
                  nextTrip.itinerary[toDate] || []
                ),
              ]).then(() => {})
          );
        }
      }

      onToast(`已移至 ${formatShortDate(toDate)}`, 'info', {
        label: '復原',
        onClick: () => {
          const undoUpdater = (t: Trip): Trip => {
            const oSource = [...(t.itinerary[sourceDate] || [])];
            if (!oSource.some((i) => i.id === movingItem.id)) {
              oSource.splice(Math.min(idx, oSource.length), 0, movingItem);
            }
            const oDest = (t.itinerary[toDate] || []).filter((i) => i.id !== movingItem.id);
            return {
              ...t,
              itinerary: {
                ...t.itinerary,
                [sourceDate]: oSource,
                [toDate]: oDest,
              },
            };
          };
          const undoApplied = applyLocalTripMutation(targetTripId, undoUpdater);
          if (
            undoApplied &&
            isCloudMode &&
            userProfile &&
            undoApplied.nextTrip.memberUids.includes(userProfile.uid)
          ) {
            const { nextTrip, updatedAt } = undoApplied;
            void runCloudSubcollectionOp(
              nextTrip.id,
              updatedAt,
              (t) => ({ ...undoUpdater(t), updatedAt }),
              () =>
                Promise.all([
                  syncCloudItineraryDayOrders(
                    nextTrip.id,
                    sourceDate,
                    nextTrip.itinerary[sourceDate] || []
                  ),
                  syncCloudItineraryDayOrders(
                    nextTrip.id,
                    toDate,
                    nextTrip.itinerary[toDate] || []
                  ),
                ]).then(() => {})
            );
          }
        },
      });
    },
    [
      applyLocalTripMutation,
      isCloudMode,
      userProfile,
      persistTrip,
      runCloudSubcollectionOp,
      selectedDate,
      onToast,
    ]
  );

  const deleteItineraryItem = useCallback(
    (itemId: string) => {
      const targetDate = selectedDate;
      const currentTrip =
        tripsRef.current.find((t) => t.id === activeTripIdRef.current) ?? tripsRef.current[0];
      if (!currentTrip) return;
      const targetTripId = currentTrip.id;
      const dayList = currentTrip.itinerary[targetDate] || [];
      const idx = dayList.findIndex((i) => i.id === itemId);
      const removed = idx >= 0 ? dayList[idx] : null;

      const updater = (t: Trip): Trip => ({
        ...t,
        itinerary: {
          ...t.itinerary,
          [targetDate]: (t.itinerary[targetDate] || []).filter((i) => i.id !== itemId),
        },
      });
      const applied = applyLocalTripMutation(targetTripId, updater);
      if (applied && isCloudMode && userProfile && applied.nextTrip.memberUids.includes(userProfile.uid)) {
        const { prevTrip, nextTrip, updatedAt, needsBinding } = applied;
        if (needsBinding || prevTrip.id !== nextTrip.id) {
          void persistTrip(nextTrip, { oldTripId: prevTrip.id });
        } else {
          void runCloudSubcollectionOp(
            nextTrip.id,
            updatedAt,
            (t) => ({ ...updater(t), updatedAt }),
            () => deleteCloudItineraryItem(nextTrip.id, itemId)
          );
        }
      }

      if (removed) {
        onToast('已刪除行程', 'info', {
          label: '復原',
          onClick: () => {
            const undoUpdater = (t: Trip): Trip => {
              const nextList = [...(t.itinerary[targetDate] || [])];
              if (nextList.some((i) => i.id === removed.id)) return t;
              nextList.splice(Math.min(idx, nextList.length), 0, removed);
              return {
                ...t,
                itinerary: { ...t.itinerary, [targetDate]: nextList },
              };
            };
            const undoApplied = applyLocalTripMutation(targetTripId, undoUpdater);
            if (
              undoApplied &&
              isCloudMode &&
              userProfile &&
              undoApplied.nextTrip.memberUids.includes(userProfile.uid)
            ) {
              const { nextTrip, updatedAt } = undoApplied;
              void runCloudSubcollectionOp(
                nextTrip.id,
                updatedAt,
                (t) => ({ ...undoUpdater(t), updatedAt }),
                () =>
                  syncCloudItineraryDayOrders(
                    nextTrip.id,
                    targetDate,
                    nextTrip.itinerary[targetDate] || []
                  )
              );
            }
          },
        });
      } else {
        onToast('已刪除行程', 'info');
      }
    },
    [
      applyLocalTripMutation,
      isCloudMode,
      userProfile,
      persistTrip,
      runCloudSubcollectionOp,
      selectedDate,
      onToast,
    ]
  );

  const reorderItinerary = useCallback(
    (newList: ItineraryItem[]) => {
      const targetDate = selectedDate;
      const updater = (t: Trip): Trip => ({
        ...t,
        itinerary: {
          ...t.itinerary,
          [targetDate]: newList,
        },
      });
      const applied = applyLocalTripMutation(activeTripIdRef.current, updater);
      if (applied && isCloudMode && userProfile && applied.nextTrip.memberUids.includes(userProfile.uid)) {
        const { prevTrip, nextTrip, updatedAt, needsBinding } = applied;
        if (needsBinding || prevTrip.id !== nextTrip.id) {
          void persistTrip(nextTrip, { oldTripId: prevTrip.id });
        } else {
          void runCloudSubcollectionOp(
            nextTrip.id,
            updatedAt,
            (t) => ({ ...updater(t), updatedAt }),
            () => syncCloudItineraryDayOrders(nextTrip.id, targetDate, newList)
          );
        }
      }
    },
    [applyLocalTripMutation, isCloudMode, userProfile, persistTrip, runCloudSubcollectionOp, selectedDate]
  );

  // ---------- 記帳與分帳 ----------

  const saveExpense = useCallback(
    (expense: Omit<ExpenseRecord, 'id' | 'createdAt'> & { id?: string }) => {
      const resolvedId = expense.id || generateId('exp');
      const createdAt = Date.now();
      let savedRecord: ExpenseRecord | null = null;
      const updater = (t: Trip): Trip => {
        const list = [...(t.expenses || [])];
        const idx = list.findIndex((e) => e.id === resolvedId);
        if (idx !== -1) {
          savedRecord = {
            ...list[idx],
            ...expense,
            id: resolvedId,
          };
          list[idx] = savedRecord;
        } else {
          savedRecord = {
            ...expense,
            id: resolvedId,
            createdAt,
          };
          list.unshift(savedRecord);
        }
        return { ...t, expenses: list };
      };
      const applied = applyLocalTripMutation(activeTripIdRef.current, updater);
      if (
        applied &&
        savedRecord &&
        isCloudMode &&
        userProfile &&
        applied.nextTrip.memberUids.includes(userProfile.uid)
      ) {
        const { prevTrip, nextTrip, updatedAt, needsBinding } = applied;
        const recordToWrite = savedRecord;
        if (needsBinding || prevTrip.id !== nextTrip.id) {
          void persistTrip(nextTrip, { oldTripId: prevTrip.id });
        } else {
          void runCloudSubcollectionOp(
            nextTrip.id,
            updatedAt,
            (t) => ({ ...updater(t), updatedAt }),
            () => saveCloudExpense(nextTrip.id, recordToWrite)
          );
        }
      }
      onToast(expense.id ? '支出已更新' : '已記帳一筆', 'success');
    },
    [applyLocalTripMutation, isCloudMode, userProfile, persistTrip, runCloudSubcollectionOp, onToast]
  );

  const deleteExpense = useCallback(
    (expenseId: string) => {
      const currentTrip =
        tripsRef.current.find((t) => t.id === activeTripIdRef.current) ?? tripsRef.current[0];
      if (!currentTrip) return;
      const targetTripId = currentTrip.id;
      const list = currentTrip.expenses || [];
      const idx = list.findIndex((e) => e.id === expenseId);
      const removed = idx >= 0 ? list[idx] : null;
      const updater = (t: Trip): Trip => ({
        ...t,
        expenses: (t.expenses || []).filter((e) => e.id !== expenseId),
      });
      const applied = applyLocalTripMutation(targetTripId, updater);
      if (applied && isCloudMode && userProfile && applied.nextTrip.memberUids.includes(userProfile.uid)) {
        const { prevTrip, nextTrip, updatedAt, needsBinding } = applied;
        if (needsBinding || prevTrip.id !== nextTrip.id) {
          void persistTrip(nextTrip, { oldTripId: prevTrip.id });
        } else {
          void runCloudSubcollectionOp(
            nextTrip.id,
            updatedAt,
            (t) => ({ ...updater(t), updatedAt }),
            () => deleteCloudExpense(nextTrip.id, expenseId)
          );
        }
      }
      if (removed) {
        onToast('已刪除紀錄', 'info', {
          label: '復原',
          onClick: () => {
            const undoUpdater = (t: Trip): Trip => {
              const overlaid = [...(t.expenses || [])];
              if (overlaid.some((e) => e.id === removed.id)) return t;
              overlaid.splice(Math.min(idx, overlaid.length), 0, removed);
              return { ...t, expenses: overlaid };
            };
            const undoApplied = applyLocalTripMutation(targetTripId, undoUpdater);
            if (
              undoApplied &&
              isCloudMode &&
              userProfile &&
              undoApplied.nextTrip.memberUids.includes(userProfile.uid)
            ) {
              const { nextTrip, updatedAt } = undoApplied;
              void runCloudSubcollectionOp(
                nextTrip.id,
                updatedAt,
                (t) => ({ ...undoUpdater(t), updatedAt }),
                () => saveCloudExpense(nextTrip.id, removed)
              );
            }
          },
        });
      } else {
        onToast('已刪除紀錄', 'info');
      }
    },
    [applyLocalTripMutation, isCloudMode, userProfile, persistTrip, runCloudSubcollectionOp, onToast]
  );

  const markTransferSettled = useCallback(
    (fromId: string, toId: string, amountTWD: number) => {
      const fromName = activeTrip.members.find((m) => m.id === fromId)?.name ?? '旅伴';
      const toName = activeTrip.members.find((m) => m.id === toId)?.name ?? '旅伴';
      const nonSettlementExpenses = (activeTrip.expenses || []).filter(
        (e) => e.type !== 'settlement'
      );
      const isSingleForeignCurrency =
        activeTrip.currency !== 'TWD' &&
        nonSettlementExpenses.length > 0 &&
        nonSettlementExpenses.every((e) => e.currency === activeTrip.currency);

      let settlementCurrency: CurrencyCode = 'TWD';
      let settlementAmount = Math.round(amountTWD);

      if (isSingleForeignCurrency) {
        const nativeSettlement = calculateSettlement(
          activeTrip.expenses || [],
          activeTrip.members,
          1,
          activeTrip.currency
        );
        const match = nativeSettlement.transfers.find(
          (tr) => tr.fromId === fromId && tr.toId === toId
        );
        settlementCurrency = activeTrip.currency;
        settlementAmount = match
          ? match.amountTWD
          : activeTrip.exchangeRate > 0
            ? Math.round((amountTWD / activeTrip.exchangeRate) * 100) / 100
            : Math.round(amountTWD);
      }

      const settleId = generateId('settle');
      const createdAt = Date.now();
      const settlementRecord: ExpenseRecord = {
        id: settleId,
        date: selectedDate,
        type: 'settlement',
        category: '其他',
        title: `${fromName} 結清給 ${toName}`,
        amount: settlementAmount,
        currency: settlementCurrency,
        paidBy: fromId,
        splitMode: 'equal',
        participants: [toId],
        createdAt,
      };
      const updater = (t: Trip): Trip => {
        if ((t.expenses || []).some((e) => e.id === settleId)) return t;
        return {
          ...t,
          expenses: [settlementRecord, ...(t.expenses || [])],
        };
      };
      const applied = applyLocalTripMutation(activeTripIdRef.current, updater);
      if (applied && isCloudMode && userProfile && applied.nextTrip.memberUids.includes(userProfile.uid)) {
        const { prevTrip, nextTrip, updatedAt, needsBinding } = applied;
        if (needsBinding || prevTrip.id !== nextTrip.id) {
          void persistTrip(nextTrip, { oldTripId: prevTrip.id });
        } else {
          void runCloudSubcollectionOp(
            nextTrip.id,
            updatedAt,
            (t) => ({ ...updater(t), updatedAt }),
            () => saveCloudExpense(nextTrip.id, settlementRecord)
          );
        }
      }
      onToast(`已標記 ${fromName} ➔ ${toName} 結清`, 'success');
    },
    [
      activeTrip,
      applyLocalTripMutation,
      isCloudMode,
      userProfile,
      persistTrip,
      runCloudSubcollectionOp,
      selectedDate,
      onToast,
    ]
  );

  // ---------- 旅伴管理 ----------

  const addVirtualMember = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const memberId = generateId('mem');
      mutateActiveTrip(
        (t) => {
          if (t.members.some((m) => m.id === memberId)) return t;
          const nextColor = MEMBER_COLORS[t.members.length % MEMBER_COLORS.length];
          const member: TripMember = {
            id: memberId,
            name: trimmed,
            uid: null,
            color: nextColor,
          };
          return {
            ...t,
            members: [...t.members, member],
          };
        },
        (next) => ({ members: next.members })
      );
      onToast(`已新增旅伴「${trimmed}」`, 'success');
    },
    [mutateActiveTrip, onToast]
  );

  const updateMemberName = useCallback(
    (memberId: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      mutateActiveTrip(
        (t) => ({
          ...t,
          members: t.members.map((m) => (m.id === memberId ? { ...m, name: trimmed } : m)),
        }),
        (next) => ({ members: next.members })
      );
      onToast('已更新名稱', 'success');
    },
    [mutateActiveTrip, onToast]
  );

  const removeMember = useCallback(
    (memberId: string) => {
      if (activeTrip.members.length <= 1) {
        onToast('至少需保留一位旅伴', 'info');
        return;
      }
      const target = activeTrip.members.find((m) => m.id === memberId);
      if (
        target?.uid &&
        (target.uid === activeTrip.ownerUid || target.uid === userProfile?.uid)
      ) {
        onToast('無法移除行程建立者或目前登入帳號', 'error');
        return;
      }
      if (target?.uid && (!activeTrip.ownerUid || userProfile?.uid !== activeTrip.ownerUid)) {
        onToast('僅行程建立者可移除已登入的共編旅伴', 'error');
        return;
      }
      const isReferenced = activeTrip.expenses.some(
        (e) =>
          e.paidBy === memberId ||
          (e.participants || []).includes(memberId) ||
          Boolean(e.customSplits && (e.customSplits[memberId] ?? 0) > 0)
      );
      if (isReferenced) {
        onToast('此旅伴已有分帳紀錄，無法直接移除', 'error');
        return;
      }
      if (target?.uid) {
        const oldInviteCode = activeTrip.inviteCode;
        let nextInviteCode = generateInviteCode();
        while (nextInviteCode === oldInviteCode) {
          nextInviteCode = generateInviteCode();
        }
        mutateActiveTrip(
          (t) => ({
            ...t,
            members: t.members.filter((m) => m.id !== memberId),
            memberUids: t.memberUids.filter((u) => u !== target.uid),
            inviteCode: nextInviteCode,
          }),
          (next) => ({
            members: next.members,
            memberUids: next.memberUids,
            inviteCode: next.inviteCode,
          }),
          { previousInviteCode: oldInviteCode }
        );
        onToast('已移除共編旅伴並自動重設行程邀請碼', 'info');
        return;
      }

      mutateActiveTrip(
        (t) => ({
          ...t,
          members: t.members.filter((m) => m.id !== memberId),
        }),
        (next) => ({ members: next.members })
      );
      onToast('已移除旅伴', 'info');
    },
    [activeTrip, userProfile?.uid, mutateActiveTrip, onToast]
  );

  const addFriendMemberToTrip = useCallback(
    async (friend: UserProfile) => {
      if (activeTrip.memberUids.includes(friend.uid)) {
        onToast(`${friend.displayName} 已經在這趟行程裡了`, 'info');
        return;
      }
      if (isCloudMode && userProfile) {
        inFlightSavesRef.current += 1;
        setSyncStatus('syncing');
        let hadError = false;
        try {
          const oldId = activeTrip.id;
          const preparedTrip = isPureLocalTrip(activeTrip)
            ? bindTripToOwner(activeTrip, userProfile)
            : activeTrip;
          unsyncedCloudIdsRef.current.add(preparedTrip.id);
          const updated = await addFriendToTripCloud(preparedTrip, friend);
          const nextTrips = tripsRef.current.map((t) =>
            t.id === oldId || t.id === updated.id ? updated : t
          );
          tripsRef.current = nextTrips;
          setTrips(nextTrips);
          if (oldId !== updated.id && activeTripIdRef.current === oldId) {
            activeTripIdRef.current = updated.id;
            setActiveTripId(updated.id);
            saveActiveTripId(updated.id);
          }
          onToast(`已將「${friend.displayName}」加入本行程`, 'success');
        } catch {
          hadError = true;
          setSyncStatus('error');
          onToast('加入好友失敗，請稍後再試', 'error');
        } finally {
          inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
          if (!hadError && inFlightSavesRef.current === 0) {
            setSyncStatus('synced');
          }
        }
      } else {
        addVirtualMember(friend.displayName);
      }
    },
    [activeTrip, isCloudMode, userProfile, addVirtualMember, onToast]
  );

  // ---------- 帳號與好友操作 ----------

  const signInWithGoogleRedirect = useCallback(async () => {
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      onToast('目前無法連線至 Google 登入服務，請稍後再試', 'info');
      return;
    }
    if (isInAppBrowser()) {
      const msg =
        '偵測到正在 App 內建瀏覽器（如 LINE / IG / FB）開啟，Google 會封鎖登入。請點選單改用 Safari 或 Chrome 開啟此網址！';
      setAuthError(msg);
      onToast(msg, 'error');
      return;
    }
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err: unknown) {
      console.error('[Firebase Redirect Sign-In Error]', err);
      const formatted = formatAuthError(err);
      setAuthError(formatted.message);
      onToast(formatted.message, 'error');
      setIsSigningIn(false);
    }
  }, [onToast]);

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      onToast('目前無法連線至 Google 登入服務，請稍後再試', 'info');
      return;
    }
    if (isSigningIn) return;
    if (isInAppBrowser()) {
      const msg =
        '偵測到正在 App 內建瀏覽器（如 LINE / IG / FB）開啟，Google 會封鎖登入。請點選單改用 Safari 或 Chrome 開啟此網址！';
      setAuthError(msg);
      onToast(msg, 'error');
      return;
    }
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onToast('Google 登入成功 △', 'success');
    } catch (err: unknown) {
      const formatted = formatAuthError(err);
      if (formatted.shouldFallbackToRedirect) {
        onToast(formatted.message, 'info');
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr: unknown) {
          console.error('[Firebase Redirect Fallback Error]', redirectErr);
          const redirectFormatted = formatAuthError(redirectErr);
          setAuthError(redirectFormatted.message);
          onToast(redirectFormatted.message, 'error');
          return;
        }
      }
      console.error('[Firebase Sign-In Error]', err);
      setAuthError(formatted.message);
      onToast(formatted.message, 'error');
    } finally {
      setIsSigningIn(false);
    }
  }, [isSigningIn, onToast]);

  const signOutGoogle = useCallback(async () => {
    if (!auth) return;
    await signOut(auth);
    unsyncedCloudIdsRef.current.clear();
    deletedTripIdsRef.current.clear();
    pendingOverlaysRef.current.clear();
    purgeCloudTripsToLocal();
    onToast('已登出帳號，切換回本機模式', 'info');
  }, [purgeCloudTripsToLocal, onToast]);

  const uploadLocalTripsToCloud = useCallback(async () => {
    if (!userProfile || !isCloudMode) return;
    inFlightSavesRef.current += 1;
    let hadError = false;
    try {
      setSyncStatus('syncing');
      const currentTrips = tripsRef.current;
      const targets = currentTrips.filter(
        (t) =>
          !deletedTripIdsRef.current.has(t.id) &&
          (isPureLocalTrip(t) ||
            (unsyncedCloudIdsRef.current.has(t.id) &&
              (t.ownerUid === userProfile.uid || t.memberUids.includes(userProfile.uid))))
      );
      if (targets.length === 0) {
        onToast('目前沒有需要上傳的本機行程', 'success');
        return;
      }
      const boundMap = new Map<string, Trip>();
      const renamedIds = new Map<string, string>();
      for (const t of targets) {
        const synced = isPureLocalTrip(t) ? bindTripToOwner(t, userProfile) : t;
        boundMap.set(t.id, synced);
        if (synced.id !== t.id) {
          renamedIds.set(t.id, synced.id);
        }
        unsyncedCloudIdsRef.current.add(synced.id);
      }
      const nextTrips = currentTrips.map((t) => boundMap.get(t.id) ?? t);
      tripsRef.current = nextTrips;
      setTrips(nextTrips);

      if (renamedIds.size > 0 && renamedIds.has(activeTripIdRef.current)) {
        const nextActive = renamedIds.get(activeTripIdRef.current)!;
        activeTripIdRef.current = nextActive;
        setActiveTripId(nextActive);
        saveActiveTripId(nextActive);
      }

      let count = 0;
      for (const synced of boundMap.values()) {
        await saveCloudTrip(synced);
        unsyncedCloudIdsRef.current.delete(synced.id);
        count++;
      }
      onToast(`已將 ${count} 趟行程同步上雲端`, 'success');
    } catch {
      hadError = true;
      setSyncStatus('error');
      onToast('同步失敗，請確認網路連線後重試', 'error');
    } finally {
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      if (!hadError && inFlightSavesRef.current === 0) {
        setSyncStatus('synced');
      }
    }
  }, [userProfile, isCloudMode, onToast]);

  const sendFriendRequestByQuery = useCallback(
    async (queryText: string) => {
      if (!userProfile) {
        onToast('請先登入 Google 帳號才能加好友', 'info');
        return false;
      }
      try {
        const target = await findUserByCodeOrEmail(queryText);
        if (!target) {
          onToast('找不到符合的好友代碼或 Email', 'error');
          return false;
        }
        await sendFriendRequest(userProfile, target);
        onToast(`已發送好友邀請給「${target.displayName}」`, 'success');
        return true;
      } catch (err) {
        onToast(err instanceof Error ? err.message : '發送好友邀請失敗', 'error');
        return false;
      }
    },
    [userProfile, onToast]
  );

  const handleFriendRequest = useCallback(
    async (request: FriendRequest, accept: boolean) => {
      if (!userProfile) return;
      try {
        await respondToFriendRequest(request, accept, userProfile.uid);
        onToast(accept ? `已和「${request.fromName}」成為好友！` : '已略過邀請', 'success');
      } catch {
        onToast('處理好友邀請失敗', 'error');
      }
    },
    [userProfile, onToast]
  );

  const joinByInviteCode = useCallback(
    async (code: string) => {
      if (!userProfile) {
        onToast('請先登入 Google 帳號才能加入共用行程', 'info');
        return null;
      }
      try {
        const result = await joinTripByInviteCode(code, userProfile, {
          deferMemberUpsertIfVirtual: true,
        });
        const joined = result.trip;
        deletedTripIdsRef.current.delete(joined.id);
        unsyncedCloudIdsRef.current.add(joined.id);
        const prev = tripsRef.current;
        const exists = prev.some((t) => t.id === joined.id);
        const nextTrips = exists ? prev.map((t) => (t.id === joined.id ? joined : t)) : [joined, ...prev];
        tripsRef.current = nextTrips;
        setTrips(nextTrips);
        selectTrip(joined.id);
        setPendingJoinCode(null);

        if (result.unclaimedVirtualMembers.length > 0 && !result.alreadyMember) {
          setPendingIdentityClaim({
            trip: joined,
            virtualMembers: result.unclaimedVirtualMembers,
          });
          onToast('已加入行程，請選擇你的旅伴身分', 'info');
        } else {
          onToast(`成功加入「${joined.title}」△`, 'success');
        }
        return joined;
      } catch (err) {
        onToast(err instanceof Error ? err.message : '加入行程失敗', 'error');
        return null;
      }
    },
    [userProfile, selectTrip, onToast]
  );

  const resolveIdentityClaim = useCallback(
    async (claimMemberId: string | null) => {
      if (!pendingIdentityClaim || !userProfile) return;
      const { trip, virtualMembers } = pendingIdentityClaim;
      setIsClaimingIdentity(true);
      try {
        const finalized = await finalizeJoinedMemberIdentity(
          trip.id,
          userProfile,
          claimMemberId
        );
        const prev = tripsRef.current;
        const exists = prev.some((t) => t.id === finalized.id);
        const nextTrips = exists
          ? prev.map((t) => (t.id === finalized.id ? finalized : t))
          : [finalized, ...prev];
        tripsRef.current = nextTrips;
        setTrips(nextTrips);
        setPendingIdentityClaim(null);
        if (claimMemberId) {
          const claimedName =
            virtualMembers.find((m) => m.id === claimMemberId)?.name ??
            userProfile.displayName ??
            '旅伴';
          onToast(`已認領「${claimedName}」並合併既有分帳 △`, 'success');
        } else {
          onToast(`已以新成員身分加入「${finalized.title}」△`, 'success');
        }
      } catch (err) {
        onToast(err instanceof Error ? err.message : '綁定旅伴身分失敗', 'error');
      } finally {
        setIsClaimingIdentity(false);
      }
    },
    [pendingIdentityClaim, userProfile, onToast]
  );

  return {
    // 核心資料
    trips,
    activeTrip,
    activeTripId: activeTrip.id,
    tripDates,
    selectedDate,
    currentDayIndex,
    // 雲端 / 帳號
    isFirebaseConfigured,
    isCloudMode,
    authReady,
    userProfile,
    friends,
    friendRequests,
    syncStatus,
    isOnline,
    pendingJoinCode,
    clearPendingJoinCode: () => setPendingJoinCode(null),
    authError,
    clearAuthError: () => setAuthError(null),
    isSigningIn,
    isInAppBrowserEnv,
    // 行程操作
    selectTrip,
    selectDate,
    createTrip,
    updateTripSettings,
    updateExchangeRate,
    updateCustomCurrencyRate,
    duplicateTrip,
    deleteOrLeaveTrip,
    importTrips,
    // 航班、住宿與行程
    saveFlight,
    deleteFlight,
    saveLodging,
    deleteLodging,
    updateTripBudget,
    saveItineraryItem,
    deleteItineraryItem,
    reorderItinerary,
    sortDayItineraryByTime,
    moveItineraryItemToDate,
    // 記帳與分帳
    saveExpense,
    deleteExpense,
    markTransferSettled,
    // 旅伴與好友
    addVirtualMember,
    updateMemberName,
    removeMember,
    addFriendMemberToTrip,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signOutGoogle,
    uploadLocalTripsToCloud,
    sendFriendRequestByQuery,
    handleFriendRequest,
    joinByInviteCode,
    pendingIdentityClaim,
    isClaimingIdentity,
    resolveIdentityClaim,
  };
}
