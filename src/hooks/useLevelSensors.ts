import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClinometerMeasurement,
  DampingMode,
  DisplayRateHz,
  RawMotionTelemetry,
  ScreenQuadrant,
  SensorStatus,
} from '../types/level';
import {
  clamp,
  computeLeftEdgeAngleFromGravity,
  getDampingAlpha,
} from '../utils/levelMath';

interface PermissionCapableEvent {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

interface UseLeftEdgeClinometerOptions {
  damping: DampingMode;
  displayRateHz: DisplayRateHz;
  offsetDeg: number;
  isHeld: boolean;
  previewActive: boolean;
  previewAngle: number;
}

function getCurrentScreenAngle(): ScreenQuadrant {
  if (typeof window === 'undefined') return 0;
  let angle = 0;
  if (window.screen?.orientation && typeof window.screen.orientation.angle === 'number') {
    angle = window.screen.orientation.angle;
  } else {
    const legacy = (window as unknown as { orientation?: number }).orientation;
    if (typeof legacy === 'number') angle = legacy;
  }
  const norm = ((Math.round(angle / 90) * 90) % 360 + 360) % 360;
  if (norm === 90 || norm === 180 || norm === 270) return norm;
  return 0;
}

export function useLeftEdgeClinometer({
  damping,
  displayRateHz,
  offsetDeg,
  isHeld,
  previewActive,
  previewAngle,
}: UseLeftEdgeClinometerOptions) {
  const requiresPermission = (() => {
    if (typeof window === 'undefined') return false;
    try {
      return (
        typeof (window.DeviceMotionEvent as unknown as PermissionCapableEvent)?.requestPermission ===
          'function' ||
        typeof (window.DeviceOrientationEvent as unknown as PermissionCapableEvent)
          ?.requestPermission === 'function'
      );
    } catch {
      return false;
    }
  })();

  const isSupported = (() => {
    if (typeof window === 'undefined') return false;
    try {
      return 'DeviceMotionEvent' in window || 'DeviceOrientationEvent' in window;
    } catch {
      return false;
    }
  })();

  const [status, setStatus] = useState<SensorStatus>(() => {
    if (!isSupported) return 'unavailable';
    if (requiresPermission) return 'permission_required';
    return 'listening';
  });

  // iOS Safari reports inverted accelerationIncludingGravity relative to Android W3C
  const defaultPolarity: 1 | -1 = requiresPermission ? -1 : 1;

  const [rawTelemetry, setRawTelemetry] = useState<RawMotionTelemetry>({
    ax: null,
    ay: null,
    az: null,
    beta: null,
    gamma: null,
    polarity: defaultPolarity,
    eventCount: 0,
  });

  const [measurement, setMeasurement] = useState<ClinometerMeasurement>({
    rawAngle: 0,
    angle: 0,
    source: 'hardware',
  });

  const [physicalOrientation, setPhysicalOrientation] = useState<ScreenQuadrant>(0);
  const [osScreenAngle, setOsScreenAngle] = useState<ScreenQuadrant>(() =>
    getCurrentScreenAngle()
  );

  const [listenersAttached, setListenersAttached] = useState<boolean>(
    () => isSupported && !requiresPermission
  );

  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockSupported] = useState(
    () => typeof navigator !== 'undefined' && 'wakeLock' in navigator
  );
  const wakeLockSentinelRef = useRef<WakeLockSentinel | null>(null);

  const hasDataRef = useRef<boolean>(false);
  const windowSumRef = useRef<number>(0);
  const windowCountRef = useRef<number>(0);
  const latestRawAngleRef = useRef<number>(0);
  const smoothedRawRef = useRef<number>(0);
  const physicalOrientationRef = useRef<ScreenQuadrant>(0);
  const latestTelemetryRef = useRef<RawMotionTelemetry>({
    ax: null,
    ay: null,
    az: null,
    beta: null,
    gamma: null,
    polarity: defaultPolarity,
    eventCount: 0,
  });

  const dampingRef = useRef(damping);
  const offsetRef = useRef(offsetDeg);
  const isHeldRef = useRef(isHeld);
  const previewActiveRef = useRef(previewActive);
  const previewAngleRef = useRef(previewAngle);

  dampingRef.current = damping;
  offsetRef.current = offsetDeg;
  isHeldRef.current = isHeld;
  previewActiveRef.current = previewActive;
  previewAngleRef.current = previewAngle;

