export type AppScreen = 'clinometer' | 'calibration' | 'settings';

export type ScreenQuadrant = 0 | 90 | 180 | 270;

export type SlopeUnit = 'deg' | 'percent' | 'mm_m' | 'in_ft';

export type DampingMode = 'fast' | 'balanced' | 'steady';

export type DisplayRateHz = 2 | 4 | 10;

export type DecimalPrecision = 0 | 1 | 2;

export type ClinometerTarget = 0 | 45 | 90;

export type SensorStatus =
  | 'listening'
  | 'permission_required'
  | 'streaming'
  | 'denied'
  | 'unavailable';

export interface EdgeCalibrationState {
  ref1: number | null;
  ref2: number | null;
  offset: number;
  updatedAt: string | null;
}

export interface RawMotionTelemetry {
  ax: number | null;
  ay: number | null;
  az: number | null;
  beta: number | null;
  gamma: number | null;
  polarity: 1 | -1;
  eventCount: number;
}

export interface ClinometerMeasurement {
  rawAngle: number;
  angle: number;
  source: 'hardware' | 'preview';
}
