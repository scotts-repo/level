/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Scale, Settings } from 'lucide-react';
import { ClinometerLevel } from './components/ClinometerLevel';
import { EdgeCalibration } from './components/EdgeCalibration';
import { SettingsView } from './components/SettingsView';
import { useLeftEdgeClinometer } from './hooks/useLevelSensors';
import { useOnlineStatus } from './hooks/usePWAInstall';
import type {
  AppScreen,
  ClinometerTarget,
  DampingMode,
  DecimalPrecision,
  DisplayRateHz,
  EdgeCalibrationState,
  ScreenQuadrant,
  SlopeUnit,
} from './types/level';
import {
  getDeviationFromTarget,
  playTone,
  triggerHapticPulse,
} from './utils/levelMath';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function getRotationClass(deg: ScreenQuadrant): string {
  switch (deg) {
    case 90:
      return 'rotate-90';
    case 180:
      return 'rotate-180';
    case 270:
      return '-rotate-90';
    default:
      return 'rotate-0';
  }
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('clinometer');
  const [tolerance, setTolerance] = useState<number>(() => readStorage('le_tolerance', 0.2));
  const [damping, setDamping] = useState<DampingMode>(() => readStorage('le_damping', 'balanced'));
  const [displayRateHz, setDisplayRateHz] = useState<DisplayRateHz>(() =>
    readStorage<DisplayRateHz>('le_rate', 4)
  );
  const [slopeUnit, setSlopeUnit] = useState<SlopeUnit>(() => readStorage('le_unit', 'deg'));
  const [decimalPrecision, setDecimalPrecision] = useState<DecimalPrecision>(() =>
    readStorage<DecimalPrecision>('le_precision', 2)
  );
  const [target, setTarget] = useState<ClinometerTarget>(0);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [autoRotateUI, setAutoRotateUI] = useState<boolean>(() =>
    readStorage('le_autorotate', true)
  );
  const [darkMode, setDarkMode] = useState<boolean>(() => readStorage('le_dark', false));
  const [isHeld, setIsHeld] = useState<boolean>(false);

  const [calibration, setCalibration] = useState<EdgeCalibrationState>(() =>
    readStorage<EdgeCalibrationState>('le_edge_cal', {
      ref1: null,
      ref2: null,
      offset: 0,
      updatedAt: null,
    })
  );

  const [previewActive, setPreviewActive] = useState<boolean>(false);
  const [previewAngle, setPreviewAngle] = useState<number>(1.25);
  const isOnline = useOnlineStatus();

  const {
    status,
    rawTelemetry,
    measurement,
    cssRotation,
    enableSensors,
    wakeLockActive,
    wakeLockSupported,
    toggleWakeLock,
  } = useLeftEdgeClinometer({
    damping,
    displayRateHz,
    offsetDeg: calibration.offset,
    isHeld,
    previewActive,
    previewAngle,
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem('le_dark', JSON.stringify(darkMode));
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem('le_tolerance', JSON.stringify(tolerance));
      window.localStorage.setItem('le_damping', JSON.stringify(damping));
      window.localStorage.setItem('le_rate', JSON.stringify(displayRateHz));
      window.localStorage.setItem('le_unit', JSON.stringify(slopeUnit));
      window.localStorage.setItem('le_precision', JSON.stringify(decimalPrecision));
      window.localStorage.setItem('le_autorotate', JSON.stringify(autoRotateUI));
      window.localStorage.setItem('le_edge_cal', JSON.stringify(calibration));
    } catch {
      // Ignore storage errors
    }
  }, [tolerance, damping, displayRateHz, slopeUnit, decimalPrecision, autoRotateUI, calibration]);

  const isLocked = Math.abs(getDeviationFromTarget(measurement.angle, target)) <= tolerance;
  const prevLockedRef = useRef<boolean>(false);

  useEffect(() => {
    const active =
      !isHeld && (status === 'streaming' || (previewActive && rawTelemetry.eventCount === 0));
    if (active && isLocked && !prevLockedRef.current) {
      if (audioEnabled) playTone(880, 1174.66, 0.16);
      triggerHapticPulse(18);
    }
    prevLockedRef.current = isLocked;
  }, [isLocked, isHeld, status, previewActive, rawTelemetry.eventCount, audioEnabled]);

  const handleCaptureRef1 = useCallback((rawAngle: number) => {
    setCalibration((prev) => {
      const nextOffset = prev.ref2 !== null ? (rawAngle + prev.ref2) / 2 : prev.offset;
      return {
        ref1: rawAngle,
        ref2: prev.ref2,
        offset: nextOffset,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleCaptureRef2 = useCallback((rawAngle: number) => {
    setCalibration((prev) => {
      const ref1 = prev.ref1 ?? rawAngle;
      return {
        ref1,
        ref2: rawAngle,
        offset: (ref1 + rawAngle) / 2,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleResetCalibration = useCallback(() => {
    setCalibration({
      ref1: null,
      ref2: null,
      offset: 0,
      updatedAt: null,
    });
  }, []);

  useEffect(() => {
    try {
      if (!window.history.state || !('screen' in window.history.state)) {
        window.history.replaceState({ screen: 'clinometer' }, '');
      }
    } catch {
      // Ignore history errors in restricted contexts
    }

    const handlePopState = (event: PopStateEvent) => {
      const next = (event.state as { screen?: AppScreen } | null)?.screen;
      if (next === 'clinometer' || next === 'calibration' || next === 'settings') {
        setScreen(next);
      } else {
        setScreen('clinometer');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback(
    (nextScreen: AppScreen) => {
      if (nextScreen === screen) return;

      try {
        if (nextScreen === 'clinometer') {
          const currentHistoryScreen = (
            window.history.state as { screen?: AppScreen } | null
          )?.screen;
          if (currentHistoryScreen === 'calibration' || currentHistoryScreen === 'settings') {
            window.history.back();
            return;
          }
          window.history.replaceState({ screen: 'clinometer' }, '');
        } else if (screen === 'clinometer') {
          window.history.pushState({ screen: nextScreen }, '');
        } else {
          window.history.replaceState({ screen: nextScreen }, '');
        }
      } catch {
        // Fallback to state-only navigation
      }

      setScreen(nextScreen);
    },
    [screen]
  );

  const navItems: { id: AppScreen; label: string; icon: typeof Compass }[] = [
    { id: 'clinometer', label: 'Clinometer', icon: Compass },
    { id: 'calibration', label: 'Calibration', icon: Scale },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const needsPermission = status === 'permission_required' || status === 'denied';
  const activeRotation: ScreenQuadrant = autoRotateUI ? cssRotation : 0;
  const isSideways = activeRotation === 90 || activeRotation === 270;

  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden bg-slate-50 dark:bg-[#07090E] text-slate-900 dark:text-slate-100">
      {/* Rotatable Viewport-Matched Container */}
      <div
        className={`fixed overflow-hidden transition-transform duration-200 ease-out ${
          isSideways
            ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 sideways-viewport'
            : 'inset-0 w-full h-full'
        } ${getRotationClass(activeRotation)}`}
      >
        <div className="w-full h-full flex flex-col overflow-hidden @container">
        {/* Compact Header */}
        <header className="shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
          <div className="max-w-5xl mx-auto px-3 @xl:px-6 h-10 @xl:h-11 flex items-center justify-between gap-6">
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              Level
            </span>

            <nav aria-label="Primary screens" className="hidden @xl:flex items-center gap-6">
              {navItems.map((item) => {
                const active = screen === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`py-1.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-sky-600 dark:border-cyan-400 text-slate-900 dark:text-slate-100'
                        : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="shrink-0">
              <button
                type="button"
                onClick={needsPermission ? enableSensors : () => setIsHeld((prev) => !prev)}
                className="min-h-[32px] px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {needsPermission ? 'Enable Sensors' : isHeld ? 'Resume' : 'Hold'}
              </button>
            </div>
          </div>
        </header>

        {/* Main Stage */}
        <main
          className={`flex-1 min-h-0 max-w-5xl w-full mx-auto px-2.5 @xl:px-6 py-1.5 @xl:py-2 ${
            screen === 'clinometer' ? 'overflow-hidden' : 'overflow-y-auto'
          }`}
        >
          {screen === 'clinometer' && (
            <ClinometerLevel
              status={status}
              onEnableSensors={enableSensors}
              measurement={measurement}
              tolerance={tolerance}
              slopeUnit={slopeUnit}
              decimalPrecision={decimalPrecision}
              target={target}
              onTargetChange={setTarget}
              isHeld={isHeld}
              onToggleHold={() => setIsHeld((prev) => !prev)}
              calibrationOffset={calibration.offset}
              isCalibrated={calibration.ref1 !== null && calibration.ref2 !== null}
            />
          )}

          {screen === 'calibration' && (
            <EdgeCalibration
              rawAngle={measurement.rawAngle}
              calibration={calibration}
              onCaptureRef1={handleCaptureRef1}
              onCaptureRef2={handleCaptureRef2}
              onResetCalibration={handleResetCalibration}
            />
          )}

          {screen === 'settings' && (
            <SettingsView
              status={status}
              rawTelemetry={rawTelemetry}
              onEnableSensors={enableSensors}
              tolerance={tolerance}
              onToleranceChange={setTolerance}
              damping={damping}
              onDampingChange={setDamping}
              displayRateHz={displayRateHz}
              onDisplayRateChange={setDisplayRateHz}
              slopeUnit={slopeUnit}
              onSlopeUnitChange={setSlopeUnit}
              decimalPrecision={decimalPrecision}
              onDecimalPrecisionChange={setDecimalPrecision}
              audioEnabled={audioEnabled}
              onToggleAudio={() => setAudioEnabled((prev) => !prev)}
              autoRotateUI={autoRotateUI}
              onToggleAutoRotate={() => setAutoRotateUI((prev) => !prev)}
              wakeLockActive={wakeLockActive}
              wakeLockSupported={wakeLockSupported}
              onToggleWakeLock={toggleWakeLock}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((prev) => !prev)}
              previewActive={previewActive}
              previewAngle={previewAngle}
              onTogglePreview={() => setPreviewActive((prev) => !prev)}
              onPreviewAngleChange={setPreviewAngle}
            />
          )}
        </main>

        {!isOnline && (
          <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium shadow-md whitespace-nowrap">
            ▲ Offline Mode — Running cached app
          </div>
        )}

        {/* Portrait Mobile Bottom Tab Bar (hidden in Landscape / Desktop @xl:) */}
        <nav
          aria-label="Mobile screens"
          className="@xl:hidden shrink-0 h-14 pb-[env(safe-area-inset-bottom)] bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 items-center"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-sky-600 dark:text-cyan-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </nav>
        </div>
      </div>
    </div>
  );
}
