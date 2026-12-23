// A genie's lamp whose lid is a serving dome. The same drawing is the
// browser tab icon, in src/app/icon.svg.
export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path d="M6 20c-5-6 6-8 2-16 8 5 5 10 2 12-2 1.5-2 2.5-1 4z" fill="#ffe7b0" />
      <path d="M36 29c11-5 12 8-3 8" fill="none" stroke="#ffc94d" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M3 23c6 0 8 4 13 4h22c0 8-6 13-13 13C15 40 13 29 3 23z" fill="#ffc94d" />
      <path d="M16 25a10.5 11 0 0 1 21 0z" fill="#fffaf0" />
      <circle cx="26.5" cy="11.5" r="2.5" fill="#ffc94d" />
      <rect x="18" y="41" width="15" height="3.5" rx="1.75" fill="#ffc94d" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2 font-display text-lg leading-none font-extrabold tracking-tight whitespace-nowrap sm:gap-2.5 sm:text-2xl">
      <LogoMark className="size-8 shrink-0 sm:size-10" />
      <span>
        Twiggy <span className="text-mustard">Genie</span>
      </span>
    </span>
  );
}