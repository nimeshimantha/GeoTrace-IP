from typing import Literal, Optional

from pydantic import BaseModel, Field


class NormalizedIpData(BaseModel):
    """Normalized IP intelligence payload independent of upstream provider."""

    ip: str
    query: str
    resolved_from_domain: bool = False
    version: Literal["IPv4", "IPv6"]
    continent: Optional[str] = None
    country: Optional[str] = None
    country_code: Optional[str] = None
    region: Optional[str] = None
    region_code: Optional[str] = None
    city: Optional[str] = None
    postal: Optional[str] = None
    latitude: float
    longitude: float
    timezone: Optional[str] = None
    utc_offset: Optional[str] = None
    isp: Optional[str] = None
    org: Optional[str] = None
    asn: Optional[str] = None
    is_proxy: Optional[bool] = None
    is_hosting: Optional[bool] = None
    is_mobile: Optional[bool] = None
    provider: Literal["ipwho", "ip-api"]
    cached: bool = False


class BulkLookupRequest(BaseModel):
    """Request body for batch IP or domain resolution."""

    targets: list[str] = Field(
        ...,
        min_length=1,
        max_length=20,
        description="List of IPv4/IPv6 addresses or domain names (max 20).",
    )


class BulkLookupResultItem(BaseModel):
    query: str
    success: bool
    data: Optional[NormalizedIpData] = None
    error: Optional[str] = None


class BulkLookupResponse(BaseModel):
    total: int
    succeeded: int
    failed: int
    results: list[BulkLookupResultItem]


class HealthResponse(BaseModel):
    status: str
    provider: Literal["ipwho", "ip-api"]
    cache_size: int
    cache_max_size: int
    cache_ttl_seconds: int


class ErrorResponse(BaseModel):
    detail: str
    code: str
