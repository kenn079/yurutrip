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
    ? 'mb-5 transform rotate-1 hover:rotate-0 transition-transform duration-300 shadow-sm'
    : isBehind
      ? 'h-full flex flex-col justify-between shadow-sm'
      : 'shadow-[0_6px_14px_-4px_rgba(15,23,42,0.12)]';

  const contentVisibilityClass = peekOnly ? 'opacity-0' : 'opacity-100';

  return (
    <div
      className={`${layoutClass} bg-white border-4 border-double border-blue-200 rounded-2xl p-4 relative overflow-hidden`}
    >
      {/* 四角裝飾（還原 sample/index.html） */}
      <div className="absolute top-0 left-0 w-8 h-8 bg-blue-100 rounded-br-2xl z-0" />
      <div className="absolute bottom-0 right-0 w-8 h-8 bg-blue-100 rounded-tl-2xl z-0" />

      <div
        className={`flex justify-between items-start mb-2 relative z-10 gap-2 ${contentVisibilityClass} transition-opacity duration-150`}
      >
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="bg-blue-500 text-white text-[10px] font-bold px-2 py-1 rounded-md flex items-center shadow-sm">
            <i className="fa-solid fa-paper-plane mr-1.5" /> {flight.type}
          </span>
          {flight.flightNumber && (
            <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
              {flight.flightNumber}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-blue-400 font-bold tracking-widest bg-white px-2 py-0.5 rounded-full border border-blue-100">
            {flight.from} <i className="fa-solid fa-arrow-right mx-1 text-[8px]" /> {flight.to}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(flight);
            }}
            aria-label="編輯航班"
            className="w-6 h-6 rounded-full bg-blue-50 text-blue-400 hover:bg-blue-100 hover:text-blue-600 flex items-center justify-center text-[10px] transition-colors"
          >
            <i className="fa-solid fa-pen" />
          </button>
        </div>
      </div>

      <div
        className={`flex justify-between items-center px-2 relative z-10 ${contentVisibilityClass} transition-opacity duration-150`}
      >
        <div className="text-center w-1/3">
          <h2 className="text-3xl font-black text-slate-700">{flight.from}</h2>
          <p className="text-sm font-bold text-slate-500 mt-1 bg-slate-100 rounded-md inline-block px-2">
            {flight.dep}
          </p>
        </div>
        <div className="flex-1 flex flex-col items-center px-2 relative top-1">
          <span className="text-blue-300 text-xl">△</span>
          <div className="w-full h-px border-b-2 border-dashed border-blue-300 absolute top-1/2 -z-10" />
          <p className="text-[10px] text-blue-400 mt-1 font-bold">FLIGHT</p>
        </div>
        <div className="text-center w-1/3">
          <h2 className="text-3xl font-black text-slate-700">{flight.to}</h2>
          <p className="text-sm font-bold text-slate-500 mt-1 bg-slate-100 rounded-md inline-block px-2">
            {flight.arr}
          </p>
        </div>
      </div>
    </div>
  );
}
