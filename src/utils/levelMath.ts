import type { DampingMode, DecimalPrecision, SlopeUnit } from '../types/level';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function getDampingAlpha(mode: DampingMode): number {
  switch (mode) {
    case 'fast':
      return 0.42;
    case 'balanced':
      return 0.2;
    case 'steady':
      return 0.08;
  }
}

/**
 * Computes the physical left-edge tilt angle (-90 to +90 deg) from the gravity vector.
 * The phone's physical left edge runs along the hardware Y axis, so:
 *   sin(theta) = (polarity * ay) / |a|
 *   theta = atan2(polarity * ay, sqrt(ax^2 + az^2))
 *
 * This is immune to Euler gimbal lock and unaffected by leaning the screen
 * slightly forward/backward while resting the left edge on a surface.
 */
export function computeLeftEdgeAngleFromGravity(
  ax: number,
  ay: number,
  az: number,
  polarity: 1 | -1
): number {
  const perp = Math.sqrt(ax * ax + az * az);
  if (perp === 0 && ay === 0) return 0;
  const radToDeg = 180 / Math.PI;
  const angle = Math.atan2(polarity * ay, perp) * radToDeg;
  return clamp(angle, -90, 90);
}

export function formatSignedDeg(value: number, decimals = 2): string {
  const threshold = Math.pow(10, -decimals) / 2;
  const clean = Math.abs(value) < threshold ? 0 : value;
  const sign = clean > 0 ? '+' : clean < 0 ? '-' : '';
  return `${sign}${Math.abs(clean).toFixed(decimals)}°`;
}

export function formatSlopeValue(
  deg: number,
  unit: SlopeUnit,
  decimals: DecimalPrecision = 2
): { value: string; unitLabel: string } {
  const threshold = Math.pow(10, -decimals) / 2;
  const clampedForTan = clamp(deg, -89.4, 89.4);
  const slope = Math.tan((clampedForTan * Math.PI) / 180);

  let rawVal: number;
  let unitLabel: string;

  switch (unit) {
    case 'deg':
      rawVal = deg;
      unitLabel = 'deg';
      break;
    case 'percent':
      rawVal = slope * 100;
      unitLabel = '% grade';
      break;
    case 'mm_m':
      rawVal = slope * 1000;
      unitLabel = 'mm/m';
      break;
    case 'in_ft':
      rawVal = slope * 12;
      unitLabel = 'in/ft';
      break;
  }

  const cleanVal = Math.abs(rawVal) < threshold ? 0 : rawVal;
  return {
    value: cleanVal.toFixed(decimals),
    unitLabel,
  };
}

export function formatSignedSlope(
  deg: number,
  unit: SlopeUnit,
  decimals: DecimalPrecision = 2
): { value: string; unitLabel: string } {
  const absFormatted = formatSlopeValue(Math.abs(deg), unit, decimals);
  const numericAbs = parseFloat(absFormatted.value);
  const sign = numericAbs === 0 ? '' : deg > 0 ? '+' : '-';
  return {
    value: `${sign}${absFormatted.value}`,
    unitLabel: unit === 'deg' ? '°' : absFormatted.unitLabel,
  };
}

export function getDeviationFromTarget(angleDeg: number, targetDeg: number): number {
  const absAngle = Math.abs(angleDeg);
  if (targetDeg === 0) {
    return angleDeg;
  }
  if (targetDeg === 90) {
    const sign = angleDeg >= 0 ? 1 : -1;
    return sign * (90 - absAngle);
  }
  const sign = angleDeg >= 0 ? 1 : -1;
  return sign * (absAngle - targetDeg);
}

let sharedAudioCtx: AudioContext | null = null;

export function playTone(freqHz = 880, endFreqHz = 1174.66, durationSec = 0.18): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }

    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqHz, now);
    osc.frequency.exponentialRampToValueAtTime(endFreqHz, now + durationSec * 0.4);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore AudioContext restriction if not gesture-initiated
  }
}

export function triggerHapticPulse(ms = 18): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(ms);
  }
}
