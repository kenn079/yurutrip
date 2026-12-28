import { useMemo, useState } from 'react';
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
  Trip,
} from '../types/trip';
import { formatShortDate } from '../utils/date';
import { FlightCard } from './FlightCard';
import { FlightModal } from './FlightModal';
import { ItineraryModal } from './ItineraryModal';
import { ConfirmModal } from './ConfirmModal';

interface SortableItineraryCardProps {
  item: ItineraryItem;
  onEdit: (item: ItineraryItem) => void;
  onAskDelete: (item: ItineraryItem) => void;
}

function SortableItineraryCard({ item, onEdit, onAskDelete }: SortableItineraryCardProps) {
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
            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => openGoogleMaps(item.location)}
                className="flex-1 bg-blue-50 text-blue-500 border border-blue-100 text-xs py-2 rounded-xl font-bold hover:bg-blue-100 flex items-center justify-center gap-1.5 transition-colors"
              >
                <i className="fa-solid fa-map-location-dot" /> 導航
              </button>
              <button
                type="button"
                onClick={() => onEdit(item)}
                aria-label="編輯行程"
                className="px-3 bg-gray-50 border border-gray-100 text-slate-400 text-xs rounded-xl hover:bg-gray-100 transition-colors"
              >
                <i className="fa-solid fa-pen" />
              </button>
              <button
                type="button"
                onClick={() => onAskDelete(item)}
                aria-label="刪除行程"
                className="px-3 bg-red-50 border border-red-100 text-red-400 text-xs rounded-xl hover:bg-red-100 transition-colors"
              >
                <i className="fa-solid fa-trash" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ScheduleTabProps {
  trip: Trip;
  selectedDate: string;
  onSaveFlight: (flight: Omit<FlightInfo, 'id'> & { id?: string }) => void;
  onDeleteFlight: (flightId: string) => void;
  onSaveItem: (item: Omit<ItineraryItem, 'id'> & { id?: string }) => void;
  onDeleteItem: (itemId: string) => void;
  onReorder: (items: ItineraryItem[]) => void;
}

export function ScheduleTab({
  trip,
  selectedDate,
  onSaveFlight,
  onDeleteFlight,
  onSaveItem,
  onDeleteItem,
  onReorder,
}: ScheduleTabProps) {
  const [itineraryModalOpen, setItineraryModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);
  const [flightModalOpen, setFlightModalOpen] = useState(false);
  const [editingFlight, setEditingFlight] = useState<FlightInfo | null>(null);
  const [deletingItem, setDeletingItem] = useState<ItineraryItem | null>(null);

  const dayFlights = useMemo(
    () => (trip.flights || []).filter((f) => f.date === selectedDate),
    [trip.flights, selectedDate]
  );

  const dayItinerary = useMemo(
    () => trip.itinerary[selectedDate] || [],
    [trip.itinerary, selectedDate]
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
      {/* 當日航班登機證卡片 */}
      {dayFlights.map((flight) => (
        <FlightCard
          key={flight.id}
          flight={flight}
          onEdit={(fl) => {
            setEditingFlight(fl);
            setFlightModalOpen(true);
          }}
        />
      ))}

      <div className="flex justify-between items-end mb-4 px-1 gap-2">
        <h2 className="text-lg font-bold text-slate-700 flex items-center">
          <span className="mr-2 text-orange-400 text-sm">●</span>
          {formatShortDate(selectedDate)} 行程
        </h2>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setEditingFlight(null);
              setFlightModalOpen(true);
            }}
            className="text-[11px] font-bold text-blue-500 bg-white px-2.5 py-1 rounded-full border border-blue-100 shadow-sm hover:bg-blue-50 transition-colors"
          >
            <i className="fa-solid fa-plane mr-1" />+ 航班
          </button>
          <span className="text-[11px] text-slate-400 bg-white px-2 py-1 rounded-full border border-slate-100 shadow-sm">
            <i className="fa-solid fa-grip-vertical mr-1 text-orange-300" />
            拖曳排序
          </span>
        </div>
      </div>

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
                  onEdit={(it) => {
                    setEditingItem(it);
                    setItineraryModalOpen(true);
                  }}
                  onAskDelete={(it) => setDeletingItem(it)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        <div className="flex flex-col items-center justify-center py-14 text-slate-400 border-2 border-dashed border-orange-200 rounded-2xl mt-2 bg-white/60 ml-4">
          <span className="text-4xl mb-2 opacity-50">⛺</span>
          <p className="text-sm font-medium">還沒有安排行程喔 △</p>
          <p className="text-xs opacity-70 mt-1">點擊下方按鈕開始規劃</p>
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
        onSave={onSaveItem}
        onClose={() => setItineraryModalOpen(false)}
      />

      <FlightModal
        open={flightModalOpen}
        defaultDate={selectedDate}
        initialFlight={editingFlight}
        onSave={onSaveFlight}
        onDelete={onDeleteFlight}
        onClose={() => setFlightModalOpen(false)}
      />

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
