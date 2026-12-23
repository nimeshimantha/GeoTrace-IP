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
  cache_size: number;
  cache_max_size: number;
  cache_ttl_seconds: number;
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
