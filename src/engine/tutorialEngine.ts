import { ChallengeTracker } from '../data/challenges';
import { TutorialStep, TutorialTrack, TutorialWireSpec } from '../data/tutorials';
import { computePinHoles, getBoardCount, getInternalNetId, makeRailHole } from './breadboard';
import { createDefaultICMemory, simulateCircuitStep } from './simulator';
import { BreadboardComponent, CircuitProject, ICInternalMemory, SimulationSnapshot } from '../types/circuit';
import { StudioLang } from '../types/studio';

export interface TutorialTargetVisual {
  primaryHoles: string[];
  secondaryHoles: string[];
  wirePairs: Array<{ fromHole: string; toHole: string; color: string }>;
  label?: string;
}

export interface TutorialStepEvaluation {
  completed: boolean;
  wireStatuses: boolean[];
  remainingWires: TutorialWireSpec[];
  nextWire: TutorialWireSpec | null;
  visual: TutorialTargetVisual;
  verifyDetail?: string;
  feedbackHint?: string;
}

export interface TruthTableGradeRow {
  index: number;
  label?: string;
  inputs: Record<string, 0 | 1>;
  expected: Record<string, 0 | 1>;
  actual: Record<string, 0 | 1 | null>;
  pass: boolean;
  note?: string;
}

export interface TruthTableGradeResult {
  passed: boolean;
  passedCount: number;
  totalCount: number;
  errorMessage?: string;
  rows: TruthTableGradeRow[];
}

