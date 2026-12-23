import asyncio
from typing import Any, Optional

import httpx
from cachetools import TTLCache

from app.core.config import Settings
from app.schemas.ip import AbuseIpDbData, RiskLevel, ThreatIntelData

RISKY_PORTS: frozenset[int] = frozenset(
    {21, 22, 23, 445, 1433, 3306, 3389, 5432, 5900, 6379, 27017}
)

CRITICAL_PORTS: frozenset[int] = frozenset({23, 445, 3389, 6379, 27017})


def _compute_risk(
    *,
    vulns: list[str],
    risky_ports: list[int],
    tags: list[str],
    abuse: AbuseIpDbData,
    is_proxy: Optional[bool],
    is_hosting: Optional[bool],
) -> tuple[int, RiskLevel, list[str]]:
    score = 0
    factors: list[str] = []

    if abuse.configured and abuse.abuse_confidence_score is not None:
        abuse_score = max(0, min(100, abuse.abuse_confidence_score))
        score += int(round(abuse_score * 0.7))
        if abuse_score > 0:
            factors.append(f"AbuseIPDB confidence {abuse_score}%")
        if abuse.total_reports and abuse.total_reports > 0:
            factors.append(f"{abuse.total_reports} abuse report(s) (90d)")
        if abuse.is_tor:
            score += 20
            factors.append("Tor exit node")

    vuln_count = len(vulns)
    if vuln_count > 0:
        vuln_points = min(40, vuln_count * 8)
        score += vuln_points
        factors.append(f"{vuln_count} known CVE(s) detected")

    if risky_ports:
        critical_hits = [p for p in risky_ports if p in CRITICAL_PORTS]
        port_points = min(30, len(risky_ports) * 6 + len(critical_hits) * 4)
        score += port_points
        port_list = ", ".join(str(p) for p in risky_ports[:6])
        factors.append(f"Sensitive open port(s): {port_list}")

    lower_tags = {tag.lower() for tag in tags}
    if "honeypot" in lower_tags or "compromised" in lower_tags or "malware" in lower_tags:
        score += 30
        factors.append("Flagged by Shodan threat tags")
    elif "vpn" in lower_tags or "tor" in lower_tags:
        score += 10
        factors.append("Anonymization tag detected")

    if is_proxy:
        score += 12
        factors.append("Proxy / VPN detected")
    if is_hosting:
        score += 5
        factors.append("Hosting / datacenter IP")

    score = max(0, min(100, score))

    if score >= 75:
        level: RiskLevel = "Critical"
    elif score >= 50:
        level = "High"
    elif score >= 25:
        level = "Medium"
    else:
        level = "Low"

    return score, level, factors


