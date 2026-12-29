import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { Header } from '../components/Header';
import { ScheduleTab } from '../components/ScheduleTab';
import { ItineraryItem } from '../types/trip';
import { generateTripDates } from '../utils/date';
import { createStarterDemoTrip } from '../utils/seedData';
import {
  buildGoogleMapsRouteUrl,
  insertItineraryItemByTime,
  isItinerarySortedByTime,
  mapItineraryToExpenseCategory,
  parseTimeToMinutes,
  sortItineraryItemsByTime,
} from '../utils/itinerary';

describe('Offline PWA & Itinerary organization enhancements', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('parses times, inserts chronologically, detects unsorted lists, and sorts stably', () => {
    expect(parseTimeToMinutes('08:30')).toBe(510);
    expect(parseTimeToMinutes('invalid')).toBe(1440);

    const base: ItineraryItem[] = [
      { id: '1', time: '14:00', category: '交通', location: '新宿巴士總站', note: '' },
      { id: '2', time: '18:30', category: '美食', location: '露營咖哩泡麵', note: '' },
    ];

    const early = insertItineraryItemByTime(base, {
      id: '0',
      time: '08:30',
      category: '景點',
      location: '早餐店',
      note: '',
    });
    expect(early.map((i) => i.id)).toEqual(['0', '1', '2']);

    const middle = insertItineraryItemByTime(early, {
      id: '1b',
      time: '15:00',
      category: '景點',
      location: '河口湖',
      note: '',
    });
    expect(middle.map((i) => i.id)).toEqual(['0', '1', '1b', '2']);

    const sameTime = insertItineraryItemByTime(middle, {
      id: '1c',
      time: '15:00',
      category: '購物',
      location: '紀念品店',
      note: '',
    });
    expect(sameTime.map((i) => i.id)).toEqual(['0', '1', '1b', '1c', '2']);

    const late = insertItineraryItemByTime(sameTime, {
      id: '3',
      time: '21:00',
      category: '其他',
      location: '看星空',
      note: '',
    });
    expect(late.map((i) => i.id)).toEqual(['0', '1', '1b', '1c', '2', '3']);
    expect(isItinerarySortedByTime(late)).toBe(true);

    const shuffled = [late[5], late[1], late[0], late[3]];
    expect(isItinerarySortedByTime(shuffled)).toBe(false);
    expect(sortItineraryItemsByTime(shuffled).map((i) => i.id)).toEqual(['0', '1', '1c', '3']);
  });

  it('builds free Google Maps multi-stop route URLs cleanly and caps at 11 stops', () => {
    expect(buildGoogleMapsRouteUrl([])).toBeNull();
    expect(buildGoogleMapsRouteUrl(['本栖湖'])).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('本栖湖')}`
    );
    expect(buildGoogleMapsRouteUrl(['新宿', '新宿', '河口湖'])).toBe(
      `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent('新宿')}&destination=${encodeURIComponent('河口湖')}`
    );
    expect(buildGoogleMapsRouteUrl(['A', 'B|C', 'D', 'E'])).toBe(
      `https://www.google.com/maps/dir/?api=1&origin=A&destination=E&waypoints=${encodeURIComponent('B C|D')}`
    );

    const many = Array.from({ length: 15 }, (_, i) => `Stop${i + 1}`);
    const cappedUrl = buildGoogleMapsRouteUrl(many)!;
    expect(cappedUrl).toContain('origin=Stop1');
    expect(cappedUrl).toContain('destination=Stop11');
    expect(cappedUrl).not.toContain('Stop12');
  });

  it('maps itinerary categories to expense categories including accommodation keywords', () => {
    expect(mapItineraryToExpenseCategory('美食', '拉麵店')).toBe('食');
    expect(mapItineraryToExpenseCategory('交通', '新宿站')).toBe('行');
    expect(mapItineraryToExpenseCategory('航班', 'NRT')).toBe('行');
    expect(mapItineraryToExpenseCategory('購物', '伴手禮店')).toBe('其他');
    expect(mapItineraryToExpenseCategory('景點', '本栖湖浩庵露營場')).toBe('住');
    expect(mapItineraryToExpenseCategory('景點', '新倉山淺間公園')).toBe('樂');
    expect(mapItineraryToExpenseCategory('其他', '河口湖民宿')).toBe('住');
    expect(mapItineraryToExpenseCategory('其他', '泡湯')).toBe('其他');
  });

  it('renders icon-only offline badge in Header when isOnline is false', () => {
    const trip = createStarterDemoTrip();
    const dates = generateTripDates(trip.startDate, trip.endDate);
    render(
      <Header
        trip={trip}
        dates={dates}
        currentDayIndex={0}
        syncStatus="synced"
        isOnline={false}
        onSelectDate={vi.fn()}
        onOpenTripSwitcher={vi.fn()}
        onOpenTripSettings={vi.fn()}
      />
    );
    const offlineBadge = screen.getByRole('status', { name: '離線模式' });
    expect(offlineBadge.textContent?.trim()).toBe('');
    expect(screen.queryByRole('status', { name: '雲端已同步' })).not.toBeInTheDocument();
  });

  it('renders multi-stop route link and highlights one-click time sort when out of order', async () => {
    const user = userEvent.setup();
    const trip = createStarterDemoTrip();
    trip.itinerary['2026-08-14'] = [
      { id: 'late', time: '18:30', category: '美食', location: '露營咖哩泡麵', note: '' },
      { id: 'early', time: '14:00', category: '交通', location: '新宿巴士總站', note: '' },
      { id: 'mid', time: '16:00', category: '景點', location: '本栖湖浩庵露營場', note: '' },
    ];
    const onSortByTime = vi.fn();

    render(
      <ScheduleTab
        trip={trip}
        selectedDate="2026-08-14"
        onSaveFlight={vi.fn()}
        onDeleteFlight={vi.fn()}
        onSaveItem={vi.fn()}
        onDeleteItem={vi.fn()}
        onReorder={vi.fn()}
        onSortByTime={onSortByTime}
      />
    );

    const routeLink = screen.getByRole('link', { name: /今日 Google Maps 多點路線/ });
    expect(routeLink).toHaveAttribute(
      'href',
      buildGoogleMapsRouteUrl(['露營咖哩泡麵', '新宿巴士總站', '本栖湖浩庵露營場'])
    );

    const sortBtn = screen.getByRole('button', { name: /依時間排序/ });
    expect(sortBtn).not.toBeDisabled();
    expect(sortBtn.className).toContain('bg-orange-400');
    await user.click(sortBtn);
    expect(onSortByTime).toHaveBeenCalledTimes(1);
  });

  it('auto-inserts new itinerary item by time, moves item to another day with undo, and prefills quick expense across tabs', async () => {
    const user = userEvent.setup();
    render(<App />);

    // 1. Add an early 08:30 item on Day 1 -> must appear before 14:00 新宿巴士總站
    await user.click(screen.getByRole('button', { name: '新增行程' }));
    const timeInput = document.querySelector('input[type="time"]') as HTMLInputElement;
    // Use fireEvent-friendly clear/type via userEvent
    await user.clear(timeInput);
    await user.type(timeInput, '08:30');
    await user.type(screen.getByPlaceholderText('例如：本栖湖'), '早安咖啡站');
    await user.click(screen.getByRole('button', { name: '新增' }));

    const headingsAfterAdd = screen
      .getAllByRole('heading', { level: 3 })
      .map((el) => el.textContent);
    expect(headingsAfterAdd[0]).toBe('早安咖啡站');
    expect(headingsAfterAdd[1]).toBe('新宿巴士總站');

    // 2. Move 早安咖啡站 to Day 2 (8/15) via "移至其他天" picker
    const moveButtons = screen.getAllByRole('button', { name: '移至其他天' });
    await user.click(moveButtons[0]);
    const dialog = screen.getByRole('dialog', { name: '移至其他天' });
    await user.click(within(dialog).getByRole('button', { name: /Day 2 · 8\/15/ }));

    expect(screen.queryByText('早安咖啡站')).not.toBeInTheDocument();

    // Switch to Day 2 -> 早安咖啡站 should be inserted between 07:30 and 11:30
    const header = screen.getByRole('banner');
    await user.click(within(header).getByRole('button', { name: /8\/15/ }));
    const day2Headings = screen.getAllByRole('heading', { level: 3 }).map((el) => el.textContent);
    expect(day2Headings[0]).toBe('本栖湖湖畔日出');
    expect(day2Headings[1]).toBe('早安咖啡站');
    expect(day2Headings[2]).toBe('餺飥不動 河口湖店');

    // Click Undo ("復原") on the toast -> returns to Day 1
    await user.click(await screen.findByRole('button', { name: '復原' }));
    expect(screen.queryByText('早安咖啡站')).not.toBeInTheDocument();
    await user.click(within(header).getByRole('button', { name: /8\/14/ }));
    expect(await screen.findByText('早安咖啡站')).toBeInTheDocument();

    // 3. Click "記這站的花費" on 早安咖啡站 (category 景點 -> 樂) -> navigates to MoneyTab with prefill
    const quickButtons = screen.getAllByRole('button', { name: '記這站的花費' });
    await user.click(quickButtons[0]);

    const titleInput = (await screen.findByPlaceholderText(
      '品項名稱（例如：章魚燒、車票）'
    )) as HTMLInputElement;
    expect(titleInput.value).toBe('早安咖啡站');
    const categorySelect = screen.getByDisplayValue('樂') as HTMLSelectElement;
    expect(categorySelect.value).toBe('樂');

    // User enters amount and submits directly
    await user.type(screen.getByPlaceholderText(/金額/), '450');
    await user.click(screen.getByRole('button', { name: '加入紀錄' }));
    expect(await screen.findByText('早安咖啡站')).toBeInTheDocument();
  });
});
