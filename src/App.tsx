import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppTab } from './types/trip';
import { useTripStore } from './hooks/useTripStore';
import { mapItineraryToExpenseCategory } from './utils/itinerary';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { ScheduleTab } from './components/ScheduleTab';
import { ExpenseDraft, MoneyTab } from './components/MoneyTab';
import { CompanionsTab } from './components/CompanionsTab';
import { TripSwitcherSheet } from './components/TripSwitcherSheet';
import { TripFormModal } from './components/TripFormModal';
import { ConfirmModal } from './components/ConfirmModal';
import { ClaimMemberModal } from './components/ClaimMemberModal';
import { Toast, ToastAction, ToastMessage } from './components/Toast';

export default function App() {
  const [currentTab, setCurrentTab] = useState<AppTab>('schedule');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [tripFormMode, setTripFormMode] = useState<'create' | 'edit' | null>(null);
  const [deletingTripId, setDeletingTripId] = useState<string | null>(null);
  const [expenseDraft, setExpenseDraft] = useState<ExpenseDraft | null>(null);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (text: string, tone: 'success' | 'error' | 'info' = 'success', action?: ToastAction) => {
      setToast({ id: Date.now(), text, tone, action });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      const duration = action ? 4500 : 2600;
      toastTimerRef.current = window.setTimeout(() => setToast(null), duration);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const store = useTripStore(showToast);

  useEffect(() => {
    if (store.pendingJoinCode) {
      setCurrentTab('companions');
    }
  }, [store.pendingJoinCode]);

  const deletingTrip = store.trips.find((t) => t.id === deletingTripId) ?? null;
  const isDeletingSharedCloudTrip =
    store.isCloudMode && Boolean(store.userProfile) && (deletingTrip?.memberUids.length ?? 0) > 0;
  const isLeavingAsGuest =
    isDeletingSharedCloudTrip &&
    Boolean(deletingTrip?.ownerUid) &&
    deletingTrip?.ownerUid !== store.userProfile?.uid;
  const isOwnerDeletingShared =
    isDeletingSharedCloudTrip &&
    deletingTrip?.ownerUid === store.userProfile?.uid &&
    (deletingTrip?.memberUids.length ?? 0) > 1;
  const deleteModalTitle = isLeavingAsGuest
    ? '退出共用行程'
    : isOwnerDeletingShared
      ? '永久刪除共用行程'
      : '移除行程';
  const deleteModalMessage = isLeavingAsGuest
    ? `確定要退出「${deletingTrip?.title ?? ''}」嗎？退出後將不再同步此行程（已有分帳紀錄會保留為免登入旅伴）。`
    : isOwnerDeletingShared
      ? `確定要永久刪除「${deletingTrip?.title ?? ''}」嗎？你是此行程的建立者，刪除後所有共編旅伴（共 ${deletingTrip?.memberUids.length ?? 0} 人）的雲端資料都會一併移除，無法復原。`
      : `確定要移除「${deletingTrip?.title ?? ''}」嗎？此操作無法復原。`;
  const deleteModalConfirmText = isLeavingAsGuest
    ? '確認退出'
    : isOwnerDeletingShared
      ? '永久刪除'
      : '確認移除';

  return (
    <div className="h-full flex flex-col relative">
      <Toast toast={toast} onDismiss={dismissToast} />

      <Header
        trip={store.activeTrip}
        dates={store.tripDates}
        currentDayIndex={store.currentDayIndex}
        syncStatus={store.syncStatus}
        isOnline={store.isOnline}
        onSelectDate={store.selectDate}
        onOpenTripSwitcher={() => setSwitcherOpen(true)}
        onOpenTripSettings={() => setTripFormMode('edit')}
      />

      <main className="flex-1 overflow-y-auto bg-transparent relative scrollbar-hide">
        <AnimatePresence mode="wait">
          {currentTab === 'schedule' && (
            <motion.div
              key="tab-schedule"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 8 }}
              transition={{ duration: 0.18 }}
            >
              <ScheduleTab
                trip={store.activeTrip}
                selectedDate={store.selectedDate}
                dates={store.tripDates}
                onSaveFlight={store.saveFlight}
                onDeleteFlight={store.deleteFlight}
                onSaveLodging={store.saveLodging}
                onDeleteLodging={store.deleteLodging}
                onSaveItem={store.saveItineraryItem}
                onDeleteItem={store.deleteItineraryItem}
                onReorder={store.reorderItinerary}
                onSortByTime={store.sortDayItineraryByTime}
                onMoveItemToDate={store.moveItineraryItemToDate}
                onQuickAddExpense={(item) => {
                  setExpenseDraft({
                    id: Date.now(),
                    title: item.location,
                    category: mapItineraryToExpenseCategory(item.category, item.location),
                  });
                  setCurrentTab('money');
                }}
              />
            </motion.div>
          )}

          {currentTab === 'money' && (
            <motion.div
              key="tab-money"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              <MoneyTab
                trip={store.activeTrip}
                selectedDate={store.selectedDate}
                expenseDraft={expenseDraft}
                onConsumeDraft={() => setExpenseDraft(null)}
                onUpdateExchangeRate={store.updateExchangeRate}
                onUpdateCustomRate={store.updateCustomCurrencyRate}
                onUpdateBudget={store.updateTripBudget}
                onSaveExpense={store.saveExpense}
                onDeleteExpense={store.deleteExpense}
                onMarkTransferSettled={store.markTransferSettled}
                onToast={showToast}
              />
            </motion.div>
          )}

          {currentTab === 'companions' && (
            <motion.div
              key="tab-companions"
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.18 }}
            >
              <CompanionsTab
                trip={store.activeTrip}
                isCloudMode={store.isCloudMode}
                userProfile={store.userProfile}
                friends={store.friends}
                friendRequests={store.friendRequests}
                pendingJoinCode={store.pendingJoinCode}
                onClearPendingJoinCode={store.clearPendingJoinCode}
                onAddVirtualMember={store.addVirtualMember}
                onUpdateMemberName={store.updateMemberName}
                onRemoveMember={store.removeMember}
                onAddFriendToTrip={store.addFriendMemberToTrip}
                onSendFriendRequest={store.sendFriendRequestByQuery}
                onRespondFriendRequest={store.handleFriendRequest}
                onJoinByInviteCode={store.joinByInviteCode}
                onToast={showToast}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <BottomNav
        currentTab={currentTab}
        onChangeTab={setCurrentTab}
        pendingFriendRequests={store.friendRequests.length}
      />

      <TripSwitcherSheet
        open={switcherOpen}
        trips={store.trips}
        activeTripId={store.activeTripId}
        onSelectTrip={store.selectTrip}
        onOpenCreateTrip={() => setTripFormMode('create')}
        onOpenEditActiveTrip={() => setTripFormMode('edit')}
        onDuplicateTrip={store.duplicateTrip}
        onDeleteTrip={(id) => setDeletingTripId(id)}
        onImportTrips={store.importTrips}
        onToast={showToast}
        onClose={() => setSwitcherOpen(false)}
      />

      <TripFormModal
        open={tripFormMode !== null}
        mode={tripFormMode ?? 'create'}
        initialTrip={store.activeTrip}
        isCloudMode={store.isCloudMode}
        userProfile={store.userProfile}
        authError={store.authError}
        isSigningIn={store.isSigningIn}
        isInAppBrowserEnv={store.isInAppBrowserEnv}
        onClearAuthError={store.clearAuthError}
        onSignInGoogle={store.signInWithGoogle}
        onSignInGoogleRedirect={store.signInWithGoogleRedirect}
        onSignOutGoogle={store.signOutGoogle}
        onUploadLocalTrips={store.uploadLocalTripsToCloud}
        onToast={showToast}
        onClose={() => setTripFormMode(null)}
        onSubmit={(data) => {
          if (tripFormMode === 'edit') {
            store.updateTripSettings(data);
          } else {
            store.createTrip(data);
          }
        }}
      />

      <ConfirmModal
        open={Boolean(deletingTrip)}
        title={deleteModalTitle}
        message={deleteModalMessage}
        confirmText={deleteModalConfirmText}
        danger
        onCancel={() => setDeletingTripId(null)}
        onConfirm={() => {
          if (deletingTripId) void store.deleteOrLeaveTrip(deletingTripId);
          setDeletingTripId(null);
        }}
      />

      <ClaimMemberModal
        open={Boolean(store.pendingIdentityClaim)}
        tripTitle={store.pendingIdentityClaim?.trip.title ?? ''}
        virtualMembers={store.pendingIdentityClaim?.virtualMembers ?? []}
        expenses={store.pendingIdentityClaim?.trip.expenses ?? []}
        userDisplayName={store.userProfile?.displayName ?? '我'}
        isSubmitting={store.isClaimingIdentity}
        onClaimMember={(memberId) => void store.resolveIdentityClaim(memberId)}
        onJoinAsNew={() => void store.resolveIdentityClaim(null)}
      />
    </div>
  );
}
