/**
 * Subtle institutional campus-building architectural illustration inspired by
 * the multi-tiered Amrita campus academic block and entrance pavilion.
 */
export function CampusBuildingIllustration({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`w-full overflow-hidden pointer-events-none select-none ${className}`}
    >
      <svg
        viewBox="0 0 1200 132"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMax meet"
        className="w-full h-20 sm:h-28 text-[#2D523E]"
      >
        {/* Soft horizon ground wash */}
        <path
          d="M0 124 Q300 114 600 122 T1200 118 L1200 132 L0 132 Z"
          fill="#DCE8DE"
          fillOpacity="0.65"
        />

        {/* Surrounding campus foliage silhouettes */}
        <ellipse cx="145" cy="108" rx="54" ry="18" fill="#C9DCCD" fillOpacity="0.7" />
        <ellipse cx="220" cy="112" rx="44" ry="14" fill="#D5E4D8" fillOpacity="0.8" />
        <ellipse cx="975" cy="110" rx="52" ry="17" fill="#C9DCCD" fillOpacity="0.7" />
        <ellipse cx="1055" cy="105" rx="46" ry="20" fill="#BFD5C4" fillOpacity="0.65" />

        {/* Left wing building */}
        <rect
          x="296"
          y="64"
          width="116"
          height="56"
          rx="2"
          fill="#FAF8F1"
          stroke="#2D523E"
          strokeOpacity="0.22"
          strokeWidth="1.2"
        />
        <polygon
          points="288,64 354,44 420,64"
          fill="#F7E8E5"
          stroke="#2D523E"
          strokeOpacity="0.26"
          strokeWidth="1.2"
        />

        {/* Right wing building */}
        <rect
          x="788"
          y="64"
          width="116"
          height="56"
          rx="2"
          fill="#FAF8F1"
          stroke="#2D523E"
          strokeOpacity="0.22"
          strokeWidth="1.2"
        />
        <polygon
          points="780,64 846,44 912,64"
          fill="#F7E8E5"
          stroke="#2D523E"
          strokeOpacity="0.26"
          strokeWidth="1.2"
        />

        {/* Central main academic block */}
        <rect
          x="412"
          y="46"
          width="376"
          height="74"
          rx="2"
          fill="#FAF8F1"
          stroke="#2D523E"
          strokeOpacity="0.25"
          strokeWidth="1.3"
        />
        {/* Central tiered pediment & roof */}
        <rect
          x="500"
          y="28"
          width="200"
          height="18"
          fill="#FAF8F1"
          stroke="#2D523E"
          strokeOpacity="0.24"
          strokeWidth="1.2"
        />
        <polygon
          points="488,28 600,8 712,28"
          fill="#F7E8E5"
          stroke="#2D523E"
          strokeOpacity="0.28"
          strokeWidth="1.3"
        />
        {/* Side roof slopes on central block */}
        <polygon
          points="406,46 500,32 500,46"
          fill="#F7E8E5"
          stroke="#2D523E"
          strokeOpacity="0.22"
          strokeWidth="1.1"
        />
        <polygon
          points="700,46 700,32 794,46"
          fill="#F7E8E5"
          stroke="#2D523E"
          strokeOpacity="0.22"
          strokeWidth="1.1"
        />

        {/* Portico canopy */}
        <rect
          x="518"
          y="88"
          width="164"
          height="32"
          fill="#E8F0E9"
          fillOpacity="0.85"
          stroke="#2D523E"
          strokeOpacity="0.24"
          strokeWidth="1.2"
        />
        <polygon
          points="564,88 600,74 636,88"
          fill="#F7E8E5"
          stroke="#2D523E"
          strokeOpacity="0.26"
          strokeWidth="1.2"
        />

        {/* Delicate window grid rhythm */}
        <g fill="#2D523E" fillOpacity="0.16">
          {/* Left wing windows */}
          <rect x="314" y="74" width="12" height="14" rx="1" />
          <rect x="336" y="74" width="12" height="14" rx="1" />
          <rect x="358" y="74" width="12" height="14" rx="1" />
          <rect x="380" y="74" width="12" height="14" rx="1" />
          {/* Right wing windows */}
          <rect x="806" y="74" width="12" height="14" rx="1" />
          <rect x="828" y="74" width="12" height="14" rx="1" />
          <rect x="850" y="74" width="12" height="14" rx="1" />
          <rect x="872" y="74" width="12" height="14" rx="1" />
          {/* Central upper windows */}
          <rect x="520" y="33" width="14" height="8" rx="1" />
          <rect x="544" y="33" width="14" height="8" rx="1" />
          <rect x="568" y="33" width="14" height="8" rx="1" />
          <rect x="593" y="33" width="14" height="8" rx="1" />
          <rect x="618" y="33" width="14" height="8" rx="1" />
          <rect x="642" y="33" width="14" height="8" rx="1" />
          <rect x="666" y="33" width="14" height="8" rx="1" />
          {/* Central main windows */}
          <rect x="434" y="56" width="14" height="16" rx="1" />
          <rect x="458" y="56" width="14" height="16" rx="1" />
          <rect x="482" y="56" width="14" height="16" rx="1" />
          <rect x="520" y="56" width="14" height="16" rx="1" />
          <rect x="544" y="56" width="14" height="16" rx="1" />
          <rect x="568" y="56" width="14" height="16" rx="1" />
          <rect x="593" y="56" width="14" height="16" rx="1" />
          <rect x="618" y="56" width="14" height="16" rx="1" />
          <rect x="642" y="56" width="14" height="16" rx="1" />
          <rect x="666" y="56" width="14" height="16" rx="1" />
          <rect x="704" y="56" width="14" height="16" rx="1" />
          <rect x="728" y="56" width="14" height="16" rx="1" />
          <rect x="752" y="56" width="14" height="16" rx="1" />
        </g>

        {/* Main Gate Pavilion foreground right */}
        <rect
          x="876"
          y="96"
          width="88"
          height="24"
          rx="1.5"
          fill="#FAF8F1"
          stroke="#2D523E"
          strokeOpacity="0.28"
          strokeWidth="1.2"
        />
        <polygon
          points="866,96 920,76 974,96"
          fill="#F7E8E5"
          stroke="#2D523E"
          strokeOpacity="0.3"
          strokeWidth="1.2"
        />
        <rect
          x="906"
          y="102"
          width="28"
          height="18"
          rx="1"
          fill="#E8F0E9"
          stroke="#2D523E"
          strokeOpacity="0.25"
          strokeWidth="1"
        />

        {/* Quiet perimeter wall line */}
        <line
          x1="80"
          y1="120"
          x2="1120"
          y2="120"
          stroke="#2D523E"
          strokeOpacity="0.22"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
}
