interface BioAtlasLogoProps {
  className?: string;
}

/**
 * Bespoke Hong Kong Dragonfly Compass Badge (香港山海蜻蜓指南針徽章)
 * Matches public/favicon.svg and iPhone apple-touch-icon.png.
 */
export function BioAtlasLogo({ className = 'h-9 w-9' }: BioAtlasLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      className={className}
      role="img"
      aria-label="香港生態誌蜻蜓徽章"
      data-testid="bioatlas-dragonfly-logo"
    >
      <defs>
        <linearGradient id="hkba-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#173A2B" />
          <stop offset="55%" stopColor="#1F4D3A" />
          <stop offset="100%" stopColor="#143326" />
        </linearGradient>
        <linearGradient id="hkba-wing" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFDF7" stopOpacity="0.96" />
          <stop offset="65%" stopColor="#F6E4B5" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#E9B44C" stopOpacity="0.88" />
        </linearGradient>
        <linearGradient id="hkba-gold" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F7D77E" />
          <stop offset="100%" stopColor="#D99B34" />
        </linearGradient>
        <clipPath id="hkba-clip">
          <circle cx="256" cy="256" r="204" />
        </clipPath>
      </defs>

      <rect width="512" height="512" rx="112" fill="url(#hkba-bg)" />

      <circle
        cx="256"
        cy="256"
        r="218"
        fill="none"
        stroke="#E9B44C"
        strokeWidth="6"
        strokeOpacity="0.78"
      />
      <circle
        cx="256"
        cy="256"
        r="204"
        fill="#173D2D"
        stroke="#E9B44C"
        strokeWidth="2.5"
        strokeOpacity="0.35"
      />

      <polygon points="256,20 268,48 244,48" fill="url(#hkba-gold)" />
      <polygon points="256,492 265,468 247,468" fill="#E9B44C" opacity="0.7" />
      <polygon points="20,256 44,247 44,265" fill="#E9B44C" opacity="0.7" />
      <polygon points="492,256 468,247 468,265" fill="#E9B44C" opacity="0.7" />

      <g clipPath="url(#hkba-clip)">
        <path
          d="M 40 370 Q 115 292 175 322 Q 218 282 256 305 Q 302 276 352 318 Q 405 296 472 365 L 472 470 L 40 470 Z"
          fill="#26634A"
          opacity="0.55"
        />
        <path
          d="M 40 392 Q 130 336 210 364 Q 275 338 355 362 Q 418 345 472 392 L 472 470 L 40 470 Z"
          fill="#122F23"
          opacity="0.78"
        />
        <path
          d="M 118 402 Q 186 388 256 402 Q 326 416 394 402"
          fill="none"
          stroke="#8FCAB0"
          strokeWidth="6"
          strokeLinecap="round"
          opacity="0.72"
        />
        <path
          d="M 152 426 Q 204 416 256 426 Q 308 436 360 426"
          fill="none"
          stroke="#E9B44C"
          strokeWidth="4.5"
          strokeLinecap="round"
          opacity="0.65"
        />
      </g>

      <g>
        <path
          d="M 244 196 C 194 148 118 118 82 140 C 66 150 74 176 112 192 C 154 210 206 214 244 210 Z"
          fill="url(#hkba-wing)"
          stroke="#E9B44C"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
        <path
          d="M 268 196 C 318 148 394 118 430 140 C 446 150 438 176 400 192 C 358 210 306 214 268 210 Z"
          fill="url(#hkba-wing)"
          stroke="#E9B44C"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
        <path
          d="M 245 218 C 198 220 132 238 114 266 C 106 279 124 294 156 286 C 194 276 226 254 247 232 Z"
          fill="url(#hkba-wing)"
          fillOpacity="0.88"
          stroke="#E9B44C"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
        <path
          d="M 267 218 C 314 220 380 238 398 266 C 406 279 388 294 356 286 C 318 276 286 254 265 232 Z"
          fill="url(#hkba-wing)"
          fillOpacity="0.88"
          stroke="#E9B44C"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
        <circle
          cx="243"
          cy="144"
          r="13"
          fill="url(#hkba-gold)"
          stroke="#143326"
          strokeWidth="3"
        />
        <circle
          cx="269"
          cy="144"
          r="13"
          fill="url(#hkba-gold)"
          stroke="#143326"
          strokeWidth="3"
        />
        <circle cx="256" cy="150" r="12" fill="#FBF8F1" />
        <ellipse
          cx="256"
          cy="196"
          rx="18"
          ry="30"
          fill="url(#hkba-gold)"
          stroke="#143326"
          strokeWidth="3.5"
        />
        <path
          d="M 248 226 L 264 226 L 261 364 C 260 374 252 374 251 364 Z"
          fill="url(#hkba-gold)"
          stroke="#143326"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <g stroke="#173A2B" strokeWidth="3.5" strokeLinecap="round" opacity="0.75">
          <line x1="250" y1="254" x2="262" y2="254" />
          <line x1="251" y1="280" x2="261" y2="280" />
          <line x1="251" y1="306" x2="261" y2="306" />
          <line x1="252" y1="332" x2="260" y2="332" />
        </g>
      </g>
    </svg>
  );
}
