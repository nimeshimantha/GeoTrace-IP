import asyncio
import ipaddress
import re
import socket
from typing import Any, Optional
from urllib.parse import urlparse

import httpx
from cachetools import TTLCache

from app.core.config import Settings
from app.schemas.ip import (
    BulkLookupResponse,
    BulkLookupResultItem,
    NormalizedIpData,
)

IP_API_FIELDS = (
    "status,message,continent,country,countryCode,region,regionName,"
    "city,zip,lat,lon,timezone,offset,isp,org,as,mobile,proxy,hosting,query"
)

DOMAIN_RE = re.compile(
    r"^(?=.{1,253}$)(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))*\.[A-Za-z]{2,63}$"
)


class IpLookupError(Exception):
    """Domain-specific lookup exception carrying HTTP status and error code."""

    def __init__(self, detail: str, status_code: int = 400, code: str = "LOOKUP_ERROR") -> None:
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code
        self.code = code


def _format_utc_offset(offset_seconds: Optional[int]) -> Optional[str]:
    if offset_seconds is None:
        return None
    sign = "+" if offset_seconds >= 0 else "-"
    total_minutes = abs(offset_seconds) // 60
    hours, minutes = divmod(total_minutes, 60)
    return f"UTC{sign}{hours:02d}:{minutes:02d}"


def _clean_target(raw: str) -> str:
    value = raw.strip()
    if not value:
        raise IpLookupError("Please provide an IP address or domain name.", 400, "EMPTY_TARGET")

    if "://" in value:
        parsed = urlparse(value)
        if parsed.hostname:
            value = parsed.hostname
    else:
        # Strip any trailing path if someone pasted "example.com/path"
        if "/" in value:
            value = value.split("/", 1)[0]

    # Strip port from IPv4:port or domain:port (keep raw IPv6 intact)
    if value.count(":") == 1 and not value.startswith("["):
        host, port = value.rsplit(":", 1)
        if port.isdigit():
            value = host

    return value.strip("[] ").rstrip(".")


def _parse_ip(value: str) -> Optional[ipaddress.IPv4Address | ipaddress.IPv6Address]:
    try:
        return ipaddress.ip_address(value)
    except ValueError:
        return None