class NetUF {
  parent = new Map<string, string>();
  find(k: string): string {
    if (!this.parent.has(k)) this.parent.set(k, k);
    let r = k;
    while (this.parent.get(r) !== r) r = this.parent.get(r)!;
    let cur = k;
    while (cur !== r) {
      const n = this.parent.get(cur)!;
      this.parent.set(cur, r);
      cur = n;
    }
    return r;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}

function buildConnectivityGraph(project: CircuitProject): NetUF {
  const uf = new NetUF();
  const cfg = project.protoConfig;
  const cuts = project.trackCuts ?? [];
  for (const w of project.wires) {
    uf.union(getInternalNetId(w.fromHole, cfg, cuts), getInternalNetId(w.toHole, cfg, cuts));
  }
  for (const sb of project.solderBridges ?? []) {
    uf.union(getInternalNetId(sb.fromHole, cfg, cuts), getInternalNetId(sb.toHole, cfg, cuts));
  }
  const bCount = getBoardCount(project.boardCount ?? project.dualBoard);
  if (project.bridgePowerRails && bCount > 1) {
    for (let b = 0; b < bCount; b++) {
      uf.union(getInternalNetId(makeRailHole(b, 'L+', 1), cfg, cuts), getInternalNetId(makeRailHole(b, 'R+', 1), cfg, cuts));
      uf.union(getInternalNetId(makeRailHole(b, 'L-', 1), cfg, cuts), getInternalNetId(makeRailHole(b, 'R-', 1), cfg, cuts));
      if (b < bCount - 1) {
        uf.union(getInternalNetId(makeRailHole(b, 'R+', 1), cfg, cuts), getInternalNetId(makeRailHole(b + 1, 'L+', 1), cfg, cuts));
        uf.union(getInternalNetId(makeRailHole(b, 'R-', 1), cfg, cuts), getInternalNetId(makeRailHole(b + 1, 'L-', 1), cfg, cuts));
      }
    }
  }
  return uf;
}

export function areHolesElectricallyConnected(
  uf: NetUF,
  holeA: string,
  holeB: string,
  project?: CircuitProject
): boolean {
  const cfg = project?.protoConfig;
  const cuts = project?.trackCuts ?? [];
  return uf.find(getInternalNetId(holeA, cfg, cuts)) === uf.find(getInternalNetId(holeB, cfg, cuts));
}

function componentMatchesExpectedPlacement(
  comp: BreadboardComponent,
  step: TutorialStep,
  project: CircuitProject
): boolean {
  if (!step.componentType || comp.type !== step.componentType) return false;
  if (!step.anchorHole) return true;

  const expectedPins =
    computePinHoles(
      step.componentType,
      step.anchorHole,
      step.componentProps ?? {},
      'tut_exp',
      project.protoConfig,
      project.boardStyle
    ) ?? [step.anchorHole];

  const cfg = project.protoConfig;
  const cuts = project.trackCuts ?? [];
  const expectedNets = new Set(expectedPins.map((h) => getInternalNetId(h, cfg, cuts)));
  const actualNets = new Set(comp.pinHoles.map((h) => getInternalNetId(h, cfg, cuts)));

  if (expectedNets.size === actualNets.size && [...expectedNets].every((n) => actualNets.has(n))) {
    return true;
  }
  return false;
}

export function runTruthTableGrader(
  track: TutorialTrack,
  project: CircuitProject,
  lang: StudioLang = 'en'
): TruthTableGradeResult {
  const isAr = lang === 'ar';
  const spec = track.truthTable;
  if (!spec) {
    return {
      passed: false,
      passedCount: 0,
      totalCount: 0,
      errorMessage: isAr ? 'لا يوجد جدول حقيقة لهذه المهمة.' : 'No truth-table spec for this mission.',
      rows: [],
    };
  }

  const missingInputs = spec.inputDefs.filter(
    (def) => !project.components.some((c) => c.type === 'SLIDE_SWITCH' && c.anchorHole === def.anchorHole)
  );
  if (missingInputs.length > 0) {
    const names = missingInputs.map((d) => `${d.label} (${d.anchorHole})`).join(', ');
    return {
      passed: false,
      passedCount: 0,
      totalCount: spec.rows.length,
      errorMessage: isAr
        ? `مفاتيح الإدخال مفقودة أو في مكان غير صحيح: ${names}`
        : `Missing or misplaced input switch(es): ${names}`,
      rows: [],
    };
  }

  const missingOutputs = spec.outputDefs.filter(
    (def) => !project.components.some((c) => c.type === 'LED' && c.anchorHole === def.ledAnchorHole)
  );
  if (missingOutputs.length > 0) {
    const names = missingOutputs.map((d) => `${d.label} (${d.ledAnchorHole})`).join(', ');
    return {
      passed: false,
      passedCount: 0,
      totalCount: spec.rows.length,
      errorMessage: isAr
        ? `مصابيح الخرج مفقودة أو في مكان غير صحيح: ${names}`
        : `Missing or misplaced output LED(s): ${names}`,
      rows: [],
    };
  }

  const applyInputsAndSettle = (
    inputs: Record<string, 0 | 1>,
    memory: Record<string, ICInternalMemory>,
    tickStart: number
  ): { snap: SimulationSnapshot; nextMem: Record<string, ICInternalMemory>; nextTick: number } => {
    const clonedComponents: BreadboardComponent[] = project.components.map((c) => {
      const def = spec.inputDefs.find((d) => d.anchorHole === c.anchorHole && c.type === 'SLIDE_SWITCH');
      if (def && inputs[def.key] !== undefined) {
        return {
          ...c,
          props: {
            ...c.props,
            switchPos: inputs[def.key] === 1 ? 'left' : 'right',
          },
        };
      }
      if (c.type === 'BATTERY_9V') {
        return { ...c, props: { ...c.props, batteryOn: true } };
      }
      return { ...c, props: { ...c.props } };
    });

    let curMem = memory;
    let tick = tickStart;
    let snap!: SimulationSnapshot;
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      snap = simulateCircuitStep({
        components: clonedComponents,
        wires: project.wires,
        netLabels: project.netLabels,
        solderJoints: project.solderJoints,
        solderBridges: project.solderBridges,
        dualBoard: project.dualBoard,
        boardCount: project.boardCount,
        bridgePowerRails: project.bridgePowerRails,
        protoConfig: project.protoConfig,
        trackCuts: project.trackCuts,
        autoSolderMode: project.autoSolderMode ?? true,
        dtMs: 16,
        prevMemory: curMem,
        tickCount: tick,
        advanceClocks: true,
        simTimeMs: tick * 16,
      });
      curMem = snap.icMemory;
      tick += 1;
    }
    return { snap, nextMem: curMem, nextTick: tick };
  };

  let memory: Record<string, ICInternalMemory> = {};
  for (const c of project.components) {
    memory[c.id] = createDefaultICMemory();
  }
  let tick = 1;
  let passedCount = 0;
  let sawShort = false;

