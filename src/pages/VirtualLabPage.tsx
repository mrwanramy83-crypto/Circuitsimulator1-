import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Cpu } from 'lucide-react';
import missionsJson from '../data/virtualLabMissions.json';
import { VirtualLabDock, VirtualLabFeedback } from '../components/virtualLab/VirtualLabDock';
import { ProjectedLabel, VirtualLabEngine } from '../components/virtualLab/virtualLabScene';
import {
  LabCameraView,
  loadVirtualLabData,
  MissionJsonEntry,
  normalizeWirePair,
  saveVirtualLabData,
  UNO_ASSEMBLY_STEPS,
  UNO_FIND_TARGETS,
  UnoInspectPartId,
  UserWire,
  VirtualLabMode,
} from '../types/virtualLab';

const MISSIONS = missionsJson as MissionJsonEntry[];
const ACTIVE_MISSION = MISSIONS.find((m) => m.id === 'servo-knob') ?? MISSIONS[3];

const PIN_LABELS: Record<string, string> = {
  uno_5v: '5V',
  uno_gnd: 'GND',
  uno_a0: 'A0',
  uno_d9: 'D9~',
  pot_vcc: 'VCC',
  pot_gnd: 'GND',
  pot_sig: 'SIG',
  srv_vcc: 'VCC',
  srv_gnd: 'GND',
  srv_sig: 'SIG',
};

const COMPONENT_LABELS: Array<{ id: string; text: string }> = [
  { id: 'uno', text: 'Arduino Uno R3' },
  { id: 'pot', text: 'المقبض (10kΩ)' },
  { id: 'servo', text: 'سيرفو SG90' },
];

