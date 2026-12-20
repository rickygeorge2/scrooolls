'use client';
// A tiny vibration on Android (iPhones ignore it). Keep it subtle.
export function tap(ms = 8) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch {}
}