  const rows: TruthTableGradeRow[] = spec.rows.map((row, index) => {
    // Non-sequential rows start fresh so previous state doesn't leak
    if (!spec.sequential) {
      memory = {};
      for (const c of project.components) memory[c.id] = createDefaultICMemory();
    }

    if (row.preInputs) {
      const pre = applyInputsAndSettle(row.preInputs, memory, tick);
      memory = pre.nextMem;
      tick = pre.nextTick;
    }

    const res = applyInputsAndSettle(row.inputs, memory, tick);
    memory = res.nextMem;
    tick = res.nextTick;

    if (res.snap.shortCircuit) sawShort = true;

    const actual: Record<string, 0 | 1 | null> = {};
    let rowPass = !res.snap.shortCircuit;
    for (const outDef of spec.outputDefs) {
      const ledComp = project.components.find((c) => c.type === 'LED' && c.anchorHole === outDef.ledAnchorHole);
      if (!ledComp) {
        actual[outDef.key] = null;
        rowPass = false;
        continue;
      }
      const state = res.snap.leds[ledComp.id];
      if (!state || state.burnedOut) {
        actual[outDef.key] = null;
        rowPass = false;
        continue;
      }
      const bit: 0 | 1 = state.lit ? 1 : 0;
      actual[outDef.key] = bit;
      if (bit !== row.expected[outDef.key]) rowPass = false;
    }

    if (rowPass) passedCount += 1;

    return {
      index,
      label: row.label,
      inputs: row.inputs,
      expected: row.expected,
      actual,
      pass: rowPass,
      note: isAr ? row.noteAr ?? row.noteEn : row.noteEn,
    };
  });

  return {
    passed: !sawShort && passedCount === spec.rows.length && spec.rows.length > 0,
    passedCount,
    totalCount: spec.rows.length,
    errorMessage: sawShort
      ? isAr
        ? 'تم اكتشاف قصر كهربائي (Short Circuit) بين +5V و GND أثناء الاختبار!'
        : 'Short circuit detected between +5V and GND during test!'
      : undefined,
    rows,
  };
}

