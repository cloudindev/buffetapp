"use client";
import * as React from "react";
import { Tooltip as T } from "radix-ui";

export function Tooltip({ content, children, side = "top" }: { content: React.ReactNode; children: React.ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <T.Provider delayDuration={200}>
      <T.Root>
        <T.Trigger asChild>{children}</T.Trigger>
        <T.Portal>
          <T.Content side={side} sideOffset={6} className="z-50 max-w-xs rounded-lg border border-border bg-surface-3 px-2.5 py-1.5 text-xs text-text shadow-lg data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0">
            {content}
          </T.Content>
        </T.Portal>
      </T.Root>
    </T.Provider>
  );
}
