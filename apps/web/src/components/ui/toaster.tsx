"use client";
import { Toaster as Sonner } from "sonner";
export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="top-center"
      toastOptions={{
        classNames: {
          toast: "!bg-surface-2 !border !border-border !text-text !rounded-2xl !shadow-2xl",
          description: "!text-muted",
          actionButton: "!bg-accent !text-accent-fg",
        },
      }}
    />
  );
}
export { toast } from "sonner";
