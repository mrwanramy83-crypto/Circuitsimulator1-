import { ChallengeTracker } from '../data/challenges';
import { TutorialStep, TutorialWireSpec } from '../data/tutorials';
import { computePinHoles, getBoardCount, getInternalNetId, makeRailHole } from './breadboard';
import { BreadboardComponent, CircuitProject, SimulationSnapshot } from '../types/circuit';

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

export function evaluateTutorialStep(
  step: TutorialStep,
  project: CircuitProject,
  snapshot: SimulationSnapshot,
  tracker: ChallengeTracker
): TutorialStepEvaluation {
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
        feedbackHint = `Placed at ${wrongSpot.anchorHole} instead of ${step.anchorHole}. Drag or move it to the glowing amber/cyan hole.`;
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
        label: matched ? `${step.title} ✓` : `Place ${step.componentType ?? ''} at ${step.anchorHole ?? ''}`,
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
    return {
      completed: remainingWires.length === 0,
      wireStatuses,
      remainingWires,
      nextWire,
      feedbackHint:
        remainingWires.length > 0
          ? `${doneCount}/${wires.length} connections verified · Next: ${nextWire?.fromHole} → ${nextWire?.toHole}`
          : undefined,
      visual: {
        primaryHoles,
        secondaryHoles: Array.from(secondarySet).filter((h) => !primaryHoles.includes(h)),
        wirePairs: nextWire
          ? [{ fromHole: nextWire.fromHole, toHole: nextWire.toHole, color: nextWire.color }]
          : [],
        label: nextWire ? nextWire.label : `${step.title} ✓`,
      },
    };
  }

  // 'verify' step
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
        ? 'LED pulsed HIGH & LOW cleanly.'
        : !icOk
        ? 'Check NE555 VCC (+5V) and GND wiring.'
        : !hasSafeLed
        ? 'Check LED polarity & 330Ω series resistor.'
        : 'Waiting for LED to complete ON/OFF pulse cycle...',
      visual: {
        primaryHoles: completed ? [] : step.focusHoles,
        secondaryHoles: [],
        wirePairs: [],
        label: completed ? 'Verified Blinking!' : 'Observe Blinking LED',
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
      ? `Observed ${digitsSeen} digits counting cleanly.`
      : !powered
      ? 'Check IC VCC (+5V) and GND connections.'
      : !comOk
      ? 'Ground 7-Segment COM pins (1:A24 & 1:J24) to 0V.'
      : `Counting live digits observed: ${digitsSeen}/4`,
    visual: {
      primaryHoles: completed ? [] : step.focusHoles,
      secondaryHoles: [],
      wirePairs: [],
      label: completed ? 'Counter Verified!' : `Counting (${digitsSeen}/4 digits)`,
    },
  };
}
