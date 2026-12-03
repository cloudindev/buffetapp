import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "press inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium select-none disabled:opacity-45 disabled:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[1.1em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
  {
    variants: {
      variant: {
        primary: "bg-accent text-accent-fg hover:brightness-105 shadow-[0_1px_0_0_rgba(255,255,255,.25)_inset]",
        secondary: "bg-surface-2 text-text border border-border hover:bg-surface-3",
        ghost: "text-muted hover:text-text hover:bg-surface-2",
        outline: "border border-border-strong text-text hover:bg-surface-2",
        danger: "bg-danger/15 text-danger border border-danger/25 hover:bg-danger/25",
        success: "bg-success/15 text-success border border-success/25 hover:bg-success/25",
        link: "text-accent underline-offset-4 hover:underline px-0 h-auto",
      },
      size: {
        sm: "h-8 px-3 text-sm rounded-full",
        md: "h-10 px-4 text-sm rounded-full",
        lg: "h-12 px-6 text-base rounded-full",
        xl: "h-14 min-w-14 px-7 text-lg rounded-full",
        icon: "size-10 rounded-full",
        "icon-sm": "size-8 rounded-full",
        "icon-lg": "size-14 rounded-full",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean; loading?: boolean };

export function Button({ className, variant, size, asChild, loading, children, disabled, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading ? (
        <>
          <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />
          {children}
        </>
      ) : (
        children
      )}
    </Comp>
  );
}
