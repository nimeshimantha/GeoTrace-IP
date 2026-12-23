# GeoTrace IP — IP Intelligence & Geolocation Finder

A production-ready, 100% free-tier **IP Intelligence & Geolocation** web application built as a clean monorepo with a **FastAPI (Python 3.12+)** backend and a **Next.js (App Router, TypeScript)** frontend.

## Features

- **Single IP / Domain Lookup:** Supports IPv4, IPv6, and domain names (with DNS resolution via `socket`).
- **Auto-Detect My IP:** Inspects `X-Forwarded-For` / `X-Real-IP` / client host and automatically resolves the public egress IP when running locally.
- **Bulk Lookup (up to 20 targets):** Concurrent batch resolution (`POST /api/bulk`) with client-side CSV and JSON export.
- **Free-Tier API Resilience:** Uses **IPWho (`ipwho.org`)** when `IPWHO_API_KEY` is configured and automatically falls back to **`ip-api.com`** (no API key required).
- **TTL Caching:** In-memory `cachetools.TTLCache` (1-hour default expiry) to protect free-tier quotas.
- **Interactive Dark Map:** `leaflet` + `react-leaflet` with CartoDB Dark Matter tiles, animated `flyTo` transitions, and a custom pulsing emerald marker.
- **Persistent History:** Recent lookups saved in `localStorage` as clickable chips.
- **Interactive API Docs:** Built-in FastAPI Swagger UI at `http://localhost:8000/docs`.

## Project Structure

```text
GeoTrace-IP/
├── backend/
│   ├── app/
│   │   ├── api/routes.py          # GET /api/lookup, GET /api/my-ip, POST /api/bulk, GET /api/health
│   │   ├── core/config.py         # Pydantic Settings (.env loader)
│   │   ├── schemas/ip.py          # NormalizedIpData, BulkLookupRequest, ErrorResponse
│   │   ├── services/ip_service.py # IPWho / ip-api.com fetch, normalization, DNS, TTLCache
│   │   └── main.py                # FastAPI app, CORS, exception handlers
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── app/                   # layout.tsx, globals.css, page.tsx
│   │   ├── components/            # Header, SearchBar, BulkLookupModal, HistoryChips, IpDetailsCard, IpMap, ErrorBanner
│   │   ├── hooks/useIpHistory.ts  # localStorage history hook
│   │   ├── lib/                   # api.ts, export.ts
│   │   └── types/ip.ts            # TypeScript interfaces
│   ├── .env.example
│   └── package.json
└── README.md
```

## Quick Start

### 1. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment:
- **Windows (PowerShell):** `.venv\Scripts\Activate.ps1`
- **macOS / Linux:** `source .venv/bin/activate`

Install dependencies and configure `.env`:

```bash
pip install -r requirements.txt
cp .env.example .env   # On Windows PowerShell: Copy-Item .env.example .env
```

*(Optional)* Set `IPWHO_API_KEY` in `backend/.env` if you have a free key from `https://ipwho.org`. Leave it blank to use `ip-api.com` automatically.

Start the API server:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- API base URL: `http://localhost:8000`
- Swagger UI: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/api/health`

### 2. Frontend (Next.js)

In a second terminal:

```bash
cd frontend
cp .env.example .env.local   # On Windows PowerShell: Copy-Item .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

## Environment Variables

### Backend (`backend/.env`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `IPWHO_API_KEY` | `""` | Optional IPWho API key. If empty or failing, falls back to `ip-api.com`. |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated CORS origins (also accepts `CORS_ORIGINS`). |
| `CACHE_TTL_SECONDS` | `3600` | In-memory cache TTL in seconds. |
| `CACHE_MAX_SIZE` | `1024` | Maximum cached IP entries. |
| `REQUEST_TIMEOUT_SECONDS` | `10.0` | Upstream HTTP request timeout. |

### Frontend (`frontend/.env.local`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Base URL of the FastAPI backend. |

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service status, active provider, and cache metrics |
| `GET` | `/api/lookup?target=1.1.1.1` | Lookup a single IPv4, IPv6, or domain name |
| `GET` | `/api/my-ip` | Detect and geolocate the caller's public IP |
| `POST` | `/api/bulk` | Bulk lookup up to 20 targets (`{"targets": ["1.1.1.1", "github.com"]}`) |

## Production Build

```bash
cd frontend
npm run build
npm run start
```
