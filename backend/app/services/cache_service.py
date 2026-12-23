import asyncio
import json
from typing import Optional

from cachetools import TTLCache
from redis.asyncio import Redis

from app.core.config import Settings


class CacheService:
    """Async cache wrapper supporting Redis with seamless in-memory TTLCache fallback."""

    def __init__(self, settings: Settings, namespace: str = "geotrace") -> None:
        self.settings = settings
        self.namespace = namespace
        self._memory: TTLCache[str, str] = TTLCache(
            maxsize=settings.cache_max_size,
            ttl=settings.cache_ttl_seconds,
        )
        self._lock = asyncio.Lock()
        self._redis: Optional[Redis] = None
        self._redis_disabled = not bool(settings.redis_url.strip())

    @property
    def backend_name(self) -> str:
        if self._redis is not None and not self._redis_disabled:
            return "redis"
        return "memory"

    @property
    def size(self) -> int:
        return len(self._memory)

    def _full_key(self, key: str) -> str:
        return f"{self.namespace}:{key}"

    async def _get_redis(self) -> Optional[Redis]:
        if self._redis_disabled:
            return None
        if self._redis is None:
            try:
                client = Redis.from_url(
                    self.settings.redis_url.strip(),
                    decode_responses=True,
                    socket_connect_timeout=1.5,
                    socket_timeout=1.5,
                )
                await client.ping()
                self._redis = client
            except Exception:
                self._redis_disabled = True
                return None
        return self._redis

    async def get_json(self, key: str) -> Optional[dict[str, object]]:
        full_key = self._full_key(key)
        redis_client = await self._get_redis()
        if redis_client is not None:
            try:
                raw = await redis_client.get(full_key)
                if raw:
                    parsed = json.loads(raw)
                    return parsed if isinstance(parsed, dict) else None
                return None
            except Exception:
                self._redis_disabled = True

        async with self._lock:
            raw = self._memory.get(full_key)
        if not raw:
            return None
        try:
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, dict) else None
        except ValueError:
            return None

    async def set_json(self, key: str, value: dict[str, object]) -> None:
        full_key = self._full_key(key)
        payload = json.dumps(value)

        redis_client = await self._get_redis()
        if redis_client is not None:
            try:
                await redis_client.setex(full_key, self.settings.cache_ttl_seconds, payload)
                return
            except Exception:
                self._redis_disabled = True

        async with self._lock:
            self._memory[full_key] = payload
