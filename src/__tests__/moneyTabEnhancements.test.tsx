import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MoneyTab } from '../components/MoneyTab';
import { createNewTrip, createStarterDemoTrip } from '../utils/seedData';

describe('MoneyTab multi-currency selector enhancements', () => {
  it('allows actively selecting a third currency in a JPY trip and switching back and forth cleanly', async () => {
    const user = userEvent.setup();
    const trip = createStarterDemoTrip();
    const onSaveExpense = vi.fn();

    render(
      <MoneyTab
        trip={trip}
        selectedDate={trip.startDate}
        onUpdateExchangeRate={vi.fn()}
        onUpdateCustomRate={vi.fn()}
        onSaveExpense={onSaveExpense}
        onDeleteExpense={vi.fn()}
        onMarkTransferSettled={vi.fn()}
        onToast={vi.fn()}
      />
    );

    const otherSelect = screen.getByLabelText('其他幣別') as HTMLSelectElement;
    await user.selectOptions(otherSelect, 'USD');
    expect(otherSelect.value).toBe('USD');
    // Immediately shows USD custom rate editor in the top summary card
    expect(screen.getByLabelText('USD 匯率')).toBeInTheDocument();

    // Switch to EUR, then to JPY, then back to USD — selector must remain available
    await user.selectOptions(otherSelect, 'EUR');
    expect(otherSelect.value).toBe('EUR');
    await user.click(screen.getByRole('button', { name: 'JPY' }));
    expect(otherSelect.value).toBe('');
    await user.selectOptions(otherSelect, 'USD');
    expect(otherSelect.value).toBe('USD');

    await user.type(screen.getByPlaceholderText('品項名稱（例如：章魚燒、車票）'), '機場免稅');
    await user.type(screen.getByPlaceholderText(/金額/), '50');
    await user.click(screen.getByRole('button', { name: '加入紀錄' }));

    expect(onSaveExpense).toHaveBeenCalledTimes(1);
    expect(onSaveExpense.mock.calls[0][0]).toMatchObject({
      title: '機場免稅',
      amount: 50,
      currency: 'USD',
    });
  });

  it('shows the currency selector in a TWD trip so foreign-currency expenses can be logged and rate-adjusted', async () => {
    const user = userEvent.setup();
    const twdTrip = createNewTrip({
      title: '澎湖跳島',
      startDate: '2026-09-01',
      endDate: '2026-09-03',
      currency: 'TWD',
    });
    const onUpdateCustomRate = vi.fn();
    const onSaveExpense = vi.fn();

    render(
      <MoneyTab
        trip={twdTrip}
        selectedDate={twdTrip.startDate}
        onUpdateExchangeRate={vi.fn()}
        onUpdateCustomRate={onUpdateCustomRate}
        onSaveExpense={onSaveExpense}
        onDeleteExpense={vi.fn()}
        onMarkTransferSettled={vi.fn()}
        onToast={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'TWD' })).toBeInTheDocument();
    const otherSelect = screen.getByLabelText('其他幣別') as HTMLSelectElement;
    await user.selectOptions(otherSelect, 'USD');
    expect(otherSelect.value).toBe('USD');

    const rateInput = screen.getByLabelText('USD 匯率');
    fireEvent.focus(rateInput);
    fireEvent.change(rateInput, { target: { value: '31.5' } });
    expect(onUpdateCustomRate).toHaveBeenLastCalledWith('USD', 31.5);

    await user.type(screen.getByPlaceholderText('品項名稱（例如：章魚燒、車票）'), '國際訂房');
    await user.type(screen.getByPlaceholderText(/金額/), '120');
    await user.click(screen.getByRole('button', { name: '加入紀錄' }));

    expect(onSaveExpense).toHaveBeenCalledTimes(1);
    expect(onSaveExpense.mock.calls[0][0]).toMatchObject({
      title: '國際訂房',
      amount: 120,
      currency: 'USD',
    });
  });

  it('supports picking a date when adding a new expense and changing the date when editing', async () => {
    const user = userEvent.setup();
    const trip = createStarterDemoTrip();
    const onSaveExpense = vi.fn();

    render(
      <MoneyTab
        trip={trip}
        selectedDate="2026-08-14"
        onUpdateExchangeRate={vi.fn()}
        onSaveExpense={onSaveExpense}
        onDeleteExpense={vi.fn()}
        onMarkTransferSettled={vi.fn()}
        onToast={vi.fn()}
      />
    );

    const dateSelect = screen.getByLabelText('支出日期') as HTMLSelectElement;
    expect(dateSelect.value).toBe('2026-08-14');

    // Add an expense for Day 2 while Header stays on Day 1
    await user.selectOptions(dateSelect, '2026-08-15');
    await user.type(screen.getByPlaceholderText('品項名稱（例如：章魚燒、車票）'), '補記宵夜');
    await user.type(screen.getByPlaceholderText(/金額/), '900');
    await user.click(screen.getByRole('button', { name: '加入紀錄' }));

    expect(onSaveExpense).toHaveBeenCalledTimes(1);
    expect(onSaveExpense.mock.calls[0][0]).toMatchObject({
      title: '補記宵夜',
      date: '2026-08-15',
    });

    // Edit an existing Day 1 expense and move it to Day 3
    onSaveExpense.mockClear();
    const editButtons = screen.getAllByRole('button', { name: '編輯支出' });
    await user.click(editButtons[0]);
    expect(dateSelect.value).toBe('2026-08-14');

    await user.selectOptions(dateSelect, '2026-08-16');
    await user.click(screen.getByRole('button', { name: '儲存修改' }));

    expect(onSaveExpense).toHaveBeenCalledTimes(1);
    expect(onSaveExpense.mock.calls[0][0]).toMatchObject({
      date: '2026-08-16',
    });
  });
});
