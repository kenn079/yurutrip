import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CURRENCY_MAP,
  CURRENCY_OPTIONS,
  CurrencyCode,
  TRANSLATE_LANG_OPTIONS,
  TranslateLang,
  Trip,
  UserProfile,
} from '../types/trip';
import { diffDays, getDefaultTripDateRange } from '../utils/date';

interface TripFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialTrip?: Trip | null;
  isCloudMode?: boolean;
  userProfile?: UserProfile | null;
  authError?: string | null;
  isSigningIn?: boolean;
  isInAppBrowserEnv?: boolean;
  onClearAuthError?: () => void;
  onSignInGoogle?: () => void;
  onSignInGoogleRedirect?: () => void;
  onSignOutGoogle?: () => void;
  onUploadLocalTrips?: () => void;
  onToast?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onSubmit: (data: {
    title: string;
    startDate: string;
    endDate: string;
    currency: CurrencyCode;
    exchangeRate: number;
    translateLang: TranslateLang;
    shiftDates?: boolean;
  }) => void;
  onClose: () => void;
}

export function TripFormModal({
  open,
  mode,
  initialTrip,
  isCloudMode = false,
  userProfile = null,
  authError = null,
  isSigningIn = false,
  isInAppBrowserEnv = false,
  onClearAuthError,
  onSignInGoogle,
  onSignInGoogleRedirect,
  onSignOutGoogle,
  onUploadLocalTrips,
  onToast,
  onSubmit,
  onClose,
}: TripFormModalProps) {
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(() => getDefaultTripDateRange(5).startDate);
  const [endDate, setEndDate] = useState(() => getDefaultTripDateRange(5).endDate);
  const [currency, setCurrency] = useState<CurrencyCode>('JPY');
  const [exchangeRateStr, setExchangeRateStr] = useState<string>('0.22');
  const [translateLang, setTranslateLang] = useState<TranslateLang>('ja');
  const [shiftDates, setShiftDates] = useState(true);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (open) {
      submittingRef.current = false;
      setAccountMenuOpen(false);
      setShiftDates(true);
      if (mode === 'edit' && initialTrip) {
        setTitle(initialTrip.title);
        setStartDate(initialTrip.startDate);
        setEndDate(initialTrip.endDate);
        setCurrency(initialTrip.currency);
        setExchangeRateStr(String(initialTrip.exchangeRate));
        setTranslateLang(initialTrip.translateLang);
      } else {
        const defaults = getDefaultTripDateRange(5);
        setTitle('');
        setStartDate(defaults.startDate);
        setEndDate(defaults.endDate);
        setCurrency('JPY');
        setExchangeRateStr('0.22');
        setTranslateLang('ja');
      }
    }
  }, [open, mode, initialTrip]);

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast?.(`已複製${label}`, 'success');
    } catch {
      onToast?.('複製失敗，請手動選取', 'error');
    }
  };

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
    const meta = CURRENCY_MAP[nextCurrency];
    setExchangeRateStr(String(meta.defaultRate));
    setTranslateLang(meta.suggestedLang);
  };

  const hasDatedItems = Boolean(
    mode === 'edit' &&
      initialTrip &&
      (Object.values(initialTrip.itinerary || {}).some((list) => list.length > 0) ||
        (initialTrip.flights?.length ?? 0) > 0 ||
        (initialTrip.lodgings?.length ?? 0) > 0 ||
        (initialTrip.expenses?.length ?? 0) > 0)
  );
  const startDateDelta =
    mode === 'edit' && initialTrip ? diffDays(initialTrip.startDate, startDate) : 0;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startDate || !endDate || !open || submittingRef.current) return;
    submittingRef.current = true;
    const parsedRate = Number(exchangeRateStr);
    onSubmit({
      title: title.trim(),
      startDate,
      endDate: endDate < startDate ? startDate : endDate,
      currency,
      exchangeRate:
        currency === 'TWD'
          ? 1
          : Number.isFinite(parsedRate) && parsedRate > 0
            ? parsedRate
            : CURRENCY_MAP[currency].defaultRate,
      translateLang,
      shiftDates: hasDatedItems && startDateDelta !== 0 ? shiftDates : false,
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
            className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-sm p-6 shadow-2xl border-t-4 border-orange-300 max-h-[88dvh] overflow-y-auto"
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
                <div className="min-w-0">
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
                    className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-orange-400"
                  />
                </div>
                <div className="min-w-0">
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    回程日期
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                    className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-orange-400"
                  />
                </div>
              </div>

              {hasDatedItems && startDateDelta !== 0 && (
                <label className="flex items-start gap-2 bg-amber-50 border border-orange-200 rounded-xl px-3 py-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shiftDates}
                    onChange={(e) => setShiftDates(e.target.checked)}
                    className="mt-0.5 accent-orange-400"
                  />
                  <span className="font-bold leading-snug">
                    同步平移行程、航班、住宿與記帳日期（{startDateDelta > 0 ? `+${startDateDelta}` : startDateDelta} 天）
                  </span>
                </label>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    主要幣別
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
                    className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-orange-400"
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="text-xs font-bold text-slate-400 ml-1 mb-1 block">
                    翻譯按鈕語言
                  </label>
                  <select
                    value={translateLang}
                    onChange={(e) => setTranslateLang(e.target.value as TranslateLang)}
                    className="w-full min-w-0 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-orange-400"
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
                    value={exchangeRateStr}
                    onChange={(e) => setExchangeRateStr(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm font-mono font-bold text-orange-500 outline-none focus:border-orange-400"
                  />
                </div>
              )}

              {mode === 'edit' && (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-600 flex items-center gap-2">
                      <i className="fa-brands fa-google text-blue-500" />
                      Google 帳號同步
                    </span>

                    {isCloudMode && userProfile ? (
                      <button
                        type="button"
                        aria-label="已登入 Google 帳號"
                        title="已登入 Google 帳號，點擊管理"
                        onClick={() => setAccountMenuOpen((prev) => !prev)}
                        className="relative w-9 h-9 rounded-full flex items-center justify-center ring-2 ring-emerald-200 hover:ring-emerald-300 transition-all active:scale-95"
                      >
                        {userProfile.photoURL ? (
                          <img
                            src={userProfile.photoURL}
                            alt={userProfile.displayName}
                            className="w-9 h-9 rounded-full object-cover"
                          />
                        ) : (
                          <span className="w-9 h-9 rounded-full bg-rinBlue text-white text-sm flex items-center justify-center">
                            <i className="fa-solid fa-user-check" aria-hidden="true" />
                          </span>
                        )}
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 text-white text-[8px] flex items-center justify-center ring-2 ring-white"
                        >
                          <i className="fa-solid fa-check" />
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isSigningIn}
                        onClick={() => onSignInGoogle?.()}
                        className="px-4 py-1.5 rounded-full bg-rinBlue text-white text-xs font-bold shadow-sm shadow-blue-200 hover:bg-blue-600 active:scale-95 disabled:opacity-60 flex items-center gap-1.5 transition-all"
                      >
                        {isSigningIn && (
                          <i className="fa-solid fa-spinner fa-spin text-[10px]" aria-hidden="true" />
                        )}
                        登入
                      </button>
                    )}
                  </div>

                  {isCloudMode && userProfile && accountMenuOpen && (
                    <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-3 space-y-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="font-black text-slate-700 truncate">
                          {userProfile.displayName}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">{userProfile.email}</p>
                      </div>

                      <div className="flex items-center justify-between bg-amber-50 border border-orange-200 rounded-xl px-2.5 py-1.5">
                        <div>
                          <p className="text-[9px] font-bold text-orange-400">好友代碼</p>
                          <p className="text-xs font-black font-mono text-orange-600 tracking-wider">
                            {userProfile.friendCode}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(userProfile.friendCode, '好友代碼')}
                          className="px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-orange-500 text-[11px] font-bold hover:bg-orange-50"
                        >
                          複製
                        </button>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onUploadLocalTrips?.()}
                          className="flex-1 py-2 rounded-xl bg-white border border-blue-200 text-blue-600 font-bold text-[11px] hover:bg-blue-50 transition-colors"
                        >
                          <i className="fa-solid fa-cloud-arrow-up mr-1" /> 同步本機行程
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            onSignOutGoogle?.();
                          }}
                          className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-500 font-bold text-[11px] hover:text-red-500 hover:border-red-200 transition-colors"
                        >
                          登出
                        </button>
                      </div>
                    </div>
                  )}

                  {(!isCloudMode || !userProfile) && isInAppBrowserEnv && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-[11px] text-amber-800 space-y-1.5">
                      <p className="font-bold leading-relaxed">
                        <i className="fa-solid fa-triangle-exclamation mr-1 text-amber-500" />
                        App 內建瀏覽器會封鎖 Google 登入，請改用 Safari / Chrome 開啟。
                      </p>
                      <button
                        type="button"
                        onClick={() => handleCopyText(window.location.href, '網址')}
                        className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-700 font-bold text-[10px]"
                      >
                        <i className="fa-regular fa-copy mr-1" /> 複製網址
                      </button>
                    </div>
                  )}

                  {(!isCloudMode || !userProfile) && authError && (
                    <div className="bg-red-50 border border-red-200 rounded-xl p-2.5 text-[11px] text-red-700 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="leading-relaxed font-medium break-words flex-1">{authError}</p>
                        <button
                          type="button"
                          onClick={() => onClearAuthError?.()}
                          aria-label="關閉錯誤訊息"
                          className="text-red-400 hover:text-red-600 flex-none px-0.5"
                        >
                          <i className="fa-solid fa-times" />
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={isSigningIn}
                        onClick={() => onSignInGoogleRedirect?.()}
                        className="text-[10px] font-bold text-blue-600 hover:underline disabled:opacity-60"
                      >
                        改用轉址方式登入
                      </button>
                    </div>
                  )}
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
