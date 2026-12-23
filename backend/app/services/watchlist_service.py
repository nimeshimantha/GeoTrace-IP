import asyncio
import json
from datetime import datetime, timezone
from typing import Optional

import httpx
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.database import SessionLocal
from app.db.models import AlertEvent, WatchlistItem
from app.schemas.ip import (
    AlertEventResponse,
    FullIntelResponse,
    WatchlistCreateRequest,
    WatchlistItemResponse,
    WatchlistScanResponse,
)
from app.services.ip_service import IpService
from app.services.network_service import NetworkService
from app.services.threat_service import ThreatService


def _serialize_item(item: WatchlistItem) -> WatchlistItemResponse:
    try:
        ports = json.loads(item.last_ports_json)
        if not isinstance(ports, list):
            ports = []
    except ValueError:
        ports = []

    try:
        vulns = json.loads(item.last_vulns_json)
        if not isinstance(vulns, list):
            vulns = []
    except ValueError:
        vulns = []

    return WatchlistItemResponse(
        id=item.id,
        target=item.target,
        label=item.label,
        alert_threshold=item.alert_threshold,
        webhook_url=item.webhook_url,
        last_risk_score=item.last_risk_score,
        last_ports=[int(p) for p in ports if isinstance(p, int)],
        last_vulns=[str(v) for v in vulns if v],
        last_checked_at=item.last_checked_at.isoformat() if item.last_checked_at else None,
        created_at=item.created_at.isoformat(),
    )


def _serialize_alert(alert: AlertEvent) -> AlertEventResponse:
    try:
        details = json.loads(alert.details_json)
        if not isinstance(details, dict):
            details = {}
    except ValueError:
        details = {}

    return AlertEventResponse(
        id=alert.id,
        watchlist_id=alert.watchlist_id,
        target=alert.target,
        severity=alert.severity,
        summary=alert.summary,
        details=details,
        created_at=alert.created_at.isoformat(),
    )


async def _send_webhook(webhook_url: str, alert: AlertEventResponse) -> None:
    """Send a Discord/Slack/generic JSON alert payload to the configured webhook."""
    text = f"[GeoTrace IP | {alert.severity.upper()}] {alert.target}: {alert.summary}"
    payload = {
        "content": text,  # Discord compatible
        "text": text,     # Slack compatible
        "source": "GeoTrace IP",
        "alert": alert.model_dump(),
    }
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(6.0)) as client:
            await client.post(webhook_url, json=payload)
    except httpx.RequestError:
        # Never crash scans if a user's external webhook endpoint is unreachable.
        pass


