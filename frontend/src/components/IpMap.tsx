"use client";

import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import type { NormalizedIpData } from "@/types/ip";

interface IpMapProps {
  data: NormalizedIpData;
}

function MapFlyController({ lat, lon }: { lat: number; lon: number }) {
  const map = useMap();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 100);

    const handleResize = () => {
      map.invalidateSize();
    };

    window.addEventListener("resize", handleResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", handleResize);
    };
  }, [map]);

  useEffect(() => {
    map.flyTo([lat, lon], 10, {
      duration: 1.4,
      easeLinearity: 0.25,
    });
  }, [map, lat, lon]);

  return null;
}

export function IpMap({ data }: IpMapProps) {
  const markerIcon = useMemo(
    () =>
      L.divIcon({
        className: "geotrace-custom-div-icon",
        html: `<div class="geotrace-marker"><span class="geotrace-marker-ring"></span><span class="geotrace-marker-dot"></span></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14],
      }),
    []
  );

  const locationLabel =
    [data.city, data.region, data.country].filter(Boolean).join(", ") ||
    "Approximate Location";

  return (
    <div className="relative h-[460px] w-full overflow-hidden rounded-2xl border border-slate-800/90 bg-cyber-card shadow-xl">
      <div className="pointer-events-none absolute left-3 top-3 z-[400] flex items-center gap-2 rounded-lg border border-slate-800/90 bg-cyber-bg/85 px-3 py-1.5 text-xs backdrop-blur">
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        <span className="font-mono text-slate-200">
          {data.latitude.toFixed(4)}, {data.longitude.toFixed(4)}
        </span>
      </div>

      <MapContainer
        center={[data.latitude, data.longitude]}
        zoom={10}
        scrollWheelZoom={true}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <MapFlyController lat={data.latitude} lon={data.longitude} />
        <Marker position={[data.latitude, data.longitude]} icon={markerIcon}>
          <Popup>
            <div className="space-y-1 text-xs">
              <p className="font-mono text-sm font-semibold text-emerald-300">
                {data.ip}
              </p>
              <p className="text-slate-200">{locationLabel}</p>
              {data.isp && <p className="text-slate-400">{data.isp}</p>}
            </div>
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}
