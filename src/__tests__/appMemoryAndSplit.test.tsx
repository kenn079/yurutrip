import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { generateTripDates, getDefaultTripDateRange } from '../utils/date';

describe('App active-trip memory and split-bill flow', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('opens starter trip immediately, remembers newly created trip and day across remount, and computes split settlement', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    // 1. 直接進入預設範例行程，不先顯示行程清單
    expect(screen.getByRole('heading', { name: '富士山露營小旅行' })).toBeInTheDocument();
    expect(screen.getByText('Day 1')).toBeInTheDocument();

    // 2. 點擊標題切換行程 -> 新增第二趟行程「北海道露營團」
    await user.click(screen.getByRole('button', { name: '切換或管理行程' }));
    const switcher = screen.getByRole('dialog', { name: '我的行程清單' });
    await user.click(within(switcher).getByRole('button', { name: '新增行程' }));

    await user.type(screen.getByPlaceholderText('例如：北海道露營團'), '北海道露營團');
    await user.click(screen.getByRole('button', { name: '建立行程' }));

    expect(screen.getByRole('heading', { name: '北海道露營團' })).toBeInTheDocument();

    // 3. 切到 Day 3（依今天動態計算的預設日期）
    const defaults = getDefaultTripDateRange(5);
    const day3 = generateTripDates(defaults.startDate, defaults.endDate)[2];
    const escapedDay3 = day3.dayDisplay.replace('/', '\\/');
    await user.click(screen.getByRole('button', { name: new RegExp(escapedDay3) }));
    expect(screen.getByText('Day 3')).toBeInTheDocument();

    // 4. 模擬重開網頁（卸載再重新掛載 App）
    unmount();
    render(<App />);

    // 確認直接記憶並進入「北海道露營團」與 Day 3
    expect(screen.getByRole('heading', { name: '北海道露營團' })).toBeInTheDocument();
    expect(screen.getByText('Day 3')).toBeInTheDocument();

    // 5. 到「旅伴」分頁新增免登入虛擬旅伴「撫子」
    await user.click(screen.getByRole('button', { name: '旅伴' }));
    const companionInput = await screen.findByPlaceholderText('新增旅伴暱稱（免登入即可分帳）');
    await user.type(companionInput, '撫子');
    await user.click(screen.getByRole('button', { name: /加入$/ }));
    expect(screen.getByText('撫子')).toBeInTheDocument();

    // 6. 到「記帳」分頁記一筆台幣 1000 元，由「我」先付、兩人平分
    await user.click(screen.getByRole('button', { name: /記帳/ }));
    const expenseInput = await screen.findByPlaceholderText('品項名稱（例如：章魚燒、車票）');
    await user.type(expenseInput, '露營食材');
    await user.click(screen.getByRole('button', { name: 'TWD' }));
    await user.type(screen.getByPlaceholderText(/金額/), '1000');
    await user.click(screen.getByRole('button', { name: '加入紀錄' }));

    // 確認分帳結算頁顯示撫子應付給我 NT$ 500
    await user.click(screen.getByRole('button', { name: /分帳結算/ }));
    expect(await screen.findByText('NT$ 500')).toBeInTheDocument();
    expect(screen.getByText('應付 -NT$ 500')).toBeInTheDocument();
    expect(screen.getByText('應收 +NT$ 500')).toBeInTheDocument();
  });
});
