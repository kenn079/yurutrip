import { AppTab } from '../types/trip';

interface BottomNavProps {
  currentTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  pendingFriendRequests: number;
  unsettledTransfers: number;
}

export function BottomNav({
  currentTab,
  onChangeTab,
  pendingFriendRequests,
  unsettledTransfers,
}: BottomNavProps) {
  const tabClass = (tab: AppTab) =>
    currentTab === tab
      ? 'text-orange-500 scale-105'
      : 'text-slate-300 hover:text-orange-300';

  return (
    <nav className="bg-white/95 backdrop-blur-md border-t border-orange-100 pb-safe pt-1 px-6 flex justify-around items-center z-30 shadow-[0_-4px_10px_-1px_rgba(249,115,22,0.05)] flex-none">
      <button
        type="button"
        onClick={() => onChangeTab('schedule')}
        className={`flex flex-col items-center justify-center gap-1 w-20 py-2 transition-all ${tabClass('schedule')}`}
      >
        <i className="fa-solid fa-campground text-xl mb-0.5" />
        <span className="text-[10px] font-bold tracking-wide">行程</span>
      </button>

      <div className="w-px h-8 bg-slate-200" />

      <button
        type="button"
        onClick={() => onChangeTab('money')}
        className={`relative flex flex-col items-center justify-center gap-1 w-20 py-2 transition-all ${tabClass('money')}`}
      >
        <i className="fa-solid fa-wallet text-xl mb-0.5" />
        <span className="text-[10px] font-bold tracking-wide">記帳</span>
        {unsettledTransfers > 0 && (
          <span className="absolute top-1.5 right-4 min-w-[16px] h-4 px-1 rounded-full bg-orange-400 text-white text-[9px] font-black flex items-center justify-center shadow-sm">
            {unsettledTransfers}
          </span>
        )}
      </button>

      <div className="w-px h-8 bg-slate-200" />

      <button
        type="button"
        onClick={() => onChangeTab('companions')}
        className={`relative flex flex-col items-center justify-center gap-1 w-20 py-2 transition-all ${tabClass('companions')}`}
      >
        <i className="fa-solid fa-user-group text-xl mb-0.5" />
        <span className="text-[10px] font-bold tracking-wide">旅伴</span>
        {pendingFriendRequests > 0 && (
          <span className="absolute top-1.5 right-4 min-w-[16px] h-4 px-1 rounded-full bg-nadeshikoPink text-white text-[9px] font-black flex items-center justify-center shadow-sm">
            {pendingFriendRequests}
          </span>
        )}
      </button>
    </nav>
  );
}
