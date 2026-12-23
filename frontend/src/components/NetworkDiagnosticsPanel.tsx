"use client";

import { useState } from "react";
import {
  Calendar,
  FileText,
  Globe,
  Loader2,
  Mail,
  Network,
  Server,
} from "lucide-react";
import type { NetworkDiagnosticsData } from "@/types/ip";

interface NetworkDiagnosticsPanelProps {
  network: NetworkDiagnosticsData | null;
  loading?: boolean;
}

type DiagTab = "overview" | "dns";

function formatIsoDate(value: string | null): string {
  if (!value) return "Unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 10);
}

export function NetworkDiagnosticsPanel({
  network,
  loading = false,
}: NetworkDiagnosticsPanelProps) {
  const [activeTab, setActiveTab] = useState<DiagTab>("overview");

  if (loading && !network) {
    return (
      <section className="flex items-center justify-center rounded-2xl border border-slate-800/90 bg-cyber-card/90 p-8 text-sm text-slate-400 shadow-xl">
        <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-emerald-400" />
        Running PTR, RDAP/WHOIS, and DNS diagnostics...
      </section>
    );
  }

  if (!network) return null;

  const hasDns = Boolean(network.dns_records?.domain);
  const effectiveTab: DiagTab = activeTab === "dns" && !hasDns ? "overview" : activeTab;

  const dnsGroups: { label: string; records: string[] }[] = network.dns_records
    ? [
        { label: "A", records: network.dns_records.a },
        { label: "AAAA", records: network.dns_records.aaaa },
        { label: "MX", records: network.dns_records.mx },
        { label: "NS", records: network.dns_records.ns },
        { label: "TXT", records: network.dns_records.txt },
      ]
    : [];

  return (
    <section className="w-full rounded-2xl border border-slate-800/90 bg-cyber-card/90 p-5 shadow-xl backdrop-blur">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-2.5">
          <Network className="h-4 w-4 text-emerald-400" />
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Live Network Diagnostics
            </h3>
            <p className="text-xs text-slate-400">
              Reverse DNS (PTR), RDAP/WHOIS registration{hasDns ? ", and domain DNS records" : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {network.cached && (
            <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
              Cached
            </span>
          )}
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950/70 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`rounded-md px-3 py-1 font-medium transition ${
                effectiveTab === "overview"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              PTR &amp; RDAP
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("dns")}
              disabled={!hasDns}
              className={`rounded-md px-3 py-1 font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                effectiveTab === "dns"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              DNS Records
            </button>
          </div>
        </div>
      </div>

      {effectiveTab === "overview" ? (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5 sm:col-span-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
              <Server className="h-3.5 w-3.5 text-emerald-400" />
              Reverse DNS (PTR)
            </span>
            <p className="mt-1 break-all font-mono text-sm text-slate-100">
              {network.ptr_hostname || "No PTR record found"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
              <Globe className="h-3.5 w-3.5 text-emerald-400" />
              RDAP Network Name
            </span>
            <p className="mt-1 break-words font-mono text-sm text-slate-100">
              {network.rdap.network_name || "Unavailable"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
              <FileText className="h-3.5 w-3.5 text-emerald-400" />
              CIDR / Handle
            </span>
            <p className="mt-1 break-all font-mono text-sm text-slate-100">
              {network.rdap.cidr || network.rdap.handle || "Unavailable"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5 sm:col-span-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
              <Mail className="h-3.5 w-3.5 text-emerald-400" />
              Abuse Contact Email
            </span>
            <p className="mt-1 break-all font-mono text-sm text-slate-100">
              {network.rdap.abuse_email || "Not published"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
              <Calendar className="h-3.5 w-3.5 text-emerald-400" />
              Registered
            </span>
            <p className="mt-1 font-mono text-sm text-slate-100">
              {formatIsoDate(network.rdap.registration_date)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
              <Calendar className="h-3.5 w-3.5 text-emerald-400" />
              Last Changed
            </span>
            <p className="mt-1 font-mono text-sm text-slate-100">
              {formatIsoDate(network.rdap.last_changed_date)}
            </p>
          </div>

          {network.rdap.status.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2 lg:col-span-4">
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Status:
              </span>
              {network.rdap.status.map((status) => (
                <span
                  key={status}
                  className="rounded-full border border-slate-800 bg-slate-900/80 px-2.5 py-0.5 text-[11px] text-slate-300"
                >
                  {status}
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {dnsGroups.map((group) => (
            <div
              key={group.label}
              className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-300">
                  {group.label}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {group.records.length} record{group.records.length === 1 ? "" : "s"}
                </span>
              </div>

              {group.records.length > 0 ? (
                <ul className="space-y-1 font-mono text-xs text-slate-200">
                  {group.records.map((rec) => (
                    <li
                      key={rec}
                      className="break-all rounded-md border border-slate-800/70 bg-slate-900/60 px-2.5 py-1.5"
                    >
                      {rec}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">No {group.label} records found.</p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
