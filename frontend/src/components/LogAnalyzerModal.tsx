"use client";

import { ChangeEvent, DragEvent, useRef, useState } from "react";
import {
  FileUp,
  Loader2,
  Radar,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { ErrorBanner } from "@/components/ErrorBanner";
import { analyzeLogFile, ApiError } from "@/lib/api";
import type { LogAnalysisResponse, NormalizedIpData, RiskLevel } from "@/types/ip";

interface LogAnalyzerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPlotAttackers: (targets: NormalizedIpData[]) => void;
}

const SAMPLE_ATTACK_LOG = [
  '185.220.101.1 - - [23/Dec/2026:12:01:10 +0000] "POST /wp-login.php HTTP/1.1" 401 512',
  '185.220.101.1 - - [23/Dec/2026:12:01:11 +0000] "POST /wp-login.php HTTP/1.1" 401 512',
  '185.220.101.1 - - [23/Dec/2026:12:01:12 +0000] "POST /wp-login.php HTTP/1.1" 401 512',
  '185.220.101.1 - - [23/Dec/2026:12:01:13 +0000] "POST /admin HTTP/1.1" 403 340',
  '185.220.101.1 - - [23/Dec/2026:12:01:14 +0000] "POST /admin HTTP/1.1" 403 340',
  '45.155.205.233 - - [23/Dec/2026:12:02:01 +0000] "GET /.env HTTP/1.1" 404 162',
  '45.155.205.233 - - [23/Dec/2026:12:02:02 +0000] "GET /.git/config HTTP/1.1" 404 162',
  '45.155.205.233 - - [23/Dec/2026:12:02:03 +0000] "GET /phpmyadmin HTTP/1.1" 404 162',
  '45.155.205.233 - - [23/Dec/2026:12:02:04 +0000] "GET /api/v1/secrets HTTP/1.1" 404 162',
  '45.155.205.233 - - [23/Dec/2026:12:02:05 +0000] "GET /config.bak HTTP/1.1" 404 162',
  '1.1.1.1 - - [23/Dec/2026:12:03:00 +0000] "GET /health HTTP/1.1" 200 42',
  '8.8.8.8 - - [23/Dec/2026:12:03:15 +0000] "GET /api/lookup HTTP/1.1" 429 128',
  '8.8.8.8 - - [23/Dec/2026:12:03:16 +0000] "GET /api/lookup HTTP/1.1" 429 128',
  '9.9.9.9 - - [23/Dec/2026:12:04:10 +0000] "GET /index.html HTTP/1.1" 200 2048',
  '192.168.1.10 - - [23/Dec/2026:12:05:00 +0000] "GET /internal HTTP/1.1" 200 512',
].join("\n");

function riskBadgeClass(level: RiskLevel): string {
  if (level === "Critical") return "border-red-500/45 bg-red-500/15 text-red-300";
  if (level === "High") return "border-orange-500/40 bg-orange-500/10 text-orange-300";
  if (level === "Medium") return "border-amber-500/40 bg-amber-500/10 text-amber-300";
  return "border-emerald-500/35 bg-emerald-500/10 text-emerald-300";
}

export function LogAnalyzerModal({
  isOpen,
  onClose,
  onPlotAttackers,
}: LogAnalyzerModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LogAnalysisResponse | null>(null);

  if (!isOpen) return null;

  const runAnalysis = async (file: File) => {
    setError(null);
    setLoading(true);
    try {
      const response = await analyzeLogFile(file);
      setResult(response);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to analyze log file.");
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void runAnalysis(file);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void runAnalysis(file);
    }
  };

  const handleLoadSample = () => {
    const sampleFile = new File([SAMPLE_ATTACK_LOG], "sample-nginx-attack.log", {
      type: "text/plain",
    });
    void runAnalysis(sampleFile);
  };

  const plottableTargets: NormalizedIpData[] = result
    ? result.attackers
        .filter((item): item is typeof item & { geo: NormalizedIpData } => item.geo !== null)
        .map((item) => item.geo)
    : [];

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-analyzer-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-cyber-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-400">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div>
              <h2 id="log-analyzer-title" className="text-base font-semibold text-slate-100">
                Log File Analyzer (Mini-SIEM)
              </h2>
              <p className="text-xs text-slate-400">
                Upload Nginx, Apache, or Firewall logs (.log, .txt, .csv, max 5 MB) to extract &amp; enrich top source IPs
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close log analyzer modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${
              dragging
                ? "border-emerald-400 bg-emerald-500/10"
                : "border-slate-700 bg-slate-950/60 hover:border-slate-600"
            }`}
          >
            {loading ? (
              <>
                <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
                <p className="mt-3 text-sm font-medium text-slate-200">
                  Parsing logs &amp; enriching top 20 public IPs...
                </p>
              </>
            ) : (
              <>
                <FileUp className="h-8 w-8 text-emerald-400/80" />
                <p className="mt-3 text-sm font-medium text-slate-200">
                  Drag &amp; drop a log file here, or choose from disk
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Supports .log, .txt, .csv up to 5 MB • Private/loopback IPs are skipped automatically
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    <span>Select Log File</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-300 transition hover:bg-amber-500/20"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Load Sample Attack Log</span>
                  </button>
                </div>
                <input
                  ref={inputRef}
                  type="file"
                  accept=".log,.txt,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </>
            )}
          </div>

          {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

          {result && (
            <>
              {/* Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-mono text-slate-300">{result.filename}</span>
                  <span className="text-slate-600">|</span>
                  <span className="text-slate-400">
                    Lines: <strong className="text-slate-100">{result.total_lines}</strong>
                  </span>
                  <span className="text-slate-400">
                    Public IPs:{" "}
                    <strong className="text-emerald-300">{result.unique_public_ips}</strong>
                  </span>
                  <span className="text-slate-400">
                    Suspicious:{" "}
                    <strong className="text-amber-300">{result.suspicious_count}</strong>
                  </span>
                </div>

                {plottableTargets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onPlotAttackers(plottableTargets);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-1.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/25"
                  >
                    <Radar className="h-3.5 w-3.5" />
                    <span>Plot Attackers on Radar Map</span>
                  </button>
                )}
              </div>

              {/* Ranked Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-3 py-2.5">Source IP</th>
                      <th className="px-3 py-2.5">Pattern</th>
                      <th className="px-3 py-2.5">Hits</th>
                      <th className="px-3 py-2.5">401 / 403 / 404</th>
                      <th className="px-3 py-2.5">Location / ISP</th>
                      <th className="px-3 py-2.5">Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {result.attackers.map((attacker) => (
                      <tr key={attacker.ip} className="hover:bg-slate-900/50">
                        <td className="px-3 py-2.5 font-mono text-emerald-300">
                          {attacker.ip}
                        </td>
                        <td className="px-3 py-2.5 text-slate-200">
                          {attacker.pattern}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-100">
                          {attacker.hit_count}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-amber-300">
                          {attacker.status_401} / {attacker.status_403} / {attacker.status_404}
                        </td>
                        <td className="px-3 py-2.5 text-slate-400">
                          {attacker.geo
                            ? [attacker.geo.country_code, attacker.geo.city, attacker.geo.isp]
                                .filter(Boolean)
                                .join(" • ") || "—"
                            : "—"}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${riskBadgeClass(attacker.risk_level)}`}
                          >
                            {attacker.risk_level} ({attacker.risk_score})
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
