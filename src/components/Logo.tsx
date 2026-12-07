/** The app icon: an open book with a check mark, on the accent-to-purple gradient. Same drawing as src/app/icon.svg. */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4F7CFF" />
          <stop offset="1" stopColor="#9B5CFF" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#logo-g)" />
      <path
        d="M32 21c-4.5-3.2-10.3-4.2-16-3v26c5.7-1.2 11.5-.2 16 3 4.5-3.2 10.3-4.2 16-3V18c-5.7-1.2-11.5-.2-16 3z"
        fill="#fff"
        fillOpacity=".95"
      />
      <path d="M32 21v26" stroke="#7A6BFF" strokeWidth="2" />
      <path
        d="M37.5 33.5l3.5 3.5 6.5-7.5"
        fill="none"
        stroke="#22C55E"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
