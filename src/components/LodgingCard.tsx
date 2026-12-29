import { LodgingInfo } from '../types/trip';
import { diffDays, formatShortDate } from '../utils/date';

interface LodgingCardProps {
  lodging: LodgingInfo;
  selectedDate: string;
  onEdit: (lodging: LodgingInfo) => void;
  inDeck?: boolean;
  isBehind?: boolean;
  peekOnly?: boolean;
}

export function LodgingCard({
  lodging,
  selectedDate,
  onEdit,
  inDeck = false,
  isBehind = false,
  peekOnly = false,
}: LodgingCardProps) {
  const nights = Math.max(0, diffDays(lodging.checkInDate, lodging.checkOutDate));
  const stayLabel =
    selectedDate === lodging.checkInDate && selectedDate === lodging.checkOutDate
      ? '當日住宿'
      : selectedDate === lodging.checkInDate
        ? '今日入住'
        : selectedDate === lodging.checkOutDate
          ? '今日退房'
          : '連住中';

  const openGoogleMaps = (e: React.MouseEvent) => {
    e.stopPropagation();
    const query = encodeURIComponent(lodging.address || lodging.name);
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${query}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const layoutClass = !inDeck
    ? 'mb-5 w-[calc(100%-16px)] max-w-[312px] mx-auto transition-transform duration-300'
    : isBehind
      ? 'h-full'
      : '';

  const contentVisibilityClass = peekOnly ? 'opacity-0' : 'opacity-100';

  return (
    <div
      className={`${layoutClass} vip-card-lodging vip-card-sweep p-4 relative overflow-hidden flex flex-col justify-between`}
    >
      {/* 富士山等高線暗紋（純 3 道同心弧線，無橫線） */}
      <svg
        className="absolute -right-2 -bottom-2 w-40 h-28 pointer-events-none select-none z-0"
        viewBox="0 0 180 120"
        fill="none"
        style={{ opacity: 0.08 }}
        aria-hidden="true"
      >
        <path
          d="M10 112 C45 92, 68 62, 86 24 C92 16, 102 16, 108 24 C126 62, 148 92, 180 112"
          stroke="#059669"
          strokeWidth="2.2"
          fill="none"
        />
        <path
          d="M24 118 C56 102, 74 74, 92 42 C96 36, 100 36, 104 42 C122 74, 140 102, 174 118"
          stroke="#059669"
          strokeWidth="1.3"
          fill="none"
        />
        <path
          d="M40 120 C68 108, 82 88, 97 64 C112 88, 128 108, 158 120"
          stroke="#059669"
          strokeWidth="1"
          fill="none"
        />
      </svg>

      {/* 上列：獨立住宿圖示 + 俱樂部標題 / 標籤 + 地圖與編輯鈕 */}
      <div
        className={`flex justify-between items-center gap-2 relative z-10 ${contentVisibilityClass} transition-opacity duration-150`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span
            className="inline-flex items-center justify-center flex-none text-[#059669]"
            aria-hidden="true"
          >
            {lodging.type === '露營場' ? (
              <svg
                className="w-[18px] h-[18px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 20 13.5 3.5M21 20 10.5 3.5M2 20h20" />
                <path
                  d="M12 7 20.5 20h-17L12 7Zm0 6.5L9 20h6l-3-6.5Z"
                  fill="currentColor"
                  stroke="none"
                />
              </svg>
            ) : (
              <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor">
                <path d="M3 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4h2a2 2 0 0 1 2 2v10h-2v-3h-2v3H9v-4H7v4H3Zm4-12v2h2V9H7Zm4 0v2h2V9h-2Zm-4 4v2h2v-2H7Zm4 0v2h2v-2h-2Zm6 0v2h2v-2h-2Z" />
              </svg>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[9px] font-black tracking-[0.18em] leading-none text-[#059669] truncate">
              YURU STAY CLUB △
            </div>
            <div className="flex items-center gap-1 mt-1 flex-wrap">
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md text-white leading-none bg-[#10b981] shadow-[0_2px_6px_rgba(16,185,129,0.26)] max-w-[96px] truncate">
                {lodging.type}
              </span>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full leading-none bg-white/90 text-[#047857] border border-emerald-500/30 whitespace-nowrap">
                {stayLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 flex-none">
          <button
            type="button"
            onClick={openGoogleMaps}
            aria-label="導航至住宿"
            title="導航至住宿"
            className="w-6 h-6 rounded-full bg-white/90 hover:bg-white text-[#059669] hover:text-emerald-700 border border-emerald-500/20 flex items-center justify-center text-[10px] transition-colors"
          >
            <i className="fa-solid fa-map-location-dot" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(lodging);
            }}
            aria-label="編輯住宿"
            className="w-6 h-6 rounded-full bg-white/90 hover:bg-white text-[#059669] hover:text-emerald-700 border border-emerald-500/20 flex items-center justify-center text-[10px] transition-colors"
          >
            <i className="fa-solid fa-pen" />
          </button>
        </div>
      </div>

      {/* 中段：使用 h2 以避免影響既有測試以 h3 查詢行程項目 */}
      <div
        className={`relative z-10 my-1 min-w-0 ${contentVisibilityClass} transition-opacity duration-150`}
      >
        <h2 className="text-[15px] font-black truncate w-full min-w-0 mb-1.5 text-[#1e293b]">
          {lodging.name}
        </h2>

        <div className="flex items-center justify-between gap-1 min-w-0">
          <div className="text-left min-w-0">
            <div className="text-[9px] font-bold tracking-wider text-[#059669]">CHECK-IN</div>
            <div className="flex items-baseline gap-1 mt-0.5 tabular-nums whitespace-nowrap">
              <span className="text-[15px] font-black leading-none text-[#1e293b]">
                {formatShortDate(lodging.checkInDate)}
              </span>
              <span className="text-[12.5px] font-black leading-none tracking-wide text-[#334155]">
                {lodging.checkInTime}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-center px-1 flex-none">
            <span className="text-xs leading-none text-[#059669]">△</span>
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full mt-0.5 whitespace-nowrap bg-emerald-500/15 text-[#047857]">
              {nights > 0 ? `${nights} 晚` : 'STAY'}
            </span>
          </div>

          <div className="text-right min-w-0">
            <div className="text-[9px] font-bold tracking-wider text-[#059669]">CHECK-OUT</div>
            <div className="flex items-baseline justify-end gap-1 mt-0.5 tabular-nums whitespace-nowrap">
              <span className="text-[15px] font-black leading-none text-[#1e293b]">
                {formatShortDate(lodging.checkOutDate)}
              </span>
              <span className="text-[12.5px] font-black leading-none tracking-wide text-[#334155]">
                {lodging.checkOutTime}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 下列：漸層淡出細線（避免穿過右側富士山暗紋）+ 訂房編號／住宿期間 */}
      <div className={`relative z-10 min-w-0 ${contentVisibilityClass} transition-opacity duration-150`}>
        <div className="h-px w-3/4 bg-gradient-to-r from-emerald-500/20 via-emerald-500/10 to-transparent mb-2" />
        <div className="flex items-center text-[10px] font-bold tracking-wider tabular-nums text-slate-500 min-w-0 overflow-hidden">
          {lodging.confirmationCode ? (
            <span className="truncate block w-full">
              RES. NO ·{' '}
              <strong className="font-mono font-black text-[#1e293b]">
                {lodging.confirmationCode}
              </strong>
            </span>
          ) : (
            <span className="truncate block w-full">
              STAY ·{' '}
              <strong className="font-black text-[#1e293b]">
                {lodging.checkInDate.replace(/-/g, '.')} –{' '}
                {lodging.checkOutDate.slice(5).replace(/-/g, '.')}
              </strong>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
