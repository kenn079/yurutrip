import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ITINERARY_CATEGORIES, ItineraryCategory, ItineraryItem } from '../types/trip';
import { TripDateInfo } from '../utils/date';

interface ItineraryModalProps {
  open: boolean;
  initialItem: ItineraryItem | null;
  dates?: TripDateInfo[];
  selectedDate?: string;
  onSave: (item: Omit<ItineraryItem, 'id'> & { id?: string; targetDate?: string }) => void;
  onClose: () => void;
}

export function ItineraryModal({
  open,
  initialItem,
  dates,
  selectedDate,
  onSave,
  onClose,
}: ItineraryModalProps) {
  const [time, setTime] = useState('10:00');
  const [category, setCategory] = useState<ItineraryCategory>('景點');
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [chosenDate, setChosenDate] = useState(selectedDate ?? '');
  const submittingRef = useRef(false);

  useEffect(() => {
    if (open) {
      submittingRef.current = false;
      setChosenDate(selectedDate ?? '');
      if (initialItem) {
        setTime(initialItem.time);
        setCategory(initialItem.category);
        setLocation(initialItem.location);
        setNote(initialItem.note);
      } else {
        setTime('10:00');
        setCategory('景點');
        setLocation('');
        setNote('');
      }
    }
  }, [open, initialItem, selectedDate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.trim() || !open || submittingRef.current) return;
    submittingRef.current = true;
    onSave({
      id: initialItem?.id,
      time: time || '10:00',
      category,
      location: location.trim(),
      note: note.trim(),
      ...(chosenDate ? { targetDate: chosenDate } : {}),
    });
    onClose();
  };

  const showDatePicker = Boolean(dates && dates.length > 1 && selectedDate);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-slate-800/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4"
          onClick={onClose}
        >
          <motion.form
            initial={{ y: 48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 48, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-sm p-6 shadow-2xl border-t-4 border-orange-300"
          >
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-black text-slate-800 tracking-wide flex items-center">
                <span className="text-orange-400 mr-2">△</span>
                {initialItem ? '編輯行程' : '新增行程'}
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="text-slate-300 hover:text-slate-500 bg-slate-100 w-8 h-8 rounded-full flex items-center justify-center transition-colors"
              >
                <i className="fa-solid fa-times text-sm" />
              </button>
            </div>

            <div className="space-y-4">
              {showDatePicker && dates && (
                <div>
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">日期</label>
                  <div className="relative">
                    <select
                      aria-label="行程日期"
                      value={chosenDate}
                      onChange={(e) => setChosenDate(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl outline-none text-sm appearance-none focus:border-orange-400 transition-colors shadow-sm font-bold text-slate-700"
                    >
                      {dates.map((d, idx) => (
                        <option key={d.fullDate} value={d.fullDate}>
                          Day {idx + 1} · {d.dayDisplay} ({d.weekday})
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-500">
                      <i className="fa-solid fa-chevron-down text-xs" />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-2.5 w-full">
                <div className="w-[44%] min-w-0">
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">時間</label>
                  <input
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    type="time"
                    className="w-full min-w-0 bg-slate-50 border border-slate-200 p-3 rounded-xl outline-none text-sm focus:border-orange-400 transition-colors shadow-sm font-bold text-slate-700"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">分類</label>
                  <div className="relative">
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as ItineraryCategory)}
                      className="w-full min-w-0 bg-slate-50 border border-slate-200 p-3 pr-8 rounded-xl outline-none text-sm appearance-none focus:border-orange-400 transition-colors shadow-sm font-bold text-slate-700"
                    >
                      {ITINERARY_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.emoji} {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-500">
                      <i className="fa-solid fa-chevron-down text-xs" />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                  地點 / 名稱
                </label>
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  type="text"
                  placeholder="例如：本栖湖"
                  required
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl outline-none text-sm focus:border-orange-400 transition-colors shadow-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">備註</label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="備註..."
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl outline-none h-24 resize-none text-sm focus:border-orange-400 transition-colors shadow-sm"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-7">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3.5 rounded-xl bg-slate-100 text-slate-500 font-bold hover:bg-slate-200 transition-colors"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 py-3.5 rounded-xl bg-orange-400 text-white font-bold shadow-lg shadow-orange-200 active:scale-[0.98] transition-all flex items-center justify-center"
              >
                <i className="fa-solid fa-check mr-2" />
                {initialItem ? '儲存' : '新增'}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
