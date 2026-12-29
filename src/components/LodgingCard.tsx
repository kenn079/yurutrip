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
    ? 'mb-5 transform -rotate-1 hover:rotate-0 transition-transform duration-300 shadow-sm'
    : isBehind
      ? 'h-full shadow-sm'
      : 'shadow-[0_6px_14px_-4px_rgba(15,23,42,0.12)]';

  const contentVisibilityClass = peekOnly ? 'opacity-0' : 'opacity-100';

  return (
    <div
      className={`${layoutClass} bg-white border-4 border-double border-emerald-200 rounded-2xl p-4 relative overflow-hidden`}
    >
      {/* 四角裝飾（與航班卡呼應的露營森林綠） */}
      <div className="absolute top-0 left-0 w-8 h-8 bg-emerald-100 rounded-br-2xl z-0" />
      <div className="absolute bottom-0 right-0 w-8 h-8 bg-emerald-100 rounded-tl-2xl z-0" />

      <div
        className={`flex justify-between items-start mb-1.5 relative z-10 gap-2 ${contentVisibilityClass} transition-opacity duration-150`}
      >
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="bg-emerald-500 text-white text-[10px] font-bold px-2 py-1 rounded-md flex items-center shadow-sm">
            <i
              className={`fa-solid ${
                lodging.type === '露營場' ? 'fa-campground' : 'fa-hotel'
              } mr-1.5`}
            />
            {lodging.type}
          </span>
          <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
            {stayLabel}
          </span>
          {lodging.confirmationCode && (
            <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
              {lodging.confirmationCode}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-none">
          <button
            type="button"
            onClick={openGoogleMaps}
            aria-label="導航至住宿"
            title="導航至住宿"
            className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-500 hover:bg-emerald-100 hover:text-emerald-700 flex items-center justify-center text-[10px] transition-colors"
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
            className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-500 hover:bg-emerald-100 hover:text-emerald-700 flex items-center justify-center text-[10px] transition-colors"
          >
            <i className="fa-solid fa-pen" />
          </button>
        </div>
      </div>

      {/* 使用 h2 以避免影響既有測試以 h3 查詢行程項目 */}
      <h2
        className={`text-base font-black text-slate-700 truncate mb-2 relative z-10 px-1 ${contentVisibilityClass} transition-opacity duration-150`}
      >
        {lodging.name}
      </h2>

      <div
        className={`flex justify-between items-center px-2 relative z-10 ${contentVisibilityClass} transition-opacity duration-150`}
      >
        <div className="text-center w-1/3">
          <p className="text-[10px] font-bold text-emerald-500 tracking-wider">CHECK-IN</p>
          <p className="text-lg font-black text-slate-700 leading-tight">
            {formatShortDate(lodging.checkInDate)}
          </p>
          <p className="text-[11px] font-bold text-slate-500 mt-0.5 bg-slate-100 rounded-md inline-block px-2">
            {lodging.checkInTime}
          </p>
        </div>

        <div className="flex-1 flex flex-col items-center px-2 relative top-1">
          <span className="text-emerald-300 text-lg">△</span>
          <div className="w-full h-px border-b-2 border-dashed border-emerald-300 absolute top-1/2 -z-10" />
          <p className="text-[10px] text-emerald-500 mt-0.5 font-bold">
            {nights > 0 ? `${nights} 晚` : 'STAY'}
          </p>
        </div>

        <div className="text-center w-1/3">
          <p className="text-[10px] font-bold text-emerald-500 tracking-wider">CHECK-OUT</p>
          <p className="text-lg font-black text-slate-700 leading-tight">
            {formatShortDate(lodging.checkOutDate)}
          </p>
          <p className="text-[11px] font-bold text-slate-500 mt-0.5 bg-slate-100 rounded-md inline-block px-2">
            {lodging.checkOutTime}
          </p>
        </div>
      </div>
    </div>
  );
}
