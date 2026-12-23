"use client";

import {
  AlertTriangle,
  Bug,
  ExternalLink,
  Info,
  Loader2,
  Radio,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Tag,
} from "lucide-react";
import type { RiskLevel, ThreatIntelData } from "@/types/ip";

interface ThreatIntelPanelProps {
  threat: ThreatIntelData | null;
  loading?: boolean;
  providerChain?: string[];
}

const SENSITIVE_AMBER_PORTS = new Set([21, 22, 1433, 3306, 5432, 5900]);
const CRITICAL_RED_PORTS = new Set([23, 445, 3389, 6379, 27017]);
const STANDARD_EMERALD_PORTS = new Set([80, 443, 8080, 8443]);

const RISK_STYLES: Record<
  RiskLevel,
  {
    badge: string;
    bar: string;
    icon: React.ReactNode;
    text: string;
  }
> = {
  Low: {
    badge: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
    bar: "bg-emerald-500",
    text: "text-emerald-400",
    icon: <ShieldCheck className="h-4 w-4 text-emerald-400" />,
  },
  Medium: {
    badge: "border-amber-500/35 bg-amber-500/10 text-amber-300",
    bar: "bg-amber-400",
    text: "text-amber-300",
    icon: <Shield className="h-4 w-4 text-amber-400" />,
  },
  High: {
    badge: "border-orange-500/40 bg-orange-500/10 text-orange-300",
    bar: "bg-orange-500",
    text: "text-orange-400",
    icon: <ShieldAlert className="h-4 w-4 text-orange-400" />,
  },
  Critical: {
    badge: "border-red-500/45 bg-red-500/15 text-red-300",
    bar: "bg-red-500",
    text: "text-red-400",
    icon: <AlertTriangle className="h-4 w-4 text-red-400" />,
  },
};

function getPortBadgeClass(port: number): string {
  if (CRITICAL_RED_PORTS.has(port)) {
    return "border-red-500/45 bg-red-500/15 text-red-300";
  }
  if (SENSITIVE_AMBER_PORTS.has(port)) {
    return "border-amber-500/40 bg-amber-500/10 text-amber-300";
  }
  if (STANDARD_EMERALD_PORTS.has(port)) {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  }
  return "border-slate-700 bg-slate-800/80 text-slate-300";
}

