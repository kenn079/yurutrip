import { useId } from 'react';

interface IllustrationProps {
  className?: string;
}

/** 空行程：極簡單色細線帳篷 × 富士山 × 三層松樹 × 地圖與營燈 */
export function EmptyScheduleIllustration({ className }: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const mFuji = `es-fuji-${uid}`;
  const mPoles = `es-poles-${uid}`;
  const mPine = `es-pine-${uid}`;
  const mUnderFg = `es-under-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 220 156"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <mask id={mFuji} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="220" height="156" fill="white" />
          <path
            d="M42 118 C52 101 62 85 73 69 Q91 71 104 75 C111 90 117 104 122 118 Z"
            fill="black"
          />
          <path
            d="M164 58 C160 66 155 73 151 80 L157 80 C152 87 148 94 145 101 L152 101 C148 106 146 110 145 112 L161.5 112 L161.5 118 L167.5 118 L167.5 112 L183 112 C182 110 180 106 176 101 L183 101 C180 94 176 87 171 80 L177 80 C173 73 168 66 164 58 Z"
            fill="black"
          />
          <path
            d="M125 104 C125 99 135 99 135 104 L137 106 L137 121 L123 121 L123 106 Z"
            fill="black"
          />
        </mask>

        <mask id={mPoles} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="220" height="156" fill="white" />
          <path
            d="M42 118 C52 101 62 85 73 69 Q91 71 104 75 C111 90 117 104 122 118 Z"
            fill="black"
          />
        </mask>

        <mask id={mPine} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="220" height="156" fill="white" />
          <path
            d="M42 118 C52 101 62 85 73 69 Q91 71 104 75 C111 90 117 104 122 118 Z"
            fill="black"
          />
          <path
            d="M125 104 C125 99 135 99 135 104 L137 106 L137 121 L123 121 L123 106 Z"
            fill="black"
          />
        </mask>

        <mask id={mUnderFg} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="220" height="156" fill="white" />
          <path
            d="M80 122 L93 118 L104 121 L113 118 L113 130 L104 133 L93 130 L80 134 Z"
            fill="black"
          />
          <path
            d="M125 104 C125 99 135 99 135 104 L137 106 L137 121 L123 121 L123 106 Z"
            fill="black"
          />
          <rect x="122.5" y="119" width="15" height="5" rx="2" fill="black" />
        </mask>
      </defs>

      <g stroke="#2D2926" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M48 44 H68 C70.5 44 72 42.2 71 40.3 C70.2 38.8 68.3 38.6 67 39 C66 35.1 61.5 34.2 59.2 37.2 C57.2 36.2 54.3 37.6 54.3 40 C51.2 39.8 48 41.2 48 44 Z"
          strokeWidth="1.7"
        />

        <g mask={`url(#${mFuji})`}>
          <path d="M68 118 C88 98 102 72 111 47 Q117 46.5 123 47 C132 72 146 98 166 118" />
          <path
            d="M103.5 62 Q108 64 111.5 59.5 Q116.5 64 121.5 59.5 Q125.5 64 130.5 61.5"
            strokeWidth="1.6"
          />
        </g>

        <g mask={`url(#${mPine})`}>
          <path
            d="M164 58 C160 66 155 73 151 80 Q154.5 80.5 157 80 C152 87 148 94 145 101 Q149 101.5 152 101 C148 106 146 110 145 112 Q164 113.5 183 112 C182 110 180 106 176 101 Q179 101.5 183 101 C180 94 176 87 171 80 Q173.5 80.5 177 80 C173 73 168 66 164 58 Z"
            strokeWidth="1.9"
          />
          <path d="M161.5 112.5 V118 M167.5 112.5 V118" strokeWidth="1.9" />
        </g>

        <g mask={`url(#${mPoles})`}>
          <path d="M68 60 L75 72 M78 60 L71 72" strokeWidth="2" />
        </g>

        <g mask={`url(#${mUnderFg})`}>
          <path d="M26 118 H189" strokeWidth="1.6" />
          <path d="M56 95 L34 118" strokeWidth="1.4" strokeDasharray="3 3" />
          <path d="M31.5 114.5 L34.5 119.5" strokeWidth="1.8" />
          <path d="M73 69 Q91 71 104 75 C111 90 117 104 122 118 H104" />
          <path d="M42 118 C52 101 62 85 73 69 C84 85 94 101 104 118" />
          <path d="M42 118 H104" />
          <path d="M60 118 Q66 104 73 92 Q80 104 86 118" strokeWidth="1.8" />
          <path d="M73 92 Q62 103 53 118" strokeWidth="1.5" />
          <path d="M73 92 Q84 103 93 118" strokeWidth="1.5" />
        </g>

        <g>
          <path
            d="M80 122 L93 118 L104 121 L113 118 L113 130 L104 133 L93 130 L80 134 Z"
            strokeWidth="1.7"
          />
          <path d="M93 118 V130 M104 121 V133" strokeWidth="1.4" />
          <path
            d="M84.5 127.5 Q92 124 99.5 126.5 T105.5 124.5"
            strokeWidth="1.3"
            strokeDasharray="1.8 2.4"
          />
        </g>

        <g>
          <path d="M125 105 C125 99.5 135 99.5 135 105" strokeWidth="1.6" />
          <path d="M123 107 Q130 102.5 137 107 Z" strokeWidth="1.7" />
          <path d="M124 107 Q123 113.5 124 119.5 H136 Q137 113.5 136 107" strokeWidth="1.7" />
          <rect x="122.5" y="119.5" width="15" height="4" rx="1.8" strokeWidth="1.7" />
        </g>
      </g>

      <circle cx="130" cy="113.5" r="2.2" fill="#F59E0B" />
      <circle cx="107.8" cy="123.8" r="1.9" fill="#F59E0B" />
    </svg>
  );
}

