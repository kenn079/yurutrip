import { describe, expect, it } from 'vitest';
import { ExpenseRecord, TripMember } from '../types/trip';
import { calculateSettlement, calculateTripTotals } from '../utils/settlement';

const members: TripMember[] = [
  { id: 'a', name: '凜', color: '#3B82F6' },
  { id: 'b', name: '撫子', color: '#F472B6' },
  { id: 'c', name: '千明', color: '#10B981' },
  { id: 'd', name: '葵', color: '#F59E0B' },
];

describe('settlement utils', () => {
  it('handles multi-currency equal and custom splits accurately', () => {
    const expenses: ExpenseRecord[] = [
      {
        id: 'e1',
        date: '2026-01-21',
        category: '食',
        title: '拉麵晚餐',
        amount: 10000, // 10000 * 0.22 = 2200 TWD，兩人平分各 1100
        currency: 'JPY',
        paidBy: 'a',
        splitMode: 'equal',
        participants: ['a', 'b'],
        createdAt: 1,
      },
      {
        id: 'e2',
        date: '2026-01-22',
        category: '住',
        title: '住宿差額',
        amount: 1000,
        currency: 'TWD',
        paidBy: 'b',
        splitMode: 'custom',
        participants: ['a', 'c'],
        customSplits: { a: 300, c: 700 },
        createdAt: 2,
      },
    ];

    const totals = calculateTripTotals(expenses, '2026-01-21', 0.22);
    expect(totals.dailyTotalTWD).toBe(2200);
    expect(totals.grandTotalTWD).toBe(3200);

    const result = calculateSettlement(expenses, members, 0.22);
    // a: paid 2200, share 1100+300=1400 -> net +800
    // b: paid 1000, share 1100 -> net -100
    // c: paid 0, share 700 -> net -700
    // d: 0
    const netMap = Object.fromEntries(result.memberSummaries.map((s) => [s.memberId, s.netTWD]));
    expect(netMap).toEqual({ a: 800, b: -100, c: -700, d: 0 });
    expect(result.transfers).toEqual([
      { fromId: 'c', toId: 'a', amountTWD: 700 },
      { fromId: 'b', toId: 'a', amountTWD: 100 },
    ]);
  });

  it('reduces exact-match pairs to minimal transfers', () => {
    const expenses: ExpenseRecord[] = [
      {
        id: 'e1',
        date: '2026-01-21',
        category: '食',
        title: '午餐',
        amount: 600,
        currency: 'TWD',
        paidBy: 'a',
        splitMode: 'equal',
        participants: ['a', 'b'], // b 欠 a 300
        createdAt: 1,
      },
      {
        id: 'e2',
        date: '2026-01-21',
        category: '樂',
        title: '露營地',
        amount: 1000,
        currency: 'TWD',
        paidBy: 'c',
        splitMode: 'equal',
        participants: ['c', 'd'], // d 欠 c 500
        createdAt: 2,
      },
    ];

    const result = calculateSettlement(expenses, members, 0.22);
    expect(result.transfers).toHaveLength(2);
    const totalTransferred = result.transfers.reduce((sum, t) => sum + t.amountTWD, 0);
    expect(totalTransferred).toBe(800);
  });

  it('clears balances with settlement records without inflating grandTotalTWD', () => {
    const expenses: ExpenseRecord[] = [
      {
        id: 'e1',
        date: '2026-01-21',
        category: '行',
        title: '新幹線',
        amount: 2000,
        currency: 'TWD',
        paidBy: 'a',
        splitMode: 'equal',
        participants: ['a', 'b'], // b 欠 a 1000
        createdAt: 1,
      },
      {
        id: 's1',
        date: '2026-01-22',
        type: 'settlement',
        category: '其他',
        title: '撫子 結清給 凜',
        amount: 1000,
        currency: 'TWD',
        paidBy: 'b',
        splitMode: 'equal',
        participants: ['a'],
        createdAt: 2,
      },
    ];

    const totals = calculateTripTotals(expenses, '2026-01-21', 0.22);
    expect(totals.grandTotalTWD).toBe(2000);

    const result = calculateSettlement(expenses, members.slice(0, 2), 0.22);
    expect(result.transfers).toHaveLength(0);
    expect(result.memberSummaries.every((s) => s.netTWD === 0)).toBe(true);
  });
});
