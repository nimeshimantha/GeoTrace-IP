<div align="center">

# GeoTrace IP — IP Intelligence & Geolocation Finder

**A modern, 100% free-tier full-stack IP Intelligence & Geolocation platform built with Next.js (App Router, TypeScript) and Python (FastAPI).**

[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?style=for-the-badge&logo=leaflet&logoColor=white)](https://leafletjs.com/)
[![Python](https://img.shields.io/badge/Python-3.12+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Pydantic](https://img.shields.io/badge/Pydantic-v2-E92063?style=for-the-badge&logo=pydantic&logoColor=white)](https://docs.pydantic.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](./LICENSE)

<br />

<img src="https://skillicons.dev/icons?i=nextjs,ts,tailwind,python,fastapi" alt="Tech Stack Icons" />

</div>

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | ![Next.js](https://img.shields.io/badge/Next.js_App_Router-000000?style=flat-square&logo=next.js&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white) ![Lucide](https://img.shields.io/badge/Lucide_Icons-F56565?style=flat-square&logo=lucide&logoColor=white) |
| **Backend** | ![Python](https://img.shields.io/badge/Python_3.12+-3776AB?style=flat-square&logo=python&logoColor=white) ![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white) ![Pydantic](https://img.shields.io/badge/Pydantic_v2-E92063?style=flat-square&logo=pydantic&logoColor=white) ![HTTPX](https://img.shields.io/badge/HTTPX_Async-2C5282?style=flat-square) `cachetools.TTLCache` |
| **APIs / Mapping** | ![Leaflet](https://img.shields.io/badge/Leaflet_+_React--Leaflet-199900?style=flat-square&logo=leaflet&logoColor=white) ![OpenStreetMap](https://img.shields.io/badge/OpenStreetMap-7EBC6F?style=flat-square&logo=openstreetmap&logoColor=white) `IPWho (ipwho.org)` + `ip-api.com` fallback |

---

## Key Features

- **Interactive Dark-Mode Cyber/SOC Radar Map:** Full-width tactical map built on free **OpenStreetMap tiles** (no API key required) styled with a dark-slate/emerald cyber radar CSS filter, smooth `flyTo` transitions, targeting crosshair ring, pulsing emerald marker, and world-map fallback for `0, 0` coordinates.
- **Single IP / Domain Lookup:** Supports IPv4, IPv6, and domain names with automatic DNS resolution via Python's `socket` and validation via `ipaddress`.
- **Auto-Detect My IP:** Reads proxy headers (`X-Forwarded-For`, `X-Real-IP`) or client host, and automatically resolves your public egress IP when running locally.
- **Bulk Lookup (Up to 20 Targets):** Concurrent batch resolution (`POST /api/bulk`) with a clean results table and one-click client-side **CSV** and **JSON** export.
- **Free-Tier API Resilience:** Uses **IPWho (`ipwho.org`)** when `IPWHO_API_KEY` is configured and automatically falls back to **`ip-api.com`** (no key required) when missing, failing, or returning incomplete data.
- **In-Memory TTL Caching:** Protects free-tier API quotas with a 1-hour `cachetools.TTLCache` (`CACHE_TTL_SECONDS=3600`).
- **Persistent Search History:** Clickable recent lookup chips stored client-side in `localStorage`.
- **Interactive API Documentation:** Built-in FastAPI Swagger UI available at `/docs`.

---

## Project Structure

```text
GeoTrace-IP/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes.py          # GET /api/health, /api/my-ip, /api/lookup, POST /api/bulk
│   │   ├── core/
│   │   │   └── config.py          # Pydantic Settings (.env loader)
│   │   ├── schemas/
│   │   │   └── ip.py              # NormalizedIpData, BulkLookupRequest, ErrorResponse
│   │   ├── services/
│   │   │   └── ip_service.py      # IPWho / ip-api.com fetch, normalization, DNS, TTLCache
│   │   └── main.py                # FastAPI app initialization, CORS, error handlers
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── globals.css        # Tailwind directives + Cyber/SOC Leaflet overrides
│   │   │   ├── layout.tsx         # Root layout, dark theme, metadata
│   │   │   └── page.tsx           # Stacked dashboard (full-width map + details card)
│   │   ├── components/            # Header, SearchBar, HistoryChips, IpMap, IpDetailsCard, BulkLookupModal, ErrorBanner
│   │   ├── hooks/
│   │   │   └── useIpHistory.ts    # Client-side localStorage search history hook
│   │   ├── lib/
│   │   │   ├── api.ts             # Typed fetch wrapper for NEXT_PUBLIC_API_URL
│   │   │   └── export.ts          # Client-side CSV & JSON download utilities
│   │   └── types/
│   │       └── ip.ts              # TypeScript interfaces matching Pydantic schemas
│   ├── .env.example
│   └── package.json
├── LICENSE
└── README.md
```

---

## Getting Started

### 1. Backend Setup (`backend/`)

#### Windows (PowerShell)

```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
py -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

> **Tip:** Using **`uv`**? You can create and sync even faster:
> ```powershell
> cd backend
> uv venv
> uv pip install -r requirements.txt
> Copy-Item .env.example .env
> uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
> ```

#### Linux / macOS

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- **API Base URL:** `http://localhost:8000`
- **Swagger UI:** `http://localhost:8000/docs`
- **Health Check:** `http://localhost:8000/api/health`

### 2. Frontend Setup (`frontend/`)

Open a second terminal:

#### Windows (PowerShell)

```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```

#### Linux / macOS

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open **`http://localhost:3000`** in your browser.

---

## Environment Configuration

### Backend (`backend/.env`)

```env
# Optional: free API key from https://ipwho.org
# Leave blank to automatically fall back to ip-api.com (no key required)
IPWHO_API_KEY=

# Allowed CORS origins for the Next.js frontend
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

### Frontend (`frontend/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health status, active provider (`ipwho` / `ip-api`), and cache usage |
| `GET` | `/api/my-ip` | Auto-detect and geolocate the caller's public IP address |
| `GET` | `/api/lookup?target=...` | Lookup a single IPv4 address, IPv6 address, or domain name |
| `POST` | `/api/bulk` | Bulk resolve up to 20 targets (`{"targets": ["1.1.1.1", "github.com"]}`) |

---

## License & Author

Distributed under the **MIT License** — see [LICENSE](./LICENSE) for details.

- **Repository:** [nimeshimantha/GeoTrace-IP](https://github.com/nimeshimantha/GeoTrace-IP)
- **Author:** [Nimesh Imantha](https://github.com/nimeshimantha)