/** 空支出：隨意散落戶外掀蓋短夾 × 收據 × 兩枚硬幣 × 小手帳 × 斜放鉛筆 */
export function EmptyExpensesIllustration({ className }: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const mBill = `ee-bill-${uid}`;
  const mWallet = `ee-wallet-${uid}`;
  const mNotebook = `ee-notebook-${uid}`;
  const mUnderPencil = `ee-under-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 220 156"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <mask id={mBill} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="220" height="156" fill="white" />
          <g transform="translate(71, 82) rotate(-9)">
            <rect
              x="-30"
              y="-26"
              width="60"
              height="52"
              rx="6.5"
              fill="black"
              stroke="black"
              strokeWidth="1"
            />
          </g>
        </mask>

        <mask id={mWallet} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="220" height="156" fill="white" />
          <circle cx="42" cy="110" r="9.6" fill="black" stroke="black" strokeWidth="1" />
        </mask>

        <mask id={mNotebook} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="220" height="156" fill="white" />
          <g transform="translate(71, 82) rotate(-9)">
            <rect
              x="-30"
              y="-26"
              width="60"
              height="52"
              rx="6.5"
              fill="black"
              stroke="black"
              strokeWidth="0.8"
            />
          </g>
          <path
            d="M148 116 H155 V134.5 L151.5 131.2 L148 134.5 Z"
            fill="black"
            stroke="black"
            strokeWidth="0.8"
          />
          <circle cx="111.5" cy="123" r="6.3" fill="black" stroke="black" strokeWidth="0.8" />
        </mask>

        <mask id={mUnderPencil} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="220" height="156" fill="white" />
          <g transform="translate(49, 126) rotate(7)">
            <path
              d="M2 0 H48 L56.5 3.5 L48 7 H2 C0.8 7 0 6 0 4.8 V2.2 C0 1 0.8 0 2 0 Z"
              fill="black"
              stroke="black"
              strokeWidth="1"
            />
          </g>
          <circle cx="42" cy="110" r="9.8" fill="black" />
          <circle cx="111.5" cy="123" r="6.5" fill="black" />
          <path d="M148 116 H155 V134.5 L151.5 131.2 L148 134.5 Z" fill="black" />
        </mask>
      </defs>

      <g stroke="#2D2926" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <g mask={`url(#${mUnderPencil})`}>
          <path d="M25 119 H35" strokeWidth="1.4" opacity="0.7" />
          <path d="M122 128 Q133 127.5 144 128" strokeWidth="1.4" opacity="0.7" />
          <path d="M174 123 H188" strokeWidth="1.4" opacity="0.7" />
        </g>

        <g mask={`url(#${mBill})`}>
          <g transform="translate(69, 55) rotate(-17)">
            <path
              d="M-21 15 V-9.5 C-21 -11 -19.8 -12 -18.3 -12 H18.3 C19.8 -12 21 -11 21 -9.5 V15"
              strokeWidth="1.7"
            />
            <path d="M-13.5 -6 H-2 M-13.5 -1.6 H-6" strokeWidth="1.3" />
            <circle cx="11" cy="-3.8" r="2.7" strokeWidth="1.3" />
          </g>
        </g>

        <g mask={`url(#${mNotebook})`}>
          <g transform="translate(148, 96) rotate(7)">
            <path
              d="M-29 -20 C-19.5 -23.2 -9 -23.2 0 -19 V21 C-9 16.8 -19.5 16.8 -29 20 Z"
              strokeWidth="1.9"
            />
            <path
              d="M0 -19 C9 -23.2 19.5 -23.2 30 -20 V20 C19.5 16.8 9 16.8 0 21"
              strokeWidth="1.9"
            />
            <path
              d="M-29 -17 L-31.5 -16.5 V23 C-21.5 19.5 -10 19.5 0 24 C10 19.5 21.5 19.5 32.5 23 V-16.5 L30 -17"
              strokeWidth="1.6"
            />
            <path
              d="M-21 -9 Q-14.5 -10 -8 -9 M-21 -1 Q-15.5 -2 -10 -1"
              strokeWidth="1.5"
            />
            <path
              d="M8 -10 Q14.5 -11 22 -10 M8 -2 Q13.5 -3 20 -2 M8 6 Q12.5 5.5 16.5 6"
              strokeWidth="1.5"
            />
          </g>
        </g>

        <path d="M148 115 V134.5 L151.5 131.2 L155 134.5 V115" strokeWidth="1.7" />

        <g mask={`url(#${mWallet})`}>
          <g transform="translate(71, 82) rotate(-9)">
            <path d="M-30 -13 H-34.5 V-6.5 H-30" strokeWidth="1.6" />
            <path
              d="M-34.5 -12 C-39.5 -13.5 -41.5 -10 -41.5 -7 C-41.5 -3.8 -38.5 -1.8 -35.2 -2.8 C-33.5 -3.3 -32.8 -5 -33.5 -6.5"
              strokeWidth="1.6"
            />
            <rect x="-30" y="-26" width="60" height="52" rx="6.5" strokeWidth="2" />
            <path
              d="M-30 -19 C-30 -7.5 -22 0 -10.5 0 H10.5 C22 0 30 -7.5 30 -19"
              strokeWidth="1.9"
            />
            <path
              d="M-25 -18 C-24.5 -9.5 -18.5 -3.5 -10 -3.5 H10 C18.5 -3.5 24.5 -9.5 25 -18"
              strokeWidth="1.3"
              strokeDasharray="2.5 2.5"
            />
            <path d="M-25 21.2 H25" strokeWidth="1.2" strokeDasharray="2.5 2.8" />
            <circle cx="0" cy="-8.5" r="4.6" strokeWidth="1.7" />
          </g>
        </g>

        <g>
          <circle cx="42" cy="110" r="9.6" strokeWidth="1.9" />
          <circle cx="42" cy="110" r="7" strokeWidth="1.1" opacity="0.55" />
          <circle cx="42" cy="110" r="2.6" strokeWidth="1.6" />
        </g>
        <g>
          <circle cx="111.5" cy="123" r="6.2" strokeWidth="1.7" />
          <circle cx="111.5" cy="123" r="4" strokeWidth="1" opacity="0.55" />
        </g>

        <g transform="translate(49, 126) rotate(7)">
          <path
            d="M2 0 H48 L56.5 3.5 L48 7 H2 C0.8 7 0 6 0 4.8 V2.2 C0 1 0.8 0 2 0 Z"
            strokeWidth="1.7"
          />
          <path d="M7 0 V7 M12.5 0 V7 M48 0 V7" strokeWidth="1.4" />
          <path d="M53.5 2.2 L56.5 3.5 L53.5 4.8 Z" fill="#2D2926" stroke="none" />
        </g>
      </g>

      <circle cx="69.7" cy="73.6" r="2.3" fill="#F59E0B" />
      <path d="M148.9 126 H154.1 V132 L151.5 129.6 L148.9 132 Z" fill="#F59E0B" />
    </svg>
  );
}

/** 已結清：豆豆眼笑臉雙琺瑯杯乾杯 × 立體交叉柴火 */
export function AllSettledIllustration({ className }: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const mCocoaL = `as-cocoal-${uid}`;
  const mCocoaR = `as-cocoar-${uid}`;
  const mLogBack = `as-logb-${uid}`;
  const mLogFront = `as-logf-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 220 156"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <mask id={mCocoaL} maskUnits="userSpaceOnUse">
          <rect x="-40" y="-40" width="80" height="80" fill="white" />
          <rect x="-11.5" y="-20.5" width="9.5" height="6.8" rx="2.8" fill="black" />
          <rect x="0.5" y="-19.5" width="9.5" height="6.8" rx="2.8" fill="black" />
        </mask>
        <mask id={mCocoaR} maskUnits="userSpaceOnUse">
          <rect x="-40" y="-40" width="80" height="80" fill="white" />
          <rect x="-10" y="-19.5" width="9.5" height="6.8" rx="2.8" fill="black" />
          <rect x="2" y="-20.5" width="9.5" height="6.8" rx="2.8" fill="black" />
        </mask>

        <mask id={mLogBack} maskUnits="userSpaceOnUse">
          <rect x="-35" y="-35" width="70" height="70" fill="white" />
          <rect
            x="-16"
            y="10.5"
            width="32"
            height="6.2"
            rx="3.1"
            transform="rotate(13 0 13.6)"
            fill="black"
            stroke="black"
            strokeWidth="1.2"
          />
          <path
            d="M0 -21 C7 -11 11 -3 9 5 C7.5 10.5 4 12.2 0 12.2 C-4 12.2 -7.5 10.5 -9 5 C-11 -3 -7 -11 0 -21 Z"
            fill="black"
            stroke="black"
            strokeWidth="1.2"
          />
        </mask>
        <mask id={mLogFront} maskUnits="userSpaceOnUse">
          <rect x="-35" y="-35" width="70" height="70" fill="white" />
          <path
            d="M0 -21 C7 -11 11 -3 9 5 C7.5 10.5 4 12.2 0 12.2 C-4 12.2 -7.5 10.5 -9 5 C-11 -3 -7 -11 0 -21 Z"
            fill="black"
            stroke="black"
            strokeWidth="1.2"
          />
        </mask>
      </defs>

      <g stroke="#2D2926" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M110 29 V20.5 M102 32 L96.5 25.5 M118 32 L123.5 25.5" strokeWidth="1.7" />
        <path d="M65 34 C61.5 28.5 67 24 63.5 18.5" strokeWidth="1.5" />
        <path d="M74 30 C71.5 25.5 76 21.5 73 17" strokeWidth="1.4" />
        <path d="M146 30 C148.5 25.5 144 21.5 147 17" strokeWidth="1.4" />
        <path d="M155 34 C158.5 28.5 153 24 156.5 18.5" strokeWidth="1.5" />

        <g transform="translate(80, 62) rotate(15)">
          <path d="M-20.5 -9 C-32.5 -9 -32.5 12 -19.8 12" strokeWidth="1.9" />
          <path d="M-20.3 -5 C-28 -5 -28 8 -19.9 8" strokeWidth="1.6" />
          <path d="M-20.5 -15 L-19.5 14.5 C-19.5 19.5 -10.5 22 0 22 C10.5 22 19.5 19.5 19.5 14.5 L20.5 -15" />
          <ellipse cx="0" cy="-15" rx="20.5" ry="6.2" />
          <g mask={`url(#${mCocoaL})`}>
            <ellipse cx="0" cy="-15" rx="17" ry="4" strokeWidth="1.4" />
          </g>
          <rect x="-11.5" y="-20.5" width="9.5" height="6.8" rx="2.8" strokeWidth="1.5" />
          <rect x="0.5" y="-19.5" width="9.5" height="6.8" rx="2.8" strokeWidth="1.5" />
          <ellipse cx="-6.2" cy="2" rx="1.8" ry="2.1" fill="#2D2926" stroke="none" />
          <ellipse cx="6.2" cy="2" rx="1.8" ry="2.1" fill="#2D2926" stroke="none" />
          <path d="M-2.8 5.2 Q0 8.2 2.8 5.2" strokeWidth="1.7" />
        </g>

        <g transform="translate(140, 62) rotate(-15)">
          <path d="M20.5 -9 C32.5 -9 32.5 12 19.8 12" strokeWidth="1.9" />
          <path d="M20.3 -5 C28 -5 28 8 19.9 8" strokeWidth="1.6" />
          <path d="M-20.5 -15 L-19.5 14.5 C-19.5 19.5 -10.5 22 0 22 C10.5 22 19.5 19.5 19.5 14.5 L20.5 -15" />
          <ellipse cx="0" cy="-15" rx="20.5" ry="6.2" />
          <g mask={`url(#${mCocoaR})`}>
            <ellipse cx="0" cy="-15" rx="17" ry="4" strokeWidth="1.4" />
          </g>
          <rect x="-10" y="-19.5" width="9.5" height="6.8" rx="2.8" strokeWidth="1.5" />
          <rect x="2" y="-20.5" width="9.5" height="6.8" rx="2.8" strokeWidth="1.5" />
          <ellipse cx="-6.2" cy="2" rx="1.8" ry="2.1" fill="#2D2926" stroke="none" />
          <ellipse cx="6.2" cy="2" rx="1.8" ry="2.1" fill="#2D2926" stroke="none" />
          <path d="M-2.8 5.2 Q0 8.2 2.8 5.2" strokeWidth="1.7" />
        </g>

        <g transform="translate(110, 117)">
          <g mask={`url(#${mLogBack})`}>
            <rect
              x="-16"
              y="10.5"
              width="32"
              height="6.2"
              rx="3.1"
              transform="rotate(-13 0 13.6)"
              strokeWidth="1.8"
            />
          </g>
          <g mask={`url(#${mLogFront})`}>
            <rect
              x="-16"
              y="10.5"
              width="32"
              height="6.2"
              rx="3.1"
              transform="rotate(13 0 13.6)"
              strokeWidth="1.8"
            />
          </g>
          <path
            d="M0 -21 C7 -11 11 -3 9 5 C7.5 10.5 4 12.2 0 12.2 C-4 12.2 -7.5 10.5 -9 5 C-11 -3 -7 -11 0 -21 Z"
            strokeWidth="1.9"
          />
        </g>

        <path d="M76 136.5 H144" strokeWidth="1.5" />
      </g>

      <path
        d="M110 112.5 C113 116.8 114 120.8 110 123.3 C106 120.8 107 116.8 110 112.5 Z"
        fill="#F59E0B"
      />
    </svg>
  );
}

