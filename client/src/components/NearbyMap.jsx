import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { formatDate, formatINR } from '../utils/format';

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildHackathonPopup(h) {
  const detailUrl = `/hackathons/${encodeURIComponent(h.slug || h._id)}`;
  const prize = h.prizePoolAmount > 0 ? formatINR(h.prizePoolAmount) : h.prizePoolDisplay || 'Refer Official';
  const locStr = [h.location?.city, h.location?.state].filter(Boolean).join(', ') || 'India';
  const dateStr = formatDate(h.eventStartDate);
  const regUrl = /^https?:\/\/.+/i.test(h.officialRegistrationUrl || '') ? h.officialRegistrationUrl : '';

  return `
    <div style="font-size:12px;min-width:210px;max-width:250px;line-height:1.45">
      <a href="${detailUrl}" style="display:block;font-weight:800;font-size:13px;color:#398BFF;text-decoration:none;margin-bottom:4px">
        ${escapeHtml(h.title)}
      </a>
      <div style="color:#94A3B8;font-size:11px">${escapeHtml(h.organizerName || 'Organizer')}</div>
      <div style="color:#CBD5E1;font-size:11px;margin-top:2px">${escapeHtml(locStr)} • ${escapeHtml(dateStr)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;padding-top:6px;border-top:1px solid #293047">
        <span style="color:#F8FAFC;font-weight:700">${escapeHtml(prize)}</span>
        ${h.distanceKm != null ? `<span style="color:#22C55E;font-weight:700">${h.distanceKm} km</span>` : ''}
      </div>
      ${
        regUrl
          ? `<a href="${escapeHtml(regUrl)}" target="_blank" rel="noopener noreferrer"
               style="display:block;margin-top:8px;text-align:center;padding:6px 10px;border-radius:8px;background:linear-gradient(90deg,#7049F5,#398BFF);color:#FFFFFF;font-weight:700;font-size:11px;text-decoration:none">
               Register Now ↗
             </a>`
          : ''
      }
    </div>
  `;
}

const LAYER_MODES = [
  { id: 'satellite', label: 'Satellite' },
  { id: 'hybrid', label: 'Hybrid' },
  { id: 'dark', label: 'Dark' },
  { id: 'street', label: 'Street' },
];

export default function NearbyMap({ userLocation, hackathons = [], heightClass = 'h-80' }) {
  const wrapperRef = useRef(null);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerGroupRef = useRef(null);
  const activeBaseRef = useRef(null);
  const activeLabelRef = useRef(null);
  const lastCenterRef = useRef('');

  const [tilesLoading, setTilesLoading] = useState(true);
  const [layerMode, setLayerMode] = useState('satellite');
  const [isClusteredZoom, setIsClusteredZoom] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const initialLat = userLocation?.lat ?? 20.5937;
    const initialLng = userLocation?.lng ?? 78.9629;
    const initialZoom = userLocation?.lat != null ? 11 : 5;

    const map = L.map(mapContainerRef.current, {
      center: [initialLat, initialLng],
      zoom: initialZoom,
      minZoom: 5,
      maxZoom: 19,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      touchZoom: true,
      zoomControl: true,
    });

    markerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    map.on('zoomend', () => {
      setIsClusteredZoom(map.getZoom() < 9);
    });

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markerGroupRef.current = null;
      activeBaseRef.current = null;
      activeLabelRef.current = null;
    };
  }, []);

  // Switch tile layers without losing current map center or zoom
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (activeBaseRef.current) {
      map.removeLayer(activeBaseRef.current);
      activeBaseRef.current = null;
    }
    if (activeLabelRef.current) {
      map.removeLayer(activeLabelRef.current);
      activeLabelRef.current = null;
    }

    const tilePane = map.getPane('tilePane');
    if (tilePane) {
      tilePane.classList.toggle('hs-dark-tiles', layerMode === 'dark');
    }

    const mapTilerKey = import.meta.env.VITE_MAPTILER_API_KEY;
    let baseLayer;
    let labelLayer = null;

    if (layerMode === 'satellite' || layerMode === 'hybrid') {
      if (mapTilerKey) {
        baseLayer = L.tileLayer(
          `https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=${encodeURIComponent(mapTilerKey)}`,
          {
            attribution: '&copy; MapTiler &copy; OpenStreetMap contributors',
            maxZoom: 19,
            maxNativeZoom: 19,
            minZoom: 5,
          }
        );
      } else {
        baseLayer = L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          {
            attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
            maxZoom: 19,
            maxNativeZoom: 19,
            minZoom: 5,
          }
        );
      }
      if (layerMode === 'hybrid') {
        labelLayer = L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
          {
            maxZoom: 19,
            maxNativeZoom: 19,
            minZoom: 5,
            pane: 'overlayPane',
          }
        );
      }
    } else {
      baseLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
        maxNativeZoom: 19,
        minZoom: 5,
      });
    }

    baseLayer.on('loading', () => setTilesLoading(true));
    baseLayer.on('load', () => setTilesLoading(false));
    baseLayer.on('tileerror', () => setTilesLoading(false));

    baseLayer.addTo(map);
    activeBaseRef.current = baseLayer;
    if (labelLayer) {
      labelLayer.addTo(map);
      activeLabelRef.current = labelLayer;
    }
  }, [layerMode]);

  // Update markers & flyTo smoothly when userLocation or hackathons change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = markerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds = [];

    if (userLocation?.lat != null && userLocation?.lng != null) {
      const userMarker = L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 9,
        fillColor: '#398BFF',
        color: '#F8FAFC',
        weight: 3,
        opacity: 1,
        fillOpacity: 1,
      }).bindPopup(
        `<div style="font-size:12px"><strong>College / Selected Location</strong><br/><span style="color:#94A3B8">${
          userLocation.city
            ? escapeHtml(`${userLocation.city}${userLocation.state ? ', ' + userLocation.state : ''}`)
            : 'Detected coordinates'
        }</span></div>`
      );
      userMarker.addTo(group);
      bounds.push([userLocation.lat, userLocation.lng]);
    }

    const validEvents = hackathons.filter((h) => h.location?.lat != null && h.location?.lng != null);
    const shouldCluster = validEvents.length > 10 && isClusteredZoom;

    if (shouldCluster) {
      const buckets = new Map();
      for (const h of validEvents) {
        const key = `${Number(h.location.lat).toFixed(1)},${Number(h.location.lng).toFixed(1)}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(h);
      }

      for (const groupItems of buckets.values()) {
        if (groupItems.length === 1) {
          const h = groupItems[0];
          L.circleMarker([h.location.lat, h.location.lng], {
            radius: 8,
            fillColor: '#7049F5',
            color: '#F8FAFC',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.92,
          })
            .bindPopup(buildHackathonPopup(h))
            .addTo(group);
          bounds.push([h.location.lat, h.location.lng]);
        } else {
          const avgLat = groupItems.reduce((s, x) => s + x.location.lat, 0) / groupItems.length;
          const avgLng = groupItems.reduce((s, x) => s + x.location.lng, 0) / groupItems.length;
          const icon = L.divIcon({
            className: 'hs-cluster-marker',
            html: `<div style="width:32px;height:32px;border-radius:9999px;background:linear-gradient(135deg,#7049F5,#398BFF);border:2px solid #F8FAFC;color:#fff;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(112,73,245,0.45)">${groupItems.length}</div>`,
            iconSize: [32, 32],
            iconAnchor: [16, 16],
          });
          const clusterMarker = L.marker([avgLat, avgLng], { icon });
          clusterMarker.on('click', () => {
            map.flyTo([avgLat, avgLng], Math.min(16, map.getZoom() + 3), { duration: 0.6 });
          });
          clusterMarker.addTo(group);
          bounds.push([avgLat, avgLng]);
        }
      }
    } else {
      for (const h of validEvents) {
        L.circleMarker([h.location.lat, h.location.lng], {
          radius: 8,
          fillColor: '#7049F5',
          color: '#F8FAFC',
          weight: 2,
          opacity: 1,
          fillOpacity: 0.92,
        })
          .bindPopup(buildHackathonPopup(h))
          .addTo(group);
        bounds.push([h.location.lat, h.location.lng]);
      }
    }

    const locKey =
      userLocation?.lat != null && userLocation?.lng != null
        ? `${Number(userLocation.lat).toFixed(4)},${Number(userLocation.lng).toFixed(4)}`
        : '';

    if (locKey && locKey !== lastCenterRef.current) {
      lastCenterRef.current = locKey;
      map.flyTo([userLocation.lat, userLocation.lng], 11, { duration: 0.9 });
    } else if (!locKey && bounds.length > 1) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 12 });
    } else if (bounds.length === 1) {
      map.flyTo(bounds[0], 11, { duration: 0.7 });
    }
  }, [userLocation, hackathons, isClusteredZoom]);

  const handleLocateCollege = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (userLocation?.lat != null && userLocation?.lng != null) {
      map.flyTo([userLocation.lat, userLocation.lng], 16, { duration: 1.0 });
    }
  };

  const handleFitNearbyEvents = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const pts = [];
    if (userLocation?.lat != null && userLocation?.lng != null) {
      pts.push([userLocation.lat, userLocation.lng]);
    }
    for (const h of hackathons) {
      if (h.location?.lat != null && h.location?.lng != null) {
        pts.push([h.location.lat, h.location.lng]);
      }
    }
    if (pts.length > 1) {
      map.fitBounds(pts, { padding: [48, 48], maxZoom: 14 });
    } else if (pts.length === 1) {
      map.flyTo(pts[0], 14, { duration: 0.7 });
    }
  };

  const handleToggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    } else if (el.requestFullscreen) {
      await el.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      setIsFullscreen((v) => !v);
    }
    setTimeout(() => mapInstanceRef.current?.invalidateSize(), 200);
  };

  const hasAnyMarkers =
    (userLocation?.lat != null && userLocation?.lng != null) ||
    hackathons.some((h) => h.location?.lat != null && h.location?.lng != null);

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full overflow-hidden rounded-2xl border border-[#293047] bg-[#111827] shadow-lg ${
        isFullscreen ? 'fixed inset-0 z-[80] h-screen rounded-none' : heightClass
      }`}
    >
      <div ref={mapContainerRef} className="h-full w-full" />

      {/* Layer Switcher + Action Controls */}
      <div className="absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#293047] bg-[#090D18]/90 p-1 shadow backdrop-blur">
          {LAYER_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setLayerMode(m.id)}
              className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                layerMode === m.id
                  ? 'bg-gradient-to-r from-[#7049F5] to-[#398BFF] text-white'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {userLocation?.lat != null && (
            <button
              type="button"
              onClick={handleLocateCollege}
              title="Zoom to campus / building level"
              className="rounded-lg border border-[#293047] bg-[#090D18]/90 px-2.5 py-1 text-[11px] font-bold text-[#398BFF] shadow backdrop-blur transition hover:border-[#398BFF] hover:bg-[#171E30]"
            >
              Locate My College
            </button>
          )}
          {hackathons.length > 0 && (
            <button
              type="button"
              onClick={handleFitNearbyEvents}
              title="Fit Nearby Events"
              className="rounded-lg border border-[#293047] bg-[#090D18]/90 px-2.5 py-1 text-[11px] font-bold text-[#F8FAFC] shadow backdrop-blur transition hover:border-[#7049F5] hover:bg-[#171E30]"
            >
              Fit Events
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Map'}
            className="rounded-lg border border-[#293047] bg-[#090D18]/90 px-2.5 py-1 text-[11px] font-bold text-[#94A3B8] shadow backdrop-blur transition hover:text-[#F8FAFC]"
          >
            {isFullscreen ? 'Exit' : 'Fullscreen'}
          </button>
        </div>
      </div>

      {tilesLoading && (
        <div className="pointer-events-none absolute left-14 top-3 z-20 rounded-lg border border-[#293047] bg-[#090D18]/85 px-2.5 py-1 text-[11px] font-semibold text-[#94A3B8] backdrop-blur">
          Loading satellite imagery...
        </div>
      )}

      {!hasAnyMarkers && (
        <div className="pointer-events-none absolute inset-x-4 bottom-4 z-20 rounded-xl border border-[#293047] bg-[#090D18]/90 px-3 py-2 text-center text-xs text-[#94A3B8] backdrop-blur">
          No mappable hackathon coordinates in this filter. Try expanding your radius or selecting All India.
        </div>
      )}
    </div>
  );
}
