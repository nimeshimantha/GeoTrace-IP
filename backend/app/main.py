from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address

from app.api.routes import router as api_router
from app.core.config import get_settings
from app.services.ip_service import IpLookupError, IpService
from app.services.network_service import NetworkService
from app.services.threat_service import ThreatService


def create_app() -> FastAPI:
    settings = get_settings()

    limiter = Limiter(
        key_func=get_remote_address,
        default_limits=[settings.rate_limit],
    )

    app = FastAPI(
        title=settings.app_name,
        description=(
            "100% free-tier Threat Intelligence & OSINT API. "
            "Combines IPWho/ip-api.com geolocation, Shodan InternetDB, optional AbuseIPDB, "
            "Reverse DNS (PTR), RDAP/WHOIS, async DNS record scanning, and TTL caching."
        ),
        version=settings.app_version,
        docs_url="/docs",
        redoc_url="/redoc",
    )

    app.state.limiter = limiter
    app.state.ip_service = IpService(settings)
    app.state.threat_service = ThreatService(settings)
    app.state.network_service = NetworkService(settings)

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

    @app.get("/", tags=["Root"])
    async def root() -> dict[str, str]:
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "docs": "/docs",
            "health": "/api/health",
        }

    return app


app = create_app()
