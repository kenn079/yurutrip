import { AppTab } from '../types/trip';

interface BottomNavProps {
  currentTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  pendingFriendRequests: number;
}

export function BottomNav({
  currentTab,
  onChangeTab,
  pendingFriendRequests,
}: BottomNavProps) {
  const activeTabIndex = currentTab === 'schedule' ? 0 : currentTab === 'money' ? 1 : 2;

  const buttonClass = (tab: AppTab) =>
    `relative z-10 flex items-center justify-center py-2.5 rounded-full transition-all duration-200 cursor-pointer ${
      currentTab === tab
        ? 'text-orange-500'
        : 'text-[#6e6457] hover:text-[#2f2a24]'
    }`;

  return (
    <div
      className="fixed bottom-4 inset-x-4 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 z-40 flex items-center justify-start md:justify-center pointer-events-none"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <nav
        aria-label="主導覽"
        className="liquid-glass pointer-events-auto relative grid grid-cols-3 p-1 rounded-full w-[196px] sm:w-[216px]"
      >
        {/* 平滑滑動的 Liquid Glass 膠囊指示器 */}
        <span
          aria-hidden="true"
          className="liquid-glass-pill absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-full pointer-events-none"
          style={{
            transform: `translateX(${activeTabIndex * 100}%)`,
          }}
        />

        {/* 按鈕 1：行程（單色實心帳篷 △） */}
        <button
          type="button"
          aria-label="行程"
          title="行程"
          aria-current={currentTab === 'schedule' ? 'page' : undefined}
          onClick={() => onChangeTab('schedule')}
          className={buttonClass('schedule')}
        >
          <svg
            className="w-[22px] h-[22px]"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            {/* 沿帳篷兩側自然延伸至頂端交叉的營柱（X 叉叉） */}
            <path
              d="M3 20 13.6 3.5M21 20 10.4 3.5"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            {/* 單色實心帳篷主體（門開口鏤空） */}
            <path
              d="M12 6 21 20H3L12 6Zm0 7.5-3 6.5h6l-3-6.5Z"
              fill="currentColor"
              fillRule="evenodd"
              clipRule="evenodd"
            />
            {/* 地面底線 */}
            <path
              d="M2 20h20"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>

        {/* 按鈕 2：記帳（單色實心皮夾，無通知徽章） */}
        <button
          type="button"
          aria-label="記帳"
          title="記帳"
          aria-current={currentTab === 'money' ? 'page' : undefined}
          onClick={() => onChangeTab('money')}
          className={buttonClass('money')}
        >
          <svg
            className="w-[22px] h-[22px]"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            {/* 頂部翻蓋 */}
            <path
              d="M5.5 6.8V5.2A2.2 2.2 0 0 1 7.7 3h8.8a2.2 2.2 0 0 1 2.2 2.2v1.6H5.5Z"
              fill="currentColor"
            />
            {/* 單色實心皮夾主體（扣環圓點鏤空） */}
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M2.5 10.2A3 3 0 0 1 5.5 7.2h13a3 3 0 0 1 3 3v7.3a3 3 0 0 1-3 3h-13a3 3 0 0 1-3-3v-7.3Zm13.4 2.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Z"
              fill="currentColor"
            />
          </svg>
        </button>

        {/* 按鈕 3：旅伴（單色實心雙人） */}
        <button
          type="button"
          aria-label="旅伴"
          title="旅伴"
          aria-current={currentTab === 'companions' ? 'page' : undefined}
          onClick={() => onChangeTab('companions')}
          className={buttonClass('companions')}
        >
          <svg
            className="w-[22px] h-[22px]"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            {/* 前方旅伴 */}
            <circle cx="9" cy="7.6" r="3.9" fill="currentColor" />
            <path
              d="M2.2 20.2c0-3.8 3-6.6 6.8-6.6s6.8 2.8 6.8 6.6H2.2Z"
              fill="currentColor"
            />
            {/* 後方旅伴 */}
            <circle cx="16.8" cy="8.6" r="3" fill="currentColor" />
            <path
              d="M17.5 14.3c2.5.4 4.3 2.5 4.3 5.9h-4.4c-.1-2.2-.8-4.2-2-5.6.6-.2 1.3-.3 2.1-.3Z"
              fill="currentColor"
            />
          </svg>
          {pendingFriendRequests > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-1 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-nadeshikoPink text-white text-[9px] font-black flex items-center justify-center shadow-sm ring-1 ring-white"
            >
              {pendingFriendRequests}
            </span>
          )}
        </button>
      </nav>
    </div>
  );
}
