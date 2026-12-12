import type { ButtonHTMLAttributes } from "react";
import clsx from "clsx";

type Variant = "navy" | "accent" | "outline" | "ghost";

const VARIANT_CLASSES: Record<Variant, string> = {
  navy: "bg-navy-900 text-white border border-navy-900 hover:bg-[#14263b]",
  accent: "bg-blue-600 text-white border border-blue-600 hover:bg-[#005c9e]",
  outline: "bg-white text-ink border border-border hover:bg-[#f8f8fa]",
  ghost: "bg-transparent text-[#7a7a80] border border-transparent hover:bg-[#f8f8fa]",
};

export function Button({
  variant = "outline",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={clsx(
        "inline-flex h-9 items-center justify-center gap-[6px] rounded-[6px] px-[14px] font-sans text-[13px] font-medium transition-colors",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}
