import { cn } from "@/lib/utils";

export function BrandLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <defs>
        <linearGradient id="ba-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#EBD3A4" />
          <stop offset="1" stopColor="#B8914F" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill="#141418" stroke="url(#ba-g)" strokeWidth="1.5" />
      <path d="M9 19.5c0-3.9 3.1-7 7-7s7 3.1 7 7" fill="none" stroke="url(#ba-g)" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M7.5 21.5h17" stroke="url(#ba-g)" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="16" cy="10" r="1.3" fill="url(#ba-g)" />
    </svg>
  );
}

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <BrandLogo />
      <span className="font-display text-xl tracking-tight text-text">
        Buffet<span className="text-accent">App</span>
      </span>
    </span>
  );
}

export function PoweredBy({ className }: { className?: string }) {
  return (
    <a href="https://buffetapp.es" target="_blank" rel="noreferrer" className={cn("text-[11px] tracking-wide text-subtle hover:text-muted", className)}>
      Powered by <span className="font-display">BuffetApp</span>
    </a>
  );
}
