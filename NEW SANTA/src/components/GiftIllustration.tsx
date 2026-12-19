interface GiftIllustrationProps {
  className?: string;
}

export function GiftIllustration({ className = '' }: GiftIllustrationProps) {
  return (
    <div className={`relative mx-auto w-full max-w-[420px] select-none ${className}`}>
      {/* Soft warm champagne halo behind gift box */}
      <div
        aria-hidden="true"
        className="absolute inset-6 rounded-full bg-radial from-[#D6B36A]/35 via-[#D6B36A]/10 to-transparent blur-2xl"
      />
      <svg
        viewBox="0 0 420 380"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="animate-float-slow relative z-10 h-auto w-full drop-shadow-[0_24px_45px_rgba(32,7,12,0.38)]"
        role="img"
        aria-label="Festive burgundy and gold wrapped Christmas gift box with pine sprigs and glowing stars"
      >
        {/* Subtle decorative wreath ring */}
        <circle
          cx="210"
          cy="202"
          r="142"
          stroke="#D6B36A"
          strokeOpacity="0.28"
          strokeWidth="1.5"
          strokeDasharray="6 8"
        />
        <circle cx="210" cy="202" r="126" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="1" />

        {/* Back pine sprigs */}
        <g opacity="0.95">
          <path d="M112 292C78 268 62 232 68 198C98 214 116 246 112 292Z" fill="#245B45" />
          <path d="M96 296C62 288 42 262 36 234C66 236 90 262 96 296Z" fill="#1A4332" />
          <path d="M308 292C342 268 358 232 352 198C322 214 304 246 308 292Z" fill="#245B45" />
          <path d="M324 296C358 288 378 262 384 234C354 236 330 262 324 296Z" fill="#1A4332" />
        </g>

        {/* Ground shadow */}
        <ellipse cx="210" cy="316" rx="124" ry="18" fill="#300911" fillOpacity="0.45" />

        {/* Secondary small evergreen box (left) */}
        <g transform="translate(66, 222) rotate(-7)">
          <rect x="0" y="18" width="76" height="68" rx="10" fill="#245B45" />
          <rect x="0" y="18" width="76" height="68" rx="10" stroke="#D6B36A" strokeOpacity="0.35" strokeWidth="1.5" />
          <rect x="30" y="18" width="16" height="68" fill="#D6B36A" />
          <rect x="-5" y="8" width="86" height="18" rx="5" fill="#1A4332" />
          <rect x="30" y="8" width="16" height="18" fill="#EFE2C1" />
          <path d="M38 8C38 -4 20 -10 16 0C13 6 24 8 38 8Z" fill="#D6B36A" />
          <path d="M38 8C38 -4 56 -10 60 0C63 6 52 8 38 8Z" fill="#D6B36A" />
        </g>

        {/* Main Hero Gift Box */}
        <g transform="translate(116, 130)">
          {/* Box body */}
          <rect x="12" y="54" width="176" height="130" rx="14" fill="url(#boxGrad)" />
          <rect
            x="12"
            y="54"
            width="176"
            height="130"
            rx="14"
            stroke="#D6B36A"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />

          {/* Subtle shimmer diagonal stripe */}
          <path d="M12 108L66 54H96L12 138V108Z" fill="#FFFFFF" fillOpacity="0.06" />

          {/* Vertical gold satin ribbon */}
          <rect x="83" y="54" width="34" height="130" fill="url(#goldGrad)" />
          <rect x="83" y="54" width="4" height="130" fill="#FFFFFF" fillOpacity="0.3" />

          {/* Horizontal gold satin ribbon */}
          <rect x="12" y="110" width="176" height="24" fill="url(#goldGrad)" />
          <rect x="12" y="110" width="176" height="3" fill="#FFFFFF" fillOpacity="0.3" />

          {/* Lid shadow */}
          <rect x="12" y="54" width="176" height="12" fill="#3B0B14" fillOpacity="0.32" />

          {/* Lid */}
          <rect x="2" y="24" width="196" height="38" rx="10" fill="url(#lidGrad)" />
          <rect x="2" y="24" width="196" height="38" rx="10" stroke="#EFE2C1" strokeOpacity="0.38" strokeWidth="1.5" />
          <rect x="83" y="24" width="34" height="38" fill="url(#goldGrad)" />

          {/* Sculpted satin bow */}
          <path
            d="M98 28C92 -6 46 -22 36 4C28 24 62 28 98 28Z"
            fill="url(#goldBowGrad)"
            stroke="#FFF8E6"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          <path
            d="M102 28C108 -6 154 -22 164 4C172 24 138 28 102 28Z"
            fill="url(#goldBowGrad)"
            stroke="#FFF8E6"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          {/* Inner bow folds */}
          <path d="M94 24C86 6 60 -2 50 10C46 16 70 22 94 24Z" fill="#9A7228" fillOpacity="0.45" />
          <path d="M106 24C114 6 140 -2 150 10C154 16 130 22 106 24Z" fill="#9A7228" fillOpacity="0.45" />
          {/* Bow tails */}
          <path d="M88 26L60 72L78 68L95 36Z" fill="#C9A04F" />
          <path d="M112 26L140 72L122 68L105 36Z" fill="#C9A04F" />
          {/* Center knot */}
          <rect x="84" y="13" width="32" height="22" rx="9" fill="url(#goldKnot)" />

          {/* Hanging Gift Tag */}
          <g transform="translate(132, 66) rotate(14)">
            <line x1="0" y1="0" x2="10" y2="-28" stroke="#EFE2C1" strokeWidth="1.5" />
            <rect x="-12" y="2" width="46" height="62" rx="7" fill="#F8F6F3" stroke="#D6B36A" strokeWidth="1.6" />
            <circle cx="11" cy="12" r="3" fill="#781D2D" />
            <rect x="0" y="26" width="22" height="3.5" rx="2" fill="#B91C2C" fillOpacity="0.8" />
            <rect x="0" y="35" width="26" height="3" rx="1.5" fill="#781D2D" fillOpacity="0.35" />
            <rect x="0" y="43" width="18" height="3" rx="1.5" fill="#781D2D" fillOpacity="0.35" />
          </g>
        </g>

        {/* Holly berries & leaves (bottom right accent) */}
        <g transform="translate(296, 266)">
          <path d="M8 22C-6 10 -12 -6 4 -12C14 -4 14 10 8 22Z" fill="#245B45" />
          <path d="M16 24C34 26 48 16 48 -2C32 -2 20 8 16 24Z" fill="#1A4332" />
          <circle cx="14" cy="24" r="7" fill="#B91C2C" />
          <circle cx="24" cy="30" r="6" fill="#D92638" />
          <circle cx="12" cy="34" r="5.5" fill="#991523" />
          <circle cx="12" cy="22" r="2" fill="#FFFFFF" fillOpacity="0.65" />
          <circle cx="22" cy="28" r="1.7" fill="#FFFFFF" fillOpacity="0.65" />
        </g>

        {/* Twinkling gold stars */}
        <g className="animate-twinkle" style={{ transformOrigin: '88px 92px' }}>
          <path d="M88 76L91.5 88.5L104 92L91.5 95.5L88 108L84.5 95.5L72 92L84.5 88.5L88 76Z" fill="#EFE2C1" />
        </g>
        <g className="animate-twinkle" style={{ animationDelay: '1.2s', transformOrigin: '342px 118px' }}>
          <path d="M342 106L344.5 115.5L354 118L344.5 120.5L342 130L339.5 120.5L330 118L339.5 115.5L342 106Z" fill="#D6B36A" />
        </g>
        <circle cx="132" cy="64" r="3" fill="#FFFFFF" fillOpacity="0.9" />
        <circle cx="312" cy="76" r="4" fill="#D6B36A" fillOpacity="0.85" />
        <circle cx="62" cy="158" r="2.5" fill="#EFE2C1" fillOpacity="0.8" />
        <circle cx="360" cy="186" r="2.5" fill="#FFFFFF" fillOpacity="0.7" />

        <defs>
          <linearGradient id="boxGrad" x1="12" y1="54" x2="188" y2="184" gradientUnits="userSpaceOnUse">
            <stop stopColor="#C82032" />
            <stop offset="0.55" stopColor="#B91C2C" />
            <stop offset="1" stopColor="#861522" />
          </linearGradient>
          <linearGradient id="lidGrad" x1="2" y1="24" x2="198" y2="62" gradientUnits="userSpaceOnUse">
            <stop stopColor="#D12639" />
            <stop offset="1" stopColor="#8F1625" />
          </linearGradient>
          <linearGradient id="goldGrad" x1="83" y1="24" x2="117" y2="184" gradientUnits="userSpaceOnUse">
            <stop stopColor="#EFE2C1" />
            <stop offset="0.45" stopColor="#D6B36A" />
            <stop offset="1" stopColor="#B58D3D" />
          </linearGradient>
          <linearGradient id="goldBowGrad" x1="36" y1="0" x2="164" y2="30" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F5E9C9" />
            <stop offset="0.55" stopColor="#D6B36A" />
            <stop offset="1" stopColor="#AC8435" />
          </linearGradient>
          <linearGradient id="goldKnot" x1="84" y1="13" x2="116" y2="35" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F6ECCF" />
            <stop offset="1" stopColor="#BA913E" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}
