import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FlightInfo, LodgingInfo } from '../types/trip';
import { shiftDateString } from '../utils/date';

const LODGING_TYPES = ['飯店', '民宿', '露營場', '溫泉旅館', '青旅'] as const;

interface TravelCardModalProps {
  open: boolean;
  defaultDate: string;
  initialFlight: FlightInfo | null;
  initialLodging: LodgingInfo | null;
  onSaveFlight: (flight: Omit<FlightInfo, 'id'> & { id?: string }) => void;
  onDeleteFlight?: (flightId: string) => void;
  onSaveLodging: (lodging: Omit<LodgingInfo, 'id'> & { id?: string }) => void;
  onDeleteLodging?: (lodgingId: string) => void;
  onClose: () => void;
}

export function TravelCardModal({
  open,
  defaultDate,
  initialFlight,
  initialLodging,
  onSaveFlight,
  onDeleteFlight,
  onSaveLodging,
  onDeleteLodging,
  onClose,
}: TravelCardModalProps) {
  const isEditing = Boolean(initialFlight || initialLodging);
  const [cardType, setCardType] = useState<'flight' | 'lodging'>('flight');

  // 航班欄位
  const [flDate, setFlDate] = useState(defaultDate);
  const [flType, setFlType] = useState('去程');
  const [flightNumber, setFlightNumber] = useState('');
  const [from, setFrom] = useState('TPE');
  const [to, setTo] = useState('KIX');
  const [dep, setDep] = useState('10:00');
  const [arr, setArr] = useState('13:45');

  // 住宿欄位
  const [lgName, setLgName] = useState('');
  const [lgType, setLgType] = useState<string>('飯店');
  const [checkInDate, setCheckInDate] = useState(defaultDate);
  const [checkOutDate, setCheckOutDate] = useState(() => shiftDateString(defaultDate, 1));
  const [checkInTime, setCheckInTime] = useState('15:00');
  const [checkOutTime, setCheckOutTime] = useState('11:00');
  const [address, setAddress] = useState('');
  const [confirmationCode, setConfirmationCode] = useState('');

  const submittingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    submittingRef.current = false;

    if (initialLodging) {
      setCardType('lodging');
      setLgName(initialLodging.name);
      setLgType(initialLodging.type);
      setCheckInDate(initialLodging.checkInDate);
      setCheckOutDate(initialLodging.checkOutDate);
      setCheckInTime(initialLodging.checkInTime);
      setCheckOutTime(initialLodging.checkOutTime);
      setAddress(initialLodging.address || '');
      setConfirmationCode(initialLodging.confirmationCode || '');
    } else if (initialFlight) {
      setCardType('flight');
      setFlDate(initialFlight.date);
      setFlType(initialFlight.type);
      setFlightNumber(initialFlight.flightNumber || '');
      setFrom(initialFlight.from);
      setTo(initialFlight.to);
      setDep(initialFlight.dep);
      setArr(initialFlight.arr);
    } else {
      setCardType('flight');
      setFlDate(defaultDate);
      setFlType('去程');
      setFlightNumber('');
      setFrom('TPE');
      setTo('KIX');
      setDep('10:00');
      setArr('13:45');

      setLgName('');
      setLgType('飯店');
      setCheckInDate(defaultDate);
      setCheckOutDate(shiftDateString(defaultDate, 1));
      setCheckInTime('15:00');
      setCheckOutTime('11:00');
      setAddress('');
      setConfirmationCode('');
    }
  }, [open, initialFlight, initialLodging, defaultDate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!open || submittingRef.current) return;

    if (cardType === 'flight') {
      if (!flDate || !from.trim() || !to.trim()) return;
      submittingRef.current = true;
      onSaveFlight({
        id: initialFlight?.id,
        date: flDate,
        type: flType.trim() || '去程',
        flightNumber: flightNumber.trim() || undefined,
        from: from.trim().toUpperCase(),
        to: to.trim().toUpperCase(),
        dep,
        arr,
      });
      onClose();
      return;
    }

    if (!lgName.trim() || !checkInDate || !checkOutDate) return;
    submittingRef.current = true;
    onSaveLodging({
      id: initialLodging?.id,
      name: lgName.trim(),
      type: lgType.trim() || '飯店',
      checkInDate,
      checkOutDate: checkOutDate < checkInDate ? checkInDate : checkOutDate,
      checkInTime: checkInTime || '15:00',
      checkOutTime: checkOutTime || '11:00',
      address: address.trim() || undefined,
      confirmationCode: confirmationCode.trim() || undefined,
    });
    onClose();
  };

  const isFlight = cardType === 'flight';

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
            className={`bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-sm p-6 shadow-2xl border-t-4 max-h-[88dvh] overflow-y-auto scrollbar-hide ${
              isFlight ? 'border-blue-300' : 'border-emerald-300'
            }`}
          >
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2">
                <i
                  className={`fa-solid ${
                    isFlight ? 'fa-paper-plane text-blue-400' : 'fa-bed text-emerald-500'
                  }`}
                />
                {isEditing
                  ? isFlight
                    ? '編輯航班卡'
                    : '編輯住宿卡'
                  : '新增旅途卡片'}
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="text-slate-300 hover:text-slate-500 bg-slate-100 w-8 h-8 rounded-full flex items-center justify-center"
              >
                <i className="fa-solid fa-times text-sm" />
              </button>
            </div>

            {!isEditing && (
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-2xl mb-4">
                <button
                  type="button"
                  onClick={() => setCardType('flight')}
                  className={`py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                    isFlight
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-400 hover:text-blue-500'
                  }`}
                >
                  <span aria-hidden="true">✈️</span> 航班卡
                </button>
                <button
                  type="button"
                  onClick={() => setCardType('lodging')}
                  className={`py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                    !isFlight
                      ? 'bg-white text-emerald-600 shadow-sm'
                      : 'text-slate-400 hover:text-emerald-500'
                  }`}
                >
                  <span aria-hidden="true">🏨</span> 住宿卡
                </button>
              </div>
            )}

            {isFlight ? (
              <div className="space-y-3.5">
                <div className="flex gap-2.5 w-full">
                  <div className="flex-1 min-w-0">
                    <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">日期</label>
                    <input
                      type="date"
                      value={flDate}
                      onChange={(e) => setFlDate(e.target.value)}
                      required
                      className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-blue-400"
                    />
                  </div>
                  <div className="w-24 flex-none min-w-0">
                    <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">標籤</label>
                    <select
                      value={flType}
                      onChange={(e) => setFlType(e.target.value)}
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
            ) : (
              <div className="space-y-3.5">
                <div>
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    住宿名稱
                  </label>
                  <input
                    type="text"
                    value={lgName}
                    onChange={(e) => setLgName(e.target.value)}
                    placeholder="例如：本栖湖浩庵露營場 / 河口湖飯店"
                    required
                    className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-bold outline-none focus:border-emerald-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="min-w-0">
                    <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">類型</label>
                    <select
                      value={lgType}
                      onChange={(e) => setLgType(e.target.value)}
                      className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-emerald-400"
                    >
                      {LODGING_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                      訂房代號（選填）
                    </label>
                    <input
                      type="text"
                      value={confirmationCode}
                      onChange={(e) => setConfirmationCode(e.target.value)}
                      placeholder="例如：CAMP-204"
                      className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-mono outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="min-w-0">
                    <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                      入住日期
                    </label>
                    <input
                      type="date"
                      value={checkInDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCheckInDate(val);
                        if (checkOutDate < val) setCheckOutDate(val);
                      }}
                      required
                      className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                      退房日期
                    </label>
                    <input
                      type="date"
                      value={checkOutDate}
                      min={checkInDate}
                      onChange={(e) => setCheckOutDate(e.target.value)}
                      required
                      className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="min-w-0">
                    <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                      入住時間
                    </label>
                    <input
                      type="time"
                      value={checkInTime}
                      onChange={(e) => setCheckInTime(e.target.value)}
                      required
                      className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-bold text-center outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                      退房時間
                    </label>
                    <input
                      type="time"
                      value={checkOutTime}
                      onChange={(e) => setCheckOutTime(e.target.value)}
                      required
                      className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-bold text-center outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    地址或地標（選填，供一鍵導航）
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="例如：山梨縣南都留郡富士河口湖町..."
                    className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm outline-none focus:border-emerald-400"
                  />
                </div>
              </div>
            )}

            <div className="flex gap-2.5 mt-6">
              {initialFlight && isFlight && onDeleteFlight && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteFlight(initialFlight.id);
                    onClose();
                  }}
                  aria-label="刪除航班卡"
                  className="px-4 py-3 rounded-xl bg-red-50 text-red-400 border border-red-100 font-bold text-sm hover:bg-red-100 transition-colors"
                >
                  <i className="fa-solid fa-trash" />
                </button>
              )}
              {initialLodging && !isFlight && onDeleteLodging && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteLodging(initialLodging.id);
                    onClose();
                  }}
                  aria-label="刪除住宿卡"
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
                className={`flex-1 py-3 rounded-xl text-white font-bold text-sm shadow-lg active:scale-[0.98] transition-all ${
                  isFlight
                    ? 'bg-blue-500 shadow-blue-200 hover:bg-blue-600'
                    : 'bg-emerald-500 shadow-emerald-200 hover:bg-emerald-600'
                }`}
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
