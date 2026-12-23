"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { ErrorBanner } from "@/components/ErrorBanner";
import {
  addWatchlistItem,
  ApiError,
  deleteWatchlistItem,
  listAlerts,
  listWatchlist,
  scanWatchlistItem,
} from "@/lib/api";
import type { AlertEventResponse, WatchlistItemResponse } from "@/types/ip";

interface WatchlistPanelProps {
  onSelectTarget?: (target: string) => void;
}

type PanelTab = "watchlist" | "alerts";

function formatShortTime(value: string | null): string {
  if (!value) return "Never";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function scoreColorClass(score: number | null): string {
  if (score === null) return "border-slate-700 bg-slate-800/70 text-slate-400";
  if (score >= 75) return "border-red-500/40 bg-red-500/15 text-red-300";
  if (score >= 50) return "border-orange-500/40 bg-orange-500/10 text-orange-300";
  if (score >= 25) return "border-amber-500/40 bg-amber-500/10 text-amber-300";
  return "border-emerald-500/35 bg-emerald-500/10 text-emerald-300";
}

function severityColorClass(severity: string): string {
  const normalized = severity.toLowerCase();
  if (normalized === "critical") return "border-red-500/40 bg-red-500/15 text-red-300";
  if (normalized === "high") return "border-orange-500/40 bg-orange-500/10 text-orange-300";
  if (normalized === "medium") return "border-amber-500/40 bg-amber-500/10 text-amber-300";
  return "border-emerald-500/35 bg-emerald-500/10 text-emerald-300";
}

export function WatchlistPanel({ onSelectTarget }: WatchlistPanelProps) {
  const [tab, setTab] = useState<PanelTab>("watchlist");
  const [items, setItems] = useState<WatchlistItemResponse[]>([]);
  const [alerts, setAlerts] = useState<AlertEventResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scanningId, setScanningId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [target, setTarget] = useState("");
  const [label, setLabel] = useState("");
  const [threshold, setThreshold] = useState(50);
  const [webhookUrl, setWebhookUrl] = useState("");

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const [watchData, alertData] = await Promise.all([
        listWatchlist(),
        listAlerts(50),
      ]);
      setItems(watchData);
      setAlerts(alertData);
    } catch (err) {
      if (err instanceof ApiError && err.status !== 0) {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const handleAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = target.trim();
    if (!trimmed) return;

    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await addWatchlistItem({
        target: trimmed,
        label: label.trim() || null,
        alert_threshold: threshold,
        webhook_url: webhookUrl.trim() || null,
      });
      setTarget("");
      setLabel("");
      setWebhookUrl("");
      setThreshold(50);
      setNotice(`Added '${trimmed}' to watchlist.`);
      await refreshData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to add watchlist target.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleScan = async (item: WatchlistItemResponse) => {
    setScanningId(item.id);
    setError(null);
    setNotice(null);
    try {
      const res = await scanWatchlistItem(item.id);
      if (res.alerts_generated.length > 0) {
        setNotice(
          `Scan completed for ${item.target}: ${res.alerts_generated.length} new alert(s) triggered.`
        );
      } else {
        setNotice(`Scan completed for ${item.target}: no new threshold or exposure changes.`);
      }
      await refreshData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Manual scan failed.");
    } finally {
      setScanningId(null);
    }
  };

  const handleDelete = async (item: WatchlistItemResponse) => {
    setError(null);
    setNotice(null);
    try {
      await deleteWatchlistItem(item.id);
      setItems((prev) => prev.filter((row) => row.id !== item.id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to remove target.");
    }
  };

  return (
    <section className="w-full rounded-2xl border border-slate-800/90 bg-cyber-card/90 p-5 shadow-xl backdrop-blur">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-2.5">
          <Eye className="h-4 w-4 text-emerald-400" />
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Watchlist &amp; Alerting
            </h3>
            <p className="text-xs text-slate-400">
              Continuous monitoring for new open ports, new CVEs, and risk threshold crossings
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950/70 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTab("watchlist")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition ${
                tab === "watchlist"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Targets ({items.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("alerts")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition ${
                tab === "alerts"
                  ? "bg-amber-500/20 text-amber-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              <span>Alerts ({alerts.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void refreshData()}
            disabled={loading}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-50"
            title="Refresh watchlist & alerts"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      {notice && (
        <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {tab === "watchlist" ? (
        <div className="mt-4 space-y-4">
          {/* Add Target Form */}
          <form
            onSubmit={handleAdd}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5 md:grid-cols-12"
          >
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="IP or domain (e.g. 1.1.1.1)"
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none md:col-span-3"
              required
            />
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Label (optional)"
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none md:col-span-2"
            />
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="Discord/Slack webhook URL (optional)"
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none md:col-span-4"
            />
            <div className="flex items-center gap-2 md:col-span-3">
              <label
                className="flex shrink-0 items-center gap-1 text-[11px] text-slate-400"
                title="Alert risk score threshold (0-100)"
              >
                <span>Alert ≥</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="w-14 rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 font-mono text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                />
              </label>
              <button
                type="submit"
                disabled={submitting || !target.trim()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Watch</span>
              </button>
            </div>
          </form>

          {/* Items Table */}
          {items.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/50">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3.5 py-2.5">Target</th>
                    <th className="px-3.5 py-2.5">Label</th>
                    <th className="px-3.5 py-2.5">Risk Score</th>
                    <th className="px-3.5 py-2.5">Ports / CVEs</th>
                    <th className="px-3.5 py-2.5">Last Scanned</th>
                    <th className="px-3.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-900/50">
                      <td className="px-3.5 py-2.5 font-mono">
                        {onSelectTarget ? (
                          <button
                            type="button"
                            onClick={() => onSelectTarget(item.target)}
                            className="text-emerald-300 underline-offset-2 hover:underline"
                          >
                            {item.target}
                          </button>
                        ) : (
                          item.target
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-300">
                        {item.label || "—"}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${scoreColorClass(item.last_risk_score)}`}
                        >
                          {item.last_risk_score !== null
                            ? `${item.last_risk_score}/100`
                            : "Unscanned"}
                        </span>
                        <span className="ml-2 text-[10px] text-slate-500">
                          (≥{item.alert_threshold})
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-slate-400">
                        {item.last_ports.length}p / {item.last_vulns.length} CVE
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-400">
                        {formatShortTime(item.last_checked_at)}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleScan(item)}
                            disabled={scanningId === item.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
                          >
                            {scanningId === item.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3 w-3" />
                            )}
                            <span>Scan Now</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item)}
                            aria-label={`Remove ${item.target} from watchlist`}
                            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-400 transition hover:border-rose-500/40 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-800 py-8 text-center text-xs text-slate-500">
              No targets on the watchlist yet. Add an IP or domain above to monitor changes.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {alerts.length > 0 ? (
            alerts.map((alert) => (
              <div
                key={alert.id}
                className="flex flex-col gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${severityColorClass(alert.severity)}`}
                      >
                        {alert.severity}
                      </span>
                      <span className="font-mono text-xs font-medium text-emerald-300">
                        {alert.target}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-200">{alert.summary}</p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-slate-500">
                  {formatShortTime(alert.created_at)}
                </span>
              </div>
            ))
          ) : (
            <p className="rounded-xl border border-dashed border-slate-800 py-8 text-center text-xs text-slate-500">
              No alerts recorded yet. Alerts appear when a watched target exposes new ports, CVEs, or crosses its risk threshold.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