class ThreatService:
    """Async Threat Intelligence service using Shodan InternetDB and optional AbuseIPDB."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._cache: TTLCache[str, ThreatIntelData] = TTLCache(
            maxsize=settings.cache_max_size,
            ttl=settings.cache_ttl_seconds,
        )
        self._lock = asyncio.Lock()

    async def _fetch_internetdb(
        self, client: httpx.AsyncClient, ip: str
    ) -> tuple[bool, dict[str, Any]]:
        url = f"https://internetdb.shodan.io/{ip}"
        try:
            response = await client.get(url)
        except httpx.RequestError:
            return False, {}

        if response.status_code == 404:
            return False, {}
        if response.status_code != 200:
            return False, {}

        try:
            payload = response.json()
            return True, payload if isinstance(payload, dict) else {}
        except ValueError:
            return False, {}

    async def _fetch_abuseipdb(
        self, client: httpx.AsyncClient, ip: str
    ) -> tuple[bool, AbuseIpDbData]:
        api_key = self.settings.abuseipdb_api_key.strip()
        if not api_key:
            return False, AbuseIpDbData(configured=False)

        url = "https://api.abuseipdb.com/api/v2/check"
        headers = {
            "Key": api_key,
            "Accept": "application/json",
        }
        params = {"ipAddress": ip, "maxAgeInDays": "90"}

        try:
            response = await client.get(url, headers=headers, params=params)
        except httpx.RequestError:
            return False, AbuseIpDbData(configured=True)

        if response.status_code != 200:
            return False, AbuseIpDbData(configured=True)

        try:
            payload = response.json()
            data = payload.get("data") if isinstance(payload, dict) else None
            if not isinstance(data, dict):
                return False, AbuseIpDbData(configured=True)
            return True, AbuseIpDbData(
                configured=True,
                abuse_confidence_score=data.get("abuseConfidenceScore"),
                total_reports=data.get("totalReports"),
                is_tor=data.get("isTor"),
                usage_type=data.get("usageType"),
                last_reported_at=data.get("lastReportedAt"),
            )
        except ValueError:
            return False, AbuseIpDbData(configured=True)

    async def inspect(
        self,
        ip: str,
        *,
        is_proxy: Optional[bool] = None,
        is_hosting: Optional[bool] = None,
    ) -> tuple[ThreatIntelData, list[str]]:
        """Fetch threat intelligence for an IP and return (ThreatIntelData, providers_used)."""
        cache_key = f"{ip}|{bool(is_proxy)}|{bool(is_hosting)}|{self.settings.abuseipdb_enabled}"
        async with self._lock:
            cached = self._cache.get(cache_key)
        if cached is not None:
            providers = ["Shodan InternetDB"]
            if cached.abuseipdb.configured and cached.abuseipdb.abuse_confidence_score is not None:
                providers.append("AbuseIPDB")
            return cached.model_copy(update={"cached": True}), providers

        timeout = httpx.Timeout(min(self.settings.request_timeout_seconds, 8.0))
        async with httpx.AsyncClient(timeout=timeout) as client:
            (internetdb_ok, shodan_data), (abuse_ok, abuse_data) = await asyncio.gather(
                self._fetch_internetdb(client, ip),
                self._fetch_abuseipdb(client, ip),
            )

        raw_ports = shodan_data.get("ports") if isinstance(shodan_data.get("ports"), list) else []
        ports = sorted({int(p) for p in raw_ports if isinstance(p, int)})
        risky_ports = [p for p in ports if p in RISKY_PORTS]

        raw_vulns = shodan_data.get("vulns") if isinstance(shodan_data.get("vulns"), list) else []
        vulns = sorted({str(v) for v in raw_vulns if v})

        raw_hostnames = (
            shodan_data.get("hostnames") if isinstance(shodan_data.get("hostnames"), list) else []
        )
        hostnames = sorted({str(h) for h in raw_hostnames if h})

        raw_cpes = shodan_data.get("cpes") if isinstance(shodan_data.get("cpes"), list) else []
        cpes = sorted({str(c) for c in raw_cpes if c})

        raw_tags = shodan_data.get("tags") if isinstance(shodan_data.get("tags"), list) else []
        tags = sorted({str(t) for t in raw_tags if t})

        risk_score, risk_level, risk_factors = _compute_risk(
            vulns=vulns,
            risky_ports=risky_ports,
            tags=tags,
            abuse=abuse_data,
            is_proxy=is_proxy,
            is_hosting=is_hosting,
        )

        result = ThreatIntelData(
            ip=ip,
            indexed=internetdb_ok,
            ports=ports,
            risky_ports=risky_ports,
            vulns=vulns,
            hostnames=hostnames,
            cpes=cpes,
            tags=tags,
            abuseipdb=abuse_data,
            risk_score=risk_score,
            risk_level=risk_level,
            risk_factors=risk_factors,
            cached=False,
        )

        providers_used: list[str] = []
        if internetdb_ok:
            providers_used.append("Shodan InternetDB")
        if abuse_ok:
            providers_used.append("AbuseIPDB")

        async with self._lock:
            self._cache[cache_key] = result

        return result, providers_used
