from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address

from app.api.routes import router as api_router
from app.api.watchlist_routes import router as watchlist_router
from app.core.config import get_settings
from app.db.database import init_db
from app.services.cache_service import CacheService
from app.services.ip_service import IpLookupError, IpService
from app.services.log_analyzer_service import LogAnalyzerService
from app.services.metrics_service import render_metrics
from app.services.network_service import NetworkService
from app.services.threat_service import ThreatService
from app.services.watchlist_service import WatchlistService


def create_app() -> FastAPI:
    settings = get_settings()

    limiter = Limiter(
        key_func=get_remote_address,
        default_limits=[settings.rate_limit],
    )

    cache_service = CacheService(settings)
    ip_service = IpService(settings)
    threat_service = ThreatService(settings)
    network_service = NetworkService(settings)
    log_analyzer_service = LogAnalyzerService(ip_service, threat_service)
    watchlist_service = WatchlistService(
        settings=settings,
        ip_service=ip_service,
        threat_service=threat_service,
        network_service=network_service,
    )

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncGenerator[None, None]:
        init_db()
        watchlist_service.start_scheduler()
        try:
            yield
        finally:
            watchlist_service.stop_scheduler()

    app = FastAPI(
        title=settings.app_name,
        description=(
            "100% free-tier SOC, Threat Intelligence & OSINT API. "
            "Combines IPWho/ip-api.com geolocation, Shodan InternetDB, optional AbuseIPDB, "
            "Reverse DNS (PTR), RDAP/WHOIS, async DNS record scanning, Watchlist & Webhook Alerting, "
            "Log Analysis (Mini-SIEM), STIX 2.1 export, and Prometheus metrics."
        ),
        version=settings.app_version,
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    app.state.limiter = limiter
    app.state.cache_service = cache_service
    app.state.ip_service = ip_service
    app.state.threat_service = threat_service
    app.state.network_service = network_service
    app.state.log_analyzer_service = log_analyzer_service
    app.state.watchlist_service = watchlist_service

    app.add_middleware(SlowAPIMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(RateLimitExceeded)
    async def rate_limit_handler(_: Request, exc: RateLimitExceeded) -> JSONResponse:
        return JSONResponse(
            status_code=429,
            content={
                "detail": f"Rate limit exceeded ({exc.detail}). Please slow down and try again shortly.",
                "code": "RATE_LIMIT_EXCEEDED",
            },
        )

    @app.exception_handler(IpLookupError)
    async def ip_lookup_error_handler(_: Request, exc: IpLookupError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail, "code": exc.code},
        )

    app.include_router(api_router)
    app.include_router(watchlist_router)

    @app.get("/metrics", tags=["Observability"], include_in_schema=False)
    async def metrics() -> Response:
        payload, content_type = render_metrics()
        return Response(content=payload, media_type=content_type)

    @app.get("/", tags=["Root"])
    async def root() -> dict[str, str]:
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "docs": "/docs",
            "health": "/api/health",
            "metrics": "/metrics",
        }

    return app


app = create_app()
