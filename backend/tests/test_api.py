from fastapi.testclient import TestClient

from app.main import app
from app.schemas.ip import (
    AbuseIpDbData,
    DnsRecordsData,
    FullIntelResponse,
    NetworkDiagnosticsData,
    NormalizedIpData,
    RdapData,
    ThreatIntelData,
)
from app.services.log_analyzer_service import parse_log_text
from app.services.stix_service import build_stix_bundle


client = TestClient(app)


def test_health_endpoint() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["provider"] in {"ipwho", "ip-api"}
    assert "cache_backend" in body
    assert isinstance(body["provider_chain"], list)


def test_metrics_endpoint() -> None:
    response = client.get("/metrics")
    assert response.status_code == 200
    assert "geotrace_lookups_total" in response.text or "# HELP" in response.text


def test_invalid_ip_validation() -> None:
    resp_invalid = client.get("/api/lookup?target=not_an_ip!!!")
    assert resp_invalid.status_code in {400, 422}

    resp_private = client.get("/api/lookup?target=127.0.0.1")
    assert resp_private.status_code == 400
    assert resp_private.json()["code"] == "PRIVATE_IP"

    resp_missing = client.get("/api/lookup")
    assert resp_missing.status_code == 422


def test_watchlist_crud() -> None:
    target = "203.0.113.42"
    # Clean up in case a previous local test run left it behind.
    existing = client.get("/api/watchlist").json()
    for row in existing:
        if row["target"] == target:
            client.delete(f"/api/watchlist/{row['id']}")

    create_resp = client.post(
        "/api/watchlist",
        json={
            "target": target,
            "label": "CI Test Target",
            "alert_threshold": 60,
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    item_id = created["id"]
    assert created["target"] == target
    assert created["alert_threshold"] == 60

    list_resp = client.get("/api/watchlist")
    assert list_resp.status_code == 200
    assert any(row["id"] == item_id for row in list_resp.json())

    dup_resp = client.post("/api/watchlist", json={"target": target})
    assert dup_resp.status_code == 400

    del_resp = client.delete(f"/api/watchlist/{item_id}")
    assert del_resp.status_code == 204

    del_missing = client.delete(f"/api/watchlist/{item_id}")
    assert del_missing.status_code == 404


def test_log_analyzer_regex_parsing() -> None:
    sample_log = "\n".join(
        [
            '185.220.101.1 - - [23/Dec/2026:12:01:10 +0000] "POST /login HTTP/1.1" 401 512',
            '185.220.101.1 - - [23/Dec/2026:12:01:11 +0000] "POST /login HTTP/1.1" 401 512',
            '185.220.101.1 - - [23/Dec/2026:12:01:12 +0000] "POST /login HTTP/1.1" 401 512',
            '45.155.205.233 - - [23/Dec/2026:12:02:01 +0000] "GET /.env HTTP/1.1" 404 162',
            '192.168.1.5 - - [23/Dec/2026:12:03:00 +0000] "GET /internal HTTP/1.1" 200 100',
            '127.0.0.1 - - [23/Dec/2026:12:04:00 +0000] "GET /health HTTP/1.1" 200 10',
        ]
    )

    total_lines, stats = parse_log_text(sample_log)
    assert total_lines == 6
    assert "185.220.101.1" in stats
    assert "45.155.205.233" in stats
    assert "192.168.1.5" not in stats
    assert "127.0.0.1" not in stats
    assert stats["185.220.101.1"].status_401 == 3
    assert stats["185.220.101.1"].classify_pattern() == "Brute-Force / Auth Probe"
    assert stats["45.155.205.233"].status_404 == 1


def test_stix_bundle_structure() -> None:
    intel = FullIntelResponse(
        geo=NormalizedIpData(
            ip="8.8.8.8",
            query="8.8.8.8",
            resolved_from_domain=False,
            version="IPv4",
            continent="North America",
            country="United States",
            country_code="US",
            region="California",
            region_code="CA",
            city="Mountain View",
            postal="94043",
            latitude=37.4056,
            longitude=-122.0775,
            timezone="America/Los_Angeles",
            utc_offset="UTC-08:00",
            isp="Google LLC",
            org="Google Public DNS",
            asn="AS15169",
            is_proxy=False,
            is_hosting=True,
            is_mobile=False,
            provider="ip-api",
            cached=False,
        ),
        threat=ThreatIntelData(
            ip="8.8.8.8",
            indexed=True,
            ports=[53, 443],
            risky_ports=[],
            vulns=[],
            hostnames=["dns.google"],
            cpes=[],
            tags=["cloud"],
            abuseipdb=AbuseIpDbData(configured=False),
            risk_score=5,
            risk_level="Low",
            risk_factors=["Hosting / datacenter IP"],
            cached=False,
        ),
        network=NetworkDiagnosticsData(
            ip="8.8.8.8",
            ptr_hostname="dns.google",
            rdap=RdapData(available=True, network_name="LVLT-GOGL-8-8-8", cidr="8.8.8.0/24"),
            dns_records=DnsRecordsData(domain=None),
            cached=False,
        ),
        provider_chain=["ip-api.com", "Shodan InternetDB", "RDAP"],
    )

    bundle = build_stix_bundle(intel)
    assert bundle["type"] == "bundle"
    assert str(bundle["id"]).startswith("bundle--")
    objects = bundle["objects"]
    assert isinstance(objects, list)
    types = {obj["type"] for obj in objects}
    assert "indicator" in types
    assert "observed-data" in types
    assert "note" in types
    assert "ipv4-addr" in types
