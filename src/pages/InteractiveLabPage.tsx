import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Power, RotateCcw } from 'lucide-react';
import { InteractiveLabDock } from '../components/interactiveLab/InteractiveLabDock';
import { LedCircuitEngine } from '../components/interactiveLab/ledCircuitScene';
import {
  calculateLedCircuit,
  LabCameraPreset,
  LED_SPECS,
  LedCircuitState,
  LessonPartId,
  LessonTabId,
  loadInteractiveLabData,
  saveInteractiveLabData,
} from '../types/interactiveLab';

export const InteractiveLabPage: React.FC = () => {
  const initialData = useMemo(() => loadInteractiveLabData(), []);
  const [circuit, setCircuit] = useState<LedCircuitState>(initialData.circuit);
  const [completedLessons, setCompletedLessons] = useState<string[]>(initialData.completedLessons);
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<LessonTabId>('circuit');
  const [cameraPreset, setCameraPreset] = useState<LabCameraPreset>('iso');
  const [selectedPart, setSelectedPart] = useState<LessonPartId | null>(null);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LedCircuitEngine | null>(null);
  const labelRefs = useRef<Record<LessonPartId, HTMLButtonElement | null>>({
    battery: null,
    switch: null,
    potentiometer: null,
    led: null,
  });

  const metrics = useMemo(() => calculateLedCircuit(circuit), [circuit]);

  // Persist progress & circuit settings locally
  useEffect(() => {
    saveInteractiveLabData({ completedLessons, circuit });
  }, [completedLessons, circuit]);

  // Push circuit updates into running Three.js engine without tearing down canvas
  useEffect(() => {
    engineRef.current?.updateState(circuit);
  }, [circuit]);

  const updateCircuit = useCallback((patch: Partial<LedCircuitState>) => {
    setCircuit((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleSwitch = useCallback(() => {
    setCircuit((prev) => ({ ...prev, switchClosed: !prev.switchClosed }));
  }, []);

  const handleSelectPart = useCallback((part: LessonPartId) => {
    setSelectedPart(part);
    engineRef.current?.focusPart(part);
    setDockOpen(true);
    setActiveTab('parts');
  }, []);

  const handleFocusPartFromDock = useCallback((part: LessonPartId) => {
    setSelectedPart(part);
    engineRef.current?.focusPart(part);
  }, []);

  const handleCameraPreset = useCallback((preset: LabCameraPreset) => {
    setCameraPreset(preset);
    setSelectedPart(null);
    engineRef.current?.focusPart(null);
    engineRef.current?.setCameraPreset(preset);
  }, []);

  const handleToggleCompleteLed = useCallback(() => {
    setCompletedLessons((prev) =>
      prev.includes('led') ? prev.filter((id) => id !== 'led') : [...prev, 'led']
    );
  }, []);

  // Mount Three.js engine once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new LedCircuitEngine(el, initialData.circuit, {
      onToggleSwitch: () => {
        setCircuit((prev) => ({ ...prev, switchClosed: !prev.switchClosed }));
      },
      onSelectPart: (part) => {
        setSelectedPart(part);
      },
      onProjectLabels: (coords) => {
        (['battery', 'switch', 'potentiometer', 'led'] as LessonPartId[]).forEach((id) => {
          const dom = labelRefs.current[id];
          if (!dom) return;
          const c = coords[id];
          if (!c.visible) {
            dom.style.opacity = '0';
            dom.style.pointerEvents = 'none';
            return;
          }
          dom.style.opacity = '1';
          dom.style.pointerEvents = 'auto';
          dom.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
        });
      },
    });
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === 'h') setDockOpen((v) => !v);
      else if (k === ' ') {
        e.preventDefault();
        setCircuit((prev) => ({ ...prev, switchClosed: !prev.switchClosed }));
      } else if (k === 'r') {
        setSelectedPart(null);
        setCameraPreset('iso');
        engine.focusPart(null);
        engine.setCameraPreset('iso');
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, [initialData.circuit]);

  const ledSpec = LED_SPECS[circuit.ledColor];

  return (
    <div
      dir="rtl"
      className="relative flex-1 min-h-0 w-full overflow-hidden studio-canvas text-[var(--text-primary)]"
    >
      {/* Isolated WebGL Canvas Mount */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full touch-none" />

      {/* Projected 3D Component Labels (zero React re-renders per frame) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        <button
          ref={(el) => {
            labelRefs.current.battery = el;
          }}
          type="button"
          onClick={() => handleSelectPart('battery')}
          className="absolute top-0 left-0 opacity-0 rounded-xl border border-[var(--maro-hairline)] studio-surface px-2.5 py-1 shadow-lg text-center transition-colors hover:border-[var(--accent-primary)]"
        >
          <div className="text-[11px] font-bold text-[var(--text-primary)] whitespace-nowrap">
            مصدر الجهد
          </div>
          <div className="font-mono-tech text-[11px] font-semibold text-amber-500 dark:text-amber-300" dir="ltr">
            {circuit.supplyVoltage.toFixed(1)} V
          </div>
        </button>

        <button
          ref={(el) => {
            labelRefs.current.switch = el;
          }}
          type="button"
          onClick={toggleSwitch}
          className={`absolute top-0 left-0 opacity-0 rounded-xl border px-2.5 py-1 shadow-lg text-center transition-colors ${
            circuit.switchClosed
              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]'
              : 'border-[var(--maro-hairline)] studio-surface text-[var(--text-secondary)]'
          }`}
        >
          <div className="text-[11px] font-bold whitespace-nowrap">المفتاح</div>
          <div className="text-[10.5px] font-semibold whitespace-nowrap">
            {circuit.switchClosed ? 'مغلق (ON)' : 'مفتوح (OFF)'}
          </div>
        </button>

        <button
          ref={(el) => {
            labelRefs.current.potentiometer = el;
          }}
          type="button"
          onClick={() => handleSelectPart('potentiometer')}
          className="absolute top-0 left-0 opacity-0 rounded-xl border border-[var(--maro-hairline)] studio-surface px-2.5 py-1 shadow-lg text-center transition-colors hover:border-[var(--accent-primary)]"
        >
          <div className="text-[11px] font-bold text-[var(--text-primary)] whitespace-nowrap">
            مقاومة متغيرة
          </div>
          <div className="font-mono-tech text-[11px] font-semibold text-[var(--accent-primary)]" dir="ltr">
            {circuit.resistanceOhms} Ω
          </div>
        </button>

        <button
          ref={(el) => {
            labelRefs.current.led = el;
          }}
          type="button"
          onClick={() => handleSelectPart('led')}
          className={`absolute top-0 left-0 opacity-0 rounded-xl border px-2.5 py-1 shadow-lg text-center transition-colors ${
            metrics.status === 'danger'
              ? 'border-rose-500/70 bg-rose-500/20 text-rose-600 dark:text-rose-200'
              : 'border-[var(--maro-hairline)] studio-surface text-[var(--text-primary)]'
          }`}
        >
          <div className="text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: ledSpec.hex }}
            />
            <span>LED {ledSpec.nameAr}</span>
          </div>
          <div
            className={`font-mono-tech text-[11px] font-bold ${
              metrics.status === 'danger' ? 'text-rose-500 dark:text-rose-300' : 'text-[var(--signal-high)]'
            }`}
            dir="ltr"
          >
            {metrics.currentMa.toFixed(1)} mA
          </div>
        </button>
      </div>

      {/* Minimal Top Floating Header (leaves 3D center 100% unobstructed) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 p-3 sm:p-5">
        <div className="pointer-events-auto rounded-2xl border border-[var(--maro-hairline)] studio-surface px-3.5 py-2 shadow-lg">
          <div className="text-[11px] font-semibold text-[var(--accent-primary)]">
            دروس 3D · الدرس 3 من 5
          </div>
          <h1 className="text-sm sm:text-base font-bold text-[var(--text-primary)] leading-snug">
            دارة LED والمقاومة المتغيرة
          </h1>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <div className="hidden lg:flex items-center gap-2 rounded-xl border border-[var(--maro-hairline)] studio-surface px-2.5 py-1.5 text-[10.5px] text-[var(--text-secondary)] shadow-lg" dir="ltr">
            <span className="inline-flex items-center gap-1"><kbd className="cf-kbd">Space</kbd> Switch</span>
            <span className="inline-flex items-center gap-1"><kbd className="cf-kbd">H</kbd> Panel</span>
            <span className="inline-flex items-center gap-1"><kbd className="cf-kbd">R</kbd> Reset</span>
          </div>
          <button
            type="button"
            onClick={toggleSwitch}
            aria-label="تبديل المفتاح"
            className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 shadow-lg transition-colors ${
              circuit.switchClosed
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-fg)]'
                : 'border-[var(--maro-hairline)] studio-surface text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {circuit.switchClosed ? 'مغلق' : 'مفتوح'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleCameraPreset('iso')}
            title="إعادة ضبط الكاميرا"
            aria-label="إعادة ضبط الكاميرا"
            className="h-9 w-9 rounded-xl border border-[var(--maro-hairline)] studio-surface text-[var(--text-primary)] hover:border-[var(--accent-primary)] inline-flex items-center justify-center shadow-lg transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Collapsible Mobile-First Arabic RTL Bottom Dock */}
      <InteractiveLabDock
        open={dockOpen}
        onToggleOpen={() => setDockOpen((v) => !v)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        state={circuit}
        metrics={metrics}
        onChangeState={updateCircuit}
        cameraPreset={cameraPreset}
        onChangeCameraPreset={handleCameraPreset}
        selectedPart={selectedPart}
        onFocusPart={handleFocusPartFromDock}
        completedLessons={completedLessons}
        onToggleCompleteLed={handleToggleCompleteLed}
      />
    </div>
  );
};

export default InteractiveLabPage;
