interface CampusGuardLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function CampusGuardLogo({ size = 'md', className = '' }: CampusGuardLogoProps) {
  const dimensions =
    size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-16 h-16' : 'w-10 h-10';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 rounded-xl bg-gradient-to-br from-sky-400/20 via-sky-500/10 to-slate-900 border border-sky-400/30 shadow-sm ${dimensions} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[72%] h-[72%]"
      >
        <path
          d="M20 4L7 9.5V19.2C7 27.6 12.55 34.95 20 37C27.45 34.95 33 27.6 33 19.2V9.5L20 4Z"
          fill="#0F172A"
          stroke="#38BDF8"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M20 11C16.686 11 14 13.686 14 17C14 21.5 20 28 20 28C20 28 26 21.5 26 17C26 13.686 23.314 11 20 11Z"
          fill="#38BDF8"
          fillOpacity="0.22"
          stroke="#38BDF8"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="17" r="2.4" fill="#F59E0B" />
      </svg>
    </div>
  );
}
