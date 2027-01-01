import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CURRENCY_MAP,
  CURRENCY_OPTIONS,
  CurrencyCode,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  ExpenseRecord,
  getCurrencySymbol,
  getExpenseEmoji,
  Trip,
} from '../types/trip';
import { formatShortDate, generateTripDates } from '../utils/date';
import {
  calculateSettlement,
  calculateTripTotals,
  formatSettlementShareText,
  toTWD,
} from '../utils/settlement';
import { ExpenseStatsModal } from './ExpenseStatsModal';
import { AllSettledIllustration, EmptyExpensesIllustration } from './EmptyIllustrations';

export interface ExpenseDraft {
  id: number;
  title: string;
  category: ExpenseCategory;
}

interface MoneyTabProps {
  trip: Trip;
  selectedDate: string;
  expenseDraft?: ExpenseDraft | null;
  onConsumeDraft?: () => void;
  onUpdateExchangeRate: (rate: number) => void;
  onUpdateCustomRate?: (code: CurrencyCode, rate: number) => void;
  onUpdateBudget?: (budgetTWD: number | null) => void;
  onSaveExpense: (expense: Omit<ExpenseRecord, 'id' | 'createdAt'> & { id?: string }) => void;
  onDeleteExpense: (expenseId: string) => void;
  onMarkTransferSettled: (fromId: string, toId: string, amountTWD: number) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function MoneyTab({
  trip,
  selectedDate,
  expenseDraft,
  onConsumeDraft,
  onUpdateExchangeRate,
  onUpdateCustomRate,
  onUpdateBudget,
  onSaveExpense,
  onDeleteExpense,
  onMarkTransferSettled,
  onToast,
}: MoneyTabProps) {
  const [subTab, setSubTab] = useState<'records' | 'settlement'>('records');
  const [listFilter, setListFilter] = useState<'day' | 'all'>('day');
  const [statsModalOpen, setStatsModalOpen] = useState(false);

  // 匯率輸入字串狀態（避免輸入小數時被立即轉回數字）
  const [rateInput, setRateInput] = useState<string>(String(trip.exchangeRate));
  const rateFocusedRef = useRef<boolean>(false);
  const [secondaryRateInputs, setSecondaryRateInputs] = useState<Record<string, string>>({});
  const focusedSecondaryRef = useRef<string | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const prevMemberIdsRef = useRef<string[]>(trip.members.map((m) => m.id));

  const tripDates = useMemo(
    () => generateTripDates(trip.startDate, trip.endDate),
    [trip.startDate, trip.endDate]
  );

  // 記帳表單狀態
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expenseDate, setExpenseDate] = useState<string>(selectedDate);
  const [category, setCategory] = useState<ExpenseCategory>('食');
  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(trip.currency);
  const [paidBy, setPaidBy] = useState<string>(trip.members[0]?.id ?? '');
  const [splitMode, setSplitMode] = useState<'equal' | 'custom'>('equal');
  const [participants, setParticipants] = useState<string[]>(() => trip.members.map((m) => m.id));
  const [customSplits, setCustomSplits] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!rateFocusedRef.current) {
      setRateInput(String(trip.exchangeRate));
    }
  }, [trip.exchangeRate, trip.id]);

  // 當切換行程時，完整重設記帳表單（避免殘留舊行程的編輯內容）
  useEffect(() => {
    setEditingId(null);
    setExpenseDate(selectedDate);
    setCategory('食');
    setTitle('');
    setAmountStr('');
    setCurrency(trip.currency);
    setPaidBy(trip.members[0]?.id ?? '');
    setSplitMode('equal');
    const allIds = trip.members.map((m) => m.id);
    setParticipants(allIds);
    prevMemberIdsRef.current = allIds;
    setCustomSplits({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id]);

  // 非編輯狀態下跟隨頂部目前選擇的日期
  useEffect(() => {
    if (!editingId) {
      setExpenseDate(selectedDate);
    }
  }, [selectedDate, editingId]);

  // 若從行程卡點擊「記這站的花費」跳轉而來，自動帶入名稱與分類並聚焦金額欄
  useEffect(() => {
    if (!expenseDraft) return;
    setSubTab('records');
    setEditingId(null);
    setExpenseDate(selectedDate);
    setCategory(expenseDraft.category);
    setTitle(expenseDraft.title);
    setAmountStr('');
    setCurrency(trip.currency);
    onConsumeDraft?.();
    const timer = window.setTimeout(() => {
      if (formRef.current && typeof formRef.current.scrollIntoView === 'function') {
        formRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      amountInputRef.current?.focus();
    }, 50);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenseDraft]);

  // 同行程內修改主要幣別時，僅在非編輯狀態同步表單預設幣別
  useEffect(() => {
    if (!editingId) {
      setCurrency(trip.currency);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.currency]);

  // 若正在編輯的支出被其他裝置刪除，自動退出編輯並清空表單
  useEffect(() => {
    if (editingId && !trip.expenses.some((e) => e.id === editingId)) {
      setEditingId(null);
      setExpenseDate(selectedDate);
      setCategory('食');
      setTitle('');
      setAmountStr('');
      setCurrency(trip.currency);
      setPaidBy(trip.members[0]?.id ?? '');
      setSplitMode('equal');
      setParticipants(trip.members.map((m) => m.id));
      setCustomSplits({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.expenses, editingId]);

  // 當成員 ID 清單改變（包含登入後 member_me -> u_<uid> 人數未變的情況）同步付款人、分攤人與自訂分攤金額鍵值
  const memberIdsKey = trip.members.map((m) => m.id).join(',');
  useEffect(() => {
    const nextIds = trip.members.map((m) => m.id);
    const prevIds = prevMemberIdsRef.current;
    const ids = new Set(nextIds);
    const removedIds = prevIds.filter((id) => !ids.has(id));
    const addedIds = nextIds.filter((id) => !prevIds.includes(id));

    // 若恰好一進一出（例如登入綁定帳號 member_me -> u_<uid>），建立替換對照表保留分攤選取狀態
    const rebindMap = new Map<string, string>();
    if (removedIds.length === addedIds.length && removedIds.length > 0) {
      removedIds.forEach((oldId, idx) => {
        rebindMap.set(oldId, addedIds[idx]);
      });
    }

    setPaidBy((prevPaid) => {
      if (rebindMap.has(prevPaid)) return rebindMap.get(prevPaid)!;
      if (!ids.has(prevPaid) && trip.members[0]) return trip.members[0].id;
      return prevPaid;
    });

    setParticipants((prev) => {
      const mapped = prev.map((id) => rebindMap.get(id) ?? id);
      const valid = Array.from(new Set(mapped.filter((id) => ids.has(id))));
      return valid.length > 0 ? valid : nextIds;
    });

    setCustomSplits((prev) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        const mappedKey = rebindMap.get(k) ?? k;
        if (ids.has(mappedKey)) {
          if (next[mappedKey] && Number(next[mappedKey]) > 0 && Number(v) > 0) {
            next[mappedKey] = String(Number(next[mappedKey]) + Number(v));
          } else {
            next[mappedKey] = v;
          }
        }
      }
      return next;
    });

    prevMemberIdsRef.current = nextIds;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberIdsKey]);

  const secondaryCurrencies = useMemo(() => {
    const set = new Set<CurrencyCode>();
    for (const exp of trip.expenses) {
      if (exp.type === 'settlement') continue;
      if (exp.currency !== 'TWD' && exp.currency !== trip.currency) {
        set.add(exp.currency);
      }
    }
    if (currency !== 'TWD' && currency !== trip.currency) {
      set.add(currency);
    }
    return Array.from(set);
  }, [trip.expenses, trip.currency, currency]);

  useEffect(() => {
    setSecondaryRateInputs((prev) => {
      const next: Record<string, string> = {};
      for (const code of secondaryCurrencies) {
        if (focusedSecondaryRef.current === code && code in prev) {
          next[code] = prev[code];
        } else {
          const val = trip.customRates?.[code] ?? CURRENCY_MAP[code]?.defaultRate ?? 1;
          next[code] = String(val);
        }
      }
      return next;
    });
  }, [secondaryCurrencies, trip.customRates, trip.id]);

  const totals = useMemo(
    () =>
      calculateTripTotals(
        trip.expenses,
        selectedDate,
        trip.exchangeRate,
        trip.currency,
        trip.customRates
      ),
    [trip.expenses, selectedDate, trip.exchangeRate, trip.currency, trip.customRates]
  );

  const settlement = useMemo(
    () =>
      calculateSettlement(
        trip.expenses,
        trip.members,
        trip.exchangeRate,
        trip.currency,
        trip.customRates
      ),
    [trip.expenses, trip.members, trip.exchangeRate, trip.currency, trip.customRates]
  );

  const memberById = (id: string) => trip.members.find((m) => m.id === id);

  const visibleExpenses = useMemo(() => {
    const base =
      listFilter === 'day'
        ? trip.expenses.filter((e) => e.date === selectedDate)
        : trip.expenses;
    return [...base].sort((a, b) => b.createdAt - a.createdAt);
  }, [trip.expenses, listFilter, selectedDate]);

  const numericAmount = Number(amountStr) || 0;

  const customTotal = useMemo(() => {
    return Object.values(customSplits).reduce((sum, v) => sum + (Number(v) || 0), 0);
  }, [customSplits]);

  const toggleParticipant = (memberId: string) => {
    setParticipants((prev) => {
      if (prev.includes(memberId)) {
        if (prev.length === 1) return prev; // 至少保留一人
        return prev.filter((id) => id !== memberId);
      }
      return [...prev, memberId];
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setExpenseDate(selectedDate);
    setCategory('食');
    setTitle('');
    setAmountStr('');
    setCurrency(trip.currency);
    setPaidBy(trip.members[0]?.id ?? '');
    setSplitMode('equal');
    setParticipants(trip.members.map((m) => m.id));
    setCustomSplits({});
  };

  const startEditExpense = (exp: ExpenseRecord) => {
    if (exp.type === 'settlement') return;
    setEditingId(exp.id);
    setExpenseDate(exp.date);
    setCategory(exp.category);
    setTitle(exp.title);
    setAmountStr(String(exp.amount));
    setCurrency(exp.currency);
    setPaidBy(exp.paidBy);
    setSplitMode(exp.splitMode);
    setParticipants(exp.participants);
    const nextCustom: Record<string, string> = {};
    if (exp.customSplits) {
      Object.entries(exp.customSplits).forEach(([k, v]) => {
        nextCustom[k] = String(v);
      });
    }
    setCustomSplits(nextCustom);
    setSubTab('records');
    window.setTimeout(() => {
      if (formRef.current && typeof formRef.current.scrollIntoView === 'function') {
        formRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 0);
  };

  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onToast('請輸入品項名稱', 'error');
      return;
    }
    if (numericAmount <= 0) {
      onToast('請輸入大於 0 的金額', 'error');
      return;
    }
    if (!paidBy) return;

    let finalParticipants = participants;
    let finalCustomSplits: Record<string, number> | undefined = undefined;

    if (splitMode === 'custom') {
      const parsedMap: Record<string, number> = {};
      for (const [mid, str] of Object.entries(customSplits)) {
        if (str.trim() === '') continue;
        const val = Number(str);
        if (!Number.isFinite(val) || val < 0) {
          onToast('分攤金額不可為負數', 'error');
          return;
        }
        if (val > 0) parsedMap[mid] = val;
      }
      const sum = Object.values(parsedMap).reduce((a, b) => a + b, 0);
      if (Math.abs(sum - numericAmount) > 0.01) {
        onToast(`自訂分攤總和 (${sum}) 需等於支出金額 (${numericAmount})`, 'error');
        return;
      }
      finalCustomSplits = parsedMap;
      finalParticipants = Object.keys(parsedMap);
    }

    onSaveExpense({
      id: editingId ?? undefined,
      date: expenseDate || selectedDate,
      type: 'expense',
      category,
      title: title.trim(),
      amount: numericAmount,
      currency,
      paidBy,
      splitMode,
      participants: finalParticipants,
      customSplits: finalCustomSplits,
    });
    resetForm();
  };

  const handleCopySettlement = async () => {
    const text = formatSettlementShareText(
      trip.title,
      totals.grandTotalTWD,
      settlement.transfers,
      trip.members
    );
    try {
      await navigator.clipboard.writeText(text);
      onToast('已複製結算明細，可直接貼到 LINE！', 'success');
    } catch {
      onToast('複製失敗，請手動選取複製', 'error');
    }
  };

  const currencySymbol = getCurrencySymbol(currency);
  const equalPerPerson =
    participants.length > 0 ? numericAmount / participants.length : numericAmount;

  return (
    <div className="p-4 pb-24 max-w-lg mx-auto w-full">
      {/* 總支出卡片（還原 sample/index.html 漸層橘卡） */}
      <div className="bg-gradient-to-br from-orange-50 to-amber-50 border-2 border-orange-200 rounded-2xl p-5 shadow-lg shadow-orange-100/50 mb-4 relative overflow-hidden">
        <div className="flex justify-between items-start relative z-10 gap-2">
          <div>
            <p className="text-xs text-slate-500 font-bold mb-1 flex items-center">
              <i className="fa-solid fa-wallet mr-2 text-orange-400" />
              全旅程總支出
            </p>
            <h2 className="text-3xl font-black tracking-tight text-orange-500 drop-shadow-sm">
              NT$ {totals.grandTotalTWD.toLocaleString()}
            </h2>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400 font-bold mb-1">本日合計</p>
            <p className="text-xl font-black text-slate-700">
              NT$ {totals.dailyTotalTWD.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="mt-3.5 pt-3 border-t border-orange-200/50 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setStatsModalOpen(true)}
              className="inline-flex items-center gap-1.5 bg-white hover:bg-orange-50 text-slate-700 font-black px-3 py-1.5 rounded-full border border-orange-200 shadow-sm active:scale-95 transition-all"
            >
              <i className="fa-solid fa-chart-pie text-orange-400" />
              花費統計 & 預算
              {trip.budgetTWD && trip.budgetTWD > 0 && (
                <span
                  className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    totals.grandTotalTWD >= trip.budgetTWD
                      ? 'bg-red-100 text-red-600'
                      : totals.grandTotalTWD / trip.budgetTWD >= 0.75
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {Math.round((totals.grandTotalTWD / trip.budgetTWD) * 100)}%
                </span>
              )}
            </button>
          </div>

          {trip.currency !== 'TWD' && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-slate-400 font-bold flex-none">匯率設定</span>
              <div className="flex items-center bg-white rounded-full px-3 py-1 border border-orange-100 shadow-sm max-w-full">
                <span className="mr-2 text-slate-400 font-mono flex-none">1 {trip.currency} =</span>
                <input
                  type="number"
                  value={rateInput}
                  step="any"
                  min="0.0001"
                  onFocus={() => {
                    rateFocusedRef.current = true;
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRateInput(val);
                    if (val.trim() !== '') {
                      const parsed = Number(val);
                      if (Number.isFinite(parsed) && parsed > 0) {
                        onUpdateExchangeRate(parsed);
                      }
                    }
                  }}
                  onBlur={() => {
                    rateFocusedRef.current = false;
                    const parsed = Number(rateInput);
                    if (rateInput.trim() === '' || !Number.isFinite(parsed) || parsed <= 0) {
                      setRateInput(String(trip.exchangeRate));
                    } else {
                      setRateInput(String(parsed));
                    }
                  }}
                  className="w-20 bg-transparent text-orange-500 font-black text-center outline-none border-b border-transparent focus:border-orange-300"
                />
                <span className="ml-2 text-slate-400 font-mono">TWD</span>
              </div>
            </div>
          )}

          {secondaryCurrencies.map((code) => {
            const fallbackRate = trip.customRates?.[code] ?? CURRENCY_MAP[code]?.defaultRate ?? 1;
            return (
              <div key={code} className="flex items-center gap-2 flex-wrap">
                <span className="text-slate-400 font-bold flex-none">其他幣別</span>
                <div className="flex items-center bg-white rounded-full px-3 py-1 border border-purple-100 shadow-sm max-w-full">
                  <span className="mr-2 text-slate-400 font-mono flex-none">1 {code} =</span>
                  <input
                    type="number"
                    aria-label={`${code} 匯率`}
                    value={secondaryRateInputs[code] ?? String(fallbackRate)}
                    step="any"
                    min="0.0001"
                    onFocus={() => {
                      focusedSecondaryRef.current = code;
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSecondaryRateInputs((prev) => ({ ...prev, [code]: val }));
                      if (val.trim() !== '') {
                        const parsed = Number(val);
                        if (Number.isFinite(parsed) && parsed > 0) {
                          onUpdateCustomRate?.(code, parsed);
                        }
                      }
                    }}
                    onBlur={() => {
                      focusedSecondaryRef.current = null;
                      const parsed = Number(secondaryRateInputs[code]);
                      if (
                        !secondaryRateInputs[code] ||
                        !Number.isFinite(parsed) ||
                        parsed <= 0
                      ) {
                        setSecondaryRateInputs((prev) => ({
                          ...prev,
                          [code]: String(fallbackRate),
                        }));
                      } else {
                        setSecondaryRateInputs((prev) => ({ ...prev, [code]: String(parsed) }));
                      }
                    }}
                    className="w-20 bg-transparent text-purple-600 font-black text-center outline-none border-b border-transparent focus:border-purple-300"
                  />
                  <span className="ml-2 text-slate-400 font-mono">TWD</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 子分頁切換：記帳明細 / 分帳結算 */}
      <div className="bg-white/90 p-1 rounded-2xl border-2 border-orange-100 shadow-sm flex gap-1 mb-5">
        <button
          type="button"
          onClick={() => setSubTab('records')}
          className={`flex-1 py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
            subTab === 'records'
              ? 'bg-orange-400 text-white shadow-sm'
              : 'text-slate-400 hover:text-orange-400'
          }`}
        >
          <i className="fa-solid fa-pen-nib" /> 記帳明細
        </button>
        <button
          type="button"
          onClick={() => setSubTab('settlement')}
          className={`flex-1 py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
            subTab === 'settlement'
              ? 'bg-rinBlue text-white shadow-sm'
              : 'text-slate-400 hover:text-blue-400'
          }`}
        >
          <i className="fa-solid fa-scale-balanced" /> 分帳結算
          {settlement.transfers.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                subTab === 'settlement'
                  ? 'bg-white/25 text-white'
                  : 'bg-orange-100 text-orange-500'
              }`}
            >
              {settlement.transfers.length}
            </span>
          )}
        </button>
      </div>

      {subTab === 'records' ? (
        <motion.div
          key="records"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          {/* 記一筆 / 編輯支出表單 */}
          <form
            ref={formRef}
            onSubmit={handleSubmitExpense}
            className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm space-y-3.5 mb-5 border-2 border-orange-100"
          >
            <div className="flex justify-between items-center gap-2">
              <h3 className="text-sm font-bold text-slate-700 flex items-center flex-none">
                <i className="fa-solid fa-pen-nib mr-2 text-orange-400" />
                {editingId ? '編輯支出' : '記一筆'}
              </h3>
              <div className="flex items-center gap-2 min-w-0">
                <div className="relative flex-none">
                  <select
                    aria-label="支出日期"
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="bg-orange-50/80 border border-orange-200/80 rounded-lg text-[11px] font-bold text-slate-600 pl-2 pr-6 py-1 outline-none focus:border-orange-300 appearance-none cursor-pointer"
                  >
                    {!tripDates.some((d) => d.fullDate === expenseDate) && expenseDate && (
                      <option value={expenseDate}>
                        {formatShortDate(expenseDate)} ({expenseDate})
                      </option>
                    )}
                    {tripDates.map((d, idx) => (
                      <option key={d.fullDate} value={d.fullDate}>
                        Day {idx + 1} · {d.dayDisplay} ({d.weekday})
                      </option>
                    ))}
                  </select>
                  <i className="fa-solid fa-chevron-down text-[9px] text-orange-400 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                </div>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs text-slate-400 hover:text-slate-600 font-bold flex-none whitespace-nowrap"
                  >
                    取消編輯
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 w-full">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="flex-none bg-orange-50 rounded-xl text-sm px-2.5 py-2.5 outline-none border-2 border-transparent focus:border-orange-200 text-slate-700 font-bold"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.value}
                  </option>
                ))}
              </select>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                type="text"
                placeholder="品項名稱（例如：章魚燒、車票）"
                className="flex-1 min-w-0 w-full bg-slate-50 p-2.5 rounded-xl text-sm outline-none border-2 border-transparent focus:bg-white focus:border-blue-200 transition-colors"
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full">
              <div className="flex items-center bg-slate-50 rounded-xl p-1 gap-1 border border-slate-100 flex-none max-w-full">
                {trip.currency !== 'TWD' && (
                  <button
                    type="button"
                    onClick={() => setCurrency(trip.currency)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                      currency === trip.currency
                        ? 'bg-white shadow-sm text-blue-600 border border-blue-100'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    {trip.currency}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCurrency('TWD')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    currency === 'TWD'
                      ? 'bg-white shadow-sm text-green-600 border border-green-100'
                      : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  TWD
                </button>
                <select
                  aria-label="其他幣別"
                  value={currency !== 'TWD' && currency !== trip.currency ? currency : ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val) {
                      setCurrency(val as CurrencyCode);
                    }
                  }}
                  className={`px-2 py-1.5 rounded-lg text-xs font-bold transition-all outline-none cursor-pointer ${
                    currency !== 'TWD' && currency !== trip.currency
                      ? 'bg-white shadow-sm text-purple-600 border border-purple-100'
                      : 'bg-transparent text-slate-400 hover:text-slate-600'
                  }`}
                >
                  <option value="">
                    {trip.currency === 'TWD' ? '+ 外幣' : '+ 其他'}
                  </option>
                  {CURRENCY_OPTIONS.filter(
                    (c) => c.code !== 'TWD' && c.code !== trip.currency
                  ).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <input
                ref={amountInputRef}
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                type="number"
                step="any"
                min="0"
                placeholder={`金額 (${currencySymbol})`}
                className="flex-1 min-w-[110px] w-full bg-slate-50 p-2.5 rounded-xl text-sm outline-none border-2 border-transparent focus:bg-white focus:border-blue-200 transition-colors font-mono"
              />
            </div>

            {/* 誰先付（付款人） */}
            <div className="pt-1">
              <p className="text-[11px] font-bold text-slate-400 mb-1.5">誰先付錢</p>
              <div className="flex flex-wrap gap-1.5">
                {trip.members.map((m) => {
                  const selected = paidBy === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaidBy(m.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all flex items-center gap-1.5 ${
                        selected
                          ? 'bg-orange-400 text-white border-orange-400 shadow-sm'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:border-orange-200'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/60"
                        style={{ backgroundColor: m.color }}
                      />
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 誰分攤 */}
            <div className="pt-1">
              <div className="flex justify-between items-center mb-1.5">
                <p className="text-[11px] font-bold text-slate-400">誰一起分攤</p>
                <div className="flex items-center gap-2">
                  <div className="flex bg-slate-100 rounded-lg p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setSplitMode('equal')}
                      className={`px-2 py-0.5 rounded-md ${
                        splitMode === 'equal' ? 'bg-white text-orange-500 shadow-sm' : 'text-slate-400'
                      }`}
                    >
                      平分
                    </button>
                    <button
                      type="button"
                      onClick={() => setSplitMode('custom')}
                      className={`px-2 py-0.5 rounded-md ${
                        splitMode === 'custom' ? 'bg-white text-orange-500 shadow-sm' : 'text-slate-400'
                      }`}
                    >
                      自訂
                    </button>
                  </div>
                  {splitMode === 'equal' && trip.members.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setParticipants(trip.members.map((m) => m.id))}
                      className="text-[10px] font-bold text-blue-500 hover:underline"
                    >
                      全選
                    </button>
                  )}
                </div>
              </div>

              {splitMode === 'equal' ? (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {trip.members.map((m) => {
                      const active = participants.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleParticipant(m.id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                            active
                              ? 'bg-blue-50 text-blue-600 border-blue-200'
                              : 'bg-white text-slate-300 border-slate-100'
                          }`}
                        >
                          {active && <i className="fa-solid fa-check mr-1 text-[10px]" />}
                          {m.name}
                        </button>
                      );
                    })}
                  </div>
                  {numericAmount > 0 && participants.length > 0 && (
                    <p className="text-[11px] text-slate-400 mt-1.5 font-mono">
                      每人約 {currencySymbol}
                      {Math.round(equalPerPerson).toLocaleString()}
                      {currency !== 'TWD' &&
                        `（≈ NT$ ${Math.round(toTWD(equalPerPerson, currency, trip.exchangeRate, trip.currency, trip.customRates)).toLocaleString()}）`}
                    </p>
                  )}
                </>
              ) : (
                <div className="space-y-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  {trip.members.map((m) => (
                    <div key={m.id} className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full flex-none"
                        style={{ backgroundColor: m.color }}
                      />
                      <span className="text-xs font-bold text-slate-600 flex-1 min-w-0 truncate">{m.name}</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={customSplits[m.id] ?? ''}
                        onChange={(e) =>
                          setCustomSplits((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        placeholder="0"
                        className="w-24 flex-none bg-white border border-slate-200 rounded-lg px-2 py-1 text-right text-xs font-mono outline-none focus:border-orange-300"
                      />
                    </div>
                  ))}
                  <p
                    className={`text-[11px] font-bold text-right font-mono ${
                      Math.abs(customTotal - numericAmount) < 0.01 && numericAmount > 0
                        ? 'text-emerald-500'
                        : 'text-orange-500'
                    }`}
                  >
                    已分配 {currencySymbol}
                    {customTotal.toLocaleString()} / {currencySymbol}
                    {numericAmount.toLocaleString()}
                  </p>
                </div>
              )}
            </div>

            <button
              type="submit"
              className="w-full bg-orange-400 text-white py-3 rounded-xl font-bold text-sm shadow-md shadow-orange-200 active:scale-[0.99] transition-all hover:bg-orange-500 flex items-center justify-center"
            >
              <i className="fa-solid fa-check mr-2" />
              {editingId ? '儲存修改' : '加入紀錄'}
            </button>
          </form>

          {/* 篩選列 */}
          <div className="flex justify-between items-center mb-3 px-1">
            <h4 className="text-xs font-bold text-slate-500">
              {listFilter === 'day' ? `${formatShortDate(selectedDate)} 支出紀錄` : '全旅程紀錄'}（
              {visibleExpenses.length}）
            </h4>
            <div className="flex bg-white rounded-full p-0.5 border border-orange-100 text-[10px] font-bold shadow-sm">
              <button
                type="button"
                onClick={() => setListFilter('day')}
                className={`px-2.5 py-1 rounded-full ${
                  listFilter === 'day' ? 'bg-orange-400 text-white' : 'text-slate-400'
                }`}
              >
                本日
              </button>
              <button
                type="button"
                onClick={() => setListFilter('all')}
                className={`px-2.5 py-1 rounded-full ${
                  listFilter === 'all' ? 'bg-orange-400 text-white' : 'text-slate-400'
                }`}
              >
                全部日期
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {visibleExpenses.map((exp) => {
              const payer = memberById(exp.paidBy);
              const isSettlement = exp.type === 'settlement';
              const isPersonal =
                !isSettlement &&
                exp.participants.length === 1 &&
                exp.participants[0] === exp.paidBy;
              const splitLabel = isSettlement
                ? '結算還款'
                : isPersonal
                  ? `${payer?.name ?? '旅伴'} 個人支出`
                  : exp.splitMode === 'custom'
                    ? `${payer?.name ?? '旅伴'} 先付 · 自訂分攤`
                    : `${payer?.name ?? '旅伴'} 先付 · ${exp.participants.length} 人平分`;

              return (
                <div
                  key={exp.id}
                  className={`p-3 rounded-xl flex justify-between items-center shadow-sm border transition-shadow ${
                    isSettlement
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-white border-slate-100 hover:shadow-md'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-lg border flex-none ${
                        isSettlement
                          ? 'bg-emerald-100 border-emerald-200 text-emerald-600'
                          : 'bg-orange-50 border-orange-100 text-orange-500'
                      }`}
                    >
                      {isSettlement ? '🤝' : getExpenseEmoji(exp.category)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate">{exp.title}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>{splitLabel}</span>
                        {listFilter === 'all' && (
                          <span className="bg-slate-100 px-1.5 rounded text-[10px]">
                            {formatShortDate(exp.date)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="text-right flex items-center gap-1.5 flex-none pl-2">
                    <div className="flex flex-col items-end">
                      <span
                        className={`font-bold text-sm ${
                          isSettlement
                            ? 'text-emerald-600'
                            : exp.currency === 'TWD'
                              ? 'text-green-600'
                              : 'text-blue-600'
                        }`}
                      >
                        {getCurrencySymbol(exp.currency)} {exp.amount.toLocaleString()}
                      </span>
                      {exp.currency !== 'TWD' && (
                        <span className="text-[10px] text-slate-400">
                          ≈ NT$ {Math.round(toTWD(exp.amount, exp.currency, trip.exchangeRate, trip.currency, trip.customRates)).toLocaleString()}
                        </span>
                      )}
                    </div>
                    {!isSettlement && (
                      <button
                        type="button"
                        onClick={() => startEditExpense(exp)}
                        aria-label="編輯支出"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-orange-500 hover:bg-orange-50 transition-colors"
                      >
                        <i className="fa-solid fa-pen text-xs" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (editingId === exp.id) {
                          resetForm();
                        }
                        onDeleteExpense(exp.id);
                      }}
                      aria-label="刪除支出"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors"
                    >
                      <i className="fa-solid fa-times text-sm" />
                    </button>
                  </div>
                </div>
              );
            })}

            {visibleExpenses.length === 0 && (
              <div className="flex flex-col items-center justify-center text-center text-slate-400 py-7 px-4 bg-white/60 rounded-xl border-2 border-dashed border-slate-200">
                <EmptyExpensesIllustration className="w-44 max-w-full h-auto mb-2 select-none pointer-events-none" />
                <p className="text-sm font-bold text-slate-500">
                  {listFilter === 'day' ? '本日尚無支出紀錄' : '目前尚無支出紀錄'}
                </p>
                <p className="text-xs opacity-75 mt-0.5">在上方記一筆旅途花費吧 △</p>
              </div>
            )}
          </div>
        </motion.div>
      ) : (
        <motion.div
          key="settlement"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          {/* 最快結清方案 */}
          <div className="bg-white rounded-2xl p-5 border-2 border-blue-200 shadow-sm">
            <div className="flex justify-between items-center mb-3 gap-2">
              <h3 className="text-sm font-black text-slate-700 flex items-center gap-1.5">
                <i className="fa-solid fa-bolt text-orange-400" />
                最快結清方案
              </h3>
              <button
                type="button"
                onClick={handleCopySettlement}
                className="text-[11px] font-bold text-blue-500 bg-blue-50 border border-blue-100 px-3 py-1 rounded-full hover:bg-blue-100 transition-colors flex items-center gap-1"
              >
                <i className="fa-regular fa-copy" /> 複製結算文字
              </button>
            </div>

            {settlement.transfers.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center py-6 px-4 bg-emerald-50/70 border-2 border-dashed border-emerald-200 rounded-xl">
                <AllSettledIllustration className="w-44 max-w-full h-auto mb-1.5 select-none pointer-events-none" />
                <p className="text-sm font-bold text-emerald-600">所有帳目都已結清！</p>
                <p className="text-xs text-emerald-500/80 mt-0.5">大家都不用再轉帳囉</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-400 mb-2">
                  已自動簡化為最少轉帳次數（共 {settlement.transfers.length} 筆）
                </p>
                {settlement.transfers.map((tr, idx) => {
                  const fromM = memberById(tr.fromId);
                  const toM = memberById(tr.toId);
                  return (
                    <div
                      key={`${tr.fromId}-${tr.toId}-${idx}`}
                      className="bg-amber-50/60 border border-orange-200 rounded-xl p-3 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span className="px-2.5 py-1 rounded-full bg-white border border-orange-200 text-xs font-black text-slate-700">
                          {fromM?.name ?? '旅伴'}
                        </span>
                        <i className="fa-solid fa-arrow-right text-orange-400 text-xs" />
                        <span className="px-2.5 py-1 rounded-full bg-white border border-blue-200 text-xs font-black text-slate-700">
                          {toM?.name ?? '旅伴'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-none">
                        <span className="font-black text-orange-500 text-sm font-mono">
                          NT$ {tr.amountTWD.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => onMarkTransferSettled(tr.fromId, tr.toId, tr.amountTWD)}
                          className="text-[11px] font-bold bg-emerald-500 text-white px-2.5 py-1 rounded-lg hover:bg-emerald-600 shadow-sm active:scale-95 transition-all"
                        >
                          標記已給
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 每人收支總覽 */}
          <div className="bg-white rounded-2xl p-5 border-2 border-orange-100 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 mb-3 flex items-center gap-1.5">
              <i className="fa-solid fa-users text-blue-400" />
              每人收支總覽
            </h3>
            <div className="space-y-2.5">
              {settlement.memberSummaries.map((sum) => {
                const m = memberById(sum.memberId);
                if (!m) return null;
                return (
                  <div
                    key={sum.memberId}
                    className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-9 h-9 rounded-full flex items-center justify-center text-white font-black text-xs flex-none shadow-sm"
                        style={{ backgroundColor: m.color }}
                      >
                        {m.name.slice(0, 1)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-700 truncate">{m.name}</p>
                        <p className="text-[10px] text-slate-400 font-mono">
                          墊付 {sum.paidTWD.toLocaleString()} · 應攤 {sum.shareTWD.toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="text-right flex-none">
                      {sum.netTWD > 0 ? (
                        <span className="text-xs font-black text-emerald-600 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                          應收 +NT$ {sum.netTWD.toLocaleString()}
                        </span>
                      ) : sum.netTWD < 0 ? (
                        <span className="text-xs font-black text-red-500 bg-red-50 border border-red-200 px-2.5 py-1 rounded-full">
                          應付 -NT$ {Math.abs(sum.netTWD).toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-xs font-bold text-slate-400 bg-white border border-slate-200 px-2.5 py-1 rounded-full">
                          已結平
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      )}
      <ExpenseStatsModal
        open={statsModalOpen}
        trip={trip}
        grandTotalTWD={totals.grandTotalTWD}
        onUpdateBudget={onUpdateBudget}
        onClose={() => setStatsModalOpen(false)}
      />
    </div>
  );
}
