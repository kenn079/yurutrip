import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CURRENCY_MAP,
  CURRENCY_OPTIONS,
  CurrencyCode,
  TRANSLATE_LANG_OPTIONS,
  TranslateLang,
  Trip,
} from '../types/trip';

interface TripFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialTrip?: Trip | null;
  onSubmit: (data: {
    title: string;
    startDate: string;
    endDate: string;
    currency: CurrencyCode;
    exchangeRate: number;
    translateLang: TranslateLang;
  }) => void;
  onClose: () => void;
}

export function TripFormModal({
  open,
  mode,
  initialTrip,
  onSubmit,
  onClose,
}: TripFormModalProps) {
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState('2026-07-10');
  const [endDate, setEndDate] = useState('2026-07-14');
  const [currency, setCurrency] = useState<CurrencyCode>('JPY');
  const [exchangeRate, setExchangeRate] = useState<number>(0.22);
  const [translateLang, setTranslateLang] = useState<TranslateLang>('ja');

  useEffect(() => {
    if (open) {
      if (mode === 'edit' && initialTrip) {
        setTitle(initialTrip.title);
        setStartDate(initialTrip.startDate);
        setEndDate(initialTrip.endDate);
        setCurrency(initialTrip.currency);
        setExchangeRate(initialTrip.exchangeRate);
        setTranslateLang(initialTrip.translateLang);
      } else {
        setTitle('');
        setStartDate('2026-07-10');
        setEndDate('2026-07-14');
        setCurrency('JPY');
        setExchangeRate(0.22);
        setTranslateLang('ja');
      }
    }
  }, [open, mode, initialTrip]);

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
    const meta = CURRENCY_MAP[nextCurrency];
    setExchangeRate(meta.defaultRate);
    setTranslateLang(meta.suggestedLang);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSubmit({
      title: title.trim(),
      startDate,
      endDate: endDate < startDate ? startDate : endDate,
      currency,
      exchangeRate: currency === 'TWD' ? 1 : Number(exchangeRate) || CURRENCY_MAP[currency].defaultRate,
      translateLang,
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
          className="fixed inset-0 bg-slate-800/40 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center sm:p-4"
          onClick={onClose}
        >
          <motion.form
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 50, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleFormSubmit}
            className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-sm p-6 shadow-2xl border-t-4 border-orange-300"
          >
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2">
                <span className="text-orange-400">△</span>
                {mode === 'edit' ? '編輯行程設定' : '新增旅遊行程'}
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="text-slate-300 hover:text-slate-500 bg-slate-100 w-8 h-8 rounded-full flex items-center justify-center"
              >
                <i className="fa-solid fa-times text-sm" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">行程名稱</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：北海道露營團"
                  required
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm font-bold outline-none focus:border-orange-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    出發日期
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStartDate(val);
                      if (endDate < val) setEndDate(val);
                    }}
                    required
                    className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-orange-400"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    回程日期
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                    className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-orange-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    主要幣別
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
                    className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-orange-400"
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    翻譯按鈕語言
                  </label>
                  <select
                    value={translateLang}
                    onChange={(e) => setTranslateLang(e.target.value as TranslateLang)}
                    className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-orange-400"
                  >
                    {TRANSLATE_LANG_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {currency !== 'TWD' && (
                <div>
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    預設匯率（1 {currency} = ? TWD）
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.0001"
                    value={exchangeRate}
                    onChange={(e) => setExchangeRate(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-mono font-bold text-orange-500 outline-none focus:border-orange-400"
                  />
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-7">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 rounded-xl bg-slate-100 text-slate-500 font-bold text-sm hover:bg-slate-200"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-xl bg-orange-400 text-white font-bold text-sm shadow-lg shadow-orange-200 active:scale-[0.98] transition-all"
              >
                <i className="fa-solid fa-check mr-1.5" />
                {mode === 'edit' ? '儲存設定' : '建立行程'}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
