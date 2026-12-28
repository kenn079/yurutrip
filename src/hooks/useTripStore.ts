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
  deleteOrLeaveCloudTrip,
  ensureUserProfile,
  fetchFriendsProfiles,
  findUserByCodeOrEmail,
  joinTripByInviteCode,
  respondToFriendRequest,
  saveCloudTrip,
  sendFriendRequest,
  subscribeFriendRequests,
  subscribeUserProfile,
  subscribeUserTrips,
  updateUserLastActiveTrip,
} from '../services/cloudSync';
import {
  CurrencyCode,
  ExpenseRecord,
  FlightInfo,
  FriendRequest,
  ItineraryItem,
  MEMBER_COLORS,
  TranslateLang,
  Trip,
  TripMember,
  UserProfile,
} from '../types/trip';
import { generateTripDates } from '../utils/date';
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

function isPureLocalTrip(trip: Trip): boolean {
  return !trip.ownerUid && (!trip.memberUids || trip.memberUids.length === 0);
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

export function useTripStore(onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void) {
  const initialRef = useRef<InitialState | null>(null);
  if (!initialRef.current) {
    initialRef.current = getInitialState();
  }

  const [trips, setTrips] = useState<Trip[]>(initialRef.current.trips);
  const [activeTripId, setActiveTripId] = useState<string>(initialRef.current.activeTripId);
  const [lastDayByTrip, setLastDayByTrip] = useState<Record<string, string>>(
    initialRef.current.lastDayByTrip
  );

  // Firebase Auth & Social state
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!isFirebaseConfigured);
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [syncStatus, setSyncStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const isInAppBrowserEnv = useMemo(() => isInAppBrowser(), []);

  // 追蹤尚未被雲端快照確認的行程 ID 與本階段主動刪除的行程 ID，避免 onSnapshot 覆蓋尚未同步的行程
  const unsyncedCloudIdsRef = useRef<Set<string>>(new Set());
  const deletedTripIdsRef = useRef<Set<string>>(new Set());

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
      if (p) setUserProfile(p);
    });

    const unsubReqs = subscribeFriendRequests(uid, (reqs) => {
      setFriendRequests(reqs);
    });

    const unsubTrips = subscribeUserTrips(
      uid,
      (cloudTrips) => {
        const cloudIds = new Set(cloudTrips.map((t) => t.id));
        cloudIds.forEach((id) => unsyncedCloudIdsRef.current.delete(id));

        setTrips((prev) => {
          const preservedLocal = prev.filter(
            (p) =>
              !cloudIds.has(p.id) &&
              !deletedTripIdsRef.current.has(p.id) &&
              (isPureLocalTrip(p) || unsyncedCloudIdsRef.current.has(p.id))
          );

          const merged = [...cloudTrips, ...preservedLocal];
          return merged.length > 0 ? merged : prev;
        });

        setActiveTripId((prev) => {
          if (cloudTrips.some((t) => t.id === prev)) return prev;
          const remembered = loadActiveTripId();
          if (remembered) return remembered;
          if (
            userProfile.lastActiveTripId &&
            cloudTrips.some((t) => t.id === userProfile.lastActiveTripId)
          ) {
            return userProfile.lastActiveTripId;
          }
          return prev;
        });

        setSyncStatus('synced');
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
    for (const t of localOnly) {
      const bound = bindTripToOwner(t, userProfile);
      boundMap.set(t.id, bound);
      unsyncedCloudIdsRef.current.add(bound.id);
    }

    setTrips((prev) => prev.map((t) => boundMap.get(t.id) ?? t));

    boundMap.forEach((bound) => {
      void saveCloudTrip(bound).catch((err) => {
        console.error(err);
      });
    });
  }, [trips, isCloudMode, userProfile]);

  const persistTrip = useCallback(
    async (updatedTrip: Trip) => {
      const finalTrip =
        isCloudMode && userProfile && isPureLocalTrip(updatedTrip)
          ? bindTripToOwner(updatedTrip, userProfile)
          : updatedTrip;

      if (isCloudMode && userProfile && finalTrip.memberUids.includes(userProfile.uid)) {
        unsyncedCloudIdsRef.current.add(finalTrip.id);
      }

      setTrips((prev) => {
        const idx = prev.findIndex((t) => t.id === finalTrip.id);
        if (idx === -1) return [finalTrip, ...prev];
        const copy = [...prev];
        copy[idx] = finalTrip;
        return copy;
      });

      if (isCloudMode && finalTrip.memberUids.includes(userProfile!.uid)) {
        try {
          setSyncStatus('syncing');
          await saveCloudTrip(finalTrip);
          setSyncStatus('synced');
        } catch (err) {
          console.error(err);
          setSyncStatus('error');
          onToast('雲端同步失敗，請檢查網路或權限設定', 'error');
        }
      }
    },
    [isCloudMode, userProfile, onToast]
  );

  const mutateActiveTrip = useCallback(
    (updater: (trip: Trip) => Trip) => {
      const next: Trip = {
        ...updater(activeTrip),
        updatedAt: Date.now(),
      };
      void persistTrip(next);
    },
    [activeTrip, persistTrip]
  );

  // ---------- 行程切換與管理 ----------

  const selectTrip = useCallback(
    (tripId: string) => {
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
      setTrips((prev) => [created, ...prev]);
      setActiveTripId(created.id);
      saveActiveTripId(created.id);
      setLastDayByTrip((prev) => ({
        ...prev,
        [created.id]: created.startDate,
      }));
      if (isCloudMode && userProfile) {
        void saveCloudTrip(created).catch(() => onToast('雲端建立行程失敗', 'error'));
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
    }) => {
      mutateActiveTrip((t) => ({
        ...t,
        title: patch.title.trim() || t.title,
        startDate: patch.startDate,
        endDate: patch.endDate < patch.startDate ? patch.startDate : patch.endDate,
        currency: patch.currency,
        exchangeRate: patch.currency === 'TWD' ? 1 : patch.exchangeRate > 0 ? patch.exchangeRate : t.exchangeRate,
        translateLang: patch.translateLang,
      }));
      onToast('行程設定已更新', 'success');
    },
    [mutateActiveTrip, onToast]
  );

  const updateExchangeRate = useCallback(
    (rate: number) => {
      if (!Number.isFinite(rate) || rate <= 0) return;
      mutateActiveTrip((t) => ({ ...t, exchangeRate: rate }));
    },
    [mutateActiveTrip]
  );

  const duplicateTrip = useCallback(
    (tripId: string) => {
      const source = trips.find((t) => t.id === tripId);
      if (!source) return;
      const now = Date.now();
      const rawCopy: Trip = {
        ...JSON.parse(JSON.stringify(source)),
        id: generateId('trip'),
        title: `${source.title} (複製)`,
        inviteCode: generateInviteCode(),
        ownerUid: userProfile?.uid ?? null,
        memberUids: userProfile ? [userProfile.uid] : [],
        createdAt: now,
        updatedAt: now,
      };
      const copy = userProfile ? bindTripToOwner(rawCopy, userProfile) : rawCopy;
      selectTrip(copy.id);
      void persistTrip(copy);
      onToast(`已複製為「${copy.title}」`, 'success');
    },
    [trips, userProfile, persistTrip, selectTrip, onToast]
  );

  const deleteOrLeaveTrip = useCallback(
    async (tripId: string) => {
      const target = trips.find((t) => t.id === tripId);
      if (!target) return;

      if (trips.length <= 1) {
        onToast('至少需要保留一趟行程喔', 'info');
        return;
      }

      deletedTripIdsRef.current.add(tripId);
      unsyncedCloudIdsRef.current.delete(tripId);

      const remaining = trips.filter((t) => t.id !== tripId);
      setTrips(remaining);
      if (activeTripId === tripId) {
        selectTrip(remaining[0].id);
      }

      if (isCloudMode && userProfile && target.memberUids.includes(userProfile.uid)) {
        try {
          await deleteOrLeaveCloudTrip(target, userProfile.uid);
        } catch {
          onToast('雲端刪除/退出失敗', 'error');
        }
      }
      onToast(`已移除「${target.title}」`, 'info');
    },
    [trips, activeTripId, selectTrip, isCloudMode, userProfile, onToast]
  );

  const importTrips = useCallback(
    (imported: Trip[]) => {
      const existingIds = new Set(trips.map((t) => t.id));
      const normalized = imported.map((t) => {
        const withUniqueId: Trip = {
          ...t,
          id: existingIds.has(t.id) ? generateId('trip') : t.id,
          updatedAt: Date.now(),
        };
        const finalTrip = userProfile ? bindTripToOwner(withUniqueId, userProfile) : withUniqueId;
        if (isCloudMode && userProfile) {
          unsyncedCloudIdsRef.current.add(finalTrip.id);
        }
        return finalTrip;
      });
      setTrips((prev) => [...normalized, ...prev]);
      selectTrip(normalized[0].id);
      if (isCloudMode) {
        normalized.forEach((t) => {
          void saveCloudTrip(t).catch(() => {});
        });
      }
      onToast(`已匯入 ${normalized.length} 趟行程`, 'success');
    },
    [trips, userProfile, isCloudMode, selectTrip, onToast]
  );

  // ---------- 航班 ----------

  const saveFlight = useCallback(
    (flight: Omit<FlightInfo, 'id'> & { id?: string }) => {
      mutateActiveTrip((t) => {
        const list = [...(t.flights || [])];
        if (flight.id) {
          const idx = list.findIndex((f) => f.id === flight.id);
          if (idx !== -1) {
            list[idx] = { ...flight, id: flight.id };
          } else {
            list.push({ ...flight, id: flight.id });
          }
        } else {
          list.push({ ...flight, id: generateId('fl') });
        }
        return { ...t, flights: list };
      });
      onToast(flight.id ? '航班已更新' : '已新增航班卡', 'success');
    },
    [mutateActiveTrip, onToast]
  );

  const deleteFlight = useCallback(
    (flightId: string) => {
      mutateActiveTrip((t) => ({
        ...t,
        flights: (t.flights || []).filter((f) => f.id !== flightId),
      }));
      onToast('已刪除航班', 'info');
    },
    [mutateActiveTrip, onToast]
  );

  // ---------- 行程節點 ----------

  const saveItineraryItem = useCallback(
    (item: Omit<ItineraryItem, 'id'> & { id?: string }) => {
      mutateActiveTrip((t) => {
        const dayList = [...(t.itinerary[selectedDate] || [])];
        if (item.id) {
          const idx = dayList.findIndex((i) => i.id === item.id);
          if (idx !== -1) dayList[idx] = { ...item, id: item.id };
          else dayList.push({ ...item, id: item.id });
        } else {
          dayList.push({ ...item, id: generateId('it') });
        }
        return {
          ...t,
          itinerary: {
            ...t.itinerary,
            [selectedDate]: dayList,
          },
        };
      });
      onToast(item.id ? '行程已儲存' : '已新增行程 △', 'success');
    },
    [mutateActiveTrip, selectedDate, onToast]
  );

  const deleteItineraryItem = useCallback(
    (itemId: string) => {
      mutateActiveTrip((t) => ({
        ...t,
        itinerary: {
          ...t.itinerary,
          [selectedDate]: (t.itinerary[selectedDate] || []).filter((i) => i.id !== itemId),
        },
      }));
      onToast('已刪除行程', 'info');
    },
    [mutateActiveTrip, selectedDate, onToast]
  );

  const reorderItinerary = useCallback(
    (newList: ItineraryItem[]) => {
      mutateActiveTrip((t) => ({
        ...t,
        itinerary: {
          ...t.itinerary,
          [selectedDate]: newList,
        },
      }));
    },
    [mutateActiveTrip, selectedDate]
  );

  // ---------- 記帳與分帳 ----------

  const saveExpense = useCallback(
    (expense: Omit<ExpenseRecord, 'id' | 'createdAt'> & { id?: string }) => {
      mutateActiveTrip((t) => {
        const list = [...(t.expenses || [])];
        if (expense.id) {
          const idx = list.findIndex((e) => e.id === expense.id);
          if (idx !== -1) {
            list[idx] = {
              ...list[idx],
              ...expense,
              id: expense.id,
            };
          }
        } else {
          list.unshift({
            ...expense,
            id: generateId('exp'),
            createdAt: Date.now(),
          });
        }
        return { ...t, expenses: list };
      });
      onToast(expense.id ? '支出已更新' : '已記帳一筆', 'success');
    },
    [mutateActiveTrip, onToast]
  );

  const deleteExpense = useCallback(
    (expenseId: string) => {
      mutateActiveTrip((t) => ({
        ...t,
        expenses: (t.expenses || []).filter((e) => e.id !== expenseId),
      }));
      onToast('已刪除紀錄', 'info');
    },
    [mutateActiveTrip, onToast]
  );

  const markTransferSettled = useCallback(
    (fromId: string, toId: string, amountTWD: number) => {
      const fromName = activeTrip.members.find((m) => m.id === fromId)?.name ?? '旅伴';
      const toName = activeTrip.members.find((m) => m.id === toId)?.name ?? '旅伴';
      mutateActiveTrip((t) => ({
        ...t,
        expenses: [
          {
            id: generateId('settle'),
            date: selectedDate,
            type: 'settlement',
            category: '其他',
            title: `${fromName} 結清給 ${toName}`,
            amount: Math.round(amountTWD),
            currency: 'TWD',
            paidBy: fromId,
            splitMode: 'equal',
            participants: [toId],
            createdAt: Date.now(),
          },
          ...(t.expenses || []),
        ],
      }));
      onToast(`已標記 ${fromName} ➔ ${toName} 結清`, 'success');
    },
    [activeTrip.members, mutateActiveTrip, selectedDate, onToast]
  );

  // ---------- 旅伴管理 ----------

  const addVirtualMember = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      mutateActiveTrip((t) => {
        const nextColor = MEMBER_COLORS[t.members.length % MEMBER_COLORS.length];
        const member: TripMember = {
          id: generateId('mem'),
          name: trimmed,
          uid: null,
          color: nextColor,
        };
        return {
          ...t,
          members: [...t.members, member],
        };
      });
      onToast(`已新增旅伴「${trimmed}」`, 'success');
    },
    [mutateActiveTrip, onToast]
  );

  const updateMemberName = useCallback(
    (memberId: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      mutateActiveTrip((t) => ({
        ...t,
        members: t.members.map((m) => (m.id === memberId ? { ...m, name: trimmed } : m)),
      }));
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
      const isReferenced = activeTrip.expenses.some(
        (e) => e.paidBy === memberId || e.participants.includes(memberId)
      );
      if (isReferenced) {
        onToast('此旅伴已有分帳紀錄，無法直接移除', 'error');
        return;
      }
      const target = activeTrip.members.find((m) => m.id === memberId);
      mutateActiveTrip((t) => ({
        ...t,
        members: t.members.filter((m) => m.id !== memberId),
        memberUids: target?.uid ? t.memberUids.filter((u) => u !== target.uid) : t.memberUids,
      }));
      onToast('已移除旅伴', 'info');
    },
    [activeTrip, mutateActiveTrip, onToast]
  );

  const addFriendMemberToTrip = useCallback(
    async (friend: UserProfile) => {
      if (activeTrip.memberUids.includes(friend.uid)) {
        onToast(`${friend.displayName} 已經在這趟行程裡了`, 'info');
        return;
      }
      if (isCloudMode) {
        try {
          const updated = await addFriendToTripCloud(activeTrip, friend);
          setTrips((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          onToast(`已將「${friend.displayName}」加入本行程`, 'success');
        } catch {
          onToast('加入好友失敗，請稍後再試', 'error');
        }
      } else {
        addVirtualMember(friend.displayName);
      }
    },
    [activeTrip, isCloudMode, addVirtualMember, onToast]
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
    onToast('已登出帳號，切換回本機模式', 'info');
  }, [onToast]);

  const uploadLocalTripsToCloud = useCallback(async () => {
    if (!userProfile || !isCloudMode) return;
    try {
      setSyncStatus('syncing');
      const localTrips = loadTripsFromStorage() || [];
      let count = 0;
      for (const t of localTrips) {
        if (!t.ownerUid) {
          const synced = bindTripToOwner(t, userProfile);
          await saveCloudTrip(synced);
          count++;
        }
      }
      setSyncStatus('synced');
      onToast(count > 0 ? `已將 ${count} 趟本機行程同步上雲端` : '目前沒有需要上傳的本機行程', 'success');
    } catch {
      setSyncStatus('error');
      onToast('同步失敗，請確認網路連線後重試', 'error');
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
        const joined = await joinTripByInviteCode(code, userProfile);
        setTrips((prev) => {
          const exists = prev.some((t) => t.id === joined.id);
          return exists ? prev.map((t) => (t.id === joined.id ? joined : t)) : [joined, ...prev];
        });
        selectTrip(joined.id);
        setPendingJoinCode(null);
        onToast(`成功加入「${joined.title}」△`, 'success');
        return joined;
      } catch (err) {
        onToast(err instanceof Error ? err.message : '加入行程失敗', 'error');
        return null;
      }
    },
    [userProfile, selectTrip, onToast]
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
    duplicateTrip,
    deleteOrLeaveTrip,
    importTrips,
    // 航班與行程
    saveFlight,
    deleteFlight,
    saveItineraryItem,
    deleteItineraryItem,
    reorderItinerary,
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
  };
}
