import uuid
from datetime import datetime, timezone

from app.schemas.ip import FullIntelResponse


def _stix_timestamp(dt: datetime | None = None) -> str:
    value = dt or datetime.now(timezone.utc)
    return value.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def build_stix_bundle(intel: FullIntelResponse) -> dict[str, object]:
    """Build a STIX 2.1 compliant threat intelligence bundle for SIEM/MISP import."""
    now = _stix_timestamp()
    geo = intel.geo
    threat = intel.threat
    network = intel.network

    indicator_id = f"indicator--{uuid.uuid4()}"
    observed_id = f"observed-data--{uuid.uuid4()}"
    note_id = f"note--{uuid.uuid4()}"
    observable_ip_id = f"ipv6-addr--{uuid.uuid4()}" if geo.version == "IPv6" else f"ipv4-addr--{uuid.uuid4()}"
    observable_type = "ipv6-addr" if geo.version == "IPv6" else "ipv4-addr"

    pattern = f"[{observable_type}:value = '{geo.ip}']"

    labels = [
        f"risk:{threat.risk_level.lower()}",
        f"provider:{geo.provider}",
    ]
    if geo.is_proxy:
        labels.append("anonymization:proxy-vpn")
    if geo.is_hosting:
        labels.append("infrastructure:hosting")
    for tag in threat.tags[:5]:
        labels.append(f"shodan:{tag.lower()}")

    location_str = ", ".join(
        part for part in [geo.city, geo.region, geo.country] if part
    ) or "Unknown"

    note_lines = [
        f"GeoTrace IP Threat Assessment for {geo.ip}",
        f"Query: {geo.query}",
        f"Risk Level: {threat.risk_level} ({threat.risk_score}/100)",
        f"Location: {location_str} ({geo.latitude:.4f}, {geo.longitude:.4f})",
        f"ISP / Org / ASN: {geo.isp or 'N/A'} / {geo.org or 'N/A'} / {geo.asn or 'N/A'}",
        f"Open Ports: {', '.join(str(p) for p in threat.ports) if threat.ports else 'None'}",
        f"Known CVEs: {', '.join(threat.vulns) if threat.vulns else 'None'}",
        f"PTR Hostname: {network.ptr_hostname or 'None'}",
        f"RDAP CIDR: {network.rdap.cidr or 'N/A'}",
        f"Abuse Contact: {network.rdap.abuse_email or 'N/A'}",
        f"Sources: {', '.join(intel.provider_chain)}",
    ]

    indicator_obj: dict[str, object] = {
        "type": "indicator",
        "spec_version": "2.1",
        "id": indicator_id,
        "created": now,
        "modified": now,
        "name": f"GeoTrace IP Indicator: {geo.ip} ({threat.risk_level} Risk)",
        "description": (
            f"Threat intelligence indicator for {geo.ip} (score {threat.risk_score}/100). "
            f"Factors: {', '.join(threat.risk_factors) if threat.risk_factors else 'None reported'}."
        ),
        "indicator_types": ["malicious-activity"] if threat.risk_score >= 50 else ["anomalous-activity" if threat.risk_score >= 25 else "benign"],
        "pattern": pattern,
        "pattern_type": "stix",
        "valid_from": now,
        "confidence": min(100, max(10, threat.risk_score if threat.risk_score > 0 else 15)),
        "labels": labels,
    }

    observable_obj: dict[str, object] = {
        "type": observable_type,
        "id": observable_ip_id,
        "value": geo.ip,
    }

    observed_data_obj: dict[str, object] = {
        "type": "observed-data",
        "spec_version": "2.1",
        "id": observed_id,
        "created": now,
        "modified": now,
        "first_observed": now,
        "last_observed": now,
        "number_observed": 1,
        "object_refs": [observable_ip_id],
    }

    note_obj: dict[str, object] = {
        "type": "note",
        "spec_version": "2.1",
        "id": note_id,
        "created": now,
        "modified": now,
        "abstract": f"OSINT & Network Summary for {geo.ip}",
        "content": "\n".join(note_lines),
        "object_refs": [indicator_id, observed_id],
    }

    return {
        "type": "bundle",
        "id": f"bundle--{uuid.uuid4()}",
        "objects": [indicator_obj, observable_obj, observed_data_obj, note_obj],
    }
