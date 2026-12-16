import express from 'express';
import { geocodeLocation, getActiveGeocoderProvider, reverseGeocode } from '../utils/geo.js';

const router = express.Router();

export function isValidIndianPin(pin = '') {
  return /^\d{6}$/.test(String(pin).trim());
}

router.get('/provider', (_req, res) => {
  res.json({ provider: getActiveGeocoderProvider() });
});

router.get('/reverse', async (req, res) => {
  try {
    const { lat, lng } = req.query;
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (
      lat === undefined ||
      lng === undefined ||
      lat === '' ||
      lng === '' ||
      Number.isNaN(latNum) ||
      Number.isNaN(lngNum) ||
      latNum < -90 ||
      latNum > 90 ||
      lngNum < -180 ||
      lngNum > 180
    ) {
      return res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
    }
    const rev = await reverseGeocode(latNum, lngNum);
    res.json({ location: rev });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Reverse geocoding failed.' });
  }
});

router.get('/resolve', async (req, res) => {
  try {
    const { city = '', state = '', pinCode = '', query = '', lat, lng } = req.query;

    if (lat !== undefined && lng !== undefined && lat !== '' && lng !== '') {
      const latNum = Number(lat);
      const lngNum = Number(lng);
      if (Number.isNaN(latNum) || Number.isNaN(lngNum) || latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
        return res.status(400).json({ error: 'Invalid latitude or longitude coordinates.' });
      }
      const rev = await reverseGeocode(latNum, lngNum);
      return res.json({ location: rev });
    }

    const cleanPin = String(pinCode || '').trim();
    if (cleanPin && !isValidIndianPin(cleanPin)) {
      return res.status(400).json({ error: 'PIN code must be a valid 6-digit number (e.g. 110001).' });
    }

    const resolved = await geocodeLocation({ city, state, pinCode: cleanPin, query });
    if (!resolved) {
      return res.status(404).json({ error: 'Could not locate that city, state, or PIN code.' });
    }
    res.json({ location: resolved });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Location resolution failed.' });
  }
});

export default router;
