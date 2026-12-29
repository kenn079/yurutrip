import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FlightInfo } from '../types/trip';

interface FlightModalProps {
  open: boolean;
  defaultDate: string;
  initialFlight: FlightInfo | null;
  onSave: (flight: Omit<FlightInfo, 'id'> & { id?: string }) => void;
  onDelete?: (flightId: string) => void;
  onClose: () => void;
}

export function FlightModal({
  open,
  defaultDate,
  initialFlight,
  onSave,
  onDelete,
  onClose,
}: FlightModalProps) {
  const [date, setDate] = useState(defaultDate);
  const [type, setType] = useState('去程');
  const [flightNumber, setFlightNumber] = useState('');
  const [from, setFrom] = useState('TPE');
  const [to, setTo] = useState('NRT');
  const [dep, setDep] = useState('09:00');
  const [arr, setArr] = useState('13:20');
  const submittingRef = useRef(false);

  useEffect(() => {
    if (open) {
      submittingRef.current = false;
      if (initialFlight) {
        setDate(initialFlight.date);
        setType(initialFlight.type);
        setFlightNumber(initialFlight.flightNumber || '');
        setFrom(initialFlight.from);
        setTo(initialFlight.to);
        setDep(initialFlight.dep);
        setArr(initialFlight.arr);
      } else {
        setDate(defaultDate);
        setType('去程');
        setFlightNumber('');
        setFrom('TPE');
        setTo('KIX');
        setDep('10:00');
        setArr('13:45');
      }
    }
  }, [open, initialFlight, defaultDate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !from.trim() || !to.trim() || !open || submittingRef.current) return;
    submittingRef.current = true;
    onSave({
      id: initialFlight?.id,
      date,
      type: type.trim() || '去程',
      flightNumber: flightNumber.trim() || undefined,
      from: from.trim().toUpperCase(),
      to: to.trim().toUpperCase(),
      dep,
      arr,
    });
    onClose();
  };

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
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-sm p-6 shadow-2xl border-t-4 border-blue-300"
          >
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2">
                <i className="fa-solid fa-paper-plane text-blue-400" />
                {initialFlight ? '編輯航班卡' : '新增航班卡'}
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="text-slate-300 hover:text-slate-500 bg-slate-100 w-8 h-8 rounded-full flex items-center justify-center"
              >
                <i className="fa-solid fa-times text-sm" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div className="flex gap-2.5 w-full">
                <div className="flex-1 min-w-0">
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">日期</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-blue-400"
                  />
                </div>
                <div className="w-24 flex-none min-w-0">
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">標籤</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-blue-400"
                  >
                    <option value="去程">去程</option>
                    <option value="回程">回程</option>
                    <option value="轉機">轉機</option>
                    <option value="內陸">內陸</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                  航班代號（選填）
                </label>
                <input
                  type="text"
                  value={flightNumber}
                  onChange={(e) => setFlightNumber(e.target.value)}
                  placeholder="例如：BR132 / IT280"
                  className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-mono outline-none focus:border-blue-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0">
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    出發機場
                  </label>
                  <input
                    type="text"
                    value={from}
                    onChange={(e) => setFrom(e.target.value.toUpperCase())}
                    maxLength={5}
                    placeholder="KHH"
                    required
                    className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-black uppercase tracking-wider text-center outline-none focus:border-blue-400"
                  />
                </div>
                <div className="min-w-0">
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    抵達機場
                  </label>
                  <input
                    type="text"
                    value={to}
                    onChange={(e) => setTo(e.target.value.toUpperCase())}
                    maxLength={5}
                    placeholder="KIX"
                    required
                    className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-black uppercase tracking-wider text-center outline-none focus:border-blue-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0">
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    起飛時間
                  </label>
                  <input
                    type="time"
                    value={dep}
                    onChange={(e) => setDep(e.target.value)}
                    required
                    className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-bold text-center outline-none focus:border-blue-400"
                  />
                </div>
                <div className="min-w-0">
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    抵達時間
                  </label>
                  <input
                    type="time"
                    value={arr}
                    onChange={(e) => setArr(e.target.value)}
                    required
                    className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-bold text-center outline-none focus:border-blue-400"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-2.5 mt-6">
              {initialFlight && onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(initialFlight.id);
                    onClose();
                  }}
                  className="px-4 py-3 rounded-xl bg-red-50 text-red-400 border border-red-100 font-bold text-sm hover:bg-red-100 transition-colors"
                >
                  <i className="fa-solid fa-trash" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 rounded-xl bg-slate-100 text-slate-500 font-bold text-sm hover:bg-slate-200"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-xl bg-blue-500 text-white font-bold text-sm shadow-lg shadow-blue-200 active:scale-[0.98] transition-all"
              >
                <i className="fa-solid fa-check mr-1.5" /> 儲存
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
