"use client";

import type { ReactNode } from "react";
import clsx from "clsx";
import { Check } from "lucide-react";
import { DURATIONS, type QuoteServiceDef } from "@/lib/quotes/catalog";

function PanelLabel({ children }: { children: ReactNode }) {
  return (
    <div className="mb-3 font-sans text-[10px] font-bold uppercase tracking-[0.1em] text-blue-500">{children}</div>
  );
}

function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <span className="mb-[5px] block font-sans text-[11.5px] font-medium text-[rgba(255,255,255,0.65)]">
      {children}
    </span>
  );
}

const FIELD_CLASSES =
  "box-border w-full rounded-[6px] border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.07)] px-3 py-2 font-sans text-[13px] text-white outline-none";

function PanelInput({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="mb-[11px] block">
      <FieldLabel>{label}</FieldLabel>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={FIELD_CLASSES}
      />
    </label>
  );
}

export function QuoteFormPanel({
  company,
  contact,
  users,
  durationMonths,
  services,
  onCompanyChange,
  onContactChange,
  onUsersChange,
  onDurationChange,
  onToggleService,
}: {
  company: string;
  contact: string;
  users: string;
  durationMonths: number;
  services: QuoteServiceDef[];
  onCompanyChange: (value: string) => void;
  onContactChange: (value: string) => void;
  onUsersChange: (value: string) => void;
  onDurationChange: (months: number) => void;
  onToggleService: (key: string) => void;
}) {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl bg-navy-900 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="border-b border-[rgba(255,255,255,0.08)] px-[22px] pb-[14px] pt-[18px]">
        <div className="font-sans text-[14.5px] font-semibold text-white">Proposal Generator</div>
        <div className="mt-[3px] text-[11.5px] text-[rgba(255,255,255,0.45)]">
          Greyline Group · Managed IT Services
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-[22px] py-[18px]">
        <div className="mb-[22px]">
          <PanelLabel>Client information</PanelLabel>
          <PanelInput label="Company Name" value={company} onChange={onCompanyChange} placeholder="e.g. Acme Corp" />
          <PanelInput
            label="Contact Name"
            value={contact}
            onChange={onContactChange}
            placeholder="e.g. Jane Smith"
          />
          <div className="grid grid-cols-2 gap-[10px]">
            <PanelInput label="Team Size (users)" value={users} onChange={onUsersChange} placeholder="e.g. 24" />
            <label className="block">
              <FieldLabel>Contract Duration</FieldLabel>
              <select
                value={durationMonths}
                onChange={(e) => onDurationChange(Number(e.target.value))}
                className={clsx(FIELD_CLASSES, "appearance-none px-[10px]")}
              >
                {DURATIONS.map((d) => (
                  <option key={d.months} value={d.months} className="bg-navy-600">
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div>
          <PanelLabel>Services included</PanelLabel>
          {services.map((s) => (
            <div
              key={s.key}
              role="checkbox"
              aria-checked={s.on}
              tabIndex={0}
              onClick={() => onToggleService(s.key)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onToggleService(s.key);
                }
              }}
              className={clsx(
                "mb-2 flex cursor-pointer items-center gap-[10px] rounded-lg border px-[13px] py-[10px] transition-colors",
                "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500",
                s.on ? "border-blue-500" : "border-[rgba(255,255,255,0.1)]",
              )}
            >
              <span
                className={clsx(
                  "inline-flex h-[15px] w-[15px] flex-shrink-0 items-center justify-center rounded border",
                  s.on ? "border-blue-500 bg-blue-500" : "border-[rgba(255,255,255,0.3)] bg-transparent",
                )}
              >
                {s.on && <Check size={10} strokeWidth={3} color="#fff" />}
              </span>
              <span className="flex-1 font-sans text-[12.5px] font-medium text-white">{s.name}</span>
              <span className="font-mono text-[10.5px] text-[rgba(255,255,255,0.5)]">R{s.ppu}/u</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
