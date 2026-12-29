import { FlightInfo } from '../types/trip';

interface FlightCardProps {
  flight: FlightInfo;
  onEdit: (flight: FlightInfo) => void;
  inDeck?: boolean;
  isBehind?: boolean;
  peekOnly?: boolean;
}

export function FlightCard({
  flight,
  onEdit,
  inDeck = false,
  isBehind = false,
  peekOnly = false,
}: FlightCardProps) {
  const layoutClass = !inDeck
    ? 'mb-5 w-[calc(100%-16px)] max-w-[312px] mx-auto transition-transform duration-300'
    : isBehind
      ? 'h-full'
      : '';

  const contentVisibilityClass = peekOnly ? 'opacity-0' : 'opacity-100';
  const formattedDate = flight.date.replace(/-/g, '.');

  return (
    <div
      className={`${layoutClass} vip-card-flight vip-card-sweep p-4 relative overflow-hidden flex flex-col justify-between`}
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
          stroke="#2563eb"
          strokeWidth="2.2"
          fill="none"
        />
        <path
          d="M24 118 C56 102, 74 74, 92 42 C96 36, 100 36, 104 42 C122 74, 140 102, 174 118"
          stroke="#2563eb"
          strokeWidth="1.3"
          fill="none"
        />
        <path
          d="M40 120 C68 108, 82 88, 97 64 C112 88, 128 108, 158 120"
          stroke="#2563eb"
          strokeWidth="1"
          fill="none"
        />
      </svg>

      {/* 上列：獨立飛機圖示 + 俱樂部標題 / 標籤 + 編輯鈕 */}
      <div
        className={`flex justify-between items-center gap-2 relative z-10 ${contentVisibilityClass} transition-opacity duration-150`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span
            className="inline-flex items-center justify-center flex-none text-[#2563eb]"
            aria-hidden="true"
          >
            <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor">
              <path d="M22 2 2 9.5l7.5 3 2.5 7.5 4.2-4.8 4.8 3.3L22 2ZM11.2 12.1l6.2-6-8 4.8-3.8-1.5 11.4-4.2-5.8 6.9Z" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[9px] font-black tracking-[0.18em] leading-none text-[#2563eb] truncate">
              YURU SKY LOUNGE △
            </div>
            <div className="flex items-center gap-1 mt-1 flex-wrap">
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md text-white leading-none bg-[#3b82f6] shadow-[0_2px_6px_rgba(59,130,246,0.28)] whitespace-nowrap">
                {flight.type}
              </span>
              {flight.flightNumber && (
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-md leading-none bg-white/90 text-slate-600 border border-slate-400/25 max-w-[130px] truncate">
                  {flight.flightNumber}
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(flight);
          }}
          aria-label="編輯航班"
          className="w-6 h-6 rounded-full bg-white/90 hover:bg-white text-[#3b82f6] hover:text-blue-600 border border-blue-500/20 flex items-center justify-center flex-none text-[10px] transition-colors"
        >
          <i className="fa-solid fa-pen" />
        </button>
      </div>

      {/* 中段：大字機場代碼 + 圓潤無框時間 + 弧線航線 */}
      <div
        className={`flex items-center justify-between gap-1.5 relative z-10 my-1.5 min-w-0 ${contentVisibilityClass} transition-opacity duration-150`}
      >
        <div className="text-left min-w-0 max-w-[36%]">
          <h2 className="text-[26px] font-black tracking-tight leading-none text-[#1e293b] truncate">
            {flight.from}
          </h2>
          <p className="text-[12.5px] font-black tracking-wider text-[#1e293b] tabular-nums mt-1 whitespace-nowrap">
            {flight.dep}
          </p>
        </div>

        <div className="flex-1 min-w-[60px] flex flex-col items-center justify-center px-1">
          <svg className="w-full max-w-[84px] h-6" viewBox="0 0 100 30" fill="none" aria-hidden="true">
            <path
              d="M4 22 Q50 2 96 22"
              stroke="#2563eb"
              strokeWidth="1.6"
              strokeDasharray="3 3"
              opacity="0.65"
            />
            <circle cx="4" cy="22" r="2.6" fill="#3b82f6" />
            <circle cx="96" cy="22" r="2.6" fill="#3b82f6" />
            <path d="M50 7 L54 14 H46 Z" fill="#2563eb" />
          </svg>
          <p className="text-[9px] font-bold tracking-[0.16em] -mt-0.5 text-slate-500">PRIORITY</p>
        </div>

        <div className="text-right min-w-0 max-w-[36%]">
          <h2 className="text-[26px] font-black tracking-tight leading-none text-[#1e293b] truncate">
            {flight.to}
          </h2>
          <p className="text-[12.5px] font-black tracking-wider text-[#1e293b] tabular-nums mt-1 whitespace-nowrap">
            {flight.arr}
          </p>
        </div>
      </div>

      {/* 下列：漸層淡出細線（避免穿過右側富士山暗紋）+ 日期與航線 */}
      <div className={`relative z-10 min-w-0 ${contentVisibilityClass} transition-opacity duration-150`}>
        <div className="h-px w-3/4 bg-gradient-to-r from-blue-500/20 via-blue-500/10 to-transparent mb-2" />
        <div className="flex items-center text-[10px] font-bold tracking-wider tabular-nums text-slate-500 min-w-0 overflow-hidden">
          <span className="flex-none whitespace-nowrap">
            DATE · <strong className="font-black text-[#1e293b]">{formattedDate}</strong>
          </span>
          <span className="ml-2.5 text-slate-500 truncate min-w-0">
            {flight.from} ▸ {flight.to}
          </span>
        </div>
      </div>
    </div>
  );
}