/** 雲端登入：細線雲朵 × △ 郵票與愛心火漆明信片 × 垂掛提燈 */
export function CloudLoginIllustration({ className }: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const mPostcard = `cl-post-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 220 156"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <mask id={mPostcard} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="220" height="156" fill="white" />
          <path
            d="M68 84 H152 C161 84 167 77.5 167 69 C167 61.5 161 55.5 153 55 C150.5 46 142 40 132 40 C127.5 40 123 41.5 119.5 44.2 C115 39 108 36 100 36 C88 36 78.5 44.5 76.8 55.5 C66 56.2 58 62 58 70.5 C58 78 62.2 84 68 84 Z"
            fill="black"
          />
        </mask>
      </defs>

      <g stroke="#2D2926" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <g mask={`url(#${mPostcard})`}>
          <g transform="translate(108, 31) rotate(-8)">
            <path d="M-34 24 V-17 C-34 -19 -32.2 -20.5 -30.2 -20.5 H30.2 C32.2 -20.5 34 -19 34 -17 V24" />
            <rect x="14" y="-15" width="13.5" height="14" rx="1.6" strokeWidth="1.5" />
            <path d="M20.75 -11.5 L24 -5 H17.5 Z" strokeWidth="1.3" />
            <path d="M5 -10 Q8 -12 11 -10 M5 -6 Q8 -8 11 -6" strokeWidth="1.2" />
            <path d="M-26 -10 H-13 M-26 -4 H-17" strokeWidth="1.4" />
            <circle cx="-3" cy="-7" r="6" strokeWidth="1.5" />
          </g>
        </g>

        <path d="M68 84 H152 C161 84 167 77.5 167 69 C167 61.5 161 55.5 153 55 C150.5 46 142 40 132 40 C127.5 40 123 41.5 119.5 44.2 C115 39 108 36 100 36 C88 36 78.5 44.5 76.8 55.5 C66 56.2 58 62 58 70.5 C58 78 62.2 84 68 84 Z" />

        <path d="M110 84 V96" strokeWidth="1.7" />
        <circle cx="110" cy="97.5" r="1.7" strokeWidth="1.6" />

        <g>
          <path d="M101 105 C101 97.5 119 97.5 119 105" strokeWidth="1.6" />
          <path d="M98.5 107 Q110 100.5 121.5 107 Z" strokeWidth="1.9" />
          <path
            d="M100 107 C94.5 112 94.5 120 100 125 M120 107 C125.5 112 125.5 120 120 125"
            strokeWidth="1.5"
          />
          <path
            d="M101.5 107 Q100.2 116 101.5 125 H118.5 Q119.8 116 118.5 107"
            strokeWidth="1.8"
          />
          <rect x="98.5" y="125" width="23" height="6" rx="2.8" strokeWidth="1.9" />
        </g>

        <path d="M170 43 V48 M167.5 45.5 H172.5" strokeWidth="1.4" />
        <path d="M51 98 V102 M49 100 H53" strokeWidth="1.4" />
      </g>

      <g transform="translate(104.05, 24.4) rotate(-8)">
        <path
          d="M0 2.7 C0 2.7 -3.2 0.5 -3.2 -1.3 C-3.2 -2.4 -2.2 -3.1 -1.3 -3.1 C-0.6 -3.1 0 -2.5 0 -2.5 C0 -2.5 0.6 -3.1 1.3 -3.1 C2.2 -3.1 3.2 -2.4 3.2 -1.3 C3.2 0.5 0 2.7 0 2.7 Z"
          fill="#E48C9D"
        />
      </g>
      <path
        d="M110 112.5 C112.5 116 113 119 110 120.5 C107 119 107.5 116 110 112.5 Z"
        fill="#F59E0B"
      />
    </svg>
  );
}

