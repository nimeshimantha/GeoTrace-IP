from typing import Literal, Optional

from pydantic import BaseModel, Field


RiskLevel = Literal["Low", "Medium", "High", "Critical"]


class NormalizedIpData(BaseModel):
    """Normalized IP intelligence payload independent of upstream provider."""

    ip: str
    query: str
    resolved_from_domain: bool = False
    version: Literal["IPv4", "IPv6"]
    continent: Optional[str] = None
    country: Optional[str] = None
    country_code: Optional[str] = None
    region: Optional[str] = None
    region_code: Optional[str] = None
    city: Optional[str] = None
    postal: Optional[str] = None
    latitude: float
    longitude: float
    timezone: Optional[str] = None
    utc_offset: Optional[str] = None
    isp: Optional[str] = None
    org: Optional[str] = None
    asn: Optional[str] = None
    is_proxy: Optional[bool] = None
    is_hosting: Optional[bool] = None
    is_mobile: Optional[bool] = None
    provider: Literal["ipwho", "ip-api"]
    cached: bool = False


class AbuseIpDbData(BaseModel):
    """Optional AbuseIPDB reputation check details."""

    configured: bool = False
    abuse_confidence_score: Optional[int] = None
    total_reports: Optional[int] = None
    is_tor: Optional[bool] = None
    usage_type: Optional[str] = None
    last_reported_at: Optional[str] = None


class ThreatIntelData(BaseModel):
    """Combined Shodan InternetDB, optional AbuseIPDB, and computed risk summary."""

    ip: str
    indexed: bool = False
    ports: list[int] = Field(default_factory=list)
    risky_ports: list[int] = Field(default_factory=list)
    vulns: list[str] = Field(default_factory=list)
    hostnames: list[str] = Field(default_factory=list)
    cpes: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    abuseipdb: AbuseIpDbData = Field(default_factory=AbuseIpDbData)
    risk_score: int = Field(default=0, ge=0, le=100)
    risk_level: RiskLevel = "Low"
    risk_factors: list[str] = Field(default_factory=list)
    cached: bool = False


class RdapEvent(BaseModel):
    action: str
    date: str


class RdapData(BaseModel):
    """Summary extracted from free RDAP / WHOIS lookup."""

    available: bool = False
    network_name: Optional[str] = None
    handle: Optional[str] = None
    cidr: Optional[str] = None
    status: list[str] = Field(default_factory=list)
    abuse_email: Optional[str] = None
    registration_date: Optional[str] = None
    last_changed_date: Optional[str] = None
    events: list[RdapEvent] = Field(default_factory=list)


class DnsRecordsData(BaseModel):
    """DNS record scan results when the queried target is a domain."""

    domain: Optional[str] = None
    a: list[str] = Field(default_factory=list)
    aaaa: list[str] = Field(default_factory=list)
    mx: list[str] = Field(default_factory=list)
    ns: list[str] = Field(default_factory=list)
    txt: list[str] = Field(default_factory=list)


class NetworkDiagnosticsData(BaseModel):
    """Reverse DNS (PTR), RDAP/WHOIS summary, and optional domain DNS records."""

    ip: str
    ptr_hostname: Optional[str] = None
    rdap: RdapData = Field(default_factory=RdapData)
    dns_records: Optional[DnsRecordsData] = None
    cached: bool = False


class FullIntelResponse(BaseModel):
    """Full combined payload returned by GET /api/intel."""

    geo: NormalizedIpData
    threat: ThreatIntelData
    network: NetworkDiagnosticsData
    provider_chain: list[str] = Field(default_factory=list)


class BulkLookupRequest(BaseModel):
    """Request body for batch IP or domain resolution."""

    targets: list[str] = Field(
        ...,
        min_length=1,
        max_length=20,
        description="List of IPv4/IPv6 addresses or domain names (max 20).",
    )


class BulkLookupResultItem(BaseModel):
    query: str
    success: bool
    data: Optional[NormalizedIpData] = None
    error: Optional[str] = None


class BulkLookupResponse(BaseModel):
    total: int
    succeeded: int
    failed: int
    results: list[BulkLookupResultItem]


class HealthResponse(BaseModel):
    status: str
    provider: Literal["ipwho", "ip-api"]
    provider_chain: list[str] = Field(default_factory=list)
    abuseipdb_enabled: bool = False
    rate_limit: str = "30/minute"
    cache_backend: str = "memory"
    cache_size: int
    cache_max_size: int
    cache_ttl_seconds: int


class WatchlistCreateRequest(BaseModel):
    target: str = Field(..., min_length=1, max_length=255)
    label: Optional[str] = Field(default=None, max_length=120)
    alert_threshold: int = Field(default=50, ge=0, le=100)
    webhook_url: Optional[str] = Field(default=None, max_length=512)


class WatchlistItemResponse(BaseModel):
    id: int
    target: str
    label: Optional[str] = None
    alert_threshold: int
    webhook_url: Optional[str] = None
    last_risk_score: Optional[int] = None
    last_ports: list[int] = Field(default_factory=list)
    last_vulns: list[str] = Field(default_factory=list)
    last_checked_at: Optional[str] = None
    created_at: str


class AlertEventResponse(BaseModel):
    id: int
    watchlist_id: Optional[int] = None
    target: str
    severity: str
    summary: str
    details: dict[str, object] = Field(default_factory=dict)
    created_at: str


class WatchlistScanResponse(BaseModel):
    item: WatchlistItemResponse
    alerts_generated: list[AlertEventResponse] = Field(default_factory=list)
    intel: Optional[FullIntelResponse] = None


class LogAttackerItem(BaseModel):
    ip: str
    hit_count: int
    status_401: int = 0
    status_403: int = 0
    status_404: int = 0
    status_429: int = 0
    status_500: int = 0
    suspicious_hits: int = 0
    pattern: str = "Normal Traffic"
    risk_score: int = 0
    risk_level: RiskLevel = "Low"
    geo: Optional[NormalizedIpData] = None


class LogAnalysisResponse(BaseModel):
    filename: str
    total_lines: int
    unique_public_ips: int
    suspicious_count: int
    attackers: list[LogAttackerItem] = Field(default_factory=list)


class ErrorResponse(BaseModel):
    detail: str
    code: str
