import { useEffect, useRef, useState } from 'react';
import { FlightInfo, LodgingInfo } from '../types/trip';
import { FlightCard } from './FlightCard';
import { LodgingCard } from './LodgingCard';

export type TravelDeckItem =
  | { kind: 'flight'; data: FlightInfo }
  | { kind: 'lodging'; data: LodgingInfo };

interface TravelCardDeckProps {
  items: TravelDeckItem[];
  selectedDate: string;
  onEditFlight: (flight: FlightInfo) => void;
  onEditLodging: (lodging: LodgingInfo) => void;
  onAddCard: () => void;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('button, a, input, select, textarea'));
}

export function TravelCardDeck({
  items,
  selectedDate,
  onEditFlight,
  onEditLodging,
  onAddCard,
}: TravelCardDeckProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragX, setDragX] = useState(0);
  const dragStartXRef = useRef<number | null>(null);
  const draggedRef = useRef(false);
  const lastDragXRef = useRef(0);
  const pointerActiveRef = useRef(false);

  useEffect(() => {
    setActiveIndex(0);
    setDragX(0);
    dragStartXRef.current = null;
    lastDragXRef.current = 0;
  }, [selectedDate]);

  const addCardButton = (
    <button
      type="button"
      onClick={onAddCard}
      className="text-[11px] font-bold text-blue-500 bg-white/95 hover:bg-blue-50 px-2.5 py-1 rounded-full border border-blue-100 shadow-sm transition-colors flex items-center whitespace-nowrap"
    >
      <i className="fa-solid fa-layer-group mr-1" />+ 卡片
    </button>
  );

  if (items.length === 0) {
    return (
      <div className="mb-3 w-[calc(100%-16px)] max-w-[312px] mx-auto flex items-center justify-end px-1">
        {addCardButton}
      </div>
    );
  }

  const safeIndex = activeIndex % items.length;

  const renderCard = (
    entry: TravelDeckItem,
    inDeck: boolean,
    isBehind = false,
    peekOnly = false
  ) =>
    entry.kind === 'flight' ? (
      <FlightCard
        flight={entry.data}
        onEdit={onEditFlight}
        inDeck={inDeck}
        isBehind={isBehind}
        peekOnly={peekOnly}
      />
    ) : (
      <LodgingCard
        lodging={entry.data}
        selectedDate={selectedDate}
        onEdit={onEditLodging}
        inDeck={inDeck}
        isBehind={isBehind}
        peekOnly={peekOnly}
      />
    );

  if (items.length === 1) {
    return (
      <div className="mb-5 w-[calc(100%-16px)] max-w-[312px] mx-auto select-none">
        {renderCard(items[0], true, false, false)}
        <div className="mt-1.5 flex items-center justify-end px-2">
          {addCardButton}
        </div>
      </div>
    );
  }

  const nextCard = () => setActiveIndex((prev) => (prev + 1) % items.length);
  const prevCard = () => setActiveIndex((prev) => (prev - 1 + items.length) % items.length);

  const beginSwipe = (clientX: number, target: EventTarget | null) => {
    if (isInteractiveTarget(target)) return;
    dragStartXRef.current = clientX;
    lastDragXRef.current = 0;
    draggedRef.current = false;
  };

  const moveSwipe = (clientX: number) => {
    if (dragStartXRef.current === null) return;
    const dx = clientX - dragStartXRef.current;
    if (Math.abs(dx) > 6) {
      draggedRef.current = true;
      lastDragXRef.current = dx;
      setDragX(dx);
    }
  };

  const endSwipe = () => {
    if (dragStartXRef.current === null) return;
    const dx = lastDragXRef.current;
    if (dx < -40) {
      nextCard();
    } else if (dx > 40) {
      prevCard();
    }
    dragStartXRef.current = null;
    lastDragXRef.current = 0;
    setDragX(0);
    window.setTimeout(() => {
      draggedRef.current = false;
    }, 60);
  };

  const isSwiping = dragX !== 0;

  return (
    <div className="mb-5 w-[calc(100%-16px)] max-w-[312px] mx-auto select-none">
      <div className="relative" style={{ marginBottom: items.length >= 3 ? 14 : 9 }}>
        {items.map((entry, idx) => {
          const offset = (idx - safeIndex + items.length) % items.length;
          const isFront = offset === 0;
          const key = `${entry.kind}-${entry.data.id}`;

          let transform: string;
          let transformOrigin: string;
          let opacity: number;
          let zIndex: number;
          let positionClass: string;

          if (offset === 0) {
            const tilt = dragX * 0.025;
            transform = `translate3d(${dragX}px, 0px, 0) scale(1) rotate(${tilt}deg)`;
            transformOrigin = '50% 50%';
            opacity = 1;
            zIndex = 30;
            positionClass = 'relative cursor-pointer touch-pan-y';
          } else if (offset === 1) {
            transform = 'translate3d(0px, 6px, 0) scale(0.968)';
            transformOrigin = '50% 100%';
            opacity = 0.96;
            zIndex = 20;
            positionClass = 'absolute inset-0 cursor-pointer';
          } else if (offset === 2) {
            transform = 'translate3d(0px, 11px, 0) scale(0.936)';
            transformOrigin = '50% 100%';
            opacity = 0.88;
            zIndex = 10;
            positionClass = 'absolute inset-0 cursor-pointer';
          } else {
            transform = 'translate3d(0px, 11px, 0) scale(0.91)';
            transformOrigin = '50% 100%';
            opacity = 0;
            zIndex = 0;
            positionClass = 'absolute inset-0 pointer-events-none';
          }

          const peekOnly = !isFront && !(offset === 1 && isSwiping);

          const transition =
            isFront && dragX !== 0
              ? 'none'
              : 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease';

          return (
            <div
              key={key}
              style={{
                transform,
                transformOrigin,
                opacity,
                zIndex,
                transition,
                willChange: 'transform',
              }}
              className={positionClass}
              aria-label={isFront ? '點擊或滑動切換下一張卡片' : '切換至此卡片'}
              onPointerDown={
                isFront
                  ? (e) => {
                      pointerActiveRef.current = true;
                      beginSwipe(e.clientX, e.target);
                    }
                  : undefined
              }
              onPointerMove={
                isFront
                  ? (e) => {
                      if (pointerActiveRef.current) moveSwipe(e.clientX);
                    }
                  : undefined
              }
              onPointerUp={
                isFront
                  ? () => {
                      pointerActiveRef.current = false;
                      endSwipe();
                    }
                  : undefined
              }
              onPointerCancel={
                isFront
                  ? () => {
                      pointerActiveRef.current = false;
                      endSwipe();
                    }
                  : undefined
              }
              onPointerLeave={
                isFront
                  ? () => {
                      if (pointerActiveRef.current) {
                        pointerActiveRef.current = false;
                        endSwipe();
                      }
                    }
                  : undefined
              }
              onTouchStart={
                isFront
                  ? (e) => {
                      if (!pointerActiveRef.current && e.touches[0]) {
                        beginSwipe(e.touches[0].clientX, e.target);
                      }
                    }
                  : undefined
              }
              onTouchMove={
                isFront
                  ? (e) => {
                      if (!pointerActiveRef.current && e.touches[0]) {
                        moveSwipe(e.touches[0].clientX);
                      }
                    }
                  : undefined
              }
              onTouchEnd={
                isFront
                  ? () => {
                      if (!pointerActiveRef.current) endSwipe();
                    }
                  : undefined
              }
              onClick={() => {
                if (isFront) {
                  if (!draggedRef.current) nextCard();
                } else {
                  setActiveIndex(idx);
                }
              }}
            >
              {renderCard(entry, true, !isFront, peekOnly)}
            </div>
          );
        })}
      </div>

      <div className="mt-1.5 flex items-center justify-between px-2 gap-2">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="旅途卡片指示器">
          {items.map((item, idx) => {
            const active = idx === safeIndex;
            const colorClass =
              item.kind === 'flight'
                ? active
                  ? 'bg-blue-500 w-5'
                  : 'bg-blue-200 w-2 hover:bg-blue-300'
                : active
                  ? 'bg-emerald-500 w-5'
                  : 'bg-emerald-200 w-2 hover:bg-emerald-300';
            return (
              <button
                key={`${item.kind}-${item.data.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`切換至第 ${idx + 1} 張卡片（${
                  item.kind === 'flight' ? '航班' : '住宿'
                }）`}
                onClick={() => setActiveIndex(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${colorClass}`}
              />
            );
          })}
        </div>

        {addCardButton}
      </div>
    </div>
  );
}
