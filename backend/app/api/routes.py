import asyncio
import time

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile

from app.core.config import Settings, get_settings
from app.schemas.ip import (
    BulkLookupRequest,
    BulkLookupResponse,
    ErrorResponse,
    FullIntelResponse,
    HealthResponse,
    LogAnalysisResponse,
    NormalizedIpData,
)
from app.services.cache_service import CacheService
from app.services.ip_service import IpService
from app.services.log_analyzer_service import LogAnalyzerService
from app.services.metrics_service import (
    CACHE_HITS_TOTAL,
    LOOKUP_DURATION_SECONDS,
    LOOKUPS_TOTAL,
)
from app.services.network_service import NetworkService
from app.services.stix_service import build_stix_bundle
from app.services.threat_service import ThreatService

router = APIRouter(prefix="/api", tags=["IP & Threat Intelligence"])

ALLOWED_LOG_EXTENSIONS = (".log", ".txt", ".csv")


def get_ip_service(request: Request) -> IpService:
    return request.app.state.ip_service


def get_threat_service(request: Request) -> ThreatService:
    return request.app.state.threat_service


def get_network_service(request: Request) -> NetworkService:
    return request.app.state.network_service


def get_log_analyzer_service(request: Request) -> LogAnalyzerService:
    return request.app.state.log_analyzer_service


def get_cache_service(request: Request) -> CacheService:
    return request.app.state.cache_service


def _extract_client_ip(request: Request) -> str | None:
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        first_ip = forwarded_for.split(",", 1)[0].strip()
        if first_ip:
            return first_ip
    real_ip = request.headers.get("x-real-ip")
    if real_ip:
        return real_ip.strip()
    if request.client and request.client.host:
        return request.client.host
    return None


def _configured_provider_chain(settings: Settings) -> list[str]:
    chain: list[str] = ["IPWho" if settings.active_provider == "ipwho" else "ip-api.com"]
    chain.append("Shodan InternetDB")
    if settings.abuseipdb_enabled:
        chain.append("AbuseIPDB")
    chain.append("RDAP")
    return chain


@router.get("/health", response_model=HealthResponse, summary="Service health check")
async def health_check(
    settings: Settings = Depends(get_settings),
    service: IpService = Depends(get_ip_service),
    cache_service: CacheService = Depends(get_cache_service),
) -> HealthResponse:
    return HealthResponse(
        status="ok",
        provider="ipwho" if settings.active_provider == "ipwho" else "ip-api",
        provider_chain=_configured_provider_chain(settings),
        abuseipdb_enabled=settings.abuseipdb_enabled,
        rate_limit=settings.rate_limit,
        cache_backend=cache_service.backend_name,
        cache_size=service.cache_size,
        cache_max_size=settings.cache_max_size,
        cache_ttl_seconds=settings.cache_ttl_seconds,
    )


@router.get(
    "/lookup",
    response_model=NormalizedIpData,
    responses={400: {"model": ErrorResponse}, 404: {"model": ErrorResponse}, 502: {"model": ErrorResponse}},
    summary="Lookup a single IP address or domain",
)
async def lookup_ip(
    target: str = Query(..., min_length=1, description="IPv4, IPv6, or domain name to inspect"),
    service: IpService = Depends(get_ip_service),
) -> NormalizedIpData:
    start = time.perf_counter()
    result = await service.lookup(target)
    LOOKUP_DURATION_SECONDS.labels(endpoint="lookup").observe(time.perf_counter() - start)
    LOOKUPS_TOTAL.labels(endpoint="lookup", provider=result.provider).inc()
    if result.cached:
        CACHE_HITS_TOTAL.labels(service="geo").inc()
    return result


