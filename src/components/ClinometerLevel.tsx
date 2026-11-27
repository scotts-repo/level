import React, { useEffect, useRef, useState } from 'react';
import { Bookmark, Pause, Play } from 'lucide-react';
import type {
  ClinometerMeasurement,
  ClinometerTarget,
  DecimalPrecision,
  SensorStatus,
  SlopeUnit,
} from '../types/level';
import {
  clamp,
  formatSignedDeg,
  formatSignedSlope,
  getDeviationFromTarget,
} from '../utils/levelMath';

interface ClinometerLevelProps {
  status: SensorStatus;
  onEnableSensors: () => void;
  measurement: ClinometerMeasurement;
  tolerance: number;
  slopeUnit: SlopeUnit;
  decimalPrecision: DecimalPrecision;
  target: ClinometerTarget;
  onTargetChange: (target: ClinometerTarget) => void;
  isHeld: boolean;
  onToggleHold: () => void;
  calibrationOffset: number;
  isCalibrated: boolean;
}

export const ClinometerLevel: React.FC<ClinometerLevelProps> = ({
  status,
  onEnableSensors,
  measurement,
  tolerance,
  slopeUnit,
  decimalPrecision,
  target,
  onTargetChange,
  isHeld,
  onToggleHold,
  calibrationOffset,
  isCalibrated,
}) => {
  const angle = measurement.angle;
  const deviation = getDeviationFromTarget(angle, target);
  const isLocked = Math.abs(deviation) <= tolerance;

  const [referenceAngle, setReferenceAngle] = useState<number | null>(null);
  const fromReference = referenceAngle !== null ? angle - referenceAngle : null;
  const isRefLocked = fromReference !== null && Math.abs(fromReference) <= tolerance;

  const targetReadout = formatSignedSlope(deviation, slopeUnit, decimalPrecision);
  const refReadout =
    fromReference !== null ? formatSignedSlope(fromReference, slopeUnit, decimalPrecision) : null;

  // Smooth 60fps SVG needle interpolation between sampled readings
  const needleGroupRef = useRef<SVGGElement | null>(null);
  const targetAngleRef = useRef<number>(angle);
  const visualAngleRef = useRef<number>(angle);

  targetAngleRef.current = angle;

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;

    const animateNeedle = () => {
      if (prefersReducedMotion) {
        visualAngleRef.current = targetAngleRef.current;
      } else {
        visualAngleRef.current += (targetAngleRef.current - visualAngleRef.current) * 0.16;
      }

      if (needleGroupRef.current) {
        const clampedDeg = clamp(-visualAngleRef.current, -90, 90);
        needleGroupRef.current.setAttribute('transform', `rotate(${clampedDeg.toFixed(3)} 140 140)`);
      }

      rafId = window.requestAnimationFrame(animateNeedle);
    };

    rafId = window.requestAnimationFrame(animateNeedle);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const dialTicks = Array.from({ length: 72 }, (_, idx) => {
    const deg = idx * 5;
    const rad = ((deg - 90) * Math.PI) / 180;
    const isMajor = deg % 45 === 0;
    const isMid = deg % 15 === 0;
    const rOuter = 122;
    const rInner = isMajor ? 108 : isMid ? 114 : 118;
    return {
      x1: 140 + Math.cos(rad) * rInner,
      y1: 140 + Math.sin(rad) * rInner,
      x2: 140 + Math.cos(rad) * rOuter,
      y2: 140 + Math.sin(rad) * rOuter,
      isMajor,
      deg,
    };
  });

  const showCalibrated = isCalibrated || Math.abs(calibrationOffset) > 0.0001;

  return (
    <div className="h-full max-w-5xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 @xl:p-3.5 flex flex-col justify-between gap-2 overflow-hidden">
      {/* Top Status & Target Strip */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-1.5">
        <div className="flex items-center gap-2 text-xs font-medium min-w-0">
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
            {showCalibrated
              ? `Cal ${formatSignedDeg(calibrationOffset, 2)}`
              : 'Uncal'}
          </span>
        </div>

        <div
          className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800/80 rounded-lg shrink-0"
          role="group"
          aria-label="Target angle"
        >
          {([0, 45, 90] as ClinometerTarget[]).map((t) => {
            const label = t === 0 ? '0°' : t === 45 ? '45°' : '90°';
            const active = target === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => onTargetChange(t)}
                className={`min-h-[32px] px-3 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Permission CTA if iOS requires tap or permission was denied */}
      {(status === 'permission_required' || status === 'denied') && (
        <div className="shrink-0 flex items-center justify-between gap-3 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60">
          <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
            {status === 'denied'
              ? '▲ Motion access denied — tap to retry or allow in browser settings'
              : '▲ Tap to enable motion sensors'}
          </span>
          <button
            type="button"
            onClick={onEnableSensors}
            className="min-h-[32px] px-3 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            {status === 'denied' ? 'Retry' : 'Enable'}
          </button>
        </div>
      )}

      {/* Main Responsive Stage: Portrait stacks vertically, Landscape/Desktop splits 5/7 */}
      <div className="flex-1 min-h-0 flex flex-col @xl:grid @xl:grid-cols-12 @xl:grid-rows-[minmax(0,1fr)] @xl:items-center gap-2 @xl:gap-5 overflow-hidden">
        {/* Dial Container */}
        <div className="flex-1 min-h-0 @xl:col-span-5 @xl:h-full flex items-center justify-center overflow-hidden">
          <div className="h-full max-h-[250px] max-w-full aspect-square flex items-center justify-center">
            <svg
              viewBox="0 0 280 280"
              className="w-full h-full max-h-full select-none"
              role="img"
              aria-label={`Left-edge clinometer reading ${angle.toFixed(2)} degrees`}
            >
              <circle
                cx="140"
                cy="140"
                r="128"
                className="fill-slate-100 dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700"
                strokeWidth="1.5"
              />

              {dialTicks.map((t) => (
                <line
                  key={t.deg}
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  className={
                    t.isMajor
                      ? 'stroke-slate-600 dark:stroke-slate-300'
                      : 'stroke-slate-300 dark:stroke-slate-700'
                  }
                  strokeWidth={t.isMajor ? 1.5 : 1}
                />
              ))}

              <text
                x="140"
                y="29"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                90°
              </text>
              <text
                x="253"
                y="144"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                0°
              </text>
              <text
                x="27"
                y="144"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                0°
              </text>
              <text
                x="140"
                y="258"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                90°
              </text>

              {target !== 0 && (
                <line
                  x1="140"
                  y1="140"
                  x2={140 + Math.cos(((target - 90) * Math.PI) / 180) * 102}
                  y2={140 + Math.sin(((target - 90) * Math.PI) / 180) * 102}
                  className="stroke-emerald-500/40 dark:stroke-emerald-400/40"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
              )}

              {referenceAngle !== null && (
                <g
                  transform={`rotate(${clamp(-referenceAngle, -90, 90).toFixed(3)} 140 140)`}
                  aria-hidden="true"
                >
                  <line
                    x1="34"
                    y1="140"
                    x2="246"
                    y2="140"
                    className={
                      isRefLocked
                        ? 'stroke-amber-500 dark:stroke-amber-400'
                        : 'stroke-amber-500/75 dark:stroke-amber-400/75'
                    }
                    strokeWidth="1.75"
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="34"
                    cy="140"
                    r="2.5"
                    className="fill-amber-500 dark:fill-amber-400"
                  />
                  <circle
                    cx="246"
                    cy="140"
                    r="2.5"
                    className="fill-amber-500 dark:fill-amber-400"
                  />
                </g>
              )}

              <g ref={needleGroupRef} transform={`rotate(${clamp(-angle, -90, 90)} 140 140)`}>
                <line
                  x1="40"
                  y1="140"
                  x2="240"
                  y2="140"
                  className={
                    isLocked
                      ? 'stroke-emerald-600 dark:stroke-emerald-400'
                      : 'stroke-sky-600 dark:stroke-cyan-400'
                  }
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle
                  cx="40"
                  cy="140"
                  r="3.5"
                  className={
                    isLocked
                      ? 'fill-emerald-600 dark:fill-emerald-400'
                      : 'fill-sky-600 dark:fill-cyan-400'
                  }
                />
                <circle
                  cx="240"
                  cy="140"
                  r="3.5"
                  className={
                    isLocked
                      ? 'fill-emerald-600 dark:fill-emerald-400'
                      : 'fill-sky-600 dark:fill-cyan-400'
                  }
                />
              </g>

              <circle
                cx="140"
                cy="140"
                r="45"
                className="fill-white dark:fill-slate-950 stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="1.5"
              />
              <text
                x="140"
                y="146"
                textAnchor="middle"
                className={`text-base font-bold font-mono tabular-nums ${
                  isHeld
                    ? 'fill-amber-600 dark:fill-amber-400'
                    : isLocked
                      ? 'fill-emerald-600 dark:fill-emerald-400'
                      : 'fill-slate-900 dark:fill-slate-100'
                }`}
              >
                {isHeld
                  ? `❚❚ ${formatSignedDeg(deviation, decimalPrecision)}`
                  : isLocked
                    ? `● ${formatSignedDeg(deviation, decimalPrecision)}`
                    : formatSignedDeg(deviation, decimalPrecision)}
              </text>
            </svg>
          </div>
        </div>

        {/* Right / Bottom Stack: Numeric Readout + Controls */}
        <div className="shrink-0 @xl:col-span-7 min-h-0 max-h-full flex flex-col justify-center gap-2 @xl:gap-3">
          {/* Numeric Readout Strip */}
          <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800 py-2 @xl:py-2.5">
            <div className="pr-2 text-center">
              <div className="text-[11px] @xl:text-xs text-slate-500 dark:text-slate-400">
                From {target}°
              </div>
              <div
                className={`mt-0.5 text-xl @xl:text-2xl font-bold font-mono tabular-nums ${
                  isLocked
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-sky-600 dark:text-cyan-400'
                }`}
              >
                {slopeUnit === 'deg' ? (
                  `${targetReadout.value}°`
                ) : (
                  <>
                    {targetReadout.value}
                    <span className="text-xs font-normal text-slate-400 ml-1">
                      {targetReadout.unitLabel}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="pl-2 text-center">
              <div className="text-[11px] @xl:text-xs text-slate-500 dark:text-slate-400">
                {referenceAngle !== null
                  ? `From Ref (${formatSignedDeg(referenceAngle, decimalPrecision)})`
                  : 'From Reference'}
              </div>
              <div
                className={`mt-0.5 text-xl @xl:text-2xl font-bold font-mono tabular-nums ${
                  refReadout === null
                    ? 'text-slate-400 dark:text-slate-600'
                    : isRefLocked
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {refReadout ? (
                  slopeUnit === 'deg' ? (
                    `${refReadout.value}°`
                  ) : (
                    <>
                      {refReadout.value}
                      <span className="text-xs font-normal text-slate-400 ml-1">
                        {refReadout.unitLabel}
                      </span>
                    </>
                  )
                ) : (
                  '—'
                )}
              </div>
            </div>
          </div>

          {/* Quick Action Bar */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onToggleHold}
              className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg border text-xs @xl:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isHeld
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {isHeld ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              <span>{isHeld ? 'Resume' : 'Hold'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setReferenceAngle((prev) => (prev !== null ? null : angle))
              }
              className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg border text-xs @xl:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                referenceAngle !== null
                  ? 'border-sky-600 dark:border-cyan-400 bg-sky-50/70 dark:bg-cyan-950/30 text-sky-700 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{referenceAngle !== null ? 'Clear Ref' : 'Reference'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
