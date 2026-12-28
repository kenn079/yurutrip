import { useEffect, useRef } from 'react';
import { Trip } from '../types/trip';
import { formatDateRange, TripDateInfo } from '../utils/date';

interface HeaderProps {
  trip: Trip;
  dates: TripDateInfo[];
  currentDayIndex: number;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  onSelectDate: (fullDate: string) => void;
  onOpenTripSwitcher: () => void;
  onOpenTripSettings: () => void;
}

export function Header({
  trip,
  dates,
  currentDayIndex,
  syncStatus,
  onSelectDate,
  onOpenTripSwitcher,
  onOpenTripSettings,
}: HeaderProps) {
  const activeChipRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (activeChipRef.current && typeof activeChipRef.current.scrollIntoView === 'function') {
      activeChipRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [trip.id, currentDayIndex]);

  const dateRangeLabel = formatDateRange(trip.startDate, trip.endDate);
  const showTranslate = trip.translateLang && trip.translateLang !== 'none';

  return (
    <header className="bg-white/90 backdrop-blur-md shadow-sm z-20 flex-none border-b-2 border-orange-100">
      <div className="px-5 pt-4 pb-2 flex justify-between items-start gap-2">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenTripSwitcher}
            aria-label="切換或管理行程"
            className="text-left group flex items-center gap-1.5 max-w-full"
          >
            <h1 className="text-2xl font-black tracking-wide text-slate-700 truncate group-hover:text-orange-500 transition-colors">
              {trip.title}
            </h1>
            <span className="text-orange-400 text-sm transform -translate-y-0.5 flex-none">△</span>
            <span className="w-5 h-5 rounded-full bg-orange-50 border border-orange-200 text-orange-400 text-[9px] flex items-center justify-center flex-none group-hover:bg-orange-400 group-hover:text-white transition-colors">
              <i className="fa-solid fa-chevron-down" />
            </span>
          </button>

          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            <p className="text-xs text-orange-400 font-bold tracking-wider bg-orange-50 inline-block px-2 py-0.5 rounded-md">
              {dateRangeLabel}
            </p>
            <button
              type="button"
              onClick={onOpenTripSettings}
              aria-label="編輯目前行程設定"
              className="text-slate-400 hover:text-orange-400 bg-slate-50 border border-slate-100 px-1.5 py-0.5 rounded-md text-[10px] transition-colors"
              title="行程設定"
            >
              <i className="fa-solid fa-gear" />
            </button>
            {syncStatus === 'synced' && (
              <span
                className="text-[10px] text-emerald-500 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded-md font-bold"
                title="已連線即時同步"
              >
                <i className="fa-solid fa-cloud mr-0.5" /> 同步中
              </span>
            )}
            {syncStatus === 'syncing' && (
              <span className="text-[10px] text-blue-400 bg-blue-50 px-1.5 py-0.5 rounded-md font-bold">
                <i className="fa-solid fa-rotate fa-spin mr-0.5" /> 同步
              </span>
            )}
            {syncStatus === 'error' && (
              <span
                className="text-[10px] text-red-500 bg-red-50 border border-red-100 px-1.5 py-0.5 rounded-md font-bold"
                title="雲端同步發生異常，資料已暫存於本機"
              >
                <i className="fa-solid fa-triangle-exclamation mr-0.5" /> 同步異常
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-2 flex-none">
          {showTranslate && (
            <a
              href={`https://translate.google.com/?sl=${trip.translateLang}&tl=zh-TW`}
              target="_blank"
              rel="noreferrer"
              className="bg-white border-2 border-blue-100 text-blue-500 px-3 py-1 rounded-full text-xs font-bold shadow-sm flex items-center hover:bg-blue-50 transition-colors"
            >
              <i className="fa-solid fa-language mr-1.5" /> 翻譯
            </a>
          )}
          <div className="bg-rinBlue text-white px-3 py-1 rounded-lg text-xs font-bold shadow-md transform -rotate-2">
            Day {currentDayIndex + 1}
          </div>
        </div>
      </div>

      <div className="mt-1 px-4 flex space-x-3 overflow-x-auto scrollbar-hide pb-3 pt-1">
        {dates.map((date, index) => {
          const isActive = currentDayIndex === index;
          return (
            <button
              key={date.fullDate}
              ref={isActive ? activeChipRef : null}
              type="button"
              onClick={() => onSelectDate(date.fullDate)}
              className={`flex-shrink-0 flex flex-col items-center justify-center w-14 h-16 rounded-xl transition-all duration-300 border-2 shadow-sm ${
                isActive
                  ? 'bg-orange-400 text-white border-orange-400 transform -translate-y-1 shadow-orange-200'
                  : 'bg-white text-gray-400 border-slate-100 hover:border-orange-200'
              }`}
            >
              <span className="text-[10px] opacity-90">{date.weekday}</span>
              <span className="text-xl font-bold">{date.dayDisplay}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
}
