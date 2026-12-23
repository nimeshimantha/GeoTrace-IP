"use client";

import { Activity, Database, ShieldCheck } from "lucide-react";
import type { HealthResponse } from "@/types/ip";

interface HeaderProps {
  health: HealthResponse | null;
  healthStatus: "checking" | "online" | "offline";
}

export function Header({ health, healthStatus }: HeaderProps) {
  return (
    <header className="border-b border-slate-800/80 bg-cyber-surface/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 shadow-emeraldGlow">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-100 sm:text-xl">
              GeoTrace <span className="text-emerald-400">IP</span>
            </h1>
            <p className="text-xs text-slate-400">
              Real-time IPv4/IPv6 intelligence, DNS resolution &amp; geolocation dashboard
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {health && healthStatus === "online" && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1.5 font-mono text-slate-300">
              <Database className="h-3.5 w-3.5 text-emerald-400" />
              <span>{health.provider === "ipwho" ? "IPWho" : "ip-api.com"}</span>
              <span className="text-slate-600">|</span>
              <span className="text-slate-400">
                cache {health.cache_size}/{health.cache_max_size}
              </span>
            </div>
          )}

          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 font-medium ${
              healthStatus === "online"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : healthStatus === "offline"
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                  : "border-slate-700 bg-slate-800/70 text-slate-300"
            }`}
          >
            <span className="relative flex h-2 w-2">
              {healthStatus === "online" && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  healthStatus === "online"
                    ? "bg-emerald-400"
                    : healthStatus === "offline"
                      ? "bg-rose-400"
                      : "bg-amber-400"
                }`}
              />
            </span>
            <Activity className="h-3.5 w-3.5 opacity-80" />
            <span>
              {healthStatus === "online"
                ? "API Online"
                : healthStatus === "offline"
                  ? "API Offline"
                  : "Connecting..."}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
