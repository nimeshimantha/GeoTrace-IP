import asyncio
import socket
from typing import Any, Optional

import dns.asyncresolver
import dns.exception
import httpx
from cachetools import TTLCache

from app.core.config import Settings
from app.schemas.ip import DnsRecordsData, NetworkDiagnosticsData, RdapData, RdapEvent


def _reverse_dns_sync(ip: str) -> Optional[str]:
    try:
        hostname, _, _ = socket.gethostbyaddr(ip)
        return hostname.rstrip(".") if hostname else None
    except (socket.herror, socket.gaierror, OSError):
        return None


def _extract_abuse_email(entities: Any) -> Optional[str]:
    if not isinstance(entities, list):
        return None

    fallback_email: Optional[str] = None
    for entity in entities:
        if not isinstance(entity, dict):
            continue
        roles = [str(r).lower() for r in entity.get("roles", [])] if isinstance(entity.get("roles"), list) else []
        is_abuse = "abuse" in roles

        vcard = entity.get("vcardArray")
        if isinstance(vcard, list) and len(vcard) >= 2 and isinstance(vcard[1], list):
            for entry in vcard[1]:
                if isinstance(entry, list) and len(entry) >= 4 and str(entry[0]).lower() == "email":
                    email = str(entry[3]).strip()
                    if email:
                        if is_abuse:
                            return email
                        if fallback_email is None:
                            fallback_email = email

        nested_email = _extract_abuse_email(entity.get("entities"))
        if nested_email:
            if is_abuse:
                return nested_email
            if fallback_email is None:
                fallback_email = nested_email

    return fallback_email


def _extract_cidr(payload: dict[str, Any]) -> Optional[str]:
    cidr0 = payload.get("cidr0_cidrs")
    if isinstance(cidr0, list) and cidr0:
        formatted: list[str] = []
        for item in cidr0:
            if not isinstance(item, dict):
                continue
            prefix = item.get("v4prefix") or item.get("v6prefix")
            length = item.get("length")
            if prefix is not None and length is not None:
                formatted.append(f"{prefix}/{length}")
        if formatted:
            return ", ".join(formatted)

    start_addr = payload.get("startAddress")
    end_addr = payload.get("endAddress")
    if start_addr and end_addr:
        return f"{start_addr} - {end_addr}"
    return None


class NetworkService:
    """Async network diagnostics: Reverse DNS (PTR), RDAP/WHOIS, and DNS record scanning."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._cache: TTLCache[str, NetworkDiagnosticsData] = TTLCache(
            maxsize=settings.cache_max_size,
            ttl=settings.cache_ttl_seconds,
        )
        self._lock = asyncio.Lock()

    async def _lookup_ptr(self, ip: str) -> Optional[str]:
        try:
            return await asyncio.wait_for(asyncio.to_thread(_reverse_dns_sync, ip), timeout=3.0)
        except (asyncio.TimeoutError, Exception):
            return None

    async def _lookup_rdap(self, ip: str) -> RdapData:
        url = f"https://rdap.org/ip/{ip}"
        timeout = httpx.Timeout(min(self.settings.request_timeout_seconds, 8.0))
        try:
            async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
                response = await client.get(url, headers={"Accept": "application/rdap+json, application/json"})
        except httpx.RequestError:
            return RdapData(available=False)

        if response.status_code != 200:
            return RdapData(available=False)

        try:
            payload: dict[str, Any] = response.json()
        except ValueError:
            return RdapData(available=False)

        raw_events = payload.get("events") if isinstance(payload.get("events"), list) else []
        events: list[RdapEvent] = []
        registration_date: Optional[str] = None
        last_changed_date: Optional[str] = None

        for ev in raw_events:
            if not isinstance(ev, dict):
                continue
            action = str(ev.get("eventAction") or "").strip()
            date = str(ev.get("eventDate") or "").strip()
            if not action or not date:
                continue
            events.append(RdapEvent(action=action, date=date))
            action_lower = action.lower()
            if action_lower == "registration" and registration_date is None:
                registration_date = date
            elif action_lower in {"last changed", "last_changed"} and last_changed_date is None:
                last_changed_date = date

        raw_status = payload.get("status") if isinstance(payload.get("status"), list) else []
        status = [str(s) for s in raw_status if s]

        return RdapData(
            available=True,
            network_name=payload.get("name"),
            handle=payload.get("handle"),
            cidr=_extract_cidr(payload),
            status=status,
            abuse_email=_extract_abuse_email(payload.get("entities")),
            registration_date=registration_date,
            last_changed_date=last_changed_date,
            events=events[:8],
        )

    async def _scan_dns_type(
        self, resolver: dns.asyncresolver.Resolver, domain: str, record_type: str
    ) -> list[str]:
        try:
            answers = await resolver.resolve(domain, record_type)
            values = [rdata.to_text().strip().strip('"') for rdata in answers]
            return sorted(set(values))
        except (
            dns.exception.DNSException,
            asyncio.TimeoutError,
            OSError,
        ):
            return []

    async def _scan_domain_dns(self, domain: str) -> DnsRecordsData:
        resolver = dns.asyncresolver.Resolver()
        resolver.timeout = 2.5
        resolver.lifetime = 4.0

        a_rec, aaaa_rec, mx_rec, ns_rec, txt_rec = await asyncio.gather(
            self._scan_dns_type(resolver, domain, "A"),
            self._scan_dns_type(resolver, domain, "AAAA"),
            self._scan_dns_type(resolver, domain, "MX"),
            self._scan_dns_type(resolver, domain, "NS"),
            self._scan_dns_type(resolver, domain, "TXT"),
        )

        return DnsRecordsData(
            domain=domain,
            a=a_rec,
            aaaa=aaaa_rec,
            mx=mx_rec,
            ns=ns_rec,
            txt=txt_rec,
        )

    async def diagnose(
        self, ip: str, *, domain: Optional[str] = None
    ) -> tuple[NetworkDiagnosticsData, list[str]]:
        """Run PTR, RDAP, and optional domain DNS record scan."""
        cache_key = f"{ip}|{domain or ''}"
        async with self._lock:
            cached = self._cache.get(cache_key)
        if cached is not None:
            providers = ["RDAP"] if cached.rdap.available else []
            return cached.model_copy(update={"cached": True}), providers

        if domain:
            ptr, rdap, dns_records = await asyncio.gather(
                self._lookup_ptr(ip),
                self._lookup_rdap(ip),
                self._scan_domain_dns(domain),
            )
        else:
            ptr, rdap = await asyncio.gather(
                self._lookup_ptr(ip),
                self._lookup_rdap(ip),
            )
            dns_records = None

        result = NetworkDiagnosticsData(
            ip=ip,
            ptr_hostname=ptr,
            rdap=rdap,
            dns_records=dns_records,
            cached=False,
        )

        providers_used: list[str] = []
        if rdap.available:
            providers_used.append("RDAP")

        async with self._lock:
            self._cache[cache_key] = result

        return result, providers_used
