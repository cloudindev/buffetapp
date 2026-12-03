import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * BuffetApp brand assets (public/brand, traced from the official logo). The app runs on a dark
 * theme, so these use the "-dark" artwork: the purple ink becomes cream, the coral stays #FFB4AA.
 * For white backgrounds (PDFs, print) use /brand/logo.svg or /brand/logo.png.
 */
const LOGO = { src: "/brand/logo-dark.svg", width: 3903, height: 1074 };
const MARK = { src: "/brand/mark-dark.svg", width: 911, height: 1074 };

/** The phone mark alone, for square slots (collapsed sidebar, small headers). */
export function BrandLogo({ className }: { className?: string }) {
  return <Image {...MARK} alt="" aria-hidden unoptimized className={cn("size-8 object-contain", className)} />;
}

/** The full logo (mark + "Buffetapp"). Size it by height: `h-8` by default. */
export function BrandMark({ className }: { className?: string }) {
  return <Image {...LOGO} alt="BuffetApp" unoptimized priority className={cn("h-8 w-auto", className)} />;
}

export function PoweredBy({ className }: { className?: string }) {
  return (
    <a href="https://buffetapp.es" target="_blank" rel="noreferrer" className={cn("text-[11px] tracking-wide text-subtle hover:text-muted", className)}>
      Powered by <span className="font-semibold">BuffetApp</span>
    </a>
  );
}
