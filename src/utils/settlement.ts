import { CURRENCY_MAP, CurrencyCode, ExpenseRecord, TripMember } from '../types/trip';

export interface MemberSettlementSummary {
  memberId: string;
  paidTWD: number;
  shareTWD: number;
  settledDeltaTWD: number; // 已轉帳還款 (+) / 已收到還款 (-)
  netTWD: number; // > 0 代表應收，< 0 代表應付
}

export interface SettlementTransfer {
  fromId: string;
  toId: string;
  amountTWD: number;
}

export interface SettlementResult {
  memberSummaries: MemberSettlementSummary[];
  transfers: SettlementTransfer[];
}

export function toTWD(
  amount: number,
  currency: CurrencyCode,
  exchangeRate: number,
  tripCurrency?: CurrencyCode,
  customRates?: Partial<Record<CurrencyCode, number>>
): number {
  if (!Number.isFinite(amount)) return 0;
  if (currency === 'TWD') return amount;
  let effectiveRate = exchangeRate;
  if (tripCurrency && currency !== tripCurrency) {
    const override = customRates?.[currency];
    if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
      effectiveRate = override;
    } else {
      effectiveRate = CURRENCY_MAP[currency]?.defaultRate ?? exchangeRate;
    }
  }
  if (!Number.isFinite(effectiveRate) || effectiveRate <= 0) return 0;
  return amount * effectiveRate;
}

/**
 * 計算全旅程與當日支出（排除 type === 'settlement' 還款紀錄，避免總花費被灌水）
 */
export function calculateTripTotals(
  expenses: ExpenseRecord[],
  selectedDate: string,
  exchangeRate: number,
  tripCurrency?: CurrencyCode,
  customRates?: Partial<Record<CurrencyCode, number>>
): { dailyTotalTWD: number; grandTotalTWD: number } {
  let dailySum = 0;
  let grandSum = 0;

  for (const exp of expenses) {
    if (exp.type === 'settlement') continue;
    const val = toTWD(exp.amount, exp.currency, exchangeRate, tripCurrency, customRates);
    grandSum += val;
    if (exp.date === selectedDate) {
      dailySum += val;
    }
  }

  return {
    dailyTotalTWD: Math.round(dailySum),
    grandTotalTWD: Math.round(grandSum),
  };
}

/**
 * 計算每位旅伴收支與「最少轉帳次數」結算方案
 */
