"use client";

import { useState } from "react";
import {
  Building2,
  Check,
  Clock,
  Compass,
  Copy,
  Download,
  FileCode2,
  Globe,
  Loader2,
  MapPin,
  Network,
  Server,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import { fetchStixBundle } from "@/lib/api";
import { downloadIpJson, downloadJson } from "@/lib/export";
import type { NormalizedIpData } from "@/types/ip";

interface IpDetailsCardProps {
  data: NormalizedIpData;
}

interface DetailRowProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  mono?: boolean;
}

function DetailRow({ icon, label, value, mono = false }: DetailRowProps) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3">
      <div className="mt-0.5 text-emerald-400">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
          {label}
        </p>
        <p
          className={`mt-0.5 break-words text-sm text-slate-100 ${
            mono ? "font-mono" : ""
          }`}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

export function IpDetailsCard({ data }: IpDetailsCardProps) {
  const [copiedKey, setCopiedKey] = useState<"ip" | "json" | null>(null);
  const [stixLoading, setStixLoading] = useState(false);

  const handleExportStix = async () => {
    setStixLoading(true);
    try {
      const bundle = await fetchStixBundle(data.ip);
      const safeIp = data.ip.replace(/[^a-zA-Z0-9._-]/g, "_");
      downloadJson(bundle, `geotrace-${safeIp}.stix.json`);
    } catch {
      // Errors are surfaced cleanly by retrying or checking API status.
    } finally {
      setStixLoading(false);
    }
  };

  const copyText = async (text: string, key: "ip" | "json") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API may be unavailable in insecure contexts.
    }
  };

  const locationSummary = [data.city, data.region, data.country]
    .filter(Boolean)
    .join(", ");

  const flagBadges: { label: string; active: boolean | null; icon: React.ReactNode }[] = [
    { label: "Proxy / VPN", active: data.is_proxy, icon: <ShieldAlert className="h-3 w-3" /> },
    { label: "Hosting / DC", active: data.is_hosting, icon: <Server className="h-3 w-3" /> },
    { label: "Mobile", active: data.is_mobile, icon: <Smartphone className="h-3 w-3" /> },
  ];

  return (
    <section className="flex h-full flex-col rounded-2xl border border-slate-800/90 bg-cyber-card/90 p-5 shadow-xl backdrop-blur">
      {/* Top header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
              {data.version}
            </span>
            <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 font-mono text-[11px] text-slate-300">
              {data.provider === "ipwho" ? "IPWho" : "ip-api.com"}
            </span>
            {data.cached && (
              <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                Cached
              </span>
            )}
          </div>

          <h2 className="mt-2 break-all font-mono text-2xl font-bold tracking-tight text-white">
            {data.ip}
          </h2>
          {data.resolved_from_domain && data.query !== data.ip && (
            <p className="mt-0.5 text-xs text-slate-400">
              Resolved from <span className="font-mono text-emerald-300">{data.query}</span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => copyText(data.ip, "ip")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
            title="Copy IP address"
          >
            {copiedKey === "ip" ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedKey === "ip" ? "Copied" : "IP"}</span>
          </button>

          <button
            type="button"
            onClick={() => copyText(JSON.stringify(data, null, 2), "json")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
            title="Copy full JSON payload"
          >
            {copiedKey === "json" ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedKey === "json" ? "Copied" : "JSON"}</span>
          </button>

          <button
            type="button"
            onClick={() => downloadIpJson(data)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
            title="Download JSON report"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportStix()}
            disabled={stixLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-50"
            title="Export STIX 2.1 threat intelligence bundle"
          >
            {stixLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileCode2 className="h-3.5 w-3.5" />
            )}
            <span>Export STIX 2.1</span>
          </button>
        </div>
      </div>

      {/* Details grid */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <DetailRow
          icon={<MapPin className="h-4 w-4" />}
          label="Location"
          value={
            locationSummary
              ? `${locationSummary}${data.postal ? ` (${data.postal})` : ""}`
              : "Unavailable"
          }
        />
        <DetailRow
          icon={<Globe className="h-4 w-4" />}
          label="Continent / Code"
          value={
            [data.continent, data.country_code].filter(Boolean).join(" • ") ||
            "Unavailable"
          }
        />
        <DetailRow
          icon={<Network className="h-4 w-4" />}
          label="ISP"
          value={data.isp || "Unavailable"}
        />
        <DetailRow
          icon={<Building2 className="h-4 w-4" />}
          label="Organization"
          value={data.org || "Unavailable"}
        />
        <DetailRow
          icon={<Server className="h-4 w-4" />}
          label="ASN"
          value={data.asn || "Unavailable"}
          mono
        />
        <DetailRow
          icon={<Clock className="h-4 w-4" />}
          label="Timezone"
          value={
            [data.timezone, data.utc_offset].filter(Boolean).join(" ") ||
            "Unavailable"
          }
          mono
        />
        <div className="sm:col-span-2 lg:col-span-2">
          <DetailRow
            icon={<Compass className="h-4 w-4" />}
            label="Coordinates (Lat / Lon)"
            value={`${data.latitude.toFixed(4)}, ${data.longitude.toFixed(4)}`}
            mono
          />
        </div>
      </div>

      {/* Network classification flags */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-4">
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
          Flags:
        </span>
        {flagBadges.map((badge) => (
          <span
            key={badge.label}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              badge.active === true
                ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                : badge.active === false
                  ? "border-emerald-500/25 bg-emerald-500/5 text-emerald-300/90"
                  : "border-slate-800 bg-slate-900/70 text-slate-500"
            }`}
          >
            {badge.icon}
            <span>
              {badge.label}:{" "}
              {badge.active === null ? "N/A" : badge.active ? "Yes" : "No"}
            </span>
          </span>
        ))}
      </div>
    </section>
  );
}
