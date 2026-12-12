import clsx from "clsx";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

// Deterministic navy/blue tint per name — same palette + hash as the design
// system's Avatar (design/_ds_bundle.js TINTS), reproduced against the app's
// Tailwind tokens.
const TINTS = [
  { bg: "bg-navy-600", fg: "text-white" },
  { bg: "bg-blue-600", fg: "text-white" },
  { bg: "bg-blue-500", fg: "text-white" },
  { bg: "bg-navy-700", fg: "text-white" },
  { bg: "bg-bar-100", fg: "text-navy-700" },
] as const;

function hash(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const SIZES = {
  sm: { box: 30, font: 10 },
  md: { box: 36, font: 12 },
} as const;

export function Avatar({
  name,
  size = "md",
}: {
  name: string;
  size?: keyof typeof SIZES;
}) {
  const { box, font } = SIZES[size];
  const { bg, fg } = TINTS[hash(name) % TINTS.length]!;
  return (
    <span
      className={clsx(
        "inline-flex flex-shrink-0 items-center justify-center rounded-full font-sans font-semibold",
        bg,
        fg,
      )}
      style={{ width: box, height: box, fontSize: font }}
    >
      {initials(name)}
    </span>
  );
}
