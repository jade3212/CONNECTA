export function Logo({ size = 32, showText = true }: { size?: number; showText?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <rect width="40" height="40" rx="12" fill="url(#connecta_grad)" />
        <circle cx="14" cy="15" r="4" fill="white" />
        <circle cx="26" cy="15" r="3" fill="white" fillOpacity="0.85" />
        <circle cx="20" cy="26" r="4.5" fill="white" />
        <path
          d="M14 15L26 15M14 15L20 26M26 15L20 26"
          stroke="white"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <defs>
          <linearGradient id="connecta_grad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop stopColor="#7C5CFC" />
            <stop offset="1" stopColor="#A78BFA" />
          </linearGradient>
        </defs>
      </svg>
      {showText && (
        <span className="font-bold text-xl tracking-tight text-[var(--text-primary)]">
          CONNECTA
        </span>
      )}
    </div>
  );
}

export default Logo;