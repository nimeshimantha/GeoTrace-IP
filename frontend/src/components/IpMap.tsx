"use client";

import { useEffect, useMemo } from "react";
import L from "leaflet";
import { X } from "lucide-react";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import type { NormalizedIpData } from "@/types/ip";

export interface MapOrigin {
  lat: number;
  lon: number;
  label: string;
}

interface IpMapProps {
  data: NormalizedIpData;
  origin?: MapOrigin | null;
  targets?: NormalizedIpData[];
  onClearArcs?: () => void;
}

function isZeroCoords(lat: number, lon: number): boolean {
  return lat === 0 && lon === 0;
}

/**
 * Generates smooth curved arc coordinates between two lat/lon points
 * using a quadratic Bezier curve with a latitude/longitude offset.
 */
function buildCurvedArc(
  start: [number, number],
  end: [number, number],
  segments = 36
): [number, number][] {
  const [lat1, lon1] = start;
  const [lat2, lon2] = end;
  const dx = lon2 - lon1;
  const dy = lat2 - lat1;
  const dist = Math.hypot(dx, dy);

  if (dist < 0.05) {
    return [start, end];
  }

  // Arc height proportional to distance, capped so global arcs stay legible.
  const arcOffset = Math.min(Math.max(dist * 0.22, 2.5), 22);
  const midLat = (lat1 + lat2) / 2;
  const midLon = (lon1 + lon2) / 2;

  // Bias arc upward (northward) for a natural radar-arc silhouette.
  const controlLat = Math.max(-80, Math.min(80, midLat + arcOffset));
  const controlLon = midLon;

  const points: [number, number][] = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const inv = 1 - t;
    const lat = inv * inv * lat1 + 2 * inv * t * controlLat + t * t * lat2;
    const lon = inv * inv * lon1 + 2 * inv * t * controlLon + t * t * lon2;
    points.push([lat, lon]);
  }
  return points;
}

function MapViewportController({
  lat,
  lon,
  isFallback,
  fitPoints,
}: {
  lat: number;
  lon: number;
  isFallback: boolean;
  fitPoints: [number, number][];
}) {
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
    if (fitPoints.length >= 2) {
      const bounds = L.latLngBounds(fitPoints);
      map.fitBounds(bounds, {
        padding: [48, 48],
        maxZoom: 8,
        animate: true,
        duration: 1.1,
      });
      return;
    }

    if (isFallback) {
      map.flyTo([20, 0], 2, {
        duration: 1.1,
        easeLinearity: 0.25,
      });
      return;
    }

    map.flyTo([lat, lon], 10, {
      duration: 1.4,
      easeLinearity: 0.25,
    });
  }, [map, lat, lon, isFallback, fitPoints]);

  return null;
}

export function IpMap({
  data,
  origin = null,
  targets = [],
  onClearArcs,
}: IpMapProps) {
  const validTargets = useMemo(
    () => targets.filter((item) => !isZeroCoords(item.latitude, item.longitude)),
    [targets]
  );

  const isMultiMode = validTargets.length > 0;
  const fallbackToWorld = !isMultiMode && isZeroCoords(data.latitude, data.longitude);

  const targetMarkerIcon = useMemo(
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

  const originMarkerIcon = useMemo(
    () =>
      L.divIcon({
        className: "geotrace-custom-div-icon",
        html: `<div class="geotrace-marker"><span class="geotrace-marker-ring" style="border-color: rgba(56, 189, 248, 0.85); background: rgba(56, 189, 248, 0.22);"></span><span class="geotrace-marker-dot" style="background: #38bdf8; box-shadow: 0 0 14px rgba(56, 189, 248, 0.95);"></span></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14],
      }),
    []
  );

  const originPoint: [number, number] | null =
    origin && !isZeroCoords(origin.lat, origin.lon) ? [origin.lat, origin.lon] : null;

  const fitPoints = useMemo<[number, number][]>(() => {
    if (!isMultiMode) return [];
    const pts: [number, number][] = validTargets.map((t) => [t.latitude, t.longitude]);
    if (originPoint) pts.push(originPoint);
    return pts;
  }, [isMultiMode, validTargets, originPoint]);

  const arcs = useMemo(() => {
    if (!isMultiMode || !originPoint) return [];
    return validTargets.map((target) => ({
      id: `${target.ip}-${target.query}`,
      positions: buildCurvedArc(originPoint, [target.latitude, target.longitude]),
    }));
  }, [isMultiMode, originPoint, validTargets]);

  const locationLabel =
    [data.city, data.region, data.country].filter(Boolean).join(", ") ||
    "Approximate Location";

  const initialCenter: [number, number] = fallbackToWorld
    ? [20, 0]
    : [data.latitude, data.longitude];

  return (
    <div className="relative h-[460px] w-full overflow-hidden rounded-2xl border border-slate-800/90 bg-cyber-card shadow-xl">
      {/* Coordinates / Multi-target overlay badge */}
      <div className="pointer-events-none absolute left-3 top-3 z-[400] flex items-center gap-2 rounded-lg border border-slate-800/90 bg-cyber-bg/85 px-3 py-1.5 text-xs backdrop-blur">
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        {isMultiMode ? (
          <span className="font-mono text-emerald-300">
            Radar Arcs: {validTargets.length} target{validTargets.length === 1 ? "" : "s"}
          </span>
        ) : fallbackToWorld ? (
          <span className="font-mono text-slate-300">
            Global view (exact coords unavailable)
          </span>
        ) : (
          <span className="font-mono text-slate-200">
            {data.latitude.toFixed(4)}, {data.longitude.toFixed(4)}
          </span>
        )}
      </div>

      {/* Clear Arcs button when plotting bulk results */}
      {isMultiMode && onClearArcs && (
        <button
          type="button"
          onClick={onClearArcs}
          className="absolute right-3 top-3 z-[400] inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-cyber-bg/90 px-3 py-1.5 text-xs font-medium text-emerald-300 shadow-lg backdrop-blur transition hover:border-emerald-400 hover:bg-emerald-500/20"
        >
          <X className="h-3.5 w-3.5" />
          <span>Clear Arcs</span>
        </button>
      )}

      <MapContainer
        center={initialCenter}
        zoom={fallbackToWorld ? 2 : 10}
        scrollWheelZoom={true}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        <MapViewportController
          lat={data.latitude}
          lon={data.longitude}
          isFallback={fallbackToWorld}
          fitPoints={fitPoints}
        />

        {isMultiMode ? (
          <>
            {arcs.map((arc) => (
              <Polyline
                key={arc.id}
                positions={arc.positions}
                pathOptions={{
                  color: "#34d399",
                  weight: 2,
                  opacity: 0.8,
                  dashArray: "6 6",
                }}
              />
            ))}

            {originPoint && origin && (
              <Marker position={originPoint} icon={originMarkerIcon}>
                <Popup>
                  <div className="space-y-1 text-xs">
                    <p className="font-mono text-sm font-semibold text-sky-300">
                      Origin: {origin.label}
                    </p>
                    <p className="text-slate-300">
                      {origin.lat.toFixed(4)}, {origin.lon.toFixed(4)}
                    </p>
                  </div>
                </Popup>
              </Marker>
            )}

            {validTargets.map((target) => {
              const targetLocation =
                [target.city, target.region, target.country]
                  .filter(Boolean)
                  .join(", ") || "Approximate Location";
              return (
                <Marker
                  key={`${target.ip}-${target.query}`}
                  position={[target.latitude, target.longitude]}
                  icon={targetMarkerIcon}
                >
                  <Popup>
                    <div className="space-y-1 text-xs">
                      <p className="font-mono text-sm font-semibold text-emerald-300">
                        {target.ip}
                      </p>
                      {target.resolved_from_domain && target.query !== target.ip && (
                        <p className="font-mono text-[11px] text-slate-400">
                          {target.query}
                        </p>
                      )}
                      <p className="text-slate-200">{targetLocation}</p>
                      {target.isp && <p className="text-slate-400">{target.isp}</p>}
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </>
        ) : (
          !fallbackToWorld && (
            <Marker position={[data.latitude, data.longitude]} icon={targetMarkerIcon}>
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
          )
        )}
      </MapContainer>
    </div>
  );
}
