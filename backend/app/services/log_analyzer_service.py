import asyncio
import ipaddress
import re
from collections import defaultdict
from dataclasses import dataclass

from app.schemas.ip import LogAnalysisResponse, LogAttackerItem, RiskLevel
from app.services.ip_service import IpLookupError, IpService
from app.services.threat_service import ThreatService

# Match IPv4 and standard IPv6 tokens inside Nginx, Apache, or firewall logs.
IPV4_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
IPV6_RE = re.compile(r"\b(?:[0-9a-fA-F]{1,4}:){2,7}[0-9a-fA-F]{1,4}\b")

# Match HTTP status codes in Common/Combined Log Format or CSV/firewall lines.
HTTP_STATUS_RE = re.compile(r'(?:"\s*|\s|,)(401|403|404|429|500)(?:\s|,|$)')

MAX_ENRICHED_IPS = 20


@dataclass
class _IpStats:
    hit_count: int = 0
    status_401: int = 0
    status_403: int = 0
    status_404: int = 0
    status_429: int = 0
    status_500: int = 0

    @property
    def suspicious_hits(self) -> int:
        return (
            self.status_401
            + self.status_403
            + self.status_404
            + self.status_429
            + self.status_500
        )

    def classify_pattern(self) -> str:
        if self.status_401 >= 3 or (self.status_401 + self.status_403) >= 5:
            return "Brute-Force / Auth Probe"
        if self.status_404 >= 5:
            return "Directory / Vulnerability Scan"
        if self.status_429 >= 2:
            return "Rate-Limit / Flood"
        if self.status_500 >= 3:
            return "Server Exploit Probe"
        if self.suspicious_hits >= 2:
            return "Suspicious Activity"
        return "Normal Traffic"


def _extract_public_ip(line: str) -> str | None:
    for candidate in (*IPV4_RE.findall(line), *IPV6_RE.findall(line)):
        try:
            addr = ipaddress.ip_address(candidate)
        except ValueError:
            continue
        if (
            addr.is_private
            or addr.is_loopback
            or addr.is_link_local
            or addr.is_multicast
            or addr.is_reserved
            or addr.is_unspecified
        ):
            continue
        return str(addr)
    return None


def parse_log_text(content: str) -> tuple[int, dict[str, _IpStats]]:
    """Parse raw log text into total line count and per-IP stats for public IPs."""
    stats_map: dict[str, _IpStats] = defaultdict(_IpStats)
    total_lines = 0

    for raw_line in content.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        total_lines += 1

        ip = _extract_public_ip(line)
        if not ip:
            continue

        entry = stats_map[ip]
        entry.hit_count += 1

        status_match = HTTP_STATUS_RE.search(line)
        if status_match:
            code = status_match.group(1)
            if code == "401":
                entry.status_401 += 1
            elif code == "403":
                entry.status_403 += 1
            elif code == "404":
                entry.status_404 += 1
            elif code == "429":
                entry.status_429 += 1
            elif code == "500":
                entry.status_500 += 1

    return total_lines, dict(stats_map)


class LogAnalyzerService:
    """Mini-SIEM log parser & IP enrichment service."""

    def __init__(self, ip_service: IpService, threat_service: ThreatService) -> None:
        self.ip_service = ip_service
        self.threat_service = threat_service

    async def analyze(self, filename: str, content: str) -> LogAnalysisResponse:
        total_lines, stats_map = parse_log_text(content)
        ranked = sorted(
            stats_map.items(),
            key=lambda kv: (kv[1].suspicious_hits, kv[1].hit_count),
            reverse=True,
        )
        top_entries = ranked[:MAX_ENRICHED_IPS]

        semaphore = asyncio.Semaphore(5)

        async def _enrich(ip: str, stats: _IpStats) -> LogAttackerItem:
            pattern = stats.classify_pattern()
            geo = None
            risk_score = min(100, stats.suspicious_hits * 12)
            risk_level: RiskLevel = (
                "Critical"
                if risk_score >= 75
                else "High"
                if risk_score >= 50
                else "Medium"
                if risk_score >= 25
                else "Low"
            )

            async with semaphore:
                try:
                    geo = await self.ip_service.lookup(ip)
                    threat, _ = await self.threat_service.inspect(
                        geo.ip,
                        is_proxy=geo.is_proxy,
                        is_hosting=geo.is_hosting,
                    )
                    # Blend behavioral log score with threat intelligence score.
                    risk_score = max(threat.risk_score, min(100, stats.suspicious_hits * 10 + threat.risk_score // 2))
                    risk_level = (
                        "Critical"
                        if risk_score >= 75
                        else "High"
                        if risk_score >= 50
                        else "Medium"
                        if risk_score >= 25
                        else "Low"
                    )
                except (IpLookupError, Exception):
                    pass

            return LogAttackerItem(
                ip=ip,
                hit_count=stats.hit_count,
                status_401=stats.status_401,
                status_403=stats.status_403,
                status_404=stats.status_404,
                status_429=stats.status_429,
                status_500=stats.status_500,
                suspicious_hits=stats.suspicious_hits,
                pattern=pattern,
                risk_score=risk_score,
                risk_level=risk_level,
                geo=geo,
            )

        attackers = await asyncio.gather(*(_enrich(ip, st) for ip, st in top_entries))
        suspicious_count = sum(1 for item in attackers if item.suspicious_hits > 0 or item.risk_score >= 50)

        return LogAnalysisResponse(
            filename=filename,
            total_lines=total_lines,
            unique_public_ips=len(stats_map),
            suspicious_count=suspicious_count,
            attackers=list(attackers),
        )
