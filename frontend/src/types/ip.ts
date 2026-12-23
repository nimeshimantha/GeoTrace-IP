export type RiskLevel = "Low" | "Medium" | "High" | "Critical";

export interface NormalizedIpData {
  ip: string;
  query: string;
  resolved_from_domain: boolean;
  version: "IPv4" | "IPv6";
  continent: string | null;
  country: string | null;
  country_code: string | null;
  region: string | null;
  region_code: string | null;
  city: string | null;
  postal: string | null;
  latitude: number;
  longitude: number;
  timezone: string | null;
  utc_offset: string | null;
  isp: string | null;
  org: string | null;
  asn: string | null;
  is_proxy: boolean | null;
  is_hosting: boolean | null;
  is_mobile: boolean | null;
  provider: "ipwho" | "ip-api";
  cached: boolean;
}

export interface AbuseIpDbData {
  configured: boolean;
  abuse_confidence_score: number | null;
  total_reports: number | null;
  is_tor: boolean | null;
  usage_type: string | null;
  last_reported_at: string | null;
}

export interface ThreatIntelData {
  ip: string;
  indexed: boolean;
  ports: number[];
  risky_ports: number[];
  vulns: string[];
  hostnames: string[];
  cpes: string[];
  tags: string[];
  abuseipdb: AbuseIpDbData;
  risk_score: number;
  risk_level: RiskLevel;
  risk_factors: string[];
  cached: boolean;
}

export interface RdapEvent {
  action: string;
  date: string;
}

export interface RdapData {
  available: boolean;
  network_name: string | null;
  handle: string | null;
  cidr: string | null;
  status: string[];
  abuse_email: string | null;
  registration_date: string | null;
  last_changed_date: string | null;
  events: RdapEvent[];
}

export interface DnsRecordsData {
  domain: string | null;
  a: string[];
  aaaa: string[];
  mx: string[];
  ns: string[];
  txt: string[];
}

export interface NetworkDiagnosticsData {
  ip: string;
  ptr_hostname: string | null;
  rdap: RdapData;
  dns_records: DnsRecordsData | null;
  cached: boolean;
}

export interface FullIntelResponse {
  geo: NormalizedIpData;
  threat: ThreatIntelData;
  network: NetworkDiagnosticsData;
  provider_chain: string[];
}

export interface BulkLookupRequest {
  targets: string[];
}

export interface BulkLookupResultItem {
  query: string;
  success: boolean;
  data: NormalizedIpData | null;
  error: string | null;
}

export interface BulkLookupResponse {
  total: number;
  succeeded: number;
  failed: number;
  results: BulkLookupResultItem[];
}

export interface HealthResponse {
  status: string;
  provider: "ipwho" | "ip-api";
  provider_chain: string[];
  abuseipdb_enabled: boolean;
  rate_limit: string;
  cache_backend: string;
  cache_size: number;
  cache_max_size: number;
  cache_ttl_seconds: number;
}

export interface WatchlistCreateRequest {
  target: string;
  label?: string | null;
  alert_threshold?: number;
  webhook_url?: string | null;
}

export interface WatchlistItemResponse {
  id: number;
  target: string;
  label: string | null;
  alert_threshold: number;
  webhook_url: string | null;
  last_risk_score: number | null;
  last_ports: number[];
  last_vulns: string[];
  last_checked_at: string | null;
  created_at: string;
}

export interface AlertEventResponse {
  id: number;
  watchlist_id: number | null;
  target: string;
  severity: string;
  summary: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface WatchlistScanResponse {
  item: WatchlistItemResponse;
  alerts_generated: AlertEventResponse[];
  intel: FullIntelResponse | null;
}

export interface LogAttackerItem {
  ip: string;
  hit_count: number;
  status_401: number;
  status_403: number;
  status_404: number;
  status_429: number;
  status_500: number;
  suspicious_hits: number;
  pattern: string;
  risk_score: number;
  risk_level: RiskLevel;
  geo: NormalizedIpData | null;
}

export interface LogAnalysisResponse {
  filename: string;
  total_lines: number;
  unique_public_ips: number;
  suspicious_count: number;
  attackers: LogAttackerItem[];
}

export interface ErrorResponse {
  detail: string;
  code: string;
}

export interface IpHistoryEntry {
  query: string;
  ip: string;
  location: string;
  timestamp: number;
}
