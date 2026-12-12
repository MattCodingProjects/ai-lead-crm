import type { ReactNode } from "react";
import clsx from "clsx";

export function MonoLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        "font-mono text-[10px] tracking-[0.14em] uppercase text-[#7a7a80]",
        className,
      )}
    >
      {children}
    </div>
  );
}