export function calculateSettlement(
  expenses: ExpenseRecord[],
  members: TripMember[],
  exchangeRate: number,
  tripCurrency?: CurrencyCode,
  customRates?: Partial<Record<CurrencyCode, number>>
): SettlementResult {
  const map = new Map<
    string,
    { paid: number; share: number; settledDelta: number }
  >();

  const ensureMember = (id: string) => {
    if (!map.has(id)) {
      map.set(id, { paid: 0, share: 0, settledDelta: 0 });
    }
    return map.get(id)!;
  };

  for (const m of members) {
    ensureMember(m.id);
  }

  for (const exp of expenses) {
    const amountTWD = toTWD(exp.amount, exp.currency, exchangeRate, tripCurrency, customRates);
    if (amountTWD <= 0) continue;

    if (exp.type === 'settlement') {
      const fromId = exp.paidBy;
      const toId = exp.participants?.[0];
      if (!fromId || !toId || fromId === toId) continue;
      ensureMember(fromId).settledDelta += amountTWD;
      ensureMember(toId).settledDelta -= amountTWD;
      continue;
    }

    // 一般支出：付款人墊付
    if (exp.paidBy) {
      ensureMember(exp.paidBy).paid += amountTWD;
    }

    if (exp.splitMode === 'custom' && exp.customSplits) {
      const entries = Object.entries(exp.customSplits).filter(
        ([, val]) => Number.isFinite(val) && val > 0
      );
      if (entries.length > 0) {
        for (const [mid, val] of entries) {
          ensureMember(mid).share += toTWD(val, exp.currency, exchangeRate, tripCurrency, customRates);
        }
      } else if (exp.paidBy) {
        ensureMember(exp.paidBy).share += amountTWD;
      }
    } else {
      const validParticipants = Array.from(new Set((exp.participants || []).filter(Boolean)));
      const targets = validParticipants.length > 0 ? validParticipants : [exp.paidBy];
      const perPerson = amountTWD / targets.length;
      for (const mid of targets) {
        ensureMember(mid).share += perPerson;
      }
    }
  }

  const summaries: MemberSettlementSummary[] = [];
  for (const [memberId, raw] of map.entries()) {
    const netRaw = raw.paid - raw.share + raw.settledDelta;
    summaries.push({
      memberId,
      paidTWD: Math.round(raw.paid),
      shareTWD: Math.round(raw.share),
      settledDeltaTWD: Math.round(raw.settledDelta),
      netTWD: Math.round(netRaw),
    });
  }

  // 修正四捨五入產生的 1~2 元誤差，確保全體淨額總和為 0
  const netSum = summaries.reduce((acc, s) => acc + s.netTWD, 0);
  if (netSum !== 0 && summaries.length > 0) {
    let target = summaries[0];
    for (const s of summaries) {
      if (Math.abs(s.netTWD) > Math.abs(target.netTWD)) {
        target = s;
      }
    }
    target.netTWD -= netSum;
  }

  // 建立欠款人與債權人清單
  const debtors = summaries
    .filter((s) => s.netTWD < 0)
    .map((s) => ({ id: s.memberId, amount: -s.netTWD }));
  const creditors = summaries
    .filter((s) => s.netTWD > 0)
    .map((s) => ({ id: s.memberId, amount: s.netTWD }));

  const transfers: SettlementTransfer[] = [];

  // 第一階段：優先配對金額完全相等的欠款人與債權人，進一步減少轉帳筆數
  for (let i = debtors.length - 1; i >= 0; i--) {
    const matchIdx = creditors.findIndex((c) => c.amount === debtors[i].amount);
    if (matchIdx !== -1) {
      transfers.push({
        fromId: debtors[i].id,
        toId: creditors[matchIdx].id,
        amountTWD: debtors[i].amount,
      });
      debtors.splice(i, 1);
      creditors.splice(matchIdx, 1);
    }
  }

  // 第二階段：貪婪法（最大欠款配最大債權）結清剩餘差額
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort((a, b) => b.amount - a.amount);
    creditors.sort((a, b) => b.amount - a.amount);

    const d = debtors[0];
    const c = creditors[0];
    const settleAmount = Math.min(d.amount, c.amount);

    if (settleAmount > 0) {
      transfers.push({
        fromId: d.id,
        toId: c.id,
        amountTWD: settleAmount,
      });
    }

    d.amount -= settleAmount;
    c.amount -= settleAmount;

    if (d.amount <= 0) debtors.shift();
    if (c.amount <= 0) creditors.shift();
  }

  return {
    memberSummaries: summaries,
    transfers,
  };
}

/**
 * 產生適合直接貼到 LINE 的分帳結算文字
 */
export function formatSettlementShareText(
  tripTitle: string,
  grandTotalTWD: number,
  transfers: SettlementTransfer[],
  members: TripMember[]
): string {
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? '旅伴';
  const lines: string[] = [
    `⛺ ${tripTitle} △ 分帳結算`,
    `總支出：NT$ ${grandTotalTWD.toLocaleString()}`,
    '',
  ];

  if (transfers.length === 0) {
    lines.push('✨ 目前所有帳目都已結清！');
  } else {
    lines.push(`最快結清方案（共 ${transfers.length} 筆轉帳）：`);
    transfers.forEach((t, idx) => {
      lines.push(
        `${idx + 1}. ${nameOf(t.fromId)} ➔ ${nameOf(t.toId)}：NT$ ${t.amountTWD.toLocaleString()}`
      );
    });
  }

  return lines.join('\n');
}
