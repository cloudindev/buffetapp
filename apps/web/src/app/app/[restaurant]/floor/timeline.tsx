"use client";
import { Bot, Smartphone, Tablet, UserRound, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { formatLocal } from "@/lib/time";
import { ADMIN_INTL_LOCALE, type AdminLocale } from "@/i18n/admin-config";

/** Serializable audit entry (built server-side by `sessionTimeline`). */
export type TimelineItem = { id: string; at: string; action: string; label: string; actor: string; actorType: string; detail: string | null };

const ACTOR_ICON: Record<string, React.ReactNode> = {
  staff: <UserRound className="size-3.5" />,
  user: <Users className="size-3.5" />,
  device: <Tablet className="size-3.5" />,
  guest: <Smartphone className="size-3.5" />,
};

const TONE: Record<string, string> = {
  "session.open": "bg-accent",
  "session.pay": "bg-success",
  "session.cancel": "bg-danger",
  "order.item_cancel": "bg-danger",
  "discount.add": "bg-warning",
  "device.join_failed": "bg-danger",
  "call.create": "bg-warning",
  "session.request_bill": "bg-warning",
};

/**
 * Vertical timeline of a table session (who did what and when). Client component (panel language),
 * rendered from the session page (server) and the reports view (client).
 */
export function SessionTimeline({ entries, timezone, className }: { entries: TimelineItem[]; timezone: string; className?: string }) {
  const t = useTranslations("admin.floor");
  const intl = ADMIN_INTL_LOCALE[useLocale() as AdminLocale];
  if (!entries.length) return <p className={cn("py-4 text-sm text-muted", className)}>{t("timeline.empty")}</p>;
  const days = entries.map((e) => formatLocal(new Date(e.at), timezone, intl, { weekday: "short", day: "numeric", month: "short" }));
  return (
    <ol className={cn("relative space-y-0", className)} data-testid="session-timeline">
      {entries.map((e, i) => {
        const at = new Date(e.at);
        const day = days[i];
        const showDay = i > 0 && day !== days[i - 1];
        return (
          <li key={e.id} className="relative flex gap-3 pb-3" data-testid="timeline-entry" data-action={e.action}>
            {i < entries.length - 1 && <span className="absolute top-3 left-[calc(4.75rem+4.5px)] h-full w-px bg-border" aria-hidden />}
            <span className="tabular w-16 shrink-0 pt-0.5 text-right text-xs text-subtle">
              {showDay ? <span className="block text-[10px] uppercase">{day}</span> : null}
              {formatLocal(at, timezone, intl, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
            <span className={cn("relative z-10 mt-1.5 size-2.5 shrink-0 rounded-full ring-4 ring-surface", TONE[e.action] ?? "bg-surface-3")} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm">
                <span className="font-medium">{t.has(`audit.${e.action}`) ? t(`audit.${e.action}`) : e.label}</span>
              </p>
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                <span className="inline-flex items-center gap-1">
                  {ACTOR_ICON[e.actorType] ?? <Bot className="size-3.5" />}
                  {e.actorType === "system" && e.actor === "Sistema" ? t("timeline.system") : e.actor}
                </span>
                {e.detail && <span className="text-subtle">· {e.detail}</span>}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