  // Track OS screen orientation changes so we never double-rotate
  useEffect(() => {
    const updateScreenAngle = () => {
      setOsScreenAngle(getCurrentScreenAngle());
    };
    window.addEventListener('orientationchange', updateScreenAngle);
    const orientation = window.screen?.orientation;
    if (orientation && typeof orientation.addEventListener === 'function') {
      orientation.addEventListener('change', updateScreenAngle);
    }
    return () => {
      window.removeEventListener('orientationchange', updateScreenAngle);
      if (orientation && typeof orientation.removeEventListener === 'function') {
        orientation.removeEventListener('change', updateScreenAngle);
      }
    };
  }, []);

  const [listenerGeneration, setListenerGeneration] = useState<number>(0);

  const enableSensors = useCallback(async (): Promise<boolean> => {
    if (!isSupported) {
      setStatus('unavailable');
      return false;
    }

    try {
      const motionEvent = window.DeviceMotionEvent as unknown as PermissionCapableEvent;
      const orientationEvent = window.DeviceOrientationEvent as unknown as PermissionCapableEvent;

      // Trigger both permission prompts synchronously within the same user gesture tick
      // so awaiting the first does not expire the gesture token for the second on iOS.
      const motionPromise =
        typeof motionEvent?.requestPermission === 'function'
          ? motionEvent.requestPermission()
          : Promise.resolve<'granted'>('granted');

      const orientationPromise =
        typeof orientationEvent?.requestPermission === 'function'
          ? orientationEvent.requestPermission()
          : Promise.resolve<'granted'>('granted');

      const [motionResult] = await Promise.allSettled([motionPromise, orientationPromise]);

      if (motionResult.status === 'fulfilled' && motionResult.value === 'granted') {
        setListenersAttached(true);
        setListenerGeneration((prev) => prev + 1);
        setStatus((prev) => (prev === 'streaming' ? 'streaming' : 'listening'));
        return true;
      }

      setStatus('denied');
      return false;
    } catch {
      setStatus('denied');
      return false;
    }
  }, [isSupported]);

  // On iOS/Safari, silently probe whether motion permission was already granted
  // in the current browser session so reloads/revisits start streaming automatically.
  useEffect(() => {
    if (!isSupported || !requiresPermission || listenersAttached) return;
    let cancelled = false;

    const probeExistingPermission = async () => {
      try {
        const motionEvent = window.DeviceMotionEvent as unknown as PermissionCapableEvent;
        if (typeof motionEvent?.requestPermission === 'function') {
          const res = await motionEvent.requestPermission();
          if (!cancelled && res === 'granted') {
            const orientationEvent =
              window.DeviceOrientationEvent as unknown as PermissionCapableEvent;
            if (typeof orientationEvent?.requestPermission === 'function') {
              void orientationEvent.requestPermission().catch(() => {});
            }
            setListenersAttached(true);
            setListenerGeneration((prev) => prev + 1);
            setStatus((prev) => (prev === 'streaming' ? 'streaming' : 'listening'));
          }
        }
      } catch {
        // Expected when a user tap is still required; keep 'permission_required'.
      }
    };

    void probeExistingPermission();
    return () => {
      cancelled = true;
    };
  }, [isSupported, requiresPermission, listenersAttached]);

  useEffect(() => {
    if (!listenersAttached) return;

    const pushRawSample = (angle: number) => {
      hasDataRef.current = true;
      latestRawAngleRef.current = angle;
      const alpha = getDampingAlpha(dampingRef.current);
      // Continuous per-sample low-pass filter smooths transitions before display throttling
      const perSampleAlpha = clamp(alpha * 0.45, 0.03, 0.35);
      if (windowCountRef.current === 0 && smoothedRawRef.current === 0) {
        smoothedRawRef.current = angle;
      } else {
        smoothedRawRef.current += (angle - smoothedRawRef.current) * perSampleAlpha;
      }
      windowSumRef.current += smoothedRawRef.current;
      windowCountRef.current += 1;
    };

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc || (acc.x === null && acc.y === null && acc.z === null)) return;

      const ax = acc.x ?? 0;
      const ay = acc.y ?? 0;
      const az = acc.z ?? 0;
      const t = latestTelemetryRef.current;

      // Cross-check gravity polarity using W3C beta when available
      let polarity = t.polarity;
      if (t.beta !== null && Math.abs(t.beta) > 15 && Math.abs(t.beta) < 165 && Math.abs(ay) > 2) {
        polarity = t.beta * ay >= 0 ? 1 : -1;
      }

      const rawAngle = computeLeftEdgeAngleFromGravity(ax, ay, az, polarity);
      pushRawSample(rawAngle);

      // Gravity-driven physical UI orientation detection (works even when OS orientation lock is ON)
      const inPlane = Math.sqrt(ax * ax + ay * ay);
      if (inPlane > 4.2) {
        const ux = polarity * ax; // + when Left edge is down (90 deg CCW)
        const uy = polarity * ay; // + when Top edge is up (0 deg upright)
        const hysteresis = 1.45; // ~55.4 deg threshold prevents jitter around 45 deg miter

        let nextOrient: ScreenQuadrant = physicalOrientationRef.current;
        if (uy > Math.abs(ux) * hysteresis) {
          nextOrient = 0;
        } else if (-uy > Math.abs(ux) * hysteresis) {
          nextOrient = 180;
        } else if (ux > Math.abs(uy) * hysteresis) {
          nextOrient = 90;
        } else if (-ux > Math.abs(uy) * hysteresis) {
          nextOrient = 270;
        }

        if (nextOrient !== physicalOrientationRef.current) {
          physicalOrientationRef.current = nextOrient;
          setPhysicalOrientation(nextOrient);
        }
      }

      latestTelemetryRef.current = {
        ...t,
        ax,
        ay,
        az,
        polarity,
        eventCount: t.eventCount + 1,
      };

      setStatus((prev) => (prev !== 'streaming' ? 'streaming' : prev));
    };

    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (event.beta === null && event.gamma === null) return;
      const t = latestTelemetryRef.current;

