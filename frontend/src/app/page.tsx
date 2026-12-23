"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { Globe2, Loader2, Radar } from "lucide-react";
import { BulkLookupModal } from "@/components/BulkLookupModal";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Header } from "@/components/Header";
import { HistoryChips } from "@/components/HistoryChips";
import { IpDetailsCard } from "@/components/IpDetailsCard";
import type { MapOrigin } from "@/components/IpMap";
import { LogAnalyzerModal } from "@/components/LogAnalyzerModal";
import { NetworkDiagnosticsPanel } from "@/components/NetworkDiagnosticsPanel";
import { SearchBar } from "@/components/SearchBar";
import { ThreatIntelPanel } from "@/components/ThreatIntelPanel";
import { WatchlistPanel } from "@/components/WatchlistPanel";
import { useIpHistory } from "@/hooks/useIpHistory";
import { ApiError, fetchIntel, getHealth, getMyIp } from "@/lib/api";
import type {
  HealthResponse,
  NetworkDiagnosticsData,
  NormalizedIpData,
  ThreatIntelData,
} from "@/types/ip";

const IpMap = dynamic(
  () => import("@/components/IpMap").then((mod) => mod.IpMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[460px] w-full items-center justify-center rounded-2xl border border-slate-800 bg-cyber-card text-sm text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-400" />
        Loading interactive map...
      </div>
    ),
  }
);

export default function HomePage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthStatus, setHealthStatus] = useState<
    "checking" | "online" | "offline"
  >("checking");
  const [ipData, setIpData] = useState<NormalizedIpData | null>(null);
  const [origin, setOrigin] = useState<MapOrigin | null>(null);
  const [plottedTargets, setPlottedTargets] = useState<NormalizedIpData[]>([]);
  const [threat, setThreat] = useState<ThreatIntelData | null>(null);
  const [network, setNetwork] = useState<NetworkDiagnosticsData | null>(null);
  const [providerChain, setProviderChain] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [intelLoading, setIntelLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);

  const { history, addEntry, removeEntry, clearHistory } = useIpHistory();

  const refreshHealth = useCallback(async () => {
    try {
      const status = await getHealth();
      setHealth(status);
      setHealthStatus("online");
    } catch {
      setHealthStatus("offline");
    }
  }, []);

  const handleLookup = useCallback(
    async (target: string) => {
      setLoading(true);
      setIntelLoading(true);
      setError(null);
      setPlottedTargets([]);
      try {
        const intel = await fetchIntel(target);
        setIpData(intel.geo);
        setThreat(intel.threat);
        setNetwork(intel.network);
        setProviderChain(intel.provider_chain);
        addEntry(intel.geo);
        void refreshHealth();
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : "An unexpected error occurred during IP intelligence lookup."
        );
      } finally {
        setLoading(false);
        setIntelLoading(false);
      }
    },
    [addEntry, refreshHealth]
  );

  const handleMyIp = useCallback(async () => {
    setLoading(true);
    setIntelLoading(true);
    setError(null);
    setPlottedTargets([]);
    try {
      const result = await getMyIp();
      setIpData(result);
      setOrigin({
        lat: result.latitude,
        lon: result.longitude,
        label: result.ip,
      });
      addEntry(result);
      void refreshHealth();

      // Enrich the detected IP with Threat Intel & Network Diagnostics.
      try {
        const intel = await fetchIntel(result.ip);
        setThreat(intel.threat);
        setNetwork(intel.network);
        setProviderChain(intel.provider_chain);
      } catch {
        // Keep base geolocation visible if enrichment fails transiently.
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not detect your public IP address."
      );
    } finally {
      setLoading(false);
      setIntelLoading(false);
    }
  }, [addEntry, refreshHealth]);

  useEffect(() => {
    void refreshHealth();
    void handleMyIp();
  }, [refreshHealth, handleMyIp]);

  return (
    <div className="flex min-h-screen flex-col">
      <Header health={health} healthStatus={healthStatus} />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        <SearchBar
          onSearch={handleLookup}
          onMyIp={handleMyIp}
          onOpenBulk={() => setBulkOpen(true)}
          onOpenLogs={() => setLogsOpen(true)}
          loading={loading}
        />

        <HistoryChips
          history={history}
          activeIp={ipData?.ip}
          onSelect={handleLookup}
          onRemove={removeEntry}
          onClear={clearHistory}
        />

        {error && (
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        )}

        {ipData ? (
          <div className="flex w-full flex-col gap-6">
            <div className="w-full">
              <IpMap
                data={ipData}
                origin={origin}
                targets={plottedTargets}
                onClearArcs={() => setPlottedTargets([])}
              />
            </div>
            <div className="w-full">
              <IpDetailsCard data={ipData} />
            </div>
            <div className="w-full">
              <ThreatIntelPanel
                threat={threat}
                loading={intelLoading}
                providerChain={providerChain}
              />
            </div>
            <div className="w-full">
              <NetworkDiagnosticsPanel
                network={network}
                loading={intelLoading}
              />
            </div>
          </div>
        ) : (
          <section className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-cyber-card/50 px-6 py-20 text-center">
            {loading ? (
              <>
                <Radar className="h-10 w-10 animate-pulse text-emerald-400" />
                <p className="mt-4 text-sm font-medium text-slate-200">
                  Resolving IP intelligence...
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Fetching geolocation, Shodan threat intel, and network diagnostics
                </p>
              </>
            ) : (
              <>
                <Globe2 className="h-10 w-10 text-emerald-400/70" />
                <h2 className="mt-4 text-base font-semibold text-slate-200">
                  Ready to inspect any IP or domain
                </h2>
                <p className="mt-1 max-w-md text-xs text-slate-400">
                  Enter an IPv4/IPv6 address, paste a domain name, click{" "}
                  <strong className="text-emerald-300">My IP</strong>, or run a
                  batch scan of up to 20 targets.
                </p>
              </>
            )}
          </section>
        )}
      <WatchlistPanel
        onSelectTarget={(target) => {
          void handleLookup(target);
        }}
      />
      </main>

      <footer className="border-t border-slate-800/70 py-4 text-center text-xs text-slate-500">
        GeoTrace IP • 100% Free-Tier SOC, Threat Intelligence &amp; OSINT Platform
      </footer>

      <BulkLookupModal
        isOpen={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onSelectIp={(ip) => {
          void handleLookup(ip);
        }}
        onPlotAll={(targets) => {
          setPlottedTargets(targets);
        }}
      />

      <LogAnalyzerModal
        isOpen={logsOpen}
        onClose={() => setLogsOpen(false)}
        onPlotAttackers={(targets) => {
          setPlottedTargets(targets);
        }}
      />
    </div>
  );
}
