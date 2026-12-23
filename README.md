<div align="center">

# GeoTrace IP — SOC & Threat Intelligence Platform

**An industrial, 100% free-tier full-stack IP Intelligence, Watchlist Alerting, Mini-SIEM Log Analyzer & Threat Diagnostics platform built with Next.js (App Router, TypeScript) and Python (FastAPI).**

[![CI](https://github.com/nimeshimantha/GeoTrace-IP/actions/workflows/ci.yml/badge.svg)](https://github.com/nimeshimantha/GeoTrace-IP/actions/workflows/ci.yml)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?style=for-the-badge&logo=leaflet&logoColor=white)](https://leafletjs.com/)
[![Python](https://img.shields.io/badge/Python-3.12+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](./LICENSE)

<br />

<img src="https://skillicons.dev/icons?i=nextjs,ts,tailwind,python,fastapi,docker" alt="Tech Stack Icons" />

</div>

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js (App Router), TypeScript, Tailwind CSS, Lucide Icons, Leaflet + React-Leaflet |
| **Backend** | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy (SQLite / PostgreSQL-ready), APScheduler, `httpx`, `dnspython`, `slowapi`, `prometheus-client` |
| **Caching** | Redis (`redis.asyncio` when `REDIS_URL` is set) with seamless automatic fallback to `cachetools.TTLCache` |
| **OSINT / Mapping** | Free **OpenStreetMap** Cyber/SOC Radar tiles • `IPWho` / `ip-api.com` • `Shodan InternetDB` • `AbuseIPDB (optional)` • `RDAP` |

---

## Key Features

- **Interactive Cyber/SOC Radar Map:** Full-width dark-emerald OpenStreetMap tactical map (no API key required) with `flyTo` transitions, pulsing markers, `[20, 0]` zoom-2 fallback for `0, 0` coordinates, and **multi-target dashed curved radar arcs** with `fitBounds`.
- **Threat Intelligence & Risk Scoring:** Free **Shodan InternetDB** (`ports`, `vulns`/CVEs, `hostnames`, `cpes`, `tags`) + optional **AbuseIPDB** abuse confidence checks, computing a 0–100 `risk_score` and `Low` / `Medium` / `High` / `Critical` badge.
- **Live Network Diagnostics:** Async Reverse DNS (`PTR`), **RDAP / WHOIS** registration & abuse email lookup, and async **DNS Record Scanner** (`A`, `AAAA`, `MX`, `NS`, `TXT`) for domain targets.
- **Watchlist, Change Detection & Webhook Alerting:** Zero-config SQLite persistence (PostgreSQL-ready via `DATABASE_URL`), periodic `APScheduler` re-scans, change detection for **new open ports**, **new CVEs**, and **risk threshold crossings**, plus Discord/Slack/generic webhook delivery.
- **Log File Analyzer (Mini-SIEM):** Upload `.log`, `.txt`, or `.csv` files (Nginx/Apache/Firewall, up to 5 MB) or load a built-in sample attack log to detect brute-force/scanner patterns, enrich the top 20 public IPs, and plot attackers directly onto the radar map.
- **STIX 2.1 Threat Bundle Export:** Export any target as a valid **STIX 2.1 JSON bundle** (`indicator`, `observed-data`, `ipv4-addr`/`ipv6-addr`, and `note`) for Splunk, Microsoft Sentinel, or MISP.
- **Observability & Hardening:** `slowapi` rate limiting (clean JSON `429`), Redis-ready cache abstraction, and Prometheus metrics at `GET /metrics`.
- **Automated Testing & CI:** `pytest` backend suite and GitHub Actions CI pipeline for both `backend/` and `frontend/`.

---

## Getting Started

### Option A: Docker Compose

```bash
docker compose up --build
```

To also start the optional Redis cache container:

```bash
docker compose --profile redis up --build
```

### Option B: Run Locally

#### Backend (`backend/`)

```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
py -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

#### Frontend (`frontend/`)

```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```

Open **`http://localhost:3000`** for the dashboard, **`http://localhost:8000/docs`** for Swagger UI, and **`http://localhost:8000/metrics`** for Prometheus metrics.

---

## Environment Configuration

### Backend (`backend/.env`)

```env
# Optional external API keys
IPWHO_API_KEY=
ABUSEIPDB_API_KEY=

# Security & CORS
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
RATE_LIMIT=30/minute

# Phase 1: Watchlist persistence & webhook alerting
DATABASE_URL=sqlite:///./geotrace.db
WATCHLIST_INTERVAL_MINUTES=60
ALERT_WEBHOOK_URL=

# Phase 3: Optional Redis cache (falls back to in-memory TTLCache)
REDIS_URL=
```

### Frontend (`frontend/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service status, `provider_chain`, cache backend & rate-limit info |
| `GET` | `/metrics` | Prometheus metrics (`geotrace_lookups_total`, cache hits, latency) |
| `GET` | `/api/my-ip` | Auto-detect and geolocate the caller's public IP |
| `GET` | `/api/lookup?target=...` | Fast geolocation lookup for a single IPv4/IPv6 or domain |
| `GET` | `/api/intel?target=...` | Full Threat Intel + Network Diagnostics payload |
| `GET` | `/api/intel/stix?target=...` | Export a valid **STIX 2.1 JSON** threat intelligence bundle |
| `POST` | `/api/bulk` | Bulk resolve up to 20 targets concurrently |
| `POST` | `/api/logs/analyze` | Parse `.log`/`.txt`/`.csv` (max 5 MB) & enrich top 20 public IPs |
| `GET` | `/api/watchlist` | List all watched IPs/domains |
| `POST` | `/api/watchlist` | Add a new watchlist target with threshold & optional webhook |
| `DELETE` | `/api/watchlist/{item_id}` | Remove a watchlist target |
| `POST` | `/api/watchlist/{item_id}/scan` | Trigger an immediate rescan & change check |
| `GET` | `/api/alerts` | List recent threat change alerts |

---

## Testing

```powershell
cd backend
py -m pytest -v
```

---

## License & Author

Distributed under the **MIT License** — see [LICENSE](./LICENSE) for details.

- **Repository:** [nimeshimantha/GeoTrace-IP](https://github.com/nimeshimantha/GeoTrace-IP)
- **Author:** [Nimesh Imantha](https://github.com/nimeshimantha)
