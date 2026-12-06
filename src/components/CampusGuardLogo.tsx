import { useState } from 'react';

interface CampusGuardLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function CampusGuardLogo({ size = 'md', className = '' }: CampusGuardLogoProps) {
  const [imgError, setImgError] = useState(false);

  const dimensions =
    size === 'sm' ? 'w-8 h-8 sm:w-9 sm:h-9' : size === 'lg' ? 'w-16 h-16' : 'w-10 h-10';

  if (!imgError) {
    return (
      <div
        className={`relative inline-flex items-center justify-center shrink-0 rounded-xl bg-[#FAF8F1] border border-[#DCE6DE] p-0.5 shadow-xs ${dimensions} ${className}`}
        aria-hidden="true"
      >
        <img
          src="/assets/aistudio/file_00000000a0c88246b196e13be7ab6ef2_4d761565.png"
          alt=""
          width={1229}
          height={1280}
          onError={() => setImgError(true)}
          className="w-full h-full object-contain select-none"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 rounded-xl bg-[#E8F0E9] border border-[#C4D4C7] shadow-sm ${dimensions} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[74%] h-[74%]"
      >
        <path
          d="M20 4L7 9.5V19.2C7 27.6 12.55 34.95 20 37C27.45 34.95 33 27.6 33 19.2V9.5L20 4Z"
          fill="#FAF8F1"
          stroke="#2D523E"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M20 11C16.686 11 14 13.686 14 17C14 21.5 20 28 20 28C20 28 26 21.5 26 17C26 13.686 23.314 11 20 11Z"
          fill="#F7E8E5"
          stroke="#2D523E"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="17" r="2.4" fill="#2D523E" />
      </svg>
    </div>
  );
}
