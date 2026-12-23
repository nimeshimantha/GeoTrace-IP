"use client";

import { FormEvent, useState } from "react";
import { FileSearch, Layers, Loader2, LocateFixed, Search } from "lucide-react";

interface SearchBarProps {
  onSearch: (target: string) => void;
  onMyIp: () => void;
  onOpenBulk: () => void;
  onOpenLogs: () => void;
  loading: boolean;
}

export function SearchBar({
  onSearch,
  onMyIp,
  onOpenBulk,
  onOpenLogs,
  loading,
}: SearchBarProps) {
  const [value, setValue] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || loading) return;
    onSearch(trimmed);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-2xl border border-slate-800/90 bg-cyber-card/90 p-3 shadow-xl backdrop-blur sm:flex-row sm:items-center"
    >
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Enter IPv4, IPv6, or domain (e.g. 1.1.1.1, github.com)"
          aria-label="IP address or domain name"
          className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-2.5 pl-10 pr-4 font-mono text-sm text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <button
          type="submit"
          disabled={loading || !value.trim()}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
          <span>Trace</span>
        </button>

        <button
          type="button"
          onClick={onMyIp}
          disabled={loading}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
        >
          <LocateFixed className="h-4 w-4" />
          <span>My IP</span>
        </button>

        <button
          type="button"
          onClick={onOpenBulk}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 sm:flex-none"
        >
          <Layers className="h-4 w-4 text-emerald-400" />
          <span>Bulk</span>
        </button>

        <button
          type="button"
          onClick={onOpenLogs}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-sm font-medium text-amber-300 transition hover:bg-amber-500/20 sm:flex-none"
        >
          <FileSearch className="h-4 w-4" />
          <span>Logs</span>
        </button>
      </div>
    </form>
  );
}
