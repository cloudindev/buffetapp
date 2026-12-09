"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Check, Languages } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ADMIN_LOCALES, ADMIN_LOCALE_FLAGS, ADMIN_LOCALE_NAMES, type AdminLocale } from "@/i18n/admin-config";
import { setAdminLocale } from "@/server/actions/admin-locale";
import { cn } from "@/lib/utils";

function useSwitch() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const current = useLocale() as AdminLocale;
  const change = (l: AdminLocale) =>
    l !== current &&
    start(async () => {
      await setAdminLocale(l);
      router.refresh();
    });
  return { current, change, pending };
}

/** Language items for a dropdown menu (sidebar user menu). */
export function AdminLocaleMenuItems() {
  const t = useTranslations("admin.common");
  const { current, change } = useSwitch();
  return (
    <>
      <DropdownMenuLabel className="flex items-center gap-2">
        <Languages className="size-3.5" /> {t("panelLanguage")}
      </DropdownMenuLabel>
      {ADMIN_LOCALES.map((l) => (
        <DropdownMenuItem key={l} onSelect={() => change(l)} data-testid={`admin-locale-${l}`}>
          <span aria-hidden>{ADMIN_LOCALE_FLAGS[l]}</span>
          <span className="flex-1">{ADMIN_LOCALE_NAMES[l]}</span>
          {l === current && <Check className="size-4 text-accent" />}
        </DropdownMenuItem>
      ))}
    </>
  );
}

const SHORT: Record<AdminLocale, string> = { es: "ES", en: "EN", zh: "中文" };

/**
 * Compact segmented switcher (login/signup pages, account page, public website).
 * `compact` shows short labels (ES · EN · 中文) for tight headers; `label` overrides the accessible name.
 */
export function AdminLocaleSwitcher({ className, compact, label }: { className?: string; compact?: boolean; label?: string }) {
  const t = useTranslations("admin.common");
  const { current, change, pending } = useSwitch();
  return (
    <div role="radiogroup" aria-label={label ?? t("panelLanguage")} className={cn("inline-flex gap-1 rounded-full border border-border bg-surface-2 p-1", pending && "opacity-60", className)}>
      {ADMIN_LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={l === current}
          onClick={() => change(l)}
          data-testid={`admin-locale-${l}`}
          aria-label={compact ? ADMIN_LOCALE_NAMES[l] : undefined}
          className={cn("press flex items-center gap-1.5 rounded-full text-sm", compact ? "px-2.5 py-1" : "px-3 py-1", l === current ? "bg-surface-3 text-text" : "text-muted hover:text-text")}
        >
          {compact ? (
            SHORT[l]
          ) : (
            <>
              <span aria-hidden>{ADMIN_LOCALE_FLAGS[l]}</span>
              {ADMIN_LOCALE_NAMES[l]}
            </>
          )}
        </button>
      ))}
    </div>
  );
}

/** Single-button language menu for narrow headers (public website on phones). */
export function AdminLocaleDropdown({ className, label }: { className?: string; label?: string }) {
  const t = useTranslations("admin.common");
  const { current, change, pending } = useSwitch();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={label ?? t("panelLanguage")}
        data-testid="admin-locale-menu"
        className={cn("press inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface-2 px-3 text-sm text-text", pending && "opacity-60", className)}
      >
        <Languages className="size-4 text-muted" aria-hidden /> {SHORT[current]}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {ADMIN_LOCALES.map((l) => (
          <DropdownMenuItem key={l} onSelect={() => change(l)} data-testid={`admin-locale-${l}`}>
            <span aria-hidden>{ADMIN_LOCALE_FLAGS[l]}</span>
            <span className="flex-1">{ADMIN_LOCALE_NAMES[l]}</span>
            {l === current && <Check className="size-4 text-accent" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
