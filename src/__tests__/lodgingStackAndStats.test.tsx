import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { TripFormModal } from '../components/TripFormModal';
import { createStarterDemoTrip } from '../utils/seedData';
import { normalizeTrip } from '../utils/storage';

describe('Stacked Lodging + Flight card deck & Expense Stats/Budget modal', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('stacks the demo lodging card behind the flight card and switches on click/dot, and adds a new lodging via + 卡片', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Both flight (JX800) and stacked lodging (本栖湖浩庵露營場 湖畔營位) exist on Day 1
    expect(screen.getByText('JX800')).toBeInTheDocument();
    expect(screen.getByText('本栖湖浩庵露營場 湖畔營位')).toBeInTheDocument();
    expect(screen.getByText('YURU SKY LOUNGE △')).toBeInTheDocument();
    expect(screen.getByText('YURU STAY CLUB △')).toBeInTheDocument();
    expect(screen.getByText('CAMP-204')).toBeInTheDocument();
    expect(screen.queryByText(/點擊或滑動切換/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /\+ 卡片/ })).toBeInTheDocument();

    // Behind card stays clamped to front card height with a compact 6px bottom peek
    const initialBehindWrapper = screen.getByLabelText('切換至此卡片');
    expect(initialBehindWrapper).toHaveClass('inset-0');
    expect(initialBehindWrapper.style.transform).toContain('translate3d(0px, 6px, 0) scale(0.968)');
    expect(initialBehindWrapper.firstElementChild).toHaveClass('h-full');

    // Clicking the front card cycles to card 2 (lodging card on front)
    await user.click(screen.getByLabelText('點擊或滑動切換下一張卡片'));
    expect(
      screen.getByRole('tab', { name: /第 2 張卡片（住宿）/ })
    ).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('點擊或滑動切換下一張卡片').firstElementChild).not.toHaveClass(
      'h-full'
    );
    expect(screen.getByLabelText('切換至此卡片').firstElementChild).toHaveClass('h-full');

    // Open unified "+ 卡片" modal, switch to 住宿卡, add a new hotel
    await user.click(screen.getByRole('button', { name: /\+ 卡片/ }));
    await user.click(screen.getByRole('button', { name: /住宿卡/ }));
    await user.type(
      screen.getByPlaceholderText('例如：本栖湖浩庵露營場 / 河口湖飯店'),
      '河口湖湖畔飯店'
    );
    await user.click(screen.getByRole('button', { name: '儲存' }));

    expect(screen.getAllByText('河口湖湖畔飯店')).toHaveLength(1);
    expect(screen.getAllByRole('tab')).toHaveLength(3);
  });

  it('shows date-shift option in TripFormModal when a trip only has lodgings and deduplicates flight IDs on normalizeTrip', async () => {
    const user = userEvent.setup();
    const baseTrip = createStarterDemoTrip();
    const lodgingOnlyTrip = {
      ...baseTrip,
      itinerary: {},
      flights: [],
      expenses: [],
    };

    const { container } = render(
      <TripFormModal
        open
        mode="edit"
        initialTrip={lodgingOnlyTrip}
        onSubmit={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const dateInputs = container.querySelectorAll('input[type="date"]');
    expect(dateInputs.length).toBeGreaterThanOrEqual(1);
    await user.clear(dateInputs[0] as HTMLInputElement);
    await user.type(dateInputs[0] as HTMLInputElement, '2026-08-16');

    expect(screen.getByText(/同步平移行程、航班、住宿與記帳日期/)).toBeInTheDocument();

    const normalized = normalizeTrip({
      ...baseTrip,
      flights: [
        { ...baseTrip.flights[0], id: 'fl_dup' },
        { ...baseTrip.flights[1], id: 'fl_dup' },
        { ...baseTrip.flights[1], id: 'fl_unique' },
      ],
    });
    expect(normalized?.flights.map((f) => f.id)).toEqual(['fl_dup', 'fl_unique']);
  });

  it('opens centered ExpenseStatsModal with animated pie chart and updates trip budget progress', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /記帳/ }));
    const triggerBtn = await screen.findByRole('button', { name: /花費統計 & 預算/ });
    // Demo trip: grandTotal = 3906, budget = 10000 -> 39%
    expect(triggerBtn).toHaveTextContent('39%');

    await user.click(triggerBtn);
    const dialog = await screen.findByRole('dialog', { name: '花費統計與預算' });

    expect(within(dialog).getByRole('img', { name: '各分類花費圓餅圖' })).toBeInTheDocument();
    expect(within(dialog).getByText('旅程預算進度')).toBeInTheDocument();
    expect(within(dialog).getByText('39%')).toBeInTheDocument();
    expect(within(dialog).getByText(/剩餘可用 NT\$ 6,094/)).toBeInTheDocument();
    // Category breakdown rows
    expect(within(dialog).getByText('行')).toBeInTheDocument();
    expect(within(dialog).getByText('住')).toBeInTheDocument();
    expect(within(dialog).getByText('樂')).toBeInTheDocument();
    expect(within(dialog).getByText('食')).toBeInTheDocument();

    // Update budget to NT$ 3,000 -> exceeds budget
    await user.click(within(dialog).getByRole('button', { name: '修改' }));
    const budgetInput = within(dialog).getByLabelText('旅程總預算');
    await user.clear(budgetInput);
    await user.type(budgetInput, '3000');
    await user.click(within(dialog).getByRole('button', { name: '儲存' }));

    expect(within(dialog).getByText('130%')).toBeInTheDocument();
    expect(within(dialog).getByText(/已超支 NT\$ 906/)).toBeInTheDocument();
  });
});