/** 空好友：3/4 立體木扶手折疊露營椅 × 營火石頭圈 × 棉花糖竹籤 */
export function EmptyFriendsIllustration({ className }: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const mBackL = `ef-backl-${uid}`;
  const mBackR = `ef-backr-${uid}`;
  const mSeatL = `ef-seatl-${uid}`;
  const mSeatR = `ef-seatr-${uid}`;
  const mRearL = `ef-rearl-${uid}`;
  const mRearR = `ef-rearr-${uid}`;
  const mFarL = `ef-farl-${uid}`;
  const mFarR = `ef-farr-${uid}`;
  const mFireBack = `ef-fireb-${uid}`;
  const mFireFront = `ef-firef-${uid}`;
  const mStoneL = `ef-stonel-${uid}`;
  const mStoneR = `ef-stoner-${uid}`;
  const mGround = `ef-ground-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 220 156"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <mask id={mBackL} maskUnits="userSpaceOnUse">
          <rect x="-10" y="-10" width="90" height="90" fill="white" />
          <rect
            x="6"
            y="29"
            width="38"
            height="5.2"
            rx="2.4"
            fill="black"
            stroke="black"
            strokeWidth="0.8"
          />
          <path d="M3 7 L10.5 29 L14 29 L6.5 6.2 Z" fill="black" />
          <path d="M13 42 L44 37.5 L53 42.5 L20 47.5 Z" fill="black" />
        </mask>
        <mask id={mBackR} maskUnits="userSpaceOnUse">
          <rect x="-10" y="-10" width="90" height="90" fill="white" />
          <rect
            x="6"
            y="29"
            width="38"
            height="5.2"
            rx="2.4"
            fill="black"
            stroke="black"
            strokeWidth="0.8"
          />
          <path d="M3 7 L10.5 29 L14 29 L6.5 6.2 Z" fill="black" />
          <path d="M13 42 L44 37.5 L53 42.5 L20 47.5 Z" fill="black" />
        </mask>

        <mask id={mSeatL} maskUnits="userSpaceOnUse">
          <rect x="-10" y="-10" width="90" height="90" fill="white" />
          <rect
            x="6"
            y="29"
            width="38"
            height="5.2"
            rx="2.4"
            fill="black"
            stroke="black"
            strokeWidth="0.8"
          />
          <path
            d="M40.5 34.2 L12.5 70 L16 71.5 L44 34.2 Z"
            fill="black"
            stroke="black"
            strokeWidth="0.8"
          />
        </mask>
        <mask id={mSeatR} maskUnits="userSpaceOnUse">
          <rect x="-10" y="-10" width="90" height="90" fill="white" />
          <rect
            x="6"
            y="29"
            width="38"
            height="5.2"
            rx="2.4"
            fill="black"
            stroke="black"
            strokeWidth="0.8"
          />
          <path
            d="M40.5 34.2 L12.5 70 L16 71.5 L44 34.2 Z"
            fill="black"
            stroke="black"
            strokeWidth="0.8"
          />
        </mask>

        <mask id={mRearL} maskUnits="userSpaceOnUse">
          <rect x="-10" y="-10" width="90" height="90" fill="white" />
          <path
            d="M40.5 34.2 L12.5 70 L16 71.5 L44 34.2 Z"
            fill="black"
            stroke="black"
            strokeWidth="0.9"
          />
          <rect x="6" y="29" width="38" height="5.2" rx="2.4" fill="black" />
          <path d="M13 42 L44 37.5 L53 42.5 L20 47.5 Z" fill="black" />
        </mask>
        <mask id={mRearR} maskUnits="userSpaceOnUse">
          <rect x="-10" y="-10" width="90" height="90" fill="white" />
          <path
            d="M40.5 34.2 L12.5 70 L16 71.5 L44 34.2 Z"
            fill="black"
            stroke="black"
            strokeWidth="0.9"
          />
          <rect x="6" y="29" width="38" height="5.2" rx="2.4" fill="black" />
          <path d="M13 42 L44 37.5 L53 42.5 L20 47.5 Z" fill="black" />
        </mask>

        <mask id={mFarL} maskUnits="userSpaceOnUse">
          <rect x="-10" y="-10" width="90" height="90" fill="white" />
          <path
            d="M15.5 46.5 L44.5 71 L48 69.2 L19.5 45 Z"
            fill="black"
            stroke="black"
            strokeWidth="1"
          />
          <path
            d="M40.5 34.2 L12.5 70 L16 71.5 L44 34.2 Z"
            fill="black"
            stroke="black"
            strokeWidth="1"
          />
          <rect x="6" y="29" width="38" height="5.2" rx="2.4" fill="black" />
          <path d="M13 42 L44 37.5 L53 42.5 L20 47.5 Z" fill="black" />
        </mask>
        <mask id={mFarR} maskUnits="userSpaceOnUse">
          <rect x="-10" y="-10" width="90" height="90" fill="white" />
          <path
            d="M15.5 46.5 L44.5 71 L48 69.2 L19.5 45 Z"
            fill="black"
            stroke="black"
            strokeWidth="1"
          />
          <path
            d="M40.5 34.2 L12.5 70 L16 71.5 L44 34.2 Z"
            fill="black"
            stroke="black"
            strokeWidth="1"
          />
          <rect x="6" y="29" width="38" height="5.2" rx="2.4" fill="black" />
          <path d="M13 42 L44 37.5 L53 42.5 L20 47.5 Z" fill="black" />
        </mask>

        <mask id={mFireBack} maskUnits="userSpaceOnUse">
          <rect x="-35" y="-35" width="70" height="70" fill="white" />
          <rect
            x="-16"
            y="11.5"
            width="32"
            height="6"
            rx="3"
            transform="rotate(13 0 14.5)"
            fill="black"
            stroke="black"
            strokeWidth="1"
          />
          <path
            d="M0 -22 C7 -12 11 -3.5 9.2 4.8 C7.8 10.6 4 12.2 0 12.2 C-4 12.2 -7.8 10.6 -9.2 4.8 C-11 -3.5 -7 -12 0 -22 Z"
            fill="black"
            stroke="black"
            strokeWidth="1"
          />
          <ellipse cx="-16" cy="22.5" rx="6" ry="3.8" fill="black" />
          <ellipse cx="-5.5" cy="24.2" rx="5.8" ry="3.6" fill="black" />
          <ellipse cx="5.8" cy="24.2" rx="5.8" ry="3.6" fill="black" />
          <ellipse cx="16.2" cy="22.5" rx="5.8" ry="3.8" fill="black" />
        </mask>
        <mask id={mFireFront} maskUnits="userSpaceOnUse">
          <rect x="-35" y="-35" width="70" height="70" fill="white" />
          <path
            d="M0 -22 C7 -12 11 -3.5 9.2 4.8 C7.8 10.6 4 12.2 0 12.2 C-4 12.2 -7.8 10.6 -9.2 4.8 C-11 -3.5 -7 -12 0 -22 Z"
            fill="black"
            stroke="black"
            strokeWidth="1"
          />
          <ellipse cx="-16" cy="22.5" rx="6" ry="3.8" fill="black" />
          <ellipse cx="-5.5" cy="24.2" rx="5.8" ry="3.6" fill="black" />
          <ellipse cx="5.8" cy="24.2" rx="5.8" ry="3.6" fill="black" />
          <ellipse cx="16.2" cy="22.5" rx="5.8" ry="3.8" fill="black" />
        </mask>
        <mask id={mStoneL} maskUnits="userSpaceOnUse">
          <rect x="-35" y="-35" width="70" height="70" fill="white" />
          <ellipse cx="-5.5" cy="24.2" rx="5.8" ry="3.6" fill="black" />
        </mask>
        <mask id={mStoneR} maskUnits="userSpaceOnUse">
          <rect x="-35" y="-35" width="70" height="70" fill="white" />
          <ellipse cx="5.8" cy="24.2" rx="5.8" ry="3.6" fill="black" />
        </mask>
        <mask id={mGround} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="220" height="156" fill="white" />
          <ellipse cx="94" cy="124.5" rx="6.2" ry="4" fill="black" />
          <ellipse cx="104.5" cy="126.2" rx="6" ry="3.8" fill="black" />
          <ellipse cx="115.8" cy="126.2" rx="6" ry="3.8" fill="black" />
          <ellipse cx="126.2" cy="124.5" rx="6" ry="4" fill="black" />
        </mask>
      </defs>

      <g stroke="#2D2926" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <g mask={`url(#${mGround})`}>
          <path d="M24 127.5 H196" strokeWidth="1.5" />
        </g>

        <g transform="translate(20, 56)">
          <path
            d="M29 24.5 H50.5 C52 24.5 53 25.5 53 26.8 C53 28 52 29 50.5 29 H31"
            strokeWidth="1.6"
          />
          <g mask={`url(#${mFarL})`}>
            <path d="M50.5 29 L55 71.5" strokeWidth="1.6" />
            <path d="M31 45 L51 68.5" strokeWidth="1.5" />
          </g>
          <g mask={`url(#${mBackL})`}>
            <path d="M27.5 3.2 L33.5 39" strokeWidth="1.6" />
            <path d="M5 7 Q16 3.5 28 3 L34.5 39 Q23 41 13 42 Z" strokeWidth="1.8" />
            <path d="M6.5 10.5 Q17 7.5 28.5 7" strokeWidth="1.3" />
            <path d="M16 32 Q23 30.5 29 30" strokeWidth="1.2" />
          </g>
          <g mask={`url(#${mSeatL})`}>
            <path d="M13 42 L44 37.5 L53 42.5 L20 47.5 Z" strokeWidth="1.8" />
            <path d="M22 44.5 Q34 42.5 46 41" strokeWidth="1.2" />
          </g>
          <g mask={`url(#${mRearL})`}>
            <path d="M15.5 46.5 L44.5 71.5 L48 69.8 L19.5 45 Z" strokeWidth="1.6" />
          </g>
          <path d="M40.5 34.2 L12.5 70.5 L16 71.5 L44 34.2 Z" strokeWidth="1.6" />
          <circle cx="29.5" cy="54.2" r="1.4" fill="#2D2926" stroke="none" />
          <rect x="6" y="29" width="38" height="5.2" rx="2.4" strokeWidth="1.8" />
          <path d="M3 7 L10.5 29 M6.5 6.2 L14 29" strokeWidth="1.7" />
        </g>

        <g transform="translate(200, 56) scale(-1, 1)">
          <path
            d="M29 24.5 H50.5 C52 24.5 53 25.5 53 26.8 C53 28 52 29 50.5 29 H31"
            strokeWidth="1.6"
          />
          <g mask={`url(#${mFarR})`}>
            <path d="M50.5 29 L55 71.5" strokeWidth="1.6" />
            <path d="M31 45 L51 68.5" strokeWidth="1.5" />
          </g>
          <g mask={`url(#${mBackR})`}>
            <path d="M27.5 3.2 L33.5 39" strokeWidth="1.6" />
            <path d="M5 7 Q16 3.5 28 3 L34.5 39 Q23 41 13 42 Z" strokeWidth="1.8" />
            <path d="M6.5 10.5 Q17 7.5 28.5 7" strokeWidth="1.3" />
            <path d="M16 32 Q23 30.5 29 30" strokeWidth="1.2" />
          </g>
          <g mask={`url(#${mSeatR})`}>
            <path d="M13 42 L44 37.5 L53 42.5 L20 47.5 Z" strokeWidth="1.8" />
            <path d="M22 44.5 Q34 42.5 46 41" strokeWidth="1.2" />
          </g>
          <g mask={`url(#${mRearR})`}>
            <path d="M15.5 46.5 L44.5 71.5 L48 69.8 L19.5 45 Z" strokeWidth="1.6" />
          </g>
          <path d="M40.5 34.2 L12.5 70.5 L16 71.5 L44 34.2 Z" strokeWidth="1.6" />
          <circle cx="29.5" cy="54.2" r="1.4" fill="#2D2926" stroke="none" />
          <rect x="6" y="29" width="38" height="5.2" rx="2.4" strokeWidth="1.8" />
          <path d="M3 7 L10.5 29 M6.5 6.2 L14 29" strokeWidth="1.7" />
        </g>

        <g transform="translate(110, 102)">
          <g mask={`url(#${mFireBack})`}>
            <rect
              x="-16"
              y="11.5"
              width="32"
              height="6"
              rx="3"
              transform="rotate(-13 0 14.5)"
              strokeWidth="1.8"
            />
          </g>
          <g mask={`url(#${mFireFront})`}>
            <rect
              x="-16"
              y="11.5"
              width="32"
              height="6"
              rx="3"
              transform="rotate(13 0 14.5)"
              strokeWidth="1.8"
            />
          </g>
          <g mask={`url(#${mStoneL})`}>
            <ellipse cx="-16" cy="22.5" rx="6" ry="3.8" strokeWidth="1.6" />
          </g>
          <g mask={`url(#${mStoneR})`}>
            <ellipse cx="16.2" cy="22.5" rx="5.8" ry="3.8" strokeWidth="1.6" />
          </g>
          <ellipse cx="-5.5" cy="24.2" rx="5.8" ry="3.6" strokeWidth="1.6" />
          <ellipse cx="5.8" cy="24.2" rx="5.8" ry="3.6" strokeWidth="1.6" />
          <path
            d="M0 -22 C7 -12 11 -3.5 9.2 4.8 C7.8 10.6 4 12.2 0 12.2 C-4 12.2 -7.8 10.6 -9.2 4.8 C-11 -3.5 -7 -12 0 -22 Z"
            strokeWidth="1.9"
          />
        </g>

        <g strokeWidth="1.5">
          <path d="M81 112 L94 99" />
          <rect
            x="91"
            y="94.5"
            width="6.8"
            height="5"
            rx="2.2"
            transform="rotate(-45 94.4 97)"
          />
          <path d="M139 112 L126 99" />
          <rect
            x="122.2"
            y="94.5"
            width="6.8"
            height="5"
            rx="2.2"
            transform="rotate(45 125.6 97)"
          />
        </g>
      </g>

      <path
        d="M110 97 C113 101.3 114 105.2 110 107.8 C106 105.2 107 101.3 110 97 Z"
        fill="#F59E0B"
      />
    </svg>
  );
}
