import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  closestCenter,
  DndContext,
  DragEndEvent,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  FlightInfo,
  getCategoryBadgeClass,
  getCategoryBorderClass,
  ItineraryItem,
  LodgingInfo,
  Trip,
} from '../types/trip';
import { formatShortDate, generateTripDates, TripDateInfo } from '../utils/date';
import { buildGoogleMapsRouteUrl, isItinerarySortedByTime } from '../utils/itinerary';
import { TravelCardDeck, TravelDeckItem } from './TravelCardDeck';
import { TravelCardModal } from './TravelCardModal';
import { ItineraryModal } from './ItineraryModal';
import { ConfirmModal } from './ConfirmModal';
import { EmptyScheduleIllustration } from './EmptyIllustrations';

interface SortableItineraryCardProps {
  item: ItineraryItem;
  canMoveDate: boolean;
  onEdit: (item: ItineraryItem) => void;
  onAskMove: (item: ItineraryItem) => void;
  onQuickAddExpense?: (item: ItineraryItem) => void;
  onAskDelete: (item: ItineraryItem) => void;
}

function SortableItineraryCard({
  item,
  canMoveDate,
  onEdit,
  onAskMove,
  onQuickAddExpense,
  onAskDelete,
}: SortableItineraryCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 30 : 'auto',
    opacity: isDragging ? 0.85 : 1,
  };

  const openGoogleMaps = (location: string) => {
    const query = encodeURIComponent(location);
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${query}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  return (
    <div ref={setNodeRef} style={style} className="relative mb-7 group">
      <div className="absolute -left-[35px] top-6 z-10 triangle-icon filter drop-shadow-sm" />
      <div
        className={`bg-white p-4 rounded-2xl shadow-sm border-2 relative transition-all duration-200 hover:shadow-md ${getCategoryBorderClass(item.category)} ${
          isDragging ? 'sortable-dragging-card border-dashed border-orange-400 bg-amber-50' : ''
        }`}
      >
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label="拖曳排序"
          className="absolute right-2.5 top-2.5 text-slate-300 cursor-grab active:cursor-grabbing p-1.5 hover:text-orange-400 transition-colors touch-none"
        >
          <i className="fa-solid fa-grip-vertical" />
        </button>

        <div className="flex items-start gap-4">
          <div className="flex flex-col items-center min-w-[54px]">
            <span className="text-xl font-black text-slate-700 leading-tight tracking-tight">
              {item.time}
            </span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-md mt-1 font-bold ${getCategoryBadgeClass(item.category)}`}
            >
              {item.category}
            </span>
          </div>

          <div className="flex-1 pr-6 min-w-0">
            <h3 className="font-bold text-slate-700 text-lg leading-snug break-words">
              {item.location}
            </h3>
            {item.note && (
              <p className="text-sm text-slate-500 mt-1 whitespace-pre-line leading-relaxed break-words">
                {item.note}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 mt-3.5 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => openGoogleMaps(item.location)}
            className="flex-1 min-w-0 px-2 bg-blue-50 text-blue-500 border border-blue-100 text-xs py-2 rounded-xl font-bold hover:bg-blue-100 flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
          >
            <i className="fa-solid fa-map-location-dot" /> 導航
          </button>
          {onQuickAddExpense && (
            <button
              type="button"
              onClick={() => onQuickAddExpense(item)}
              aria-label="記這站的花費"
              title="記這站的花費"
              className="flex-1 min-w-0 px-2 bg-amber-50 text-orange-500 border border-orange-200 text-xs py-2 rounded-xl font-bold hover:bg-orange-100 flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
            >
              <i className="fa-solid fa-coins" /> 記花費
            </button>
          )}
          {canMoveDate && (
            <button
              type="button"
              onClick={() => onAskMove(item)}
              aria-label="移至其他天"
              title="移至其他天"
              className="w-8 h-8 flex-none bg-emerald-50 border border-emerald-200 text-emerald-600 text-xs rounded-xl hover:bg-emerald-100 transition-colors flex items-center justify-center"
            >
              <i className="fa-solid fa-calendar-day" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onEdit(item)}
            aria-label="編輯行程"
            className="w-8 h-8 flex-none bg-gray-50 border border-gray-100 text-slate-400 text-xs rounded-xl hover:bg-gray-100 transition-colors flex items-center justify-center"
          >
            <i className="fa-solid fa-pen" />
          </button>
          <button
            type="button"
            onClick={() => onAskDelete(item)}
            aria-label="刪除行程"
            className="w-8 h-8 flex-none bg-red-50 border border-red-100 text-red-400 text-xs rounded-xl hover:bg-red-100 transition-colors flex items-center justify-center"
          >
            <i className="fa-solid fa-trash" />
          </button>
        </div>
      </div>
    </div>
  );
}

interface ScheduleTabProps {
  trip: Trip;
  selectedDate: string;
  dates?: TripDateInfo[];
  onSaveFlight: (flight: Omit<FlightInfo, 'id'> & { id?: string }) => void;
  onDeleteFlight: (flightId: string) => void;
  onSaveLodging?: (lodging: Omit<LodgingInfo, 'id'> & { id?: string }) => void;
  onDeleteLodging?: (lodgingId: string) => void;
  onSaveItem: (item: Omit<ItineraryItem, 'id'> & { id?: string; targetDate?: string }) => void;
  onDeleteItem: (itemId: string) => void;
  onReorder: (items: ItineraryItem[]) => void;
  onSortByTime?: () => void;
  onMoveItemToDate?: (itemId: string, toDate: string) => void;
  onQuickAddExpense?: (item: ItineraryItem) => void;
}

export function ScheduleTab({
  trip,
  selectedDate,
  dates,
  onSaveFlight,
  onDeleteFlight,
  onSaveLodging,
  onDeleteLodging,
  onSaveItem,
  onDeleteItem,
  onReorder,
  onSortByTime,
  onMoveItemToDate,
  onQuickAddExpense,
}: ScheduleTabProps) {
  const [itineraryModalOpen, setItineraryModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingFlight, setEditingFlight] = useState<FlightInfo | null>(null);
  const [editingLodging, setEditingLodging] = useState<LodgingInfo | null>(null);
  const [deletingItem, setDeletingItem] = useState<ItineraryItem | null>(null);
  const [movingItem, setMovingItem] = useState<ItineraryItem | null>(null);

  const tripDates = useMemo(
    () => dates ?? generateTripDates(trip.startDate, trip.endDate),
    [dates, trip.startDate, trip.endDate]
  );

  const dayFlights = useMemo(
    () => (trip.flights || []).filter((f) => f.date === selectedDate),
    [trip.flights, selectedDate]
  );

  const dayLodgings = useMemo(
    () =>
      (trip.lodgings || []).filter(
        (l) => l.checkInDate <= selectedDate && selectedDate <= l.checkOutDate
      ),
    [trip.lodgings, selectedDate]
  );

  const deckItems = useMemo<TravelDeckItem[]>(
    () => [
      ...dayFlights.map((data) => ({ kind: 'flight' as const, data })),
      ...dayLodgings.map((data) => ({ kind: 'lodging' as const, data })),
    ],
    [dayFlights, dayLodgings]
  );

  const dayItinerary = useMemo(
    () => trip.itinerary[selectedDate] || [],
    [trip.itinerary, selectedDate]
  );

  const isSorted = useMemo(() => isItinerarySortedByTime(dayItinerary), [dayItinerary]);

  const routeUrl = useMemo(
    () => buildGoogleMapsRouteUrl(dayItinerary.map((i) => i.location)),
    [dayItinerary]
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = dayItinerary.findIndex((i) => i.id === active.id);
    const newIdx = dayItinerary.findIndex((i) => i.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;
    onReorder(arrayMove(dayItinerary, oldIdx, newIdx));
  };

  return (
    <div className="p-4 pb-24 max-w-lg mx-auto w-full">
      {/* 當日航班與住宿疊放卡片（點擊或左右滑動切換） */}
      <TravelCardDeck
        items={deckItems}
        selectedDate={selectedDate}
        onEditFlight={(fl) => {
          setEditingLodging(null);
          setEditingFlight(fl);
          setCardModalOpen(true);
        }}
        onEditLodging={(lg) => {
          setEditingFlight(null);
          setEditingLodging(lg);
          setCardModalOpen(true);
        }}
      />

      <div className="flex justify-between items-end mb-3 px-1 gap-2">
        <h2 className="text-lg font-bold text-slate-700 flex items-center">
          <span className="mr-2 text-orange-400 text-sm">●</span>
          {formatShortDate(selectedDate)} 行程
        </h2>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setEditingFlight(null);
              setEditingLodging(null);
              setCardModalOpen(true);
            }}
            className="text-[11px] font-bold text-blue-500 bg-white px-2.5 py-1 rounded-full border border-blue-100 shadow-sm hover:bg-blue-50 transition-colors"
          >
            <i className="fa-solid fa-layer-group mr-1" />+ 卡片
          </button>
          <button
            type="button"
            disabled={dayItinerary.length < 2 || !onSortByTime}
            onClick={() => onSortByTime?.()}
            className={`text-[11px] font-bold px-2.5 py-1 rounded-full border shadow-sm transition-colors flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed ${
              dayItinerary.length >= 2 && !isSorted
                ? 'bg-orange-400 text-white border-orange-400 hover:bg-orange-500'
                : 'bg-white text-slate-500 border-slate-200 hover:border-orange-200 hover:text-orange-500'
            }`}
            title="依時間自動排序今日行程"
          >
            <i className="fa-solid fa-arrow-down-short-wide" />
            依時間排序
          </button>
        </div>
      </div>

      {/* 今日 Google Maps 多點路線導覽（免 API Key） */}
      {dayItinerary.length > 0 && routeUrl && (
        <a
          href={routeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mb-4 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-blue-50 to-sky-50 border-2 border-blue-200 text-blue-600 shadow-sm hover:shadow-md hover:border-blue-300 transition-all flex items-center justify-between gap-2"
        >
          <span className="text-xs font-black flex items-center gap-2">
            <i className="fa-solid fa-route text-blue-500" />
            今日 Google Maps 多點路線
          </span>
          <span className="text-[10px] font-bold bg-white/90 text-blue-500 border border-blue-100 px-2 py-0.5 rounded-full flex-none">
            共 {dayItinerary.length} 站 <i className="fa-solid fa-arrow-up-right-from-square ml-1" />
          </span>
        </a>
      )}

      {dayItinerary.length > 0 ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext
            items={dayItinerary.map((i) => i.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="ml-4 border-l-2 border-dashed border-orange-200 min-h-[140px] pl-6 pb-2">
              {dayItinerary.map((item) => (
                <SortableItineraryCard
                  key={item.id}
                  item={item}
                  canMoveDate={tripDates.length > 1 && Boolean(onMoveItemToDate)}
                  onEdit={(it) => {
                    setEditingItem(it);
                    setItineraryModalOpen(true);
                  }}
                  onAskMove={(it) => setMovingItem(it)}
                  onQuickAddExpense={onQuickAddExpense}
                  onAskDelete={(it) => setDeletingItem(it)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        <div className="flex flex-col items-center justify-center py-9 px-4 text-slate-400 border-2 border-dashed border-orange-200 rounded-2xl mt-2 bg-white/60 ml-4">
          <EmptyScheduleIllustration className="w-48 max-w-full h-auto mb-2 select-none pointer-events-none" />
          <p className="text-sm font-bold text-slate-500">還沒有安排行程喔 △</p>
          <p className="text-xs opacity-80 mt-1">點擊下方按鈕開始規劃</p>
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setEditingItem(null);
          setItineraryModalOpen(true);
        }}
        className="w-full py-3.5 mt-4 rounded-2xl bg-white border-2 border-dashed border-blue-300 text-blue-500 font-bold shadow-sm hover:bg-blue-50 hover:border-blue-400 transition-all flex items-center justify-center gap-2"
      >
        <i className="fa-solid fa-plus" /> 新增行程
      </button>

      <ItineraryModal
        open={itineraryModalOpen}
        initialItem={editingItem}
        dates={tripDates}
        selectedDate={selectedDate}
        onSave={onSaveItem}
        onClose={() => setItineraryModalOpen(false)}
      />

      <TravelCardModal
        open={cardModalOpen}
        defaultDate={selectedDate}
        initialFlight={editingFlight}
        initialLodging={editingLodging}
        onSaveFlight={onSaveFlight}
        onDeleteFlight={onDeleteFlight}
        onSaveLodging={(lg) => onSaveLodging?.(lg)}
        onDeleteLodging={onDeleteLodging}
        onClose={() => setCardModalOpen(false)}
      />

      {/* 跨日搬移選擇器 */}
      <AnimatePresence>
        {movingItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-800/40 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center sm:p-4"
            onClick={() => setMovingItem(null)}
          >
            <motion.div
              role="dialog"
              aria-label="移至其他天"
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-campBg w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border-t-4 border-emerald-300 max-h-[75dvh] flex flex-col"
            >
              <div className="flex justify-between items-start gap-2 mb-3">
                <div className="min-w-0">
                  <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
                    <i className="fa-solid fa-calendar-day text-emerald-500" />
                    移至其他天
                  </h3>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {movingItem.time} · {movingItem.location}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMovingItem(null)}
                  className="text-slate-300 hover:text-slate-500 bg-white w-8 h-8 rounded-full flex items-center justify-center border border-slate-100 flex-none"
                >
                  <i className="fa-solid fa-times text-sm" />
                </button>
              </div>

              <div className="overflow-y-auto space-y-2 pr-0.5 scrollbar-hide flex-1">
                {tripDates.map((d, idx) => {
                  const isCurrent = d.fullDate === selectedDate;
                  const count = (trip.itinerary[d.fullDate] || []).length;
                  return (
                    <button
                      key={d.fullDate}
                      type="button"
                      disabled={isCurrent}
                      onClick={() => {
                        onMoveItemToDate?.(movingItem.id, d.fullDate);
                        setMovingItem(null);
                      }}
                      className={`w-full px-3.5 py-3 rounded-2xl border-2 text-left flex items-center justify-between transition-all ${
                        isCurrent
                          ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                          : 'bg-white border-emerald-100 hover:border-emerald-300 hover:bg-emerald-50/60 text-slate-700'
                      }`}
                    >
                      <span className="text-sm font-black">
                        Day {idx + 1} · {d.dayDisplay}（週{d.weekday}）
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isCurrent
                            ? 'bg-slate-200 text-slate-500'
                            : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                        }`}
                      >
                        {isCurrent ? '目前所在' : `${count} 個行程`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmModal
        open={Boolean(deletingItem)}
        title="刪除行程"
        message={`確定要刪除「${deletingItem?.location ?? ''}」嗎？`}
        confirmText="刪除"
        danger
        onCancel={() => setDeletingItem(null)}
        onConfirm={() => {
          if (deletingItem) onDeleteItem(deletingItem.id);
          setDeletingItem(null);
        }}
      />
    </div>
  );
}
