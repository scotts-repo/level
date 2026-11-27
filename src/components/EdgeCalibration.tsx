import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Timer } from 'lucide-react';
import type { EdgeCalibrationState } from '../types/level';
import { formatSignedDeg, playTone, triggerHapticPulse } from '../utils/levelMath';

interface EdgeCalibrationProps {
  rawAngle: number;
  calibration: EdgeCalibrationState;
  onCaptureRef1: (rawAngle: number) => void;
  onCaptureRef2: (rawAngle: number) => void;
  onResetCalibration: () => void;
}

export const EdgeCalibration: React.FC<EdgeCalibrationProps> = ({
  rawAngle,
  calibration,
  onCaptureRef1,
  onCaptureRef2,
  onResetCalibration,
}) => {
  const [countdown, setCountdown] = useState<number | null>(null);
  const rawAngleRef = useRef(rawAngle);
  rawAngleRef.current = rawAngle;

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      onCaptureRef2(rawAngleRef.current);
      playTone(1046.5, 1318.5, 0.22);
      triggerHapticPulse(30);
      setCountdown(null);
      return;
    }

    const timer = window.setTimeout(() => {
      playTone(660, 660, 0.08);
      setCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [countdown, onCaptureRef2]);

  const hasCalibration =
    Math.abs(calibration.offset) > 0.0001 ||
    (calibration.ref1 !== null && calibration.ref2 !== null);

  return (
    <div className="min-h-full max-w-3xl mx-auto flex flex-col justify-start gap-3 pb-2">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 @xl:p-5 flex flex-col gap-3">
        {/* Header & Reset */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              180° Left-Edge Calibration
            </h1>
            {hasCalibration && (
              <button
                type="button"
                onClick={onResetCalibration}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-snug">
            Rest the left edge on any flat spot, capture Ref 1, spin 180° end-for-end along the
            same line, and capture Ref 2.
          </p>
        </div>

        {/* Live Raw Sensor Preview */}
        <div className="flex items-center justify-between border-y border-slate-100 dark:border-slate-800 py-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">Live Raw Edge Reading</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
            {formatSignedDeg(rawAngle, 2)}
          </span>
        </div>

        <div className="grid grid-cols-1 @xl:grid-cols-2 gap-3">
          {/* Step 1 */}
          <div className="flex items-center justify-between gap-3 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
            <div>
              <div className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100">
                1. Reference (0° facing you)
              </div>
              <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {calibration.ref1 !== null
                  ? `Captured: ${formatSignedDeg(calibration.ref1, 2)}`
                  : 'Not captured yet'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onCaptureRef1(rawAngle)}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {calibration.ref1 !== null ? 'Recapture' : 'Capture Ref 1'}
            </button>
          </div>

          {/* Step 2 */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100">
                  2. Rotated 180° (same left edge)
                </div>
                <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {calibration.ref2 !== null
                    ? `Captured: ${formatSignedDeg(calibration.ref2, 2)}`
                    : 'Flip 180° on same spot'}
                </div>
              </div>
              <button
                type="button"
                disabled={calibration.ref1 === null || countdown !== null}
                onClick={() => onCaptureRef2(rawAngle)}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {calibration.ref2 !== null ? 'Recapture' : 'Capture Ref 2'}
              </button>
            </div>

            <button
              type="button"
              disabled={calibration.ref1 === null}
              onClick={() => setCountdown((prev) => (prev !== null ? null : 5))}
              className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <Timer className="w-4 h-4 shrink-0" />
              <span>
                {countdown !== null
                  ? `Hold steady… ${countdown}s (tap to cancel)`
                  : 'Capture Ref 2 after 5s delay'}
              </span>
            </button>
          </div>
        </div>

        {/* Computed Mean Result */}
        <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
              Calculated Edge Offset
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Mean = (Ref 1 + Ref 2) / 2
            </div>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-sky-600 dark:text-cyan-400">
            {formatSignedDeg(calibration.offset, 2)}
          </div>
        </div>
      </div>
    </div>
  );
};
