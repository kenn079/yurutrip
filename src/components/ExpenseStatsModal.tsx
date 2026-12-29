import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  EXPENSE_CATEGORY_COLORS,
  ExpenseCategory,
  getExpenseEmoji,
  Trip,
} from '../types/trip';
import { toTWD } from '../utils/settlement';

const BUDGET_PRESETS = [10000, 30000, 50000];
const RADIUS = 64;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface CategoryStat {
  category: ExpenseCategory;
  amountTWD: number;
  count: number;
  percent: number;
  color: string;
}

interface ExpenseStatsModalProps {
  open: boolean;
  trip: Trip;
  grandTotalTWD: number;
  onUpdateBudget?: (budgetTWD: number | null) => void;
  onClose: () => void;
}

export function ExpenseStatsModal({
  open,
  trip,
  grandTotalTWD,
  onUpdateBudget,
  onClose,
}: ExpenseStatsModalProps) {
  const [selectedCat, setSelectedCat] = useState<ExpenseCategory | null>(null);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');

  useEffect(() => {
    if (open) {
      setSelectedCat(null);
      setBudgetInput(trip.budgetTWD ? String(trip.budgetTWD) : '');
      setEditingBudget(!trip.budgetTWD && Boolean(onUpdateBudget));
    }
  }, [open, trip.budgetTWD, onUpdateBudget]);

  const categoryStats = useMemo<CategoryStat[]>(() => {
    const map = new Map<ExpenseCategory, { amount: number; count: number }>();
    let total = 0;

    for (const exp of trip.expenses || []) {
      if (exp.type === 'settlement') continue;
      const val = toTWD(
        exp.amount,
        exp.currency,
        trip.exchangeRate,
        trip.currency,
        trip.customRates
      );
      if (val <= 0) continue;
      total += val;
      const prev = map.get(exp.category) ?? { amount: 0, count: 0 };
      map.set(exp.category, { amount: prev.amount + val, count: prev.count + 1 });
    }

    const list: CategoryStat[] = [];
    map.forEach((v, category) => {
      const amountTWD = Math.round(v.amount);
      if (amountTWD <= 0) return;
      list.push({
        category,
        amountTWD,
        count: v.count,
        percent: total > 0 ? (v.amount / total) * 100 : 0,
        color: EXPENSE_CATEGORY_COLORS[category] ?? '#64748B',
      });
    });

    list.sort((a, b) => b.amountTWD - a.amountTWD);
    return list;
  }, [trip.expenses, trip.exchangeRate, trip.currency, trip.customRates]);

  const slices = useMemo(() => {
    let cumulative = 0;
    return categoryStats.map((stat) => {
      const sliceLength = (stat.percent / 100) * CIRCUMFERENCE;
      const offset = cumulative;
      cumulative += sliceLength;
      return {
        ...stat,
        sliceLength,
        offset,
      };
    });
  }, [categoryStats]);

  const activeStat = selectedCat
    ? categoryStats.find((s) => s.category === selectedCat) ?? null
    : null;

  const budgetTWD = trip.budgetTWD && trip.budgetTWD > 0 ? trip.budgetTWD : null;
  const rawRatio = budgetTWD ? (grandTotalTWD / budgetTWD) * 100 : 0;
  const clampedWidth = Math.min(100, Math.max(0, rawRatio));
  const diffTWD = budgetTWD ? budgetTWD - grandTotalTWD : 0;

  const barColorClass =
    rawRatio >= 100
      ? 'from-red-400 to-rose-500'
      : rawRatio >= 75
        ? 'from-amber-400 to-orange-500'
        : 'from-emerald-400 to-teal-500';

  const handleSaveBudget = (val?: number) => {
    if (!onUpdateBudget) return;
    const parsed = val !== undefined ? val : Number(budgetInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    onUpdateBudget(Math.round(parsed));
    setBudgetInput(String(Math.round(parsed)));
    setEditingBudget(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-slate-800/45 backdrop-blur-sm z-[65] flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-label="花費統計與預算"
            initial={{ opacity: 0, scale: 0.88, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 10 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl w-full max-w-sm p-5 shadow-2xl border-t-4 border-orange-300 max-h-[88dvh] overflow-y-auto scrollbar-hide space-y-5"
          >
            {/* 標題列 */}
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2">
                <i className="fa-solid fa-chart-pie text-orange-400" />
                花費統計與預算
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="關閉統計視窗"
                className="text-slate-300 hover:text-slate-500 bg-slate-100 w-8 h-8 rounded-full flex items-center justify-center transition-colors"
              >
                <i className="fa-solid fa-times text-sm" />
              </button>
            </div>

            {/* 區塊一：旅程預算進度條（動態填滿） */}
            <section className="bg-gradient-to-br from-amber-50/90 to-orange-50/70 border border-orange-200 rounded-2xl p-4 space-y-3">
              <div className="flex justify-between items-center gap-2">
                <h4 className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                  <i className="fa-solid fa-flag-checkered text-orange-400" />
                  旅程預算進度
                </h4>
                {onUpdateBudget && budgetTWD && !editingBudget && (
                  <button
                    type="button"
                    onClick={() => setEditingBudget(true)}
                    className="text-[11px] font-bold text-orange-500 bg-white border border-orange-200 px-2.5 py-0.5 rounded-full hover:bg-orange-50"
                  >
                    修改
                  </button>
                )}
              </div>

              {budgetTWD && (
                <div className="space-y-2">
                  <div className="w-full h-3.5 bg-white/90 rounded-full border border-orange-100 overflow-hidden shadow-inner">
                    <motion.div
                      key={`bar-${open}-${budgetTWD}`}
                      initial={{ width: '0%' }}
                      animate={{ width: `${clampedWidth}%` }}
                      transition={{ delay: 0.16, duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                      className={`h-full rounded-full bg-gradient-to-r ${barColorClass}`}
                    />
                  </div>
                  <div className="flex justify-between items-center gap-2 text-[11px]">
                    <span className="font-bold text-slate-600 font-mono">
                      NT$ {grandTotalTWD.toLocaleString()} / {budgetTWD.toLocaleString()}
                    </span>
                    <span
                      className={`font-black px-2 py-0.5 rounded-full text-[10px] ${
                        rawRatio >= 100
                          ? 'bg-red-100 text-red-600'
                          : rawRatio >= 75
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {Math.round(rawRatio)}%
                    </span>
                  </div>
                  <p
                    className={`text-xs font-black ${
                      diffTWD >= 0 ? 'text-emerald-600' : 'text-red-500'
                    }`}
                  >
                    {diffTWD >= 0
                      ? `剩餘可用 NT$ ${diffTWD.toLocaleString()}`
                      : `已超支 NT$ ${Math.abs(diffTWD).toLocaleString()}`}
                  </p>
                </div>
              )}

              {onUpdateBudget && editingBudget && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-1.5 w-full">
                    <div className="flex-1 min-w-0 flex items-center bg-white border border-orange-200 rounded-xl px-2.5">
                      <span className="text-xs font-bold text-slate-400 mr-1.5 flex-none">NT$</span>
                      <input
                        type="number"
                        min="1"
                        step="100"
                        value={budgetInput}
                        onChange={(e) => setBudgetInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveBudget();
                          }
                        }}
                        placeholder="輸入總預算 (TWD)"
                        aria-label="旅程總預算"
                        className="flex-1 min-w-0 w-full py-2 text-sm font-mono font-bold text-slate-700 bg-transparent outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSaveBudget()}
                      className="px-3 py-2 rounded-xl bg-orange-400 text-white text-xs font-bold hover:bg-orange-500 flex-none whitespace-nowrap"
                    >
                      儲存
                    </button>
                    {budgetTWD && (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateBudget(null);
                          setBudgetInput('');
                          setEditingBudget(true);
                        }}
                        aria-label="清除預算"
                        className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-400 text-xs font-bold hover:text-red-500 hover:border-red-200 flex-none whitespace-nowrap"
                      >
                        清除
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    {BUDGET_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleSaveBudget(preset)}
                        className="text-[10px] font-bold bg-white border border-orange-200 text-orange-500 px-2.5 py-1 rounded-full hover:bg-orange-100 transition-colors font-mono"
                      >
                        NT$ {preset.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!budgetTWD && !onUpdateBudget && (
                <p className="text-xs text-slate-400">尚未設定旅程總預算</p>
              )}
            </section>

            {/* 區塊二：各分類花費圓餅圖（彈出＋掃描動畫） */}
            <section className="space-y-3">
              <div className="flex justify-between items-center">
                <h4 className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                  <i className="fa-solid fa-layer-group text-blue-400" />
                  各分類花費佔比
                </h4>
                {selectedCat && (
                  <button
                    type="button"
                    onClick={() => setSelectedCat(null)}
                    className="text-[10px] font-bold text-blue-500 hover:underline"
                  >
                    顯示總計
                  </button>
                )}
              </div>

              {categoryStats.length === 0 ? (
                <div className="py-8 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200 text-slate-400 text-xs font-bold">
                  目前還沒有支出紀錄可以統計喔 △
                </div>
              ) : (
                <>
                  <div className="flex justify-center py-1">
                    <motion.div
                      key={`pie-${open}`}
                      initial={{ scale: 0.5, opacity: 0, rotate: -30 }}
                      animate={{ scale: 1, opacity: 1, rotate: 0 }}
                      transition={{ delay: 0.18, type: 'spring', stiffness: 260, damping: 20 }}
                      className="relative w-[184px] h-[184px]"
                    >
                      <svg
                        width="184"
                        height="184"
                        viewBox="0 0 184 184"
                        className="-rotate-90"
                        role="img"
                        aria-label="各分類花費圓餅圖"
                      >
                        <circle
                          cx="92"
                          cy="92"
                          r={RADIUS}
                          fill="none"
                          stroke="#F1F5F9"
                          strokeWidth="25"
                        />
                        {slices.map((slice, idx) => {
                          const isSelected = selectedCat === slice.category;
                          return (
                            <motion.circle
                              key={slice.category}
                              cx="92"
                              cy="92"
                              r={RADIUS}
                              fill="none"
                              stroke={slice.color}
                              strokeWidth={isSelected ? 30 : 25}
                              strokeDashoffset={-slice.offset}
                              initial={{ strokeDasharray: `0 ${CIRCUMFERENCE}` }}
                              animate={{ strokeDasharray: `${slice.sliceLength} ${CIRCUMFERENCE}` }}
                              transition={{
                                delay: 0.22 + idx * 0.07,
                                duration: 0.72,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              onClick={() =>
                                setSelectedCat((prev) =>
                                  prev === slice.category ? null : slice.category
                                )
                              }
                              className="cursor-pointer transition-[stroke-width] duration-200"
                              style={{
                                opacity: selectedCat && !isSelected ? 0.4 : 1,
                              }}
                            />
                          );
                        })}
                      </svg>

                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
                        {activeStat ? (
                          <>
                            <span className="text-base leading-none mb-0.5">
                              {getExpenseEmoji(activeStat.category)}
                            </span>
                            <span className="text-[11px] font-black text-slate-600">
                              {activeStat.category} · {Math.round(activeStat.percent)}%
                            </span>
                            <span className="text-sm font-black font-mono text-orange-500">
                              NT$ {activeStat.amountTWD.toLocaleString()}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-[10px] font-bold text-slate-400">總花費</span>
                            <span className="text-base font-black font-mono text-slate-700 leading-tight">
                              NT$ {grandTotalTWD.toLocaleString()}
                            </span>
                            <span className="text-[9px] text-slate-400 mt-0.5">
                              點擊區塊查看
                            </span>
                          </>
                        )}
                      </div>
                    </motion.div>
                  </div>

                  <div className="space-y-1.5">
                    {categoryStats.map((stat, idx) => {
                      const isSelected = selectedCat === stat.category;
                      return (
                        <motion.button
                          key={stat.category}
                          type="button"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.28 + idx * 0.05 }}
                          onClick={() =>
                            setSelectedCat((prev) =>
                              prev === stat.category ? null : stat.category
                            )
                          }
                          className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                            isSelected
                              ? 'bg-orange-50 border-orange-300 shadow-sm'
                              : 'bg-slate-50/70 border-slate-100 hover:border-orange-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full flex-none"
                              style={{ backgroundColor: stat.color }}
                            />
                            <span className="text-sm leading-none">
                              {getExpenseEmoji(stat.category)}
                            </span>
                            <span className="text-xs font-black text-slate-700">
                              {stat.category}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">
                              {stat.count} 筆
                            </span>
                          </div>
                          <div className="flex items-center gap-2 flex-none">
                            <span className="text-[10px] font-bold text-slate-500 font-mono">
                              {Math.round(stat.percent)}%
                            </span>
                            <span className="text-xs font-black text-slate-700 font-mono">
                              NT$ {stat.amountTWD.toLocaleString()}
                            </span>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
