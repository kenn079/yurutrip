import { AnimatePresence, motion } from 'framer-motion';
import { ExpenseRecord, TripMember } from '../types/trip';

interface ClaimMemberModalProps {
  open: boolean;
  tripTitle: string;
  virtualMembers: TripMember[];
  expenses: ExpenseRecord[];
  userDisplayName: string;
  isSubmitting?: boolean;
  onClaimMember: (memberId: string) => void;
  onJoinAsNew: () => void;
}

function countMemberExpenses(expenses: ExpenseRecord[], memberId: string): number {
  return expenses.filter(
    (e) =>
      e.paidBy === memberId ||
      (e.participants || []).includes(memberId) ||
      Boolean(e.customSplits && (e.customSplits[memberId] ?? 0) > 0)
  ).length;
}

export function ClaimMemberModal({
  open,
  tripTitle,
  virtualMembers,
  expenses,
  userDisplayName,
  isSubmitting = false,
  onClaimMember,
  onJoinAsNew,
}: ClaimMemberModalProps) {
  const normalizedDisplayName = userDisplayName.trim().toLowerCase();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-slate-800/40 backdrop-blur-sm z-[75] flex items-center justify-center p-5"
          onClick={() => {
            if (!isSubmitting) onJoinAsNew();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="選擇你的旅伴身分"
            initial={{ opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 12 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl border-t-4 border-orange-300"
          >
            <h3 className="text-lg font-black text-slate-800 flex items-center gap-2 mb-1.5">
              <span className="text-orange-400">△</span> 選擇你的旅伴身分
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed mb-4">
              「{tripTitle}」已有免登入旅伴，你要認領既有旅伴以合併先前分帳，還是以新成員加入？
            </p>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5 mb-4">
              {virtualMembers.map((m) => {
                const refCount = countMemberExpenses(expenses, m.id);
                const isNameMatch =
                  Boolean(normalizedDisplayName) &&
                  m.name.trim().toLowerCase() === normalizedDisplayName;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => onClaimMember(m.id)}
                    className={`w-full text-left flex items-center justify-between gap-2.5 p-3 rounded-2xl border transition-all active:scale-[0.99] disabled:opacity-60 ${
                      isNameMatch
                        ? 'bg-orange-50/80 border-orange-300 hover:bg-orange-50'
                        : 'bg-slate-50 border-slate-200 hover:border-orange-200 hover:bg-amber-50/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-9 h-9 rounded-full flex items-center justify-center text-white font-black text-sm shadow-sm flex-none"
                        style={{ backgroundColor: m.color }}
                      >
                        {m.name.slice(0, 1)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-black text-slate-700 truncate flex items-center gap-1.5">
                          {m.name}
                          {isNameMatch && (
                            <span className="text-[10px] font-bold bg-orange-400 text-white px-1.5 py-0.5 rounded-full">
                              名稱相符
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] font-bold text-slate-400">
                          {refCount > 0 ? `已有 ${refCount} 筆分帳紀錄` : '目前尚無分帳紀錄'}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-black text-orange-500 flex-none">
                      認領 →
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={onJoinAsNew}
              className="w-full py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition-colors disabled:opacity-60"
            >
              以新成員「{userDisplayName || '我'}」加入
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