@router.get(
    "/intel",
    response_model=FullIntelResponse,
    responses={
        400: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
        502: {"model": ErrorResponse},
    },
    summary="Full threat intelligence & network diagnostics for an IP or domain",
)
async def full_intel(
    target: str = Query(..., min_length=1, description="IPv4, IPv6, or domain name to inspect"),
    ip_service: IpService = Depends(get_ip_service),
    threat_service: ThreatService = Depends(get_threat_service),
    network_service: NetworkService = Depends(get_network_service),
) -> FullIntelResponse:
    start = time.perf_counter()
    geo = await ip_service.lookup(target)
    domain = geo.query if geo.resolved_from_domain else None

    (threat, threat_providers), (network, network_providers) = await asyncio.gather(
        threat_service.inspect(
            geo.ip,
            is_proxy=geo.is_proxy,
            is_hosting=geo.is_hosting,
        ),
        network_service.diagnose(geo.ip, domain=domain),
    )

    LOOKUP_DURATION_SECONDS.labels(endpoint="intel").observe(time.perf_counter() - start)
    LOOKUPS_TOTAL.labels(endpoint="intel", provider=geo.provider).inc()
    if geo.cached:
        CACHE_HITS_TOTAL.labels(service="geo").inc()
    if threat.cached:
        CACHE_HITS_TOTAL.labels(service="threat").inc()
    if network.cached:
        CACHE_HITS_TOTAL.labels(service="network").inc()

    geo_provider_label = "IPWho" if geo.provider == "ipwho" else "ip-api.com"
    provider_chain: list[str] = [geo_provider_label, *threat_providers, *network_providers]

    return FullIntelResponse(
        geo=geo,
        threat=threat,
        network=network,
        provider_chain=provider_chain,
    )


@router.get(
    "/intel/stix",
    responses={400: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
    summary="Export a STIX 2.1 threat intelligence bundle for an IP or domain",
)
async def export_stix_bundle(
    target: str = Query(..., min_length=1, description="IPv4, IPv6, or domain name to export"),
    ip_service: IpService = Depends(get_ip_service),
    threat_service: ThreatService = Depends(get_threat_service),
    network_service: NetworkService = Depends(get_network_service),
) -> dict[str, object]:
    intel = await full_intel(
        target=target,
        ip_service=ip_service,
        threat_service=threat_service,
        network_service=network_service,
    )
    return build_stix_bundle(intel)


@router.post(
    "/logs/analyze",
    response_model=LogAnalysisResponse,
    responses={400: {"model": ErrorResponse}, 413: {"model": ErrorResponse}},
    summary="Analyze Nginx/Apache/Firewall logs and enrich top 20 public IPs",
)
async def analyze_log_file(
    file: UploadFile = File(...),
    settings: Settings = Depends(get_settings),
    analyzer: LogAnalyzerService = Depends(get_log_analyzer_service),
) -> LogAnalysisResponse:
    filename = file.filename or "upload.log"
    if not filename.lower().endswith(ALLOWED_LOG_EXTENSIONS):
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Upload a .log, .txt, or .csv file.",
        )

    raw_bytes = await file.read()
    if len(raw_bytes) > settings.log_max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size of {settings.log_max_bytes // (1024 * 1024)} MB.",
        )

    try:
        content = raw_bytes.decode("utf-8", errors="replace")
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Could not decode log file as text.") from exc

    return await analyzer.analyze(filename=filename, content=content)


@router.get(
    "/my-ip",
    response_model=NormalizedIpData,
    responses={502: {"model": ErrorResponse}, 503: {"model": ErrorResponse}},
    summary="Detect and geolocate caller's public IP",
)
async def lookup_my_ip(
    request: Request,
    service: IpService = Depends(get_ip_service),
) -> NormalizedIpData:
    client_ip = _extract_client_ip(request)
    result = await service.lookup_my_ip(client_ip)
    LOOKUPS_TOTAL.labels(endpoint="my-ip", provider=result.provider).inc()
    return result


@router.post(
    "/bulk",
    response_model=BulkLookupResponse,
    responses={400: {"model": ErrorResponse}},
    summary="Bulk lookup up to 20 IP addresses or domains",
)
async def bulk_lookup(
    payload: BulkLookupRequest,
    service: IpService = Depends(get_ip_service),
) -> BulkLookupResponse:
    start = time.perf_counter()
    result = await service.bulk_lookup(payload.targets)
    LOOKUP_DURATION_SECONDS.labels(endpoint="bulk").observe(time.perf_counter() - start)
    LOOKUPS_TOTAL.labels(endpoint="bulk", provider="mixed").inc()
    return result
