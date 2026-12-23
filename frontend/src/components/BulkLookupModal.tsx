"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Download,
  FileJson,
  Layers,
  Loader2,
  Radar,
  X,
  XCircle,
} from "lucide-react";
import { ApiError, bulkLookup } from "@/lib/api";
import { downloadBulkCsv, downloadJson } from "@/lib/export";
import type { BulkLookupResponse, NormalizedIpData } from "@/types/ip";
import { ErrorBanner } from "@/components/ErrorBanner";

interface BulkLookupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectIp?: (ip: string) => void;
  onPlotAll?: (targets: NormalizedIpData[]) => void;
}

const SAMPLE_TARGETS = "1.1.1.1\n8.8.8.8\ngithub.com\n9.9.9.9";

export function BulkLookupModal({
  isOpen,
  onClose,
  onSelectIp,
  onPlotAll,
}: BulkLookupModalProps) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<BulkLookupResponse | null>(null);

  if (!isOpen) return null;

  const parsedTargets = input
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);

  const overLimit = parsedTargets.length > 20;

  const handleRunBulk = async () => {
    setError(null);
    if (parsedTargets.length === 0) {
      setError("Paste at least one IP address or domain name.");
      return;
    }
    if (overLimit) {
      setError("Bulk lookup is limited to 20 targets per batch.");
      return;
    }

    setLoading(true);
    try {
      const result = await bulkLookup(parsedTargets);
      setResponse(result);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Bulk lookup failed unexpectedly. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-lookup-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-cyber-surface shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="bulk-lookup-title"
                className="text-base font-semibold text-slate-100"
              >
                Bulk IP &amp; Domain Lookup
              </h2>
              <p className="text-xs text-slate-400">
                Paste up to 20 IPv4/IPv6 addresses or domains (newline or comma separated)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk lookup modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span
                className={`font-mono ${
                  overLimit ? "text-rose-400" : "text-slate-400"
                }`}
              >
                {parsedTargets.length} / 20 targets detected
              </span>
              <button
                type="button"
                onClick={() => setInput(SAMPLE_TARGETS)}
                className="text-emerald-400 transition hover:text-emerald-300"
              >
                Load sample targets
              </button>
            </div>

            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              rows={4}
              placeholder={"1.1.1.1\n8.8.8.8\ngithub.com"}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 p-3 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          {error && (
            <ErrorBanner message={error} onDismiss={() => setError(null)} />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleRunBulk}
              disabled={loading || parsedTargets.length === 0 || overLimit}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Layers className="h-4 w-4" />
              )}
              <span>{loading ? "Resolving..." : "Run Bulk Lookup"}</span>
            </button>

            {response && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-300">
                  <strong className="text-emerald-400">
                    {response.succeeded}
                  </strong>{" "}
                  OK /{" "}
                  <strong className="text-rose-400">{response.failed}</strong>{" "}
                  failed
                </span>

                {onPlotAll && response.succeeded > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const valid = response.results
                        .filter(
                          (item): item is { query: string; success: true; data: NormalizedIpData; error: null } =>
                            item.success && item.data !== null
                        )
                        .map((item) => item.data);
                      onPlotAll(valid);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-300 transition hover:bg-sky-500/25"
                  >
                    <Radar className="h-3.5 w-3.5" />
                    <span>Plot All on Map</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => downloadBulkCsv(response.results)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadJson(response, "geotrace-bulk.json")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
                >
                  <FileJson className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Export JSON</span>
                </button>
              </div>
            )}
          </div>

          {/* Results Table */}
          {response && (
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Query</th>
                    <th className="px-3 py-2.5">IP</th>
                    <th className="px-3 py-2.5">Location</th>
                    <th className="px-3 py-2.5">ISP / ASN</th>
                    <th className="px-3 py-2.5">Coords</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {response.results.map((item, idx) => (
                    <tr
                      key={`${item.query}-${idx}`}
                      className="transition hover:bg-slate-900/50"
                    >
                      <td className="px-3 py-2.5">
                        {item.success ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            OK
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-400">
                            <XCircle className="h-3.5 w-3.5" />
                            ERR
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-200">
                        {item.query}
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {item.data ? (
                          onSelectIp ? (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectIp(item.data!.ip);
                                onClose();
                              }}
                              className="text-emerald-300 underline-offset-2 hover:underline"
                            >
                              {item.data.ip}
                            </button>
                          ) : (
                            item.data.ip
                          )
                        ) : (
                          <span className="text-rose-300/90">
                            {item.error || "Failed"}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-300">
                        {item.data
                          ? [item.data.city, item.data.country_code]
                              .filter(Boolean)
                              .join(", ") || "—"
                          : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-slate-400">
                        {item.data
                          ? [item.data.isp, item.data.asn]
                              .filter(Boolean)
                              .join(" • ") || "—"
                          : "—"}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-400">
                        {item.data
                          ? `${item.data.latitude.toFixed(2)}, ${item.data.longitude.toFixed(2)}`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
