import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Loader2,
  LocateFixed,
  MapPin,
  Shield,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useSound } from '../context/SoundContext';
import { useToast } from '../context/ToastContext';

const inputCls =
  'mt-1 w-full rounded-xl border border-[#293047] bg-[#090D18] px-3 py-2 text-xs text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none focus:border-[#7049F5]';
const labelCls = 'text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]';

export default function LocationPermissionCard({
  initialPermission = 'prompt',
  initialDeviceLocation = null,
  onDeviceLocationDetected,
  onClearLocation,
  onPermissionChange,
}) {
  const { playSound } = useSound();
  const { showToast } = useToast();

  const [permState, setPermState] = useState(initialPermission || 'prompt');
  const [detecting, setDetecting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [manualOpen, setManualOpen] = useState(initialPermission === 'denied' || initialPermission === 'unavailable');

  const [detected, setDetected] = useState({
    country: initialDeviceLocation?.country || 'India',
    state: initialDeviceLocation?.state || '',
    city: initialDeviceLocation?.city || '',
    district: initialDeviceLocation?.district || '',
    pinCode: initialDeviceLocation?.pinCode || '',
    latitude: initialDeviceLocation?.latitude ?? '',
    longitude: initialDeviceLocation?.longitude ?? '',
  });

  const handleRequestGeolocation = () => {
    playSound('buttonClick');
    setErrorMsg('');
    setStatusMsg('');

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setPermState('unavailable');
      setManualOpen(true);
      onPermissionChange?.('unavailable', null);
      setErrorMsg('Browser geolocation is unavailable on this device. Please enter your location manually.');
      showToast('Browser geolocation unavailable; manual form enabled.', 'info');
      return;
    }

    setDetecting(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setPermState('granted');
        try {
          const res = await apiFetch(`/location/reverse?lat=${lat}&lng=${lng}`);
          const loc = res.location || {};
          const next = {
            country: loc.country || 'India',
            state: loc.state || '',
            city: loc.city || '',
            district: loc.district || '',
            pinCode: loc.pinCode || '',
            latitude: lat,
            longitude: lng,
          };
          setDetected(next);
          setStatusMsg('Current device location detected. You can edit any field before saving.');
          onPermissionChange?.('granted', next);
          onDeviceLocationDetected?.(next);
          playSound('notification');
          showToast('Device location detected cleanly.', 'success', { silent: true });
        } catch {
          const next = { ...detected, latitude: lat, longitude: lng };
          setDetected(next);
          setStatusMsg('GPS coordinates captured. Reverse geocoding timed out; please fill city/state manually.');
          onPermissionChange?.('granted', next);
        } finally {
          setDetecting(false);
        }
      },
      (geoErr) => {
        setDetecting(false);
        const denied = geoErr?.code === 1;
        const nextState = denied ? 'denied' : 'unavailable';
        setPermState(nextState);
        setManualOpen(true);
        onPermissionChange?.(nextState, null);
        setErrorMsg(
          denied
            ? 'Location permission denied. You can still enter your city, district, state, or PIN manually below.'
            : 'Location signal unavailable right now. Enter your address manually below.'
        );
        showToast('Manual location entry enabled.', 'info');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 180000 }
    );
  };

  const handleSaveManualDeviceLoc = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    const pin = String(detected.pinCode || '').trim();
    if (pin && !/^\d{6}$/.test(pin)) {
      setErrorMsg('PIN code must be a 6-digit number.');
      return;
    }

    try {
      const q = new URLSearchParams();
      if (detected.city) q.set('city', detected.city);
      if (detected.state) q.set('state', detected.state);
      if (pin) q.set('pinCode', pin);
      const res = await apiFetch(`/location/resolve?${q.toString()}`);
      const loc = res.location || {};
      const next = {
        ...detected,
        city: detected.city || loc.city || '',
        state: detected.state || loc.state || '',
        pinCode: pin || loc.pinCode || '',
        latitude: loc.lat ?? detected.latitude ?? null,
        longitude: loc.lng ?? detected.longitude ?? null,
      };
      setDetected(next);
      onDeviceLocationDetected?.(next);
      onPermissionChange?.(permState === 'granted' ? 'granted' : 'manual', next);
      setStatusMsg('Current device location updated.');
      showToast('Device location updated.', 'success');
    } catch (err) {
      setErrorMsg(err.message || 'Could not resolve that manual location.');
    }
  };

  const handleClear = async () => {
    playSound('toggle');
    setDetected({
      country: 'India',
      state: '',
      city: '',
      district: '',
      pinCode: '',
      latitude: '',
      longitude: '',
    });
    setPermState('prompt');
    setStatusMsg('Saved device & coordinate data cleared.');
    setErrorMsg('');
    if (onClearLocation) {
      await onClearLocation();
    }
  };

  return (
    <div className="rounded-[16px] border border-[#293047] bg-[#171E30]/95 p-6 shadow-xl backdrop-blur">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-start gap-3">
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#398BFF]/40 bg-[#398BFF]/15 text-[#398BFF]">
            {detecting ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <LocateFixed className="h-5 w-5" />
            )}
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#F8FAFC]">
              Current Device Location Detection
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
              Ask permission once to auto-detect country, state, city, district, and PIN code. Your{' '}
              <strong className="text-[#F8FAFC]">device location</strong> is stored separately and is{' '}
              <strong className="text-[#F8FAFC]">never assumed to be your college campus</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleRequestGeolocation}
            disabled={detecting}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7049F5] to-[#398BFF] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-[#7049F5]/20 hover:brightness-110 disabled:opacity-60"
          >
            <Compass className={`h-3.5 w-3.5 ${detecting ? 'animate-spin' : ''}`} />
            {detecting ? 'Detecting Coordinates...' : 'Detect My Location'}
          </button>

          <button
            type="button"
            onClick={() => {
              playSound('toggle');
              setManualOpen((v) => !v);
            }}
            className="rounded-xl border border-[#293047] bg-[#111827] px-3.5 py-2 text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC]"
          >
            {manualOpen ? 'Hide Editor' : 'Edit Manually'}
          </button>

          {(detected.city || detected.latitude) && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Location
            </button>
          )}
        </div>
      </div>

      {/* Status & Permission Indicators */}
      <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1 rounded-full border border-[#293047] bg-[#111827] px-2.5 py-1 font-semibold text-[#94A3B8]">
          <Shield className="h-3 w-3 text-[#22C55E]" />
          Permission: <strong className="capitalize text-[#F8FAFC]">{permState}</strong>
        </span>
        {detected.city && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#398BFF]/30 bg-[#398BFF]/10 px-2.5 py-1 font-semibold text-sky-300">
            <MapPin className="h-3 w-3" />
            {[detected.city, detected.district, detected.state, detected.pinCode].filter(Boolean).join(', ')}
          </span>
        )}
      </div>

      {statusMsg && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/10 px-3.5 py-2 text-xs text-[#22C55E]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Editable Device Location Grid */}
      {(manualOpen || permState === 'granted' || Boolean(detected.city)) && (
        <form onSubmit={handleSaveManualDeviceLoc} className="mt-4 grid gap-3 border-t border-[#293047] pt-4 sm:grid-cols-3">
          <div>
            <label className={labelCls}>Country</label>
            <input
              type="text"
              value={detected.country}
              onChange={(e) => setDetected({ ...detected, country: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>State</label>
            <input
              type="text"
              value={detected.state}
              onChange={(e) => setDetected({ ...detected, state: e.target.value })}
              placeholder="Delhi / Maharashtra"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>City</label>
            <input
              type="text"
              value={detected.city}
              onChange={(e) => setDetected({ ...detected, city: e.target.value })}
              placeholder="New Delhi"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>District</label>
            <input
              type="text"
              value={detected.district}
              onChange={(e) => setDetected({ ...detected, district: e.target.value })}
              placeholder="South West Delhi"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Device PIN Code</label>
            <input
              type="text"
              maxLength={6}
              value={detected.pinCode}
              onChange={(e) => setDetected({ ...detected, pinCode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
              placeholder="110016"
              className={inputCls}
            />
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1 text-[11px] text-[#94A3B8]">
              <span className="block font-bold uppercase">Coords</span>
              <span className="font-mono text-[#F8FAFC]">
                {detected.latitude !== '' && detected.longitude !== ''
                  ? `${Number(detected.latitude).toFixed(4)}, ${Number(detected.longitude).toFixed(4)}`
                  : 'Not set'}
              </span>
            </div>
            <button
              type="submit"
              className="rounded-xl border border-[#398BFF]/40 bg-[#398BFF]/15 px-3.5 py-2 text-xs font-bold text-[#398BFF] hover:bg-[#398BFF]/25"
            >
              Verify &amp; Apply
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
