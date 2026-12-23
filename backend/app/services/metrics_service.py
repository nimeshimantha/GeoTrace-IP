from prometheus_client import CONTENT_TYPE_LATEST, Counter, Histogram, generate_latest

LOOKUPS_TOTAL = Counter(
    "geotrace_lookups_total",
    "Total number of IP/domain lookups handled by GeoTrace IP",
    labelnames=("endpoint", "provider"),
)

CACHE_HITS_TOTAL = Counter(
    "geotrace_cache_hits_total",
    "Total number of cache hits across GeoTrace IP services",
    labelnames=("service",),
)

LOOKUP_DURATION_SECONDS = Histogram(
    "geotrace_lookup_duration_seconds",
    "Duration of IP/domain lookups in seconds",
    labelnames=("endpoint",),
    buckets=(0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0),
)


def render_metrics() -> tuple[bytes, str]:
    """Return Prometheus metrics payload and content type header."""
    return generate_latest(), CONTENT_TYPE_LATEST
