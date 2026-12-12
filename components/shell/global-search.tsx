"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import type { SearchResults } from "@/lib/repos/search";

const EMPTY: SearchResults = { leads: [], clients: [], quotes: [] };

function countHits(r: SearchResults): number {
  return r.leads.length + r.clients.length + r.quotes.length;
}

export function GlobalSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults>(EMPTY);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Debounced fetch. A trimmed query under 2 chars stays quiet so the dropdown
  // doesn't thrash on the first keystroke.
  useEffect(() => {
    const q = query.trim();
    // Deliberate setState-in-effect to sync UI with the external search
    // service (same exception as use-fetch.ts): clear/spinner synchronously,
    // then fill from the debounced fetch below.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (q.length < 2) {
      setResults(EMPTY);
      setLoading(false);
      return;
    }
    setLoading(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (!res.ok) {
          setResults(EMPTY);
          return;
        }
        setResults((await res.json()) as SearchResults);
      } catch {
        // aborted or network error — leave prior results, drop the spinner
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [query]);

  // Close on outside click.
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  function go(href: string) {
    setOpen(false);
    setQuery("");
    setResults(EMPTY);
    router.push(href);
  }

  const total = countHits(results);
  const showPanel = open && query.trim().length >= 2;

  return (
    <div ref={containerRef} className="relative w-[260px]">
      <span className="pointer-events-none absolute left-[10px] top-[17px] -translate-y-1/2 text-[#c8c8ce]">
        <Search size={15} strokeWidth={2} />
      </span>
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder="Search leads, clients, quotes…"
        aria-label="Search"
        className="h-[34px] w-full rounded-lg border border-transparent bg-[#f4f4f6] pl-[31px] pr-3 font-sans text-[12.5px] text-[#1d1d1f] outline-none focus:border-[#d6d6da] focus:bg-white"
      />

      {showPanel && (
        <div className="absolute right-0 top-[40px] z-50 max-h-[70vh] w-[340px] overflow-y-auto rounded-lg border border-border bg-white py-1 shadow-[0_16px_44px_rgba(13,27,42,0.18)]">
          {loading && total === 0 ? (
            <div className="px-4 py-3 font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#c8c8ce]">Searching…</div>
          ) : total === 0 ? (
            <div className="px-4 py-3 text-[12.5px] text-[#7a7a80]">No matches for “{query.trim()}”.</div>
          ) : (
            <>
              {results.leads.length > 0 && (
                <SearchGroup label="Leads">
                  {results.leads.map((l) => (
                    <SearchItem
                      key={l.id}
                      primary={l.name}
                      secondary={[l.company, l.source].filter(Boolean).join(" · ")}
                      onSelect={() => go(`/leads?lead=${l.id}`)}
                    />
                  ))}
                </SearchGroup>
              )}
              {results.clients.length > 0 && (
                <SearchGroup label="Clients">
                  {results.clients.map((c) => (
                    <SearchItem
                      key={c.id}
                      primary={c.name}
                      secondary={[c.contact, c.stage].filter(Boolean).join(" · ")}
                      onSelect={() => go(`/clients`)}
                    />
                  ))}
                </SearchGroup>
              )}
              {results.quotes.length > 0 && (
                <SearchGroup label="Quotes">
                  {results.quotes.map((q) => (
                    <SearchItem
                      key={q.id}
                      primary={q.number}
                      secondary={q.company}
                      onSelect={() => go(`/quotes`)}
                    />
                  ))}
                </SearchGroup>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function SearchGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="py-1">
      <div className="px-4 pb-1 pt-[6px] font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#a8a8ae]">{label}</div>
      {children}
    </div>
  );
}

function SearchItem({
  primary,
  secondary,
  onSelect,
}: {
  primary: string;
  secondary?: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full flex-col items-start gap-[1px] px-4 py-[7px] text-left hover:bg-[#f4f4f6] focus-visible:bg-[#f4f4f6] focus-visible:outline-none"
    >
      <span className="text-[13px] text-[#1d1d1f]">{primary}</span>
      {secondary && <span className="text-[11px] text-[#7a7a80]">{secondary}</span>}
    </button>
  );
}