class WatchlistService:
    """Manages watchlist items, change detection, webhook alerts, and periodic scheduling."""

    def __init__(
        self,
        settings: Settings,
        ip_service: IpService,
        threat_service: ThreatService,
        network_service: NetworkService,
    ) -> None:
        self.settings = settings
        self.ip_service = ip_service
        self.threat_service = threat_service
        self.network_service = network_service
        self._scheduler: Optional[AsyncIOScheduler] = None

    def start_scheduler(self) -> None:
        if self._scheduler is not None:
            return
        scheduler = AsyncIOScheduler()
        scheduler.add_job(
            self.scan_all_due,
            trigger="interval",
            minutes=self.settings.watchlist_interval_minutes,
            id="geotrace_watchlist_scan",
            replace_existing=True,
        )
        scheduler.start()
        self._scheduler = scheduler

    def stop_scheduler(self) -> None:
        if self._scheduler is not None:
            self._scheduler.shutdown(wait=False)
            self._scheduler = None

    def list_items(self, db: Session) -> list[WatchlistItemResponse]:
        items = db.query(WatchlistItem).order_by(desc(WatchlistItem.created_at)).all()
        return [_serialize_item(item) for item in items]

    def list_alerts(self, db: Session, limit: int = 50) -> list[AlertEventResponse]:
        alerts = (
            db.query(AlertEvent)
            .order_by(desc(AlertEvent.created_at))
            .limit(limit)
            .all()
        )
        return [_serialize_alert(alert) for alert in alerts]

    def add_item(self, db: Session, payload: WatchlistCreateRequest) -> WatchlistItemResponse:
        target = payload.target.strip()
        existing = db.query(WatchlistItem).filter(WatchlistItem.target == target).first()
        if existing is not None:
            raise ValueError(f"Target '{target}' is already on the watchlist.")

        item = WatchlistItem(
            target=target,
            label=payload.label.strip() if payload.label else None,
            alert_threshold=payload.alert_threshold,
            webhook_url=payload.webhook_url.strip() if payload.webhook_url else None,
        )
        db.add(item)
        db.commit()
        db.refresh(item)
        return _serialize_item(item)

    def delete_item(self, db: Session, item_id: int) -> bool:
        item = db.query(WatchlistItem).filter(WatchlistItem.id == item_id).first()
        if item is None:
            return False
        db.delete(item)
        db.commit()
        return True

    async def scan_item(self, db: Session, item_id: int) -> Optional[WatchlistScanResponse]:
        item = db.query(WatchlistItem).filter(WatchlistItem.id == item_id).first()
        if item is None:
            return None

        geo = await self.ip_service.lookup(item.target)
        domain = geo.query if geo.resolved_from_domain else None

        (threat, threat_providers), (network, network_providers) = await asyncio.gather(
            self.threat_service.inspect(
                geo.ip,
                is_proxy=geo.is_proxy,
                is_hosting=geo.is_hosting,
            ),
            self.network_service.diagnose(geo.ip, domain=domain),
        )

        geo_label = "IPWho" if geo.provider == "ipwho" else "ip-api.com"
        intel = FullIntelResponse(
            geo=geo,
            threat=threat,
            network=network,
            provider_chain=[geo_label, *threat_providers, *network_providers],
        )

        prev_ports = set(_serialize_item(item).last_ports)
        prev_vulns = set(_serialize_item(item).last_vulns)
        prev_score = item.last_risk_score
        is_first_scan = item.last_checked_at is None

        new_ports = sorted(set(threat.ports) - prev_ports) if not is_first_scan else []
        new_vulns = sorted(set(threat.vulns) - prev_vulns) if not is_first_scan else []
        crossed_threshold = (
            threat.risk_score >= item.alert_threshold
            and (prev_score is None or prev_score < item.alert_threshold)
        )

        alerts_created: list[AlertEventResponse] = []
        webhook_target = (item.webhook_url or self.settings.alert_webhook_url).strip()

        async def _emit(severity: str, summary: str, details: dict[str, object]) -> None:
            alert_row = AlertEvent(
                watchlist_id=item.id,
                target=item.target,
                severity=severity,
                summary=summary,
                details_json=json.dumps(details),
            )
            db.add(alert_row)
            db.flush()
            serialized = _serialize_alert(alert_row)
            alerts_created.append(serialized)
            if webhook_target:
                await _send_webhook(webhook_target, serialized)

        if new_ports:
            await _emit(
                "Medium",
                f"Detected {len(new_ports)} new open port(s): {', '.join(str(p) for p in new_ports[:10])}",
                {"new_ports": new_ports, "ip": geo.ip},
            )
        if new_vulns:
            await _emit(
                "High",
                f"Detected {len(new_vulns)} new CVE(s): {', '.join(new_vulns[:8])}",
                {"new_vulns": new_vulns, "ip": geo.ip},
            )
        if crossed_threshold:
            severity = "Critical" if threat.risk_score >= 75 else "High"
            await _emit(
                severity,
                f"Risk score reached {threat.risk_score}/100 (threshold {item.alert_threshold})",
                {
                    "previous_score": prev_score,
                    "current_score": threat.risk_score,
                    "threshold": item.alert_threshold,
                    "ip": geo.ip,
                },
            )

        item.last_risk_score = threat.risk_score
        item.last_ports_json = json.dumps(threat.ports)
        item.last_vulns_json = json.dumps(threat.vulns)
        item.last_checked_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(item)

        return WatchlistScanResponse(
            item=_serialize_item(item),
            alerts_generated=alerts_created,
            intel=intel,
        )

    async def scan_all_due(self) -> None:
        db = SessionLocal()
        try:
            ids = [row.id for row in db.query(WatchlistItem.id).all()]
            for item_id in ids:
                try:
                    await self.scan_item(db, item_id)
                except Exception:
                    continue
        finally:
            db.close()
