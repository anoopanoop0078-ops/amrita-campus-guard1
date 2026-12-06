interface WaveBorderProps {
  position: 'top' | 'bottom';
  className?: string;
}

/**
 * Flowing layered wave border in Cream (#FAF8F1), Petal Pink (#F7E8E5),
 * Soft Sage (#E8F0E9), and subtle Dark Sage (#2D523E) accent curves.
 */
export function WaveBorder({ position, className = '' }: WaveBorderProps) {
  if (position === 'top') {
    return (
      <div
        aria-hidden="true"
        className={`w-full overflow-hidden leading-none pointer-events-none select-none shrink-0 bg-[#E8F0E9] ${className}`}
      >
        <svg
          viewBox="0 0 1440 44"
          preserveAspectRatio="none"
          className="block w-full h-4 sm:h-6"
        >
          {/* Soft Sage translucent mist wave */}
          <path
            d="M0,0 L1440,0 L1440,26 C1260,42 1080,10 880,26 C670,42 460,12 240,28 C125,36 55,32 0,24 Z"
            fill="#DCE8DE"
          />
          {/* Petal Pink flowing ribbon wave */}
          <path
            d="M0,0 L1440,0 L1440,19 C1250,36 1070,6 870,20 C650,36 440,4 230,22 C125,31 55,26 0,18 Z"
            fill="#F7E8E5"
          />
          {/* Cream primary header wave */}
          <path
            d="M0,0 L1440,0 L1440,12 C1265,28 1085,3 885,15 C675,28 455,2 245,17 C135,24 60,20 0,13 Z"
            fill="#FAF8F1"
          />
          {/* Delicate Dark Sage contour accent */}
          <path
            d="M0,18 C55,26 125,31 230,22 C440,4 650,36 870,20 C1070,6 1250,36 1440,19"
            fill="none"
            stroke="#2D523E"
            strokeOpacity="0.2"
            strokeWidth="1.25"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`w-full overflow-hidden leading-none pointer-events-none select-none shrink-0 bg-[#E8F0E9] ${className}`}
    >
      <svg
        viewBox="0 0 1440 44"
        preserveAspectRatio="none"
        className="block w-full h-4 sm:h-6"
      >
        {/* Soft Sage translucent ground wave */}
        <path
          d="M0,18 C170,4 350,32 550,18 C770,4 970,34 1190,17 C1310,8 1385,12 1440,19 L1440,44 L0,44 Z"
          fill="#DCE8DE"
        />
        {/* Petal Pink flowing ribbon wave */}
        <path
          d="M0,25 C165,9 345,36 545,22 C765,7 965,37 1185,20 C1305,11 1385,15 1440,23 L1440,44 L0,44 Z"
          fill="#F7E8E5"
        />
        {/* Cream primary footer/nav wave */}
        <path
          d="M0,31 C175,16 355,40 555,28 C775,15 975,41 1195,26 C1315,18 1390,22 1440,29 L1440,44 L0,44 Z"
          fill="#FAF8F1"
        />
        {/* Delicate Dark Sage contour accent */}
        <path
          d="M0,25 C165,9 345,36 545,22 C765,7 965,37 1185,20 C1305,11 1385,15 1440,23"
          fill="none"
          stroke="#2D523E"
          strokeOpacity="0.2"
          strokeWidth="1.25"
        />
      </svg>
    </div>
  );
}
