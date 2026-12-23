"use client";

import { useCallback, useEffect, useState } from "react";
import type { IpHistoryEntry, NormalizedIpData } from "@/types/ip";

const STORAGE_KEY = "geotrace_ip_history_v1";
const MAX_HISTORY_ITEMS = 10;

export function useIpHistory() {
  const [history, setHistory] = useState<IpHistoryEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setHistory(parsed.slice(0, MAX_HISTORY_ITEMS) as IpHistoryEntry[]);
        }
      }
    } catch {
      // Ignore malformed localStorage data.
    } finally {
      setHydrated(true);
    }
  }, []);

  const persist = useCallback((next: IpHistoryEntry[]) => {
    setHistory(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors in restricted browsing contexts.
    }
  }, []);

  const addEntry = useCallback(
    (data: NormalizedIpData) => {
      const locationParts = [data.city, data.country_code || data.country].filter(Boolean);
      const entry: IpHistoryEntry = {
        query: data.query || data.ip,
        ip: data.ip,
        location: locationParts.join(", ") || "Unknown",
        timestamp: Date.now(),
      };

      setHistory((prev) => {
        const filtered = prev.filter(
          (item) => item.ip !== entry.ip && item.query.toLowerCase() !== entry.query.toLowerCase()
        );
        const next = [entry, ...filtered].slice(0, MAX_HISTORY_ITEMS);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors.
        }
        return next;
      });
    },
    []
  );

  const removeEntry = useCallback(
    (ip: string) => {
      setHistory((prev) => {
        const next = prev.filter((item) => item.ip !== ip);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors.
        }
        return next;
      });
    },
    []
  );

  const clearHistory = useCallback(() => {
    persist([]);
  }, [persist]);

  return { history, hydrated, addEntry, removeEntry, clearHistory };
}
