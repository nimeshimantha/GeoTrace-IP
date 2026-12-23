from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class WatchlistItem(Base):
    """Persisted IP or domain monitored periodically for threat changes."""

    __tablename__ = "watchlist_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    target: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    label: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    alert_threshold: Mapped[int] = mapped_column(Integer, nullable=False, default=50)
    webhook_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)

    last_risk_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    last_ports_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    last_vulns_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    last_checked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)

    alerts: Mapped[list["AlertEvent"]] = relationship(
        "AlertEvent",
        back_populates="watchlist_item",
        cascade="all, delete-orphan",
    )


class AlertEvent(Base):
    """Recorded threat change alert emitted by the watchlist monitor."""

    __tablename__ = "alert_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    watchlist_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("watchlist_items.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    target: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    severity: Mapped[str] = mapped_column(String(32), nullable=False, default="Medium")
    summary: Mapped[str] = mapped_column(String(512), nullable=False)
    details_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)

    watchlist_item: Mapped[Optional[WatchlistItem]] = relationship(
        "WatchlistItem",
        back_populates="alerts",
    )