export function evaluateTutorialStep(
  step: TutorialStep,
  project: CircuitProject,
  snapshot: SimulationSnapshot,
  tracker: ChallengeTracker,
  lang: StudioLang = 'en'
): TutorialStepEvaluation {
  const isAr = lang === 'ar';
  const stepTitle = isAr ? step.titleAr ?? step.title : step.title;

  if (step.kind === 'place') {
    const matched = project.components.some((c) => componentMatchesExpectedPlacement(c, step, project));
    const expectedPins =
      step.componentType && step.anchorHole
        ? computePinHoles(
            step.componentType,
            step.anchorHole,
            step.componentProps ?? {},
            'tut_prev',
            project.protoConfig,
            project.boardStyle
          ) ?? [step.anchorHole]
        : step.focusHoles;
    const primary = step.anchorHole ? [step.anchorHole] : step.focusHoles;
    const secondary = expectedPins.filter((h) => !primary.includes(h));

    let feedbackHint: string | undefined;
    if (!matched && step.componentType && step.anchorHole) {
      const wrongSpot = project.components.find(
        (c) => c.type === step.componentType && !componentMatchesExpectedPlacement(c, step, project)
      );
      if (wrongSpot) {
        feedbackHint = isAr
          ? `تم وضع القطعة عند ${wrongSpot.anchorHole} بدلاً من ${step.anchorHole}. انقلها إلى الثقب المتوهج.`
          : `Placed at ${wrongSpot.anchorHole} instead of ${step.anchorHole}. Drag or move it to the glowing hole.`;
      }
    }

    return {
      completed: matched,
      wireStatuses: [],
      remainingWires: [],
      nextWire: null,
      feedbackHint,
      visual: {
        primaryHoles: matched ? [] : primary,
        secondaryHoles: matched ? [] : secondary,
        wirePairs: [],
        label: matched
          ? `${stepTitle} ✓`
          : isAr
          ? `ضع ${step.componentType ?? ''} عند ${step.anchorHole ?? ''}`
          : `Place ${step.componentType ?? ''} at ${step.anchorHole ?? ''}`,
      },
    };
  }

  if (step.kind === 'wire') {
    const wires = step.wires ?? [];
    const uf = buildConnectivityGraph(project);
    const wireStatuses = wires.map((w) => areHolesElectricallyConnected(uf, w.fromHole, w.toHole, project));
    const remainingWires = wires.filter((_, idx) => !wireStatuses[idx]);
    const nextWire = remainingWires[0] ?? null;

    const primaryHoles = nextWire ? [nextWire.fromHole, nextWire.toHole] : [];
    const secondarySet = new Set<string>();
    for (const rw of remainingWires.slice(1, 5)) {
      secondarySet.add(rw.fromHole);
      secondarySet.add(rw.toHole);
    }

    const doneCount = wires.length - remainingWires.length;
    const nextWireLabel = nextWire ? (isAr ? nextWire.labelAr ?? nextWire.label : nextWire.label) : '';

    return {
      completed: remainingWires.length === 0,
      wireStatuses,
      remainingWires,
      nextWire,
      feedbackHint:
        remainingWires.length > 0
          ? isAr
            ? `تم التحقق من ${doneCount}/${wires.length} توصيلات · التالي: ${nextWire?.fromHole} → ${nextWire?.toHole}`
            : `${doneCount}/${wires.length} connections verified · Next: ${nextWire?.fromHole} → ${nextWire?.toHole}`
          : undefined,
      visual: {
        primaryHoles,
        secondaryHoles: Array.from(secondarySet).filter((h) => !primaryHoles.includes(h)),
        wirePairs: nextWire
          ? [{ fromHole: nextWire.fromHole, toHole: nextWire.toHole, color: nextWire.color }]
          : [],
        label: nextWire ? nextWireLabel : `${stepTitle} ✓`,
      },
    };
  }

  // 'verify' steps
  if (step.verifyCheckId === '555-blink-live') {
    const has555 = project.components.some((c) => c.type === 'NE555');
    const icOk = has555 && !snapshot.icDiagnostics.some((d) => d.type === 'NE555');
    const hasSafeLed =
      project.components.some((c) => c.type === 'LED') &&
      Object.values(snapshot.leds).every((l) => !l.burnedOut);
    const completed = icOk && hasSafeLed && tracker.sawLedHigh && tracker.sawLedLow && !snapshot.shortCircuit;

    return {
      completed,
      wireStatuses: [],
      remainingWires: [],
      nextWire: null,
      verifyDetail: completed
        ? isAr
          ? 'أضاء الـ LED وأطفأ بنبضات منتظمة وأمان!'
          : 'LED pulsed HIGH & LOW cleanly.'
        : !icOk
        ? isAr
          ? 'تحقق من توصيل VCC (+5V) و GND لمؤقت NE555.'
          : 'Check NE555 VCC (+5V) and GND wiring.'
        : !hasSafeLed
        ? isAr
          ? 'تحقق من قطبية الـ LED ومقاومة الحماية 330Ω.'
          : 'Check LED polarity & 330Ω series resistor.'
        : isAr
        ? 'بانتظار اكتمال دورة تشغيل وإطفاء الـ LED...'
        : 'Waiting for LED to complete ON/OFF pulse cycle...',
      visual: {
        primaryHoles: completed ? [] : step.focusHoles,
        secondaryHoles: [],
        wirePairs: [],
        label: completed ? (isAr ? 'تم التحقق!' : 'Verified Blinking!') : isAr ? 'راقب الوميض' : 'Observe Blinking LED',
      },
    };
  }

  if (step.verifyCheckId === 'generic-erc-live') {
    const criticalAlerts = snapshot.alerts.filter((a) => a.severity === 'error');
    const icErrors = snapshot.icDiagnostics.filter((d) => d.missingVcc || d.missingGnd || d.overVoltage);
    const hasParts = project.components.length > 0;
    const completed = hasParts && !snapshot.shortCircuit && criticalAlerts.length === 0 && icErrors.length === 0;

    return {
      completed,
      wireStatuses: [],
      remainingWires: [],
      nextWire: null,
      verifyDetail: !hasParts
        ? isAr
          ? 'ضع مكونات الدائرة أولاً.'
          : 'Place the circuit components first.'
        : snapshot.shortCircuit
        ? isAr
          ? 'تم اكتشاف قصر كهربائي بين خطوط الطاقة والأرضي.'
          : 'Short circuit detected between power and ground rails.'
        : criticalAlerts.length > 0
        ? criticalAlerts[0].title
        : icErrors.length > 0
        ? icErrors[0].message
        : isAr
        ? 'اجتازت جميع الخطوط والمكونات فحص السلامة بنجاح!'
        : 'All power rails, components, and wiring passed safety verification.',
      visual: {
        primaryHoles: completed ? [] : step.focusHoles,
        secondaryHoles: [],
        wirePairs: [],
        label: completed ? (isAr ? 'الدائرة سليمة!' : 'Circuit Verified!') : isAr ? 'فحص التوصيل' : 'Check Power & Wiring',
      },
    };
  }

  if (step.verifyCheckId === 'sr-latch-live') {
    const uf = buildConnectivityGraph(project);
    const has02 = project.components.some((c) => c.type === 'IC_74LS02');
    const icOk = has02 && !snapshot.icDiagnostics.some((d) => d.type === 'IC_74LS02' && (d.missingVcc || d.missingGnd || d.overVoltage));
    const qTo2A = areHolesElectricallyConnected(uf, '0:E10', '0:E14', project);
    const qBarTo1B = areHolesElectricallyConnected(uf, '0:E13', '0:E12', project);
    const crossCoupled = qTo2A && qBarTo1B;
    const ledsList = project.components.filter((c) => c.type === 'LED');
    const ledsSafe = ledsList.length >= 2 && ledsList.every((l) => !snapshot.leds[l.id]?.burnedOut);
    const litCount = ledsList.filter((l) => snapshot.leds[l.id]?.lit).length;
    const completed = icOk && crossCoupled && ledsSafe && !snapshot.shortCircuit && litCount >= 1;

    return {
      completed,
      wireStatuses: [],
      remainingWires: [],
      nextWire: null,
      verifyDetail: completed
        ? isAr
          ? 'تم التحقق من قلاب SR! الشريحة مغذاة والتقاطع العكسي سليم ومخرجات Q/Q̅ نشطة.'
          : 'SR Latch verified! 74LS02 powered, cross-coupled feedback locked, and Q/Q̅ output active.'
        : snapshot.shortCircuit
        ? isAr
          ? 'تم رصد قصر كهربائي! افحص خطي +5V و GND.'
          : 'Short circuit detected! Check your +5V and GND rails.'
        : !has02
        ? isAr
          ? 'ضع شريحة 74LS02 فوق القناة الوسطى عند 0:E10.'
          : 'Place the 74LS02 NOR IC straddling 0:E10.'
        : !icOk
        ? isAr
          ? 'تحقق من توصيل VCC (رجل 14 ← +5V) و GND (رجل 7 ← GND) لشريحة 74LS02.'
          : 'Verify 74LS02 VCC (Pin 14 → +5V) and GND (Pin 7 → GND).'
        : !crossCoupled
        ? isAr
          ? 'تحقق من سلكي التقاطع العكسي: رجل 1 (Q) ← رجل 5، ورجل 4 (Q̅) ← رجل 3.'
          : 'Check cross-coupled feedback wires: Pin 1 (Q) → Pin 5 (2A) and Pin 4 (Q̅) → Pin 3 (1B).'
        : !ledsSafe
        ? isAr
          ? 'أضف مصباحي Q و Q̅ مع مقاومتي 330Ω.'
          : 'Add both Q and Q̅ LEDs with 330Ω series resistors.'
        : isAr
        ? 'شغّل المحاكاة وبدّل S أو R أو اضغط اختبار جدول الحقيقة.'
        : 'Start simulation & toggle Set (S) or Reset (R) or run the Truth-Table Test.',
      visual: {
        primaryHoles: completed ? [] : step.focusHoles,
        secondaryHoles: [],
        wirePairs: [],
        label: completed ? (isAr ? 'قلاب SR سليم!' : 'SR Latch Verified!') : isAr ? 'تحقق من القلاب' : 'Verify SR Latch',
      },
    };
  }

  if (step.verifyCheckId === 'half-adder-live') {
    const uf = buildConnectivityGraph(project);
    const hasXor = project.components.some((c) => c.type === 'IC_74LS86');
    const hasAnd = project.components.some((c) => c.type === 'IC_74LS08');
    const icOk =
      hasXor &&
      hasAnd &&
      !snapshot.icDiagnostics.some(
        (d) => (d.type === 'IC_74LS86' || d.type === 'IC_74LS08') && (d.missingVcc || d.missingGnd || d.overVoltage)
      );
    const sharedA = areHolesElectricallyConnected(uf, '0:E10', '0:E19', project);
    const sharedB = areHolesElectricallyConnected(uf, '0:E11', '0:E20', project);
    const ledsList = project.components.filter((c) => c.type === 'LED');
    const ledsSafe = ledsList.length >= 2 && ledsList.every((l) => !snapshot.leds[l.id]?.burnedOut);
    const completed = icOk && sharedA && sharedB && ledsSafe && !snapshot.shortCircuit;

    return {
      completed,
      wireStatuses: [],
      remainingWires: [],
      nextWire: null,
      verifyDetail: completed
        ? isAr
          ? 'الجامع النصفي جاهز! اضغط "اختبار جدول الحقيقة" للتحقق من الحالات الأربع.'
          : 'Half Adder verified! Run the Truth-Table Test to grade all 4 states.'
        : snapshot.shortCircuit
        ? isAr
          ? 'تم رصد قصر كهربائي بين +5V و GND.'
          : 'Short circuit detected between +5V and GND.'
        : !hasXor || !hasAnd
        ? isAr
          ? 'ضع كلتا الشريحتين 74LS86 (XOR) و 74LS08 (AND).'
          : 'Place both 74LS86 (XOR) and 74LS08 (AND) ICs.'
        : !icOk
        ? isAr
          ? 'تحقق من VCC (+5V) و GND لكل من 74LS86 و 74LS08.'
          : 'Check VCC (+5V) and GND wiring on both 74LS86 and 74LS08.'
        : !sharedA || !sharedB
        ? isAr
          ? 'شارك المدخلين A (رجل 1 ← رجل 1) و B (رجل 2 ← رجل 2) بين الشريحتين.'
          : 'Share inputs A (Pin 1 → Pin 1) and B (Pin 2 → Pin 2) between 74LS86 and 74LS08.'
        : isAr
        ? 'وصّل مصباحي SUM و CARRY مع مقاومتين 330Ω.'
        : 'Connect both SUM and CARRY LEDs through 330Ω resistors.',
      visual: {
        primaryHoles: completed ? [] : step.focusHoles,
        secondaryHoles: [],
        wirePairs: [],
        label: completed ? (isAr ? 'الجامع النصفي سليم!' : 'Half Adder Verified!') : isAr ? 'تحقق من الجامع' : 'Verify Half Adder',
      },
    };
  }

  if (step.verifyCheckId === 'full-adder-live') {
    const hasXor = project.components.some((c) => c.type === 'IC_74LS86');
    const hasAnd = project.components.some((c) => c.type === 'IC_74LS08');
    const hasOr = project.components.some((c) => c.type === 'IC_74LS32');
    const icOk =
      hasXor &&
      hasAnd &&
      hasOr &&
      !snapshot.icDiagnostics.some(
        (d) =>
          (d.type === 'IC_74LS86' || d.type === 'IC_74LS08' || d.type === 'IC_74LS32') &&
          (d.missingVcc || d.missingGnd || d.overVoltage)
      );
    const ledsList = project.components.filter((c) => c.type === 'LED');
    const ledsSafe = ledsList.length >= 2 && ledsList.every((l) => !snapshot.leds[l.id]?.burnedOut);
    const completed = icOk && ledsSafe && !snapshot.shortCircuit;

    return {
      completed,
      wireStatuses: [],
      remainingWires: [],
      nextWire: null,
      verifyDetail: completed
        ? isAr
          ? 'الجامع الكامل جاهز! اضغط "اختبار جدول الحقيقة" للتحقق من جميع الحالات الثماني (8/8).'
          : 'Full Adder powered! Click "Run Truth-Table Test" to grade all 8 binary states.'
        : snapshot.shortCircuit
        ? isAr
          ? 'تم رصد قصر كهربائي!'
          : 'Short circuit detected!'
        : !hasXor || !hasAnd || !hasOr
        ? isAr
          ? 'تأكد من وضع الشرائح الثلاث: 74LS86 و 74LS08 و 74LS32.'
          : 'Place all three ICs: 74LS86, 74LS08, and 74LS32.'
        : !icOk
        ? isAr
          ? 'تحقق من توصيل VCC (+5V) و GND لجميع الشرائح الثلاث.'
          : 'Verify VCC (+5V) and GND on 74LS86, 74LS08, and 74LS32.'
        : isAr
        ? 'أكمل توصيل مصباحي SUM و Cout مع مقاومات 330Ω.'
        : 'Connect SUM and Cout LEDs with 330Ω resistors.',
      visual: {
        primaryHoles: completed ? [] : step.focusHoles,
        secondaryHoles: [],
        wirePairs: [],
        label: completed ? (isAr ? 'الجامع الكامل جاهز!' : 'Full Adder Ready!') : isAr ? 'تحقق من الجامع الكامل' : 'Verify Full Adder',
      },
    };
  }

  if (step.verifyCheckId === 'd-flip-flop-live') {
    const has74 = project.components.some((c) => c.type === 'IC_74LS74');
    const icOk =
      has74 &&
      !snapshot.icDiagnostics.some(
        (d) => d.type === 'IC_74LS74' && (d.missingVcc || d.missingGnd || d.overVoltage)
      );
    const ledsList = project.components.filter((c) => c.type === 'LED');
    const ledsSafe = ledsList.length >= 2 && ledsList.every((l) => !snapshot.leds[l.id]?.burnedOut);
    const completed = icOk && ledsSafe && !snapshot.shortCircuit;

    return {
      completed,
      wireStatuses: [],
      remainingWires: [],
      nextWire: null,
      verifyDetail: completed
        ? isAr
          ? 'قلاب D جاهز! اضغط "اختبار جدول الحقيقة" لاختبار الحافة الصاعدة وحفظ البت.'
          : 'D Flip-Flop ready! Run the Truth-Table Test to grade rising-edge capture and hold.'
        : snapshot.shortCircuit
        ? isAr
          ? 'تم رصد قصر كهربائي!'
          : 'Short circuit detected!'
        : !has74
        ? isAr
          ? 'ضع شريحة 74LS74 عند 0:E10.'
          : 'Place IC 74LS74 at 0:E10.'
        : !icOk
        ? isAr
          ? 'تحقق من توصيل VCC (+5V) و GND لشريحة 74LS74.'
          : 'Verify VCC (+5V) and GND on IC 74LS74.'
        : isAr
        ? 'أكمل توصيل مصباحي Q و Q̅.'
        : 'Connect both Q and Q̅ LEDs with 330Ω resistors.',
      visual: {
        primaryHoles: completed ? [] : step.focusHoles,
        secondaryHoles: [],
        wirePairs: [],
        label: completed ? (isAr ? 'قلاب D جاهز!' : 'D Flip-Flop Ready!') : isAr ? 'تحقق من قلاب D' : 'Verify D Flip-Flop',
      },
    };
  }

  // '0-9-counter-live'
  const has76 = project.components.some((c) => c.type === 'IC_74LS76');
  const has48 = project.components.some((c) => c.type === 'IC_74LS48');
  const hasSeg = project.components.some((c) => c.type === 'SEVEN_SEG');
  const powered =
    has76 &&
    has48 &&
    hasSeg &&
    !snapshot.icDiagnostics.some((d) => d.type === 'IC_74LS76' || d.type === 'IC_74LS48');
  const comOk = Object.values(snapshot.sevenSegs).some((s) => s.commonConnected);
  const digitsSeen = tracker.observedDigits.size;
  const completed = powered && comOk && digitsSeen >= 4 && !snapshot.shortCircuit;

  return {
    completed,
    wireStatuses: [],
    remainingWires: [],
    nextWire: null,
    verifyDetail: completed
      ? isAr
        ? `تمت ملاحظة ${digitsSeen} أرقام تعدّ بنجاح!`
        : `Observed ${digitsSeen} digits counting cleanly.`
      : !powered
      ? isAr
        ? 'تحقق من توصيل VCC (+5V) و GND للشرائح.'
        : 'Check IC VCC (+5V) and GND connections.'
      : !comOk
      ? isAr
        ? 'وصّل طرفي COM لشاشة 7-Segment بالأرضي (1:A24 و 1:J24).'
        : 'Ground 7-Segment COM pins (1:A24 & 1:J24) to 0V.'
      : isAr
      ? `الأرقام المرصودة مباشرة: ${digitsSeen}/4`
      : `Counting live digits observed: ${digitsSeen}/4`,
    visual: {
      primaryHoles: completed ? [] : step.focusHoles,
      secondaryHoles: [],
      wirePairs: [],
      label: completed ? (isAr ? 'العداد سليم!' : 'Counter Verified!') : isAr ? `جارٍ العد (${digitsSeen}/4)` : `Counting (${digitsSeen}/4 digits)`,
    },
  };
}
