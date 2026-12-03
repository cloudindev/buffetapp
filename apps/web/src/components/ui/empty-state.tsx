import * as React from "react";
import { cn } from "@/lib/utils";

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-strong px-6 py-14 text-center", className)}>
      {icon && <div className="grid size-12 place-items-center rounded-full bg-accent-soft text-accent [&_svg]:size-6">{icon}</div>}
      <div className="font-display text-lg">{title}</div>
      {description && <p className="max-w-sm text-sm text-muted">{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ title = "Algo ha fallado", description, action }: { title?: string; description?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-danger/25 bg-danger/5 px-6 py-10 text-center">
      <div className="font-display text-lg text-danger">{title}</div>
      {description && <p className="max-w-sm text-sm text-muted">{description}</p>}
      {action}
    </div>
  );
}