export default function VirtualLabPage() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VirtualLabEngine | null>(null);
  const labelElsRef = useRef<Record<string, HTMLElement | null>>({});
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [saved, setSaved] = useState(() => loadVirtualLabData());
  const [mode, setMode] = useState<VirtualLabMode>('mission');
  const [cameraView, setCameraView] = useState<LabCameraView>('iso');
  const [running, setRunning] = useState(false);
  const [wires, setWires] = useState<UserWire[]>([]);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [knobValue, setKnobValue] = useState<number>(() => loadVirtualLabData().knobValue);
  const [hasMovedKnobWhileLive, setHasMovedKnobWhileLive] = useState(false);
  const [feedback, setFeedback] = useState<VirtualLabFeedback | null>({
    tone: 'info',
    text: 'المس منفذين في المشهد 3D لتوصيل الأسلاك (6 أسلاك)، أو اضغط "وصّل لي" ثم "تشغيل".',
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Explorer: Find the part quiz
  const [findMode, setFindMode] = useState(false);
  const [findIndex, setFindIndex] = useState(0);
  const [findScore, setFindScore] = useState(0);
  const [highlightPartId, setHighlightPartId] = useState<UnoInspectPartId | null>(null);
  const [highlightTone, setHighlightTone] = useState<'ok' | 'bad' | 'info'>('info');

  // Explorer: Step-by-step assembly
  const [assemblyStep, setAssemblyStep] = useState(0);
  const [exploded, setExploded] = useState(false);
  const [autoAssembling, setAutoAssembling] = useState(false);

  const playTone = useCallback(
    (kind: 'tap' | 'ok' | 'bad' | 'done') => {
      if (!saved.soundEnabled || typeof window === 'undefined') return;
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new Ctx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        const now = ctx.currentTime;

        if (kind === 'tap') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(520, now);
          gain.gain.setValueAtTime(0.05, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
          osc.start(now);
          osc.stop(now + 0.09);
        } else if (kind === 'ok') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(587.33, now);
          osc.frequency.setValueAtTime(880, now + 0.07);
          gain.gain.setValueAtTime(0.06, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
          osc.start(now);
          osc.stop(now + 0.2);
        } else if (kind === 'bad') {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(210, now);
          osc.frequency.linearRampToValueAtTime(155, now + 0.16);
          gain.gain.setValueAtTime(0.045, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          osc.start(now);
          osc.stop(now + 0.21);
        } else {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(523.25, now);
          osc.frequency.setValueAtTime(659.25, now + 0.08);
          osc.frequency.setValueAtTime(783.99, now + 0.16);
          gain.gain.setValueAtTime(0.07, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
          osc.start(now);
          osc.stop(now + 0.35);
        }
      } catch {
        // ignore audio failures
      }
    },
    [saved.soundEnabled]
  );

  const requiredMap = useMemo(() => {
    const map = new Map<string, (typeof ACTIVE_MISSION.requiredWires)[number]>();
    ACTIVE_MISSION.requiredWires.forEach((req) => {
      map.set(normalizeWirePair(req.from, req.to), req);
    });
    return map;
  }, []);

  const connectedKeys = useMemo(() => new Set(wires.map((w) => w.id)), [wires]);
  const allWiresConnected = connectedKeys.size >= ACTIVE_MISSION.requiredWires.length;
  const servoAngleDeg = running && allWiresConnected ? Math.round((knobValue / 1023) * 180) : 0;

  const nextWireHint = useMemo(() => {
    const next = ACTIVE_MISSION.requiredWires.find(
      (req) => !connectedKeys.has(normalizeWirePair(req.from, req.to))
    );
    return next ? `التالي: ${next.hintAr}` : null;
  }, [connectedKeys]);

  // Persist helper
  const updateSaved = useCallback((updater: (prev: typeof saved) => typeof saved) => {
    setSaved((prev) => {
      const next = updater(prev);
      saveVirtualLabData(next);
      return next;
    });
  }, []);

  // Mark mission complete once user runs wired circuit & moves the knob
  useEffect(() => {
    if (
      allWiresConnected &&
      running &&
      hasMovedKnobWhileLive &&
      !saved.completedMissions.includes(ACTIVE_MISSION.id)
    ) {
      updateSaved((prev) => ({
        ...prev,
        completedMissions: [...prev.completedMissions, ACTIVE_MISSION.id],
      }));
      playTone('done');
      setFeedback({
        tone: 'ok',
        text: 'ممتاز! أكملت مهمة "servo يتبع المقبض" على Uno R3 وتم حفظ تقدمك محلياً.',
      });
    }
  }, [allWiresConnected, running, hasMovedKnobWhileLive, saved.completedMissions, updateSaved, playTone]);

  // Refs for latest callbacks inside Three.js engine
  const handlePinClickRef = useRef<(pinId: string) => void>(() => undefined);
  const handlePartClickRef = useRef<(partId: UnoInspectPartId) => void>(() => undefined);

  handlePinClickRef.current = (pinId: string) => {
    if (!selectedPinId) {
      setSelectedPinId(pinId);
      playTone('tap');
      setFeedback({
        tone: 'info',
        text: `تم اختيار المنفذ ${PIN_LABELS[pinId] ?? pinId} — المس الآن المنفذ المقابل لتوصيل السلك.`,
      });
      return;
    }

    if (selectedPinId === pinId) {
      setSelectedPinId(null);
      return;
    }

    const pairKey = normalizeWirePair(selectedPinId, pinId);
    const req = requiredMap.get(pairKey);

    if (!req) {
      playTone('bad');
      const aLbl = PIN_LABELS[selectedPinId] ?? selectedPinId;
      const bLbl = PIN_LABELS[pinId] ?? pinId;
      setFeedback({
        tone: 'bad',
        text: `توصيل خاطئ بين ${aLbl} و${bLbl}. راجع ألوان الأطراف: المقبض (5V/GND/A0)، والسيرفو (5V/GND/D9~).`,
      });
      setSelectedPinId(null);
      return;
    }

    if (connectedKeys.has(pairKey)) {
      playTone('tap');
      setFeedback({ tone: 'info', text: `السلك "${req.labelAr}" موصول بالفعل.` });
      setSelectedPinId(null);
      return;
    }

    const newWire: UserWire = {
      id: pairKey,
      from: req.from,
      to: req.to,
      color: req.color,
      labelAr: req.labelAr,
    };
    const nextWires = [...wires, newWire];
    setWires(nextWires);
    setSelectedPinId(null);

    if (nextWires.length >= ACTIVE_MISSION.requiredWires.length) {
      playTone('done');
      setFeedback({
        tone: 'ok',
        text: 'اكتملت جميع التوصيلات الـ 6 بنجاح! اضغط "تشغيل" وحرّك المقبض لمشاهدة السيرفو.',
      });
    } else {
      playTone('ok');
      setFeedback({
        tone: 'ok',
        text: `تم توصيل "${req.labelAr}" بنجاح (${nextWires.length}/${ACTIVE_MISSION.requiredWires.length}).`,
      });
    }
  };

  handlePartClickRef.current = (partId: UnoInspectPartId) => {
    if (mode !== 'explore') return;

    if (findMode) {
      const target = UNO_FIND_TARGETS[findIndex];
      if (!target) return;

      if (partId === target.id) {
        playTone('ok');
        const nextScore = findScore + 1;
        setFindScore(nextScore);
        setHighlightPartId(partId);
        setHighlightTone('ok');

        if (nextScore > saved.findBestScore) {
          updateSaved((prev) => ({ ...prev, findBestScore: nextScore }));
        }

        if (findIndex + 1 >= UNO_FIND_TARGETS.length) {
          setFeedback({
            tone: 'ok',
            text: `أحسنت! أنهيت اختبار "ابحث عن القطعة" بنتيجة ${nextScore}/${UNO_FIND_TARGETS.length}.`,
          });
          setFindMode(false);
        } else {
          setFindIndex((i) => i + 1);
          setFeedback({ tone: 'ok', text: 'إجابة صحيحة! انتقل للسؤال التالي.' });
        }
      } else {
        playTone('bad');
        setHighlightPartId(partId);
        setHighlightTone('bad');
        setFeedback({
          tone: 'bad',
          text: `هذه ليست القطعة المطلوبة. تلميح: ${target.hintAr}`,
        });
      }
      window.setTimeout(() => setHighlightPartId(null), 1300);
      return;
    }

    // Normal explorer tap inspects that component's assembly step
    const step = UNO_ASSEMBLY_STEPS.find((s) => s.partId === partId);
    if (step) {
      playTone('tap');
      setHighlightPartId(partId);
      setHighlightTone('info');
      setFeedback({ tone: 'info', text: `${step.titleAr}: ${step.descAr}` });
      window.setTimeout(() => setHighlightPartId(null), 1500);
    }
  };

  const handleLabelsUpdate = useCallback((labels: ProjectedLabel[]) => {
    for (let i = 0; i < labels.length; i++) {
      const l = labels[i];
      const el = labelElsRef.current[l.id];
      if (!el) continue;
      if (!l.visible) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
      } else {
        el.style.opacity = '1';
        el.style.transform = `translate3d(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.pointerEvents = l.id.startsWith('pin:') ? 'auto' : 'none';
      }
    }
  }, []);

  // Mount Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new VirtualLabEngine(
      container,
      {
        onPinClick: (pinId) => handlePinClickRef.current(pinId),
        onPartClick: (partId) => handlePartClickRef.current(partId),
        onLabelsUpdate: handleLabelsUpdate,
      },
      {
        mode,
        running,
        knobValue,
        allWiresConnected,
        selectedPinId,
        assemblyStep,
        exploded,
        highlightPartId,
        highlightTone,
        wires,
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync React state into Three.js engine
  useEffect(() => {
    engineRef.current?.applyState({
      mode,
      running,
      knobValue,
      allWiresConnected,
      selectedPinId,
      assemblyStep,
      exploded,
      highlightPartId,
      highlightTone,
      wires,
    });
  }, [
    mode,
    running,
    knobValue,
    allWiresConnected,
    selectedPinId,
    assemblyStep,
    exploded,
    highlightPartId,
    highlightTone,
    wires,
  ]);

  // Auto-assemble timer
  useEffect(() => {
    if (!autoAssembling || mode !== 'explore') return;
    const id = window.setInterval(() => {
      setAssemblyStep((prev) => {
        if (prev >= UNO_ASSEMBLY_STEPS.length) {
          setAutoAssembling(false);
          setFeedback({ tone: 'ok', text: 'اكتمل تركيب جميع أجزاء لوحة Arduino Uno R3!' });
          return 0;
        }
        return prev + 1;
      });
    }, 1800);
    return () => window.clearInterval(id);
  }, [autoAssembling, mode]);

  // Fullscreen change listener
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
      }
    };
  }, []);

  // Desktop keyboard shortcuts (Space run/stop, 1-4 camera views, A auto-wire, R reset view)
  const shortcutHandlersRef = useRef({
    toggleRun: () => undefined as void,
    autoWire: () => undefined as void,
    setView: (_v: LabCameraView) => undefined as void,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === ' ') {
        e.preventDefault();
        shortcutHandlersRef.current.toggleRun();
      } else if (k === 'a') {
        shortcutHandlersRef.current.autoWire();
      } else if (k === 'r' || k === '1') {
        shortcutHandlersRef.current.setView('iso');
      } else if (k === '2') {
        shortcutHandlersRef.current.setView('top');
      } else if (k === '3') {
        shortcutHandlersRef.current.setView('bottom');
      } else if (k === '4') {
        shortcutHandlersRef.current.setView('front');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleModeChange = (nextMode: VirtualLabMode) => {
    setMode(nextMode);
    setSelectedPinId(null);
    if (nextMode !== 'explore') {
      setFindMode(false);
      setAutoAssembling(false);
      setExploded(false);
      setAssemblyStep(0);
    }
    engineRef.current?.setCameraView(cameraView, false);
    if (nextMode === 'explore') {
      setFeedback({
        tone: 'info',
        text: 'دوّر لوحة Uno R3 بحرية، جرّب منظور "سفلي"، أو اضغط "ابحث عن القطعة" و"ركّبها".',
      });
    }
  };

  const handleCameraViewChange = (view: LabCameraView) => {
    setCameraView(view);
    engineRef.current?.setCameraView(view, false);
  };

  const handleAutoWire = () => {
    const wired: UserWire[] = ACTIVE_MISSION.requiredWires.map((req) => ({
      id: normalizeWirePair(req.from, req.to),
      from: req.from,
      to: req.to,
      color: req.color,
      labelAr: req.labelAr,
    }));
    setWires(wired);
    setSelectedPinId(null);
    playTone('done');
    setFeedback({
      tone: 'ok',
      text: 'تم توصيل جميع الأسلاك الـ 6 تلقائياً. اضغط "تشغيل" وحرّك المقبض الآن.',
    });
  };

  const handleClearWires = () => {
    setWires([]);
    setSelectedPinId(null);
    setRunning(false);
    playTone('tap');
    setFeedback({ tone: 'info', text: 'تمت إزالة الأسلاك. يمكنك إعادة التوصيل يدوياً أو بضغط "وصّل لي".' });
  };

  const handleToggleRun = () => {
    if (!running && !allWiresConnected) {
      playTone('bad');
      setFeedback({
        tone: 'bad',
        text: `يجب توصيل جميع الأسلاك أولاً (${wires.length}/${ACTIVE_MISSION.requiredWires.length}). اضغط "وصّل لي" أو أكمل التوصيل يدوياً.`,
      });
      return;
    }
    const next = !running;
    setRunning(next);
    playTone(next ? 'ok' : 'tap');
    setFeedback({
      tone: next ? 'ok' : 'info',
      text: next
        ? 'تم تشغيل Uno R3! حرّك منزلق المقبض لتدوير ذراع السيرفو فوراً.'
        : 'تم إيقاف المحاكاة.',
    });
  };

  shortcutHandlersRef.current = {
    toggleRun: handleToggleRun,
    autoWire: handleAutoWire,
    setView: handleCameraViewChange,
  };

  const handleKnobChange = (val: number) => {
    setKnobValue(val);
    updateSaved((prev) => ({ ...prev, knobValue: val }));
    if (running && allWiresConnected) {
      setHasMovedKnobWhileLive(true);
    }
  };

  const handleToggleSound = () => {
    updateSaved((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      } else {
        setIsFullscreen((v) => !v);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const handleToggleFindMode = () => {
    const next = !findMode;
    setFindMode(next);
    setAutoAssembling(false);
    setExploded(false);
    setAssemblyStep(0);
    if (next) {
      setFindIndex(0);
      setFindScore(0);
      handleCameraViewChange('iso');
      setFeedback({ tone: 'info', text: 'المس القطعة المطلوبة مباشرةً على لوحة Uno R3.' });
    } else {
      setFeedback(null);
    }
  };

  const handleToggleAutoAssemble = () => {
    setFindMode(false);
    setExploded(false);
    if (autoAssembling) {
      setAutoAssembling(false);
    } else {
      setAssemblyStep((s) => (s === 0 || s >= UNO_ASSEMBLY_STEPS.length ? 1 : s));
      setAutoAssembling(true);
      handleCameraViewChange('iso');
    }
  };

  const handlePrevAssembly = () => {
    setAutoAssembling(false);
    setExploded(false);
    setAssemblyStep((s) => Math.max(1, s - 1));
  };

  const handleNextAssembly = () => {
    setAutoAssembling(false);
    setExploded(false);
    setAssemblyStep((s) => (s >= UNO_ASSEMBLY_STEPS.length ? 0 : s + 1));
  };

  const handleToggleExplode = () => {
    setAutoAssembling(false);
    setFindMode(false);
    setAssemblyStep(0);
    setExploded((v) => !v);
  };

  const handleResetAssembly = () => {
    setAutoAssembling(false);
    setExploded(false);
    setAssemblyStep(0);
  };

  const missionDone = saved.completedMissions.includes(ACTIVE_MISSION.id);
  const activeFindTarget = findMode ? UNO_FIND_TARGETS[findIndex] : null;

  return (
    <div ref={rootRef} dir="rtl" className="flex-1 flex flex-col min-h-0 w-full studio-canvas overflow-hidden">
      {/* Top Studio Header Strip */}
      <div className="shrink-0 studio-surface border-b border-[var(--border-subtle)] px-3 sm:px-5 py-2 flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 studio-ui-radius-sm studio-accent-btn flex items-center justify-center shrink-0">
            <Cpu className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
              المختبر الافتراضي 3D · {ACTIVE_MISSION.titleAr}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">
              Arduino Uno R3 · {ACTIVE_MISSION.levelAr} · {ACTIVE_MISSION.durationAr}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden xl:flex items-center gap-2 text-[10.5px] text-[var(--text-secondary)] me-1" dir="ltr">
            <span className="inline-flex items-center gap-1"><kbd className="cf-kbd">Space</kbd> Run</span>
            <span className="inline-flex items-center gap-1"><kbd className="cf-kbd">A</kbd> Auto-Wire</span>
            <span className="inline-flex items-center gap-1"><kbd className="cf-kbd">1-4</kbd> View</span>
            <span className="inline-flex items-center gap-1"><kbd className="cf-kbd">R</kbd> Reset</span>
          </div>
          {missionDone && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 studio-ui-radius-sm studio-inset border border-[var(--border-subtle)] text-[var(--signal-high)] text-[11px] font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>مكتملة</span>
            </span>
          )}
          <span
            dir="ltr"
            className="hidden sm:inline-flex px-2.5 py-1 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)] text-[var(--text-primary)] font-mono-tech tabular-nums text-[11px] font-bold"
          >
            {running && allWiresConnected ? `SERVO ${servoAngleDeg}°` : 'READY'}
          </span>
        </div>
      </div>

      {/* Widescreen Desktop Split Workspace: Full-height 3D Viewport + Side Inspector */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
      {/* Main 3D Viewport */}
      <div className="relative flex-1 min-h-[240px] lg:min-h-0 w-full overflow-hidden">
        <div ref={mountRef} className="absolute inset-0 w-full h-full" />

        {/* Projected 3D Labels Overlay (opaque badges, zero backdrop-blur) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden select-none">
          {COMPONENT_LABELS.map((item) => (
            <div
              key={item.id}
              ref={(el) => {
                labelElsRef.current[item.id] = el;
              }}
              style={{ opacity: 0, willChange: 'transform, opacity' }}
              className="absolute top-0 left-0 px-2.5 py-1 rounded-xl studio-surface border border-[var(--maro-hairline)] shadow-lg text-[11px] font-bold text-[var(--text-primary)] whitespace-nowrap"
            >
              {item.text}
            </div>
          ))}

          {Object.entries(PIN_LABELS).map(([pinId, text]) => {
            const isSelected = selectedPinId === pinId;
            return (
              <button
                key={pinId}
                type="button"
                ref={(el) => {
                  labelElsRef.current[`pin:${pinId}`] = el;
                }}
                onClick={() => handlePinClickRef.current(pinId)}
                style={{ opacity: 0, willChange: 'transform, opacity' }}
                dir="ltr"
                className={`absolute top-0 left-0 px-1.5 py-0.5 rounded-lg border text-[10px] font-mono font-bold shadow-sm transition-colors ${
                  isSelected
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)] border-[var(--accent-primary)]'
                    : 'studio-surface text-[var(--text-primary)] border-[var(--maro-copper-line)] hover:bg-[var(--accent-primary)]/20'
                }`}
              >
                {text}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile-First Arabic RTL Bottom Dock */}
      <VirtualLabDock
        mode={mode}
        onModeChange={handleModeChange}
        missions={MISSIONS}
        activeMission={ACTIVE_MISSION}
        completedMissions={saved.completedMissions}
        activeBoard="uno"
        onBoardNotice={(boardName) =>
          setFeedback({
            tone: 'info',
            text: `لوحة ${boardName} ستُضاف في التوسعة القادمة بعد موافقتك على النسخة الأولى (Uno R3).`,
          })
        }
        cameraView={cameraView}
        onCameraViewChange={handleCameraViewChange}
        running={running}
        onToggleRun={handleToggleRun}
        connectedWireCount={wires.length}
        requiredWireCount={ACTIVE_MISSION.requiredWires.length}
        onAutoWire={handleAutoWire}
        onClearWires={handleClearWires}
        soundEnabled={saved.soundEnabled}
        onToggleSound={handleToggleSound}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        knobValue={knobValue}
        onKnobChange={handleKnobChange}
        servoAngleDeg={servoAngleDeg}
        feedback={feedback}
        nextWireHint={nextWireHint}
        findMode={findMode}
        onToggleFindMode={handleToggleFindMode}
        findPrompt={activeFindTarget?.promptAr ?? null}
        findHint={activeFindTarget?.hintAr ?? null}
        findScore={findScore}
        findTotal={UNO_FIND_TARGETS.length}
        findBestScore={saved.findBestScore}
        assemblyStep={assemblyStep}
        exploded={exploded}
        autoAssembling={autoAssembling}
        onPrevAssembly={handlePrevAssembly}
        onNextAssembly={handleNextAssembly}
        onToggleAutoAssemble={handleToggleAutoAssemble}
        onToggleExplode={handleToggleExplode}
        onResetAssembly={handleResetAssembly}
      />
      </div>
    </div>
  );
}
