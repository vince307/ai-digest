// Copied from the Reading Desk kit (shadcn new-york-v4, MIT) with two changes,
// both found by the owner-login-link visual gate against the kit docs ("Focus: 2px accent outline, 3px offset";
// focus outlines must not animate):
// - `focus-visible:outline-solid`: in Tailwind 4 `outline-none` sets `--tw-outline-style: none`, which
//   `focus-visible:outline-2` reads, so the kit button shows no focus ring at all;
// - `focus-visible:transition-none`: `transition-colors` includes `outline-color`, so the ring faded in over 120 ms.
// Adapted from shadcn/ui new-york-v4 (MIT). See THIRD_PARTY_NOTICES.md.
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Slot } from "radix-ui";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-sm text-small font-medium whitespace-nowrap transition-colors duration-120 motion-reduce:transition-none outline-none focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-solid focus-visible:transition-none focus-visible:outline-offset-3 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive  [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "signal-primary hover:opacity-90",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-destructive",
        "quiet-destructive":
          "text-text-muted hover:text-destructive focus-visible:text-destructive focus-visible:outline-destructive",
        outline: "border bg-surface text-foreground shadow-none hover:bg-surface-raised",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "text-text-muted hover:bg-surface-raised hover:text-accent",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2 has-[>svg]:px-3",
        xs: "h-6 gap-1 rounded-sm px-2 text-small has-[>svg]:px-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 rounded-sm px-3 has-[>svg]:px-3",
        lg: "h-12 rounded-sm px-6 has-[>svg]:px-4",
        icon: "size-10",
        "icon-xs": "size-6 rounded-sm [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
