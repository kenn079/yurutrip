import { useCallback, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppTab } from './types/trip';
import { useTripStore } from './hooks/useTripStore';
import { calculateSettlement } from './utils/settlement';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { ScheduleTab } from './components/ScheduleTab';
import { MoneyTab } from './components/MoneyTab';
import { CompanionsTab } from './components/CompanionsTab';
import { TripSwitcherSheet } from './components/TripSwitcherSheet';
import { TripFormModal } from './components/TripFormModal';
import { ConfirmModal } from './components/ConfirmModal';
import { Toast, ToastMessage } from './components/Toast';

export default function App() {
  const [currentTab, setCurrentTab] = useState<AppTab>('schedule');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [tripFormMode, setTripFormMode] = useState<'create' | 'edit' | null>(null);
  const [deletingTripId, setDeletingTripId] = useState<string | null>(null);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    setToast({ id: Date.now(), text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const store = useTripStore(showToast);

  const unsettledTransfers = useMemo(() => {
    return calculateSettlement(
      store.activeTrip.expenses,
      store.activeTrip.members,
      store.activeTrip.exchangeRate
    ).transfers.length;
  }, [store.activeTrip.expenses, store.activeTrip.members, store.activeTrip.exchangeRate]);

  const deletingTrip = store.trips.find((t) => t.id === deletingTripId) ?? null;

  return (
    <div className="h-full flex flex-col relative">
      <Toast toast={toast} />

      <Header
        trip={store.activeTrip}
        dates={store.tripDates}
        currentDayIndex={store.currentDayIndex}
        syncStatus={store.syncStatus}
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
                onSaveFlight={store.saveFlight}
                onDeleteFlight={store.deleteFlight}
                onSaveItem={store.saveItineraryItem}
                onDeleteItem={store.deleteItineraryItem}
                onReorder={store.reorderItinerary}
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
                onUpdateExchangeRate={store.updateExchangeRate}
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
                authError={store.authError}
                isSigningIn={store.isSigningIn}
                isInAppBrowserEnv={store.isInAppBrowserEnv}
                onClearAuthError={store.clearAuthError}
                onClearPendingJoinCode={store.clearPendingJoinCode}
                onAddVirtualMember={store.addVirtualMember}
                onUpdateMemberName={store.updateMemberName}
                onRemoveMember={store.removeMember}
                onAddFriendToTrip={store.addFriendMemberToTrip}
                onSignInGoogle={store.signInWithGoogle}
                onSignInGoogleRedirect={store.signInWithGoogleRedirect}
                onSignOutGoogle={store.signOutGoogle}
                onUploadLocalTrips={store.uploadLocalTripsToCloud}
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
        unsettledTransfers={unsettledTransfers}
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
        title="移除行程"
        message={`確定要移除「${deletingTrip?.title ?? ''}」嗎？此操作無法復原。`}
        confirmText="確認移除"
        danger
        onCancel={() => setDeletingTripId(null)}
        onConfirm={() => {
          if (deletingTripId) void store.deleteOrLeaveTrip(deletingTripId);
          setDeletingTripId(null);
        }}
      />
    </div>
  );
}
