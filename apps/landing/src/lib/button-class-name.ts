import { cn } from "@/lib/cn";

type ButtonVariant = "primary" | "secondary";

const BASE_CLASSES =
  "inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-2.5 text-sm pointer-coarse:min-h-11 font-medium whitespace-nowrap transition duration-150 ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

const VARIANT_CLASSES = {
  primary: "bg-primary text-primary-foreground hover:brightness-95",
  secondary: "border border-border bg-background text-foreground hover:bg-muted",
} satisfies Record<ButtonVariant, string>;

const buttonClassName = (variant: ButtonVariant, className?: string) =>
  cn(BASE_CLASSES, VARIANT_CLASSES[variant], className);

export { buttonClassName };

export type { ButtonVariant };
