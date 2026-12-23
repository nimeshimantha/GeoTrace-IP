"use client";

import { Clock, Trash2, X } from "lucide-react";
import type { IpHistoryEntry } from "@/types/ip";

interface HistoryChipsProps {
  history: IpHistoryEntry[];
  activeIp?: string;
  onSelect: (query: string) => void;
  onRemove: (ip: string) => void;
  onClear: () => void;
}

export function HistoryChips({
  history,
  activeIp,
  onSelect,
  onRemove,
  onClear,
}: HistoryChipsProps) {
  if (history.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
        <Clock className="h-3.5 w-3.5 text-emerald-400/80" />
        <span>Recent:</span>
      </div>

      {history.map((item) => {
        const isActive = activeIp === item.ip;
        return (
          <div
            key={item.ip}
            className={`group inline-flex items-center rounded-full border text-xs transition ${
              isActive
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-emerald-500/35 hover:text-emerald-200"
            }`}
          >
            <button
              type="button"
              onClick={() => onSelect(item.query)}
              className="inline-flex items-center gap-1.5 py-1 pl-3 pr-1.5 font-mono"
              title={`${item.ip} (${item.location})`}
            >
              <span>{item.query}</span>
              <span className="hidden font-sans text-[11px] text-slate-500 sm:inline">
                {item.location}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onRemove(item.ip)}
              aria-label={`Remove ${item.query} from history`}
              className="rounded-r-full p-1 pr-2 text-slate-500 transition hover:text-rose-400"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}

      <button
        type="button"
        onClick={onClear}
        className="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-slate-500 transition hover:bg-slate-800 hover:text-rose-300"
      >
        <Trash2 className="h-3 w-3" />
        <span>Clear</span>
      </button>
    </div>
  );
}