      latestTelemetryRef.current = {
        ...t,
        beta: event.beta,
        gamma: event.gamma,
      };

      if (t.ax === null && t.ay === null && event.beta !== null) {
        pushRawSample(clamp(event.beta, -90, 90));
        latestTelemetryRef.current.eventCount = t.eventCount + 1;
        setStatus((prev) => (prev !== 'streaming' ? 'streaming' : prev));
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    window.addEventListener('deviceorientation', handleOrientation);

    return () => {
      window.removeEventListener('devicemotion', handleMotion);
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [listenersAttached, listenerGeneration]);

  // Throttled display sampling & window-averaged smoothing
  useEffect(() => {
    const intervalMs = Math.round(1000 / displayRateHz);

    const sampleAndPublish = () => {
      setRawTelemetry({ ...latestTelemetryRef.current });

      if (isHeldRef.current) return;

      const usePreview = previewActiveRef.current && !hasDataRef.current;
      let publishedRaw = smoothedRawRef.current;

      if (usePreview) {
        const alpha = getDampingAlpha(dampingRef.current);
        smoothedRawRef.current += (previewAngleRef.current - smoothedRawRef.current) * alpha;
        publishedRaw = smoothedRawRef.current;
      } else if (windowCountRef.current > 0) {
        publishedRaw = windowSumRef.current / windowCountRef.current;
        windowSumRef.current = 0;
        windowCountRef.current = 0;
      }

      const calibratedAngle = clamp(publishedRaw - offsetRef.current, -90, 90);

      setMeasurement({
        rawAngle: publishedRaw,
        angle: calibratedAngle,
        source: usePreview ? 'preview' : 'hardware',
      });
    };

    const timer = window.setInterval(sampleAndPublish, intervalMs);
    return () => window.clearInterval(timer);
  }, [displayRateHz]);

  useEffect(() => {
    if (!isHeld && previewActive && !hasDataRef.current) {
      smoothedRawRef.current = previewAngle;
      setMeasurement({
        rawAngle: previewAngle,
        angle: clamp(previewAngle - offsetDeg, -90, 90),
        source: 'preview',
      });
    } else {
      setMeasurement((prev) => ({
        ...prev,
        angle: clamp(prev.rawAngle - offsetDeg, -90, 90),
      }));
    }
  }, [offsetDeg, previewActive, previewAngle, isHeld]);

  const toggleWakeLock = useCallback(async () => {
    if (!wakeLockSupported) return;
    try {
      if (wakeLockSentinelRef.current) {
        await wakeLockSentinelRef.current.release();
        wakeLockSentinelRef.current = null;
        setWakeLockActive(false);
      } else {
        const sentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinelRef.current = sentinel;
        setWakeLockActive(true);
        sentinel.addEventListener('release', () => {
          wakeLockSentinelRef.current = null;
          setWakeLockActive(false);
        });
      }
    } catch {
      setWakeLockActive(false);
    }
  }, [wakeLockSupported]);

  useEffect(() => {
    return () => {
      if (wakeLockSentinelRef.current) {
        void wakeLockSentinelRef.current.release();
      }
    };
  }, []);

  // Extra CSS rotation required so UI stays upright regardless of OS rotation lock
  const cssRotation = (((physicalOrientation - osScreenAngle) % 360) + 360) % 360 as ScreenQuadrant;

  return {
    status,
    rawTelemetry,
    measurement,
    physicalOrientation,
    osScreenAngle,
    cssRotation,
    enableSensors,
    wakeLockActive,
    wakeLockSupported,
    toggleWakeLock,
  };
}
