import React from 'react';
import { Moon, SlidersHorizontal, Sun, Volume2, VolumeX } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import type {
  DampingMode,
  DecimalPrecision,
  DisplayRateHz,
  RawMotionTelemetry,
  SensorStatus,
  SlopeUnit,
} from '../types/level';
import { formatSignedDeg } from '../utils/levelMath';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  status: SensorStatus;
  rawTelemetry: RawMotionTelemetry;
  onEnableSensors: () => void;
  tolerance: number;
  onToleranceChange: (val: number) => void;
  damping: DampingMode;
  onDampingChange: (mode: DampingMode) => void;
  displayRateHz: DisplayRateHz;
  onDisplayRateChange: (hz: DisplayRateHz) => void;
  slopeUnit: SlopeUnit;
  onSlopeUnitChange: (unit: SlopeUnit) => void;
  decimalPrecision: DecimalPrecision;
  onDecimalPrecisionChange: (precision: DecimalPrecision) => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  wakeLockActive: boolean;
  wakeLockSupported: boolean;
  onToggleWakeLock: () => void;
  autoRotateUI: boolean;
  onToggleAutoRotate: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  previewActive: boolean;
  previewAngle: number;
  onTogglePreview: () => void;
  onPreviewAngleChange: (angle: number) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  status,
  rawTelemetry,
  onEnableSensors,
  tolerance,
  onToleranceChange,
  damping,
  onDampingChange,
  displayRateHz,
  onDisplayRateChange,
  slopeUnit,
  onSlopeUnitChange,
  decimalPrecision,
  onDecimalPrecisionChange,
  audioEnabled,
  onToggleAudio,
  wakeLockActive,
  wakeLockSupported,
  onToggleWakeLock,
  autoRotateUI,
  onToggleAutoRotate,
  darkMode,
  onToggleDarkMode,
  previewActive,
  previewAngle,
  onTogglePreview,
  onPreviewAngleChange,
}) => {
  const noHardwareEvents = rawTelemetry.eventCount === 0;
  const isOnline = useOnlineStatus();

  return (
    <div className="min-h-full max-w-2xl mx-auto flex flex-col justify-start gap-3 pb-2">
      {/* Install & Offline Web App Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Web App &amp; Offline Mode
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isOnline
              ? 'Ready to install for standalone offline use'
              : '▲ Offline — running from cached app'}
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Hardware Status */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Motion Sensor
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {rawTelemetry.eventCount} events
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-3">
          <p className="text-xs sm:text-sm">
            {status === 'streaming' && (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                ● Live accelerometer active
              </span>
            )}
            {status === 'permission_required' && (
              <span className="text-amber-600 dark:text-amber-400 font-medium">
                ▲ Motion permission required
              </span>
            )}
            {status === 'listening' && (
              <span className="text-slate-600 dark:text-slate-300">
                ○ Waiting for tilt events
              </span>
            )}
            {status === 'denied' && (
              <span className="text-rose-600 dark:text-rose-400 font-medium">
                ✕ Motion access denied
              </span>
            )}
            {status === 'unavailable' && (
              <span className="text-slate-600 dark:text-slate-400">
                ✕ Sensor API unavailable
              </span>
            )}
          </p>

          {(status === 'permission_required' || status === 'denied') && (
            <button
              type="button"
              onClick={onEnableSensors}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Enable
            </button>
          )}
        </div>
      </div>

      {/* Measurement Settings */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3.5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Measurement Settings
        </h2>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Lock Tolerance
          </span>
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {[0.1, 0.2, 0.5].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onToleranceChange(t)}
                className={`min-h-[38px] px-2.5 text-xs font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                  tolerance === t
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                ±{t.toFixed(1)}°
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Fluid Damping
          </span>
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['fast', 'balanced', 'steady'] as DampingMode[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onDampingChange(d)}
                className={`min-h-[38px] px-2.5 text-xs capitalize rounded-md transition-colors cursor-pointer ${
                  damping === d
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Display Rate
          </span>
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {([2, 4, 10] as DisplayRateHz[]).map((hz) => (
              <button
                key={hz}
                type="button"
                onClick={() => onDisplayRateChange(hz)}
                className={`min-h-[38px] px-2.5 text-xs font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                  displayRateHz === hz
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {hz} Hz
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Display Unit
          </span>
          <div
            className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg"
            role="group"
            aria-label="Slope unit"
          >
            {(
              [
                { id: 'deg', label: 'deg' },
                { id: 'percent', label: '%' },
                { id: 'mm_m', label: 'mm/m' },
                { id: 'in_ft', label: 'in/ft' },
              ] as { id: SlopeUnit; label: string }[]
            ).map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => onSlopeUnitChange(u.id)}
                className={`min-h-[38px] px-2.5 text-xs font-mono rounded-md transition-colors cursor-pointer ${
                  slopeUnit === u.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {u.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Decimal Precision
          </span>
          <div
            className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg"
            role="group"
            aria-label="Decimal precision"
          >
            {(
              [
                { value: 0, label: '0' },
                { value: 1, label: '0.1' },
                { value: 2, label: '0.01' },
              ] as { value: DecimalPrecision; label: string }[]
            ).map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => onDecimalPrecisionChange(p.value)}
                className={`min-h-[38px] px-2.5 text-xs font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                  decimalPrecision === p.value
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          <button
            type="button"
            onClick={onToggleAudio}
            className={`min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              audioEnabled
                ? 'border-sky-600 dark:border-cyan-400 text-sky-700 dark:text-cyan-300 bg-sky-50/70 dark:bg-cyan-950/30'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>Chime</span>
          </button>

          <button
            type="button"
            onClick={onToggleAutoRotate}
            className={`min-h-[44px] flex items-center justify-center px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              autoRotateUI
                ? 'border-sky-600 dark:border-cyan-400 text-sky-700 dark:text-cyan-300 bg-sky-50/70 dark:bg-cyan-950/30'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <span>{autoRotateUI ? 'Auto-Rotate' : 'Locked UI'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleWakeLock}
            disabled={!wakeLockSupported}
            className={`min-h-[44px] flex items-center justify-center px-2.5 rounded-lg border text-xs font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer ${
              wakeLockActive
                ? 'border-sky-600 dark:border-cyan-400 text-sky-700 dark:text-cyan-300 bg-sky-50/70 dark:bg-cyan-950/30'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <span>{wakeLockActive ? 'Awake On' : 'Stay Awake'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{darkMode ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </div>

      {/* Desktop Tilt Preview (hidden automatically once phone motion events arrive) */}
      {noHardwareEvents && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Desktop Tilt Preview
              </h2>
            </div>
            <button
              type="button"
              onClick={onTogglePreview}
              className={`min-h-[38px] px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                previewActive
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {previewActive ? 'Active' : 'Enable'}
            </button>
          </div>

          {previewActive && (
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="edge-preview-slider" className="text-slate-600 dark:text-slate-300">
                  Simulated Raw Angle
                </label>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatSignedDeg(previewAngle, 2)}
                </span>
              </div>
              <input
                id="edge-preview-slider"
                type="range"
                min={-45}
                max={45}
                step={0.05}
                value={previewAngle}
                onChange={(e) => onPreviewAngleChange(parseFloat(e.target.value))}
                className="w-full accent-sky-600 cursor-pointer"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onPreviewAngleChange(0)}
                  className="flex-1 min-h-[38px] rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  0°
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewAngleChange(-previewAngle)}
                  className="flex-1 min-h-[38px] rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Flip 180°
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