def _is_routable_ip(addr: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    return not (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
    )


def _resolve_domain_sync(domain: str) -> str:
    try:
        infos = socket.getaddrinfo(domain, None, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise IpLookupError(
            f"Could not resolve domain '{domain}'. Verify the hostname and try again.",
            404,
            "DNS_RESOLUTION_FAILED",
        ) from exc

    if not infos:
        raise IpLookupError(
            f"No DNS records found for domain '{domain}'.",
            404,
            "DNS_RESOLUTION_FAILED",
        )

    # Prefer IPv4 when available for broader geolocation accuracy.
    ipv4_candidates = [info[4][0] for info in infos if info[0] == socket.AF_INET]
    if ipv4_candidates:
        return ipv4_candidates[0]
    return str(infos[0][4][0])


class IpService:
    """Async IP intelligence service with IPWho primary, ip-api.com fallback, and TTL cache."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._cache: TTLCache[str, NormalizedIpData] = TTLCache(
            maxsize=settings.cache_max_size,
            ttl=settings.cache_ttl_seconds,
        )
        self._lock = asyncio.Lock()

    @property
    def cache_size(self) -> int:
        return len(self._cache)

    async def _resolve_target(self, raw_target: str) -> tuple[str, str, bool, str]:
        """Validate target and return (clean_query, resolved_ip, resolved_from_domain, version)."""
        cleaned = _clean_target(raw_target)
        parsed_ip = _parse_ip(cleaned)

        if parsed_ip is not None:
            if not _is_routable_ip(parsed_ip):
                raise IpLookupError(
                    f"'{cleaned}' is a private, loopback, or reserved IP address and cannot be geolocated.",
                    400,
                    "PRIVATE_IP",
                )
            version = "IPv4" if parsed_ip.version == 4 else "IPv6"
            return cleaned, str(parsed_ip), False, version

        if not DOMAIN_RE.match(cleaned):
            raise IpLookupError(
                f"'{cleaned}' is not a valid IPv4/IPv6 address or domain name.",
                400,
                "INVALID_TARGET",
            )

        resolved_ip = await asyncio.to_thread(_resolve_domain_sync, cleaned)
        resolved_addr = _parse_ip(resolved_ip)
        if resolved_addr is None or not _is_routable_ip(resolved_addr):
            raise IpLookupError(
                f"Domain '{cleaned}' resolved to non-public address '{resolved_ip}'.",
                400,
                "PRIVATE_IP",
            )

        version = "IPv4" if resolved_addr.version == 4 else "IPv6"
        return cleaned, str(resolved_addr), True, version

    @staticmethod
    def _is_incomplete(result: NormalizedIpData) -> bool:
        has_zero_coords = result.latitude == 0.0 and result.longitude == 0.0
        missing_location = not result.country or not result.city
        return has_zero_coords or missing_location

    async def _fetch_ipwho(
        self,
        client: httpx.AsyncClient,
        target_ip: Optional[str],
        query: str,
        resolved_from_domain: bool,
    ) -> NormalizedIpData:
        api_key = self.settings.ipwho_api_key.strip()
        if target_ip:
            url = f"https://api.ipwho.org/ip/{target_ip}"
        else:
            url = "https://api.ipwho.org/me"

        params = {"apiKey": api_key}
        response = await client.get(url, params=params)
        if response.status_code != 200:
            raise IpLookupError(
                f"IPWho API returned HTTP {response.status_code}.",
                502,
                "UPSTREAM_ERROR",
            )

        payload: dict[str, Any] = response.json()
        if payload.get("success") is False:
            message = payload.get("message") or "IPWho lookup failed."
            raise IpLookupError(message, 502, "UPSTREAM_ERROR")

        data = payload.get("data") if isinstance(payload.get("data"), dict) else payload
        geo = data.get("geoLocation") if isinstance(data.get("geoLocation"), dict) else data
        ip_value = str(data.get("ip") or target_ip or "")
        parsed = _parse_ip(ip_value)
        version: str = "IPv6" if (parsed and parsed.version == 6) else "IPv4"

        tz_info = data.get("timezone") if isinstance(data.get("timezone"), dict) else {}
        tz_name = (
            tz_info.get("time_zone")
            or tz_info.get("id")
            or (data.get("timezone") if isinstance(data.get("timezone"), str) else None)
        )
        tz_offset = tz_info.get("utc") or tz_info.get("abbr")
        if not tz_offset and isinstance(tz_info.get("offset"), int):
            tz_offset = _format_utc_offset(tz_info["offset"])
        elif isinstance(tz_offset, str) and tz_offset and not tz_offset.upper().startswith("UTC") and (
            tz_offset.startswith("+") or tz_offset.startswith("-")
        ):
            tz_offset = f"UTC{tz_offset}"

        conn = data.get("connection") if isinstance(data.get("connection"), dict) else {}
        security = data.get("security") if isinstance(data.get("security"), dict) else {}

        asn_raw = conn.get("asn_number") or conn.get("asn") or data.get("asn_number") or data.get("asn")
        if isinstance(asn_raw, int):
            asn_str = f"AS{asn_raw}"
        elif isinstance(asn_raw, str) and asn_raw.strip():
            asn_token = asn_raw.strip()
            asn_str = asn_token if asn_token.upper().startswith("AS") else f"AS{asn_token}"
        else:
            asn_str = None

        lat_raw = geo.get("latitude") if geo.get("latitude") is not None else (
            geo.get("lat") if geo.get("lat") is not None else (
                data.get("latitude") if data.get("latitude") is not None else data.get("lat")
            )
        )
        lon_raw = geo.get("longitude") if geo.get("longitude") is not None else (
            geo.get("lon") if geo.get("lon") is not None else (
                data.get("longitude") if data.get("longitude") is not None else data.get("lon")
            )
        )
        lat = float(lat_raw) if lat_raw is not None else 0.0
        lon = float(lon_raw) if lon_raw is not None else 0.0

        is_proxy: Optional[bool]
        if "is_proxy" in security:
            is_proxy = bool(security["is_proxy"])
        elif "proxy" in security:
            is_proxy = bool(security["proxy"])
        elif "isVpn" in security or "isTor" in security:
            is_proxy = bool(security.get("isVpn") or security.get("isTor"))
        else:
            is_proxy = None

        is_hosting: Optional[bool]
        if "is_hosting" in security:
            is_hosting = bool(security["is_hosting"])
        elif "hosting" in security:
            is_hosting = bool(security["hosting"])
        else:
            is_hosting = None

        conn_type = conn.get("connection_type")
        is_mobile: Optional[bool]
        if "is_mobile" in security:
            is_mobile = bool(security["is_mobile"])
        elif "mobile" in security:
            is_mobile = bool(security["mobile"])
        elif isinstance(conn_type, str) and conn_type:
            is_mobile = conn_type.lower() in {"cellular", "mobile"}
        else:
            is_mobile = None

        return NormalizedIpData(
            ip=ip_value,
            query=query or ip_value,
            resolved_from_domain=resolved_from_domain,
            version="IPv6" if version == "IPv6" else "IPv4",
            continent=geo.get("continent") or data.get("continent"),
            country=geo.get("country") or data.get("country"),
            country_code=geo.get("countryCode") or geo.get("country_code") or data.get("countryCode") or data.get("country_code"),
            region=geo.get("region") or geo.get("regionName") or data.get("region") or data.get("regionName"),
            region_code=geo.get("regionCode") or geo.get("region_code") or data.get("regionCode") or data.get("region_code"),
            city=geo.get("city") or data.get("city"),
            postal=geo.get("postal_Code") or geo.get("postal_code") or geo.get("postal") or data.get("postal_Code") or data.get("postal_code") or data.get("postal"),
            latitude=lat,
            longitude=lon,
            timezone=tz_name,
            utc_offset=tz_offset,
            isp=conn.get("isp") or data.get("isp"),
            org=conn.get("org") or conn.get("asn_org") or data.get("org"),
            asn=asn_str,
            is_proxy=is_proxy,
            is_hosting=is_hosting,
            is_mobile=is_mobile,
            provider="ipwho",
            cached=False,
        )

    async def _fetch_ip_api(
        self,
        client: httpx.AsyncClient,
        target_ip: Optional[str],
        query: str,
        resolved_from_domain: bool,
    ) -> NormalizedIpData:
        url = f"http://ip-api.com/json/{target_ip}" if target_ip else "http://ip-api.com/json/"
        response = await client.get(url, params={"fields": IP_API_FIELDS})
        if response.status_code != 200:
            raise IpLookupError(
                f"ip-api.com returned HTTP {response.status_code}.",
                502,
                "UPSTREAM_ERROR",
            )

        data: dict[str, Any] = response.json()
        if data.get("status") != "success":
            message = data.get("message") or "Upstream geolocation lookup failed."
            raise IpLookupError(f"Lookup failed: {message}", 400, "UPSTREAM_LOOKUP_FAILED")

        ip_value = str(data.get("query") or target_ip or "")
        parsed = _parse_ip(ip_value)
        version: str = "IPv6" if (parsed and parsed.version == 6) else "IPv4"

        asn_field = data.get("as") or None
        asn_token = asn_field.split(" ", 1)[0] if isinstance(asn_field, str) and asn_field else None

        offset_raw = data.get("offset")
        utc_offset = _format_utc_offset(offset_raw) if isinstance(offset_raw, int) else None

        return NormalizedIpData(
            ip=ip_value,
            query=query or ip_value,
            resolved_from_domain=resolved_from_domain,
            version="IPv6" if version == "IPv6" else "IPv4",
            continent=data.get("continent"),
            country=data.get("country"),
            country_code=data.get("countryCode"),
            region=data.get("regionName"),
            region_code=data.get("region"),
            city=data.get("city"),
            postal=data.get("zip") or None,
            latitude=float(data.get("lat") or 0.0),
            longitude=float(data.get("lon") or 0.0),
            timezone=data.get("timezone"),
            utc_offset=utc_offset,
            isp=data.get("isp") or None,
            org=data.get("org") or None,
            asn=asn_token,
            is_proxy=data.get("proxy"),
            is_hosting=data.get("hosting"),
            is_mobile=data.get("mobile"),
            provider="ip-api",
            cached=False,
        )

    async def _fetch_with_fallback(
        self,
        target_ip: Optional[str],
        query: str,
        resolved_from_domain: bool,
    ) -> NormalizedIpData:
        timeout = httpx.Timeout(self.settings.request_timeout_seconds)
        async with httpx.AsyncClient(timeout=timeout) as client:
            if self.settings.ipwho_api_key.strip():
                try:
                    ipwho_result = await self._fetch_ipwho(client, target_ip, query, resolved_from_domain)
                    if not self._is_incomplete(ipwho_result):
                        return ipwho_result
                    # Fall back to ip-api.com if IPWho returned missing city/country or 0.0, 0.0 coords.
                except (IpLookupError, httpx.HTTPError, ValueError):
                    # Gracefully fall back to ip-api.com if IPWho quota or service fails.
                    pass
            try:
                return await self._fetch_ip_api(client, target_ip, query, resolved_from_domain)
            except httpx.RequestError as exc:
                raise IpLookupError(
                    "Unable to reach upstream IP geolocation service. Please retry shortly.",
                    503,
                    "UPSTREAM_UNREACHABLE",
                ) from exc

    async def lookup(self, raw_target: str) -> NormalizedIpData:
        """Resolve an IP address or domain name, using TTL cache when available."""
        clean_query, resolved_ip, resolved_from_domain, _ = await self._resolve_target(raw_target)

        async with self._lock:
            cached = self._cache.get(resolved_ip)
        if cached is not None and not self._is_incomplete(cached):
            return cached.model_copy(
                update={
                    "query": clean_query,
                    "resolved_from_domain": resolved_from_domain,
                    "cached": True,
                }
            )

        result = await self._fetch_with_fallback(
            target_ip=resolved_ip,
            query=clean_query,
            resolved_from_domain=resolved_from_domain,
        )

        if not self._is_incomplete(result):
            async with self._lock:
                self._cache[resolved_ip] = result.model_copy(update={"cached": False})

        return result

    async def lookup_my_ip(self, client_ip: Optional[str]) -> NormalizedIpData:
        """Detect and geolocate the caller's public IP (falls back to egress IP locally)."""
        if client_ip:
            parsed = _parse_ip(client_ip.strip())
            if parsed is not None and _is_routable_ip(parsed):
                return await self.lookup(str(parsed))

        # Running locally (127.0.0.1 / private IP): let upstream detect public egress IP.
        result = await self._fetch_with_fallback(
            target_ip=None,
            query="My Public IP",
            resolved_from_domain=False,
        )
        result = result.model_copy(update={"query": result.ip})
        async with self._lock:
            self._cache[result.ip] = result.model_copy(update={"cached": False})
        return result

    async def bulk_lookup(self, targets: list[str]) -> BulkLookupResponse:
        """Resolve up to 20 IP addresses or domains concurrently with bounded concurrency."""
        if len(targets) > self.settings.bulk_max_items:
            raise IpLookupError(
                f"Bulk lookup supports a maximum of {self.settings.bulk_max_items} targets per request.",
                400,
                "BULK_LIMIT_EXCEEDED",
            )

        semaphore = asyncio.Semaphore(5)

        async def _worker(raw: str) -> BulkLookupResultItem:
            trimmed = raw.strip()
            if not trimmed:
                return BulkLookupResultItem(
                    query=raw,
                    success=False,
                    error="Empty entry.",
                )
            async with semaphore:
                try:
                    data = await self.lookup(trimmed)
                    return BulkLookupResultItem(query=trimmed, success=True, data=data)
                except IpLookupError as exc:
                    return BulkLookupResultItem(query=trimmed, success=False, error=exc.detail)
                except Exception:
                    return BulkLookupResultItem(
                        query=trimmed,
                        success=False,
                        error="Unexpected error while resolving target.",
                    )

        results = await asyncio.gather(*(_worker(t) for t in targets))
        succeeded = sum(1 for item in results if item.success)
        failed = len(results) - succeeded

        return BulkLookupResponse(
            total=len(results),
            succeeded=succeeded,
            failed=failed,
            results=list(results),
        )
