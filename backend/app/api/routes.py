import asyncio

from fastapi import APIRouter, Depends, Query, Request

from app.core.config import Settings, get_settings
from app.schemas.ip import (
    BulkLookupRequest,
    BulkLookupResponse,
    ErrorResponse,
    FullIntelResponse,
    HealthResponse,
    NormalizedIpData,
)
from app.services.ip_service import IpService
from app.services.network_service import NetworkService
from app.services.threat_service import ThreatService

router = APIRouter(prefix="/api", tags=["IP & Threat Intelligence"])


def get_ip_service(request: Request) -> IpService:
    return request.app.state.ip_service


def get_threat_service(request: Request) -> ThreatService:
    return request.app.state.threat_service


def get_network_service(request: Request) -> NetworkService:
    return request.app.state.network_service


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
) -> HealthResponse:
    return HealthResponse(
        status="ok",
        provider="ipwho" if settings.active_provider == "ipwho" else "ip-api",
        provider_chain=_configured_provider_chain(settings),
        abuseipdb_enabled=settings.abuseipdb_enabled,
        rate_limit=settings.rate_limit,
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
    return await service.lookup(target)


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

    geo_provider_label = "IPWho" if geo.provider == "ipwho" else "ip-api.com"
    provider_chain: list[str] = [geo_provider_label, *threat_providers, *network_providers]

    return FullIntelResponse(
        geo=geo,
        threat=threat,
        network=network,
        provider_chain=provider_chain,
    )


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
    return await service.lookup_my_ip(client_ip)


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
    return await service.bulk_lookup(payload.targets)
