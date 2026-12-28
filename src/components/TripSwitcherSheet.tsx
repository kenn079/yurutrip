import { useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Trip } from '../types/trip';
import { formatDateRange, formatLocalDate, generateTripDates } from '../utils/date';
import { exportTripsToJson, parseImportedTrips } from '../utils/storage';

interface TripSwitcherSheetProps {
  open: boolean;
  trips: Trip[];
  activeTripId: string;
  onSelectTrip: (tripId: string) => void;
  onOpenCreateTrip: () => void;
  onOpenEditActiveTrip: () => void;
  onDuplicateTrip: (tripId: string) => void;
  onDeleteTrip: (tripId: string) => void;
  onImportTrips: (trips: Trip[]) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

export function TripSwitcherSheet({
  open,
  trips,
  activeTripId,
  onSelectTrip,
  onOpenCreateTrip,
  onOpenEditActiveTrip,
  onDuplicateTrip,
  onDeleteTrip,
  onImportTrips,
  onToast,
  onClose,
}: TripSwitcherSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExport = () => {
    const json = exportTripsToJson(trips);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yuru-camp-trips-${formatLocalDate(new Date())}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('已匯出全部行程備份', 'success');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = parseImportedTrips(String(reader.result));
        onImportTrips(imported);
        onClose();
      } catch (err) {
        onToast(err instanceof Error ? err.message : '匯入失敗', 'error');
      } finally {
        e.target.value = '';
      }
    };
    reader.onerror = () => {
      onToast('讀取檔案失敗，請重試', 'error');
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-slate-800/40 backdrop-blur-sm z-50 flex items-end justify-center"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-label="我的行程清單"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-campBg w-full max-w-lg rounded-t-3xl p-5 pb-safe shadow-2xl border-t-4 border-orange-300 max-h-[85dvh] flex flex-col"
          >
            <div className="w-10 h-1 bg-orange-200 rounded-full mx-auto mb-4" />

            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-lg font-black text-slate-700 flex items-center gap-1.5">
                  <span className="text-orange-400">△</span> 我的行程清單
                </h2>
                <p className="text-[11px] text-slate-400">
                  下次開啟網站會自動記憶並直接進入你選擇的行程
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-slate-600 flex items-center justify-center"
              >
                <i className="fa-solid fa-times text-sm" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-2.5 pr-0.5 scrollbar-hide flex-1">
              {trips.map((t) => {
                const isActive = t.id === activeTripId;
                const daysCount = generateTripDates(t.startDate, t.endDate).length;
                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl p-3.5 border-2 transition-all bg-white shadow-sm ${
                      isActive
                        ? 'border-orange-400 ring-2 ring-orange-100'
                        : 'border-slate-100 hover:border-orange-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTrip(t.id);
                          onClose();
                        }}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-black text-slate-700 text-base truncate">
                            {t.title}
                          </h3>
                          {isActive && (
                            <span className="text-[10px] font-bold bg-orange-400 text-white px-2 py-0.5 rounded-full flex-none">
                              目前
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-orange-400 font-bold mt-0.5">
                          {formatDateRange(t.startDate, t.endDate)} · {daysCount} 天
                        </p>
                        <div className="flex items-center gap-2 mt-1.5 text-[10px] text-slate-400 font-bold">
                          <span>
                            <i className="fa-solid fa-user-group mr-1 text-blue-300" />
                            {t.members.length} 人
                          </span>
                          <span>
                            <i className="fa-solid fa-coins mr-1 text-orange-300" />
                            {t.currency}
                          </span>
                          {t.memberUids.length > 0 && (
                            <span className="text-emerald-500">
                              <i className="fa-solid fa-cloud mr-0.5" /> 雲端
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex flex-col gap-1.5 flex-none">
                        <button
                          type="button"
                          onClick={() => onDuplicateTrip(t.id)}
                          aria-label="複製行程"
                          className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-100 text-slate-400 hover:text-blue-500 text-xs flex items-center justify-center"
                          title="複製行程"
                        >
                          <i className="fa-regular fa-clone" />
                        </button>
                        {trips.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteTrip(t.id)}
                            aria-label="刪除行程"
                            className="w-7 h-7 rounded-lg bg-red-50 border border-red-100 text-red-400 hover:bg-red-100 text-xs flex items-center justify-center"
                            title="刪除行程"
                          >
                            <i className="fa-solid fa-trash" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-orange-100 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCreateTrip();
                }}
                className="w-full py-3 rounded-2xl bg-orange-400 text-white font-bold text-sm shadow-md shadow-orange-200 hover:bg-orange-500 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                <i className="fa-solid fa-plus" /> 新增行程
              </button>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenEditActiveTrip();
                  }}
                  className="py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:border-orange-200"
                >
                  <i className="fa-solid fa-gear mr-1 text-orange-400" /> 設定目前
                </button>
                <button
                  type="button"
                  onClick={handleExport}
                  className="py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:border-blue-200"
                >
                  <i className="fa-solid fa-download mr-1 text-blue-400" /> 匯出備份
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:border-emerald-200"
                >
                  <i className="fa-solid fa-upload mr-1 text-emerald-400" /> 匯入備份
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={handleImportFile}
                />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
