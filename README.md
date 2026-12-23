<div align="center">

# GeoTrace IP — Threat Intelligence & OSINT Platform

**A modern, 100% free-tier full-stack IP Intelligence, Threat Scoring & Network Diagnostics platform built with Next.js (App Router, TypeScript) and Python (FastAPI).**

[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?style=for-the-badge&logo=leaflet&logoColor=white)](https://leafletjs.com/)
[![Python](https://img.shields.io/badge/Python-3.12+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Pydantic](https://img.shields.io/badge/Pydantic-v2-E92063?style=for-the-badge&logo=pydantic&logoColor=white)](https://docs.pydantic.dev/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](./LICENSE)

<br />

<img src="https://skillicons.dev/icons?i=nextjs,ts,tailwind,python,fastapi,docker" alt="Tech Stack Icons" />

</div>

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | ![Next.js](https://img.shields.io/badge/Next.js_App_Router-000000?style=flat-square&logo=next.js&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white) ![Lucide](https://img.shields.io/badge/Lucide_Icons-F56565?style=flat-square&logo=lucide&logoColor=white) |
| **Backend** | ![Python](https://img.shields.io/badge/Python_3.12+-3776AB?style=flat-square&logo=python&logoColor=white) ![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white) ![Pydantic](https://img.shields.io/badge/Pydantic_v2-E92063?style=flat-square&logo=pydantic&logoColor=white) `httpx` `dnspython` `slowapi` `cachetools` |
| **OSINT / Mapping** | ![Leaflet](https://img.shields.io/badge/Leaflet_+_React--Leaflet-199900?style=flat-square&logo=leaflet&logoColor=white) ![OpenStreetMap](https://img.shields.io/badge/OpenStreetMap-7EBC6F?style=flat-square&logo=openstreetmap&logoColor=white) `IPWho` / `ip-api.com` • `Shodan InternetDB` • `AbuseIPDB (optional)` • `RDAP` |

---

## Key Features

- **Interactive Dark-Mode Cyber/SOC Radar Map:** Full-width tactical map built on free **OpenStreetMap tiles** (no API key required) styled with a dark-slate/emerald cyber radar CSS filter, smooth `flyTo` transitions, targeting crosshair ring, pulsing emerald marker, and `[20, 0]` zoom-2 fallback for `0, 0` coordinates.
- **Multi-Target Radar Arcs:** After running a **Bulk Lookup**, click **Plot All on Map** to render glowing dashed curved arcs connecting your origin IP to every valid target IP simultaneously with automatic `fitBounds` framing and a **Clear Arcs** toggle.
- **Threat Intelligence & Security Scoring:** Free **Shodan InternetDB** enrichment (`ports`, `vulns`/CVEs, `hostnames`, `cpes`, `tags`) plus optional **AbuseIPDB** abuse confidence checks (`ABUSEIPDB_API_KEY`). Computes a 0–100 `risk_score` and `Low` / `Medium` / `High` / `Critical` badge.
- **Live Network Diagnostics:** Async **Reverse DNS (PTR)** lookup, **RDAP / WHOIS** summary (network name, CIDR/handle, abuse email, registration dates, status), and async **DNS Record Scanner** (`A`, `AAAA`, `MX`, `NS`, `TXT`) for domain lookups.
- **Rate Limiting & Resilience:** `slowapi` rate limiting (default `30/minute` per client IP, returning clean JSON `429`), **IPWho -> `ip-api.com`** automatic fallback, and 1-hour `cachetools.TTLCache` across geolocation, threat, and network diagnostics.
- **Bulk Lookup & Export:** Scan up to 20 IPs or domains concurrently (`POST /api/bulk`), inspect results in a modal table, and export directly to **CSV** or **JSON**.
- **Persistent History & Swagger UI:** Recent lookups stored in `localStorage` and interactive API documentation at `/docs`.

---

## Project Structure

```text
GeoTrace-IP/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes.py            # /api/health, /api/my-ip, /api/lookup, /api/intel, /api/bulk
│   │   ├── core/
│   │   │   └── config.py            # Pydantic Settings (.env loader, ABUSEIPDB_API_KEY, RATE_LIMIT)
│   │   ├── schemas/
│   │   │   └── ip.py                # NormalizedIpData, ThreatIntelData, NetworkDiagnosticsData, FullIntelResponse
│   │   ├── services/
│   │   │   ├── ip_service.py        # IPWho / ip-api.com fetch, normalization, DNS, TTLCache
│   │   │   ├── threat_service.py    # Shodan InternetDB + optional AbuseIPDB + risk scoring + TTLCache
│   │   │   └── network_service.py   # Reverse DNS (PTR), RDAP/WHOIS, async dnspython scanner + TTLCache
│   │   └── main.py                  # FastAPI app initialization, CORS, slowapi rate limiting
│   ├── Dockerfile
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── globals.css          # Tailwind directives + Cyber/SOC Leaflet overrides
│   │   │   ├── layout.tsx           # Root layout, dark theme, suppressHydrationWarning
│   │   │   └── page.tsx             # Stacked dashboard (Map, Details, Threat Intel, Diagnostics)
│   │   ├── components/
│   │   │   ├── Header.tsx
│   │   │   ├── SearchBar.tsx
│   │   │   ├── HistoryChips.tsx
│   │   │   ├── IpMap.tsx            # OpenStreetMap Cyber Radar + multi-target curved arcs
│   │   │   ├── IpDetailsCard.tsx
│   │   │   ├── ThreatIntelPanel.tsx # Risk score bar, open ports, clickable CVE links, AbuseIPDB stats
│   │   │   ├── NetworkDiagnosticsPanel.tsx # PTR, RDAP/WHOIS, and DNS records tabs
│   │   │   ├── BulkLookupModal.tsx  # Bulk scan + "Plot All on Map" + CSV/JSON export
│   │   │   └── ErrorBanner.tsx
│   │   ├── hooks/useIpHistory.ts
│   │   ├── lib/api.ts               # Typed fetch wrapper including fetchIntel()
│   │   ├── lib/export.ts
│   │   └── types/ip.ts
│   ├── Dockerfile
│   ├── .env.example
│   └── package.json
├── docker-compose.yml
├── LICENSE
└── README.md
```

---

## Getting Started

### Option A: Run with Docker Compose

Works out of the box even without `.env` files (`required: false`):

```bash
docker compose up --build
```

- **Frontend:** `http://localhost:3000`
- **Backend API:** `http://localhost:8000`
- **Swagger UI:** `http://localhost:8000/docs`

### Option B: Run Locally

#### 1. Backend (`backend/`)

**Windows (PowerShell):**

```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
py -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

> **Tip:** Using **`uv`**?
> ```powershell
> cd backend
> uv venv
> uv pip install -r requirements.txt
> Copy-Item .env.example .env
> uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
> ```

**Linux / macOS:**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

#### 2. Frontend (`frontend/`)

In a second terminal:

```powershell
cd frontend
Copy-Item .env.example .env.local   # Linux/macOS: cp .env.example .env.local
npm install
npm run dev
```

Open **`http://localhost:3000`**.

---

## Environment Configuration

### Backend (`backend/.env`)

```env
# Optional: free API key from https://ipwho.org
# Leave blank to automatically fall back to ip-api.com (no key required)
IPWHO_API_KEY=

# Optional: free API key from https://www.abuseipdb.com/account/api
# Leave blank to skip AbuseIPDB while keeping Shodan InternetDB risk scoring
ABUSEIPDB_API_KEY=

# Allowed CORS origins for the Next.js frontend
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

# Optional rate limit per client IP (slowapi syntax)
RATE_LIMIT=30/minute
```

### Frontend (`frontend/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service status, active `provider_chain`, AbuseIPDB flag, rate limit & cache metrics |
| `GET` | `/api/my-ip` | Auto-detect and geolocate the caller's public IP address |
| `GET` | `/api/lookup?target=...` | Fast geolocation lookup for a single IPv4, IPv6, or domain name |
| `GET` | `/api/intel?target=...` | Full Threat Intelligence (InternetDB + optional AbuseIPDB) & Network Diagnostics (PTR, RDAP, DNS records) |
| `POST` | `/api/bulk` | Bulk resolve up to 20 targets (`{"targets": ["1.1.1.1", "github.com"]}`) |

---

## License & Author

Distributed under the **MIT License** — see [LICENSE](./LICENSE) for details.

- **Repository:** [nimeshimantha/GeoTrace-IP](https://github.com/nimeshimantha/GeoTrace-IP)
- **Author:** [Nimesh Imantha](https://github.com/nimeshimantha)