export function ThreatIntelPanel({
  threat,
  loading = false,
  providerChain = [],
}: ThreatIntelPanelProps) {
  if (loading && !threat) {
    return (
      <section className="flex items-center justify-center rounded-2xl border border-slate-800/90 bg-cyber-card/90 p-8 text-sm text-slate-400 shadow-xl">
        <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-emerald-400" />
        Running Shodan InternetDB &amp; threat intelligence scan...
      </section>
    );
  }

  if (!threat) return null;

  const style = RISK_STYLES[threat.risk_level];

  return (
    <section className="w-full rounded-2xl border border-slate-800/90 bg-cyber-card/90 p-5 shadow-xl backdrop-blur">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-2.5">
          {style.icon}
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Threat Intelligence &amp; Security Score
            </h3>
            <p className="text-xs text-slate-400">
              Shodan InternetDB{threat.abuseipdb.configured ? " + AbuseIPDB" : ""} reputation analysis
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {threat.cached && (
            <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
              Cached
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${style.badge}`}
          >
            <span>{threat.risk_level} Risk</span>
            <span className="font-mono">{threat.risk_score}/100</span>
          </span>
        </div>
      </div>

      {/* Risk score bar */}
      <div className="mt-4 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Computed Risk Score</span>
          <span className={`font-mono font-semibold ${style.text}`}>
            {threat.risk_score} / 100
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
          <div
            className={`h-full rounded-full transition-all duration-500 ${style.bar}`}
            style={{ width: `${Math.max(threat.risk_score, 3)}%` }}
          />
        </div>
        {threat.risk_factors.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {threat.risk_factors.map((factor) => (
              <span
                key={factor}
                className="rounded-md border border-slate-800 bg-slate-950/70 px-2 py-0.5 text-[11px] text-slate-300"
              >
                {factor}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-emerald-300/80">
            No elevated risk indicators detected across queried threat feeds.
          </p>
        )}
      </div>

      {/* Main grid */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Open Ports */}
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Server className="h-3.5 w-3.5 text-emerald-400" />
              Open Ports
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {threat.ports.length}
            </span>
          </div>

          {threat.ports.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {threat.ports.map((port) => (
                <span
                  key={port}
                  className={`rounded-md border px-2 py-0.5 font-mono text-xs font-medium ${getPortBadgeClass(port)}`}
                  title={
                    CRITICAL_RED_PORTS.has(port)
                      ? "Critical exposed service port"
                      : SENSITIVE_AMBER_PORTS.has(port)
                        ? "Sensitive administrative/database port"
                        : "Observed open port"
                  }
                >
                  {port}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              {threat.indexed
                ? "No open ports reported."
                : "Not indexed by Shodan InternetDB."}
            </p>
          )}
        </div>

        {/* Known CVEs */}
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Bug className="h-3.5 w-3.5 text-rose-400" />
              Known CVEs
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {threat.vulns.length}
            </span>
          </div>

          {threat.vulns.length > 0 ? (
            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto pr-1">
              {threat.vulns.map((cve) => (
                <a
                  key={cve}
                  href={`https://nvd.nist.gov/vuln/detail/${encodeURIComponent(cve)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-red-500/35 bg-red-500/10 px-2 py-0.5 font-mono text-[11px] text-red-300 transition hover:border-red-400 hover:bg-red-500/20"
                >
                  <span>{cve}</span>
                  <ExternalLink className="h-2.5 w-2.5 opacity-80" />
                </a>
              ))}
            </div>
          ) : (
            <p className="text-xs text-emerald-300/80">
              No known CVEs detected
            </p>
          )}
        </div>

        {/* Tags, Hostnames & AbuseIPDB */}
        <div className="space-y-3 rounded-xl border border-slate-800/80 bg-slate-950/50 p-4">
          <div>
            <span className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Tag className="h-3.5 w-3.5 text-emerald-400" />
              Tags &amp; Hostnames
            </span>

            {threat.tags.length > 0 || threat.hostnames.length > 0 ? (
              <div className="mt-1 space-y-1.5">
                {threat.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {threat.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                {threat.hostnames.length > 0 && (
                  <p className="break-all font-mono text-[11px] text-slate-300">
                    {threat.hostnames.slice(0, 4).join(", ")}
                    {threat.hostnames.length > 4
                      ? ` (+${threat.hostnames.length - 4} more)`
                      : ""}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                No tags or hostnames indexed.
              </p>
            )}
          </div>

          <div className="border-t border-slate-800/80 pt-3">
            <span className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Radio className="h-3.5 w-3.5 text-amber-400" />
              AbuseIPDB (90d)
            </span>

            {threat.abuseipdb.configured &&
            threat.abuseipdb.abuse_confidence_score !== null ? (
              <div className="mt-1 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">
                  <span className="block text-[10px] uppercase text-slate-500">
                    Confidence
                  </span>
                  <span className="font-mono font-semibold text-slate-100">
                    {threat.abuseipdb.abuse_confidence_score}%
                  </span>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">
                  <span className="block text-[10px] uppercase text-slate-500">
                    Reports
                  </span>
                  <span className="font-mono font-semibold text-slate-100">
                    {threat.abuseipdb.total_reports ?? 0}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-1 inline-flex items-start gap-1.5 text-[11px] text-slate-500">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span>
                  Optional: add <code className="font-mono text-slate-400">ABUSEIPDB_API_KEY</code> in{" "}
                  <code className="font-mono text-slate-400">backend/.env</code> for abuse reports.
                </span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Provider chain footer */}
      {providerChain.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-3 text-[11px] text-slate-500">
          <span className="uppercase tracking-wider">Sources:</span>
          {providerChain.map((provider) => (
            <span
              key={provider}
              className="rounded-md border border-slate-800 bg-slate-950/70 px-2 py-0.5 font-mono text-slate-300"
            >
              {provider}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
