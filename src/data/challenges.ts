import { BreadboardComponent, SimulationSnapshot } from '../types/circuit';

export interface ChallengeTracker {
  sawLedHigh: boolean;
  sawLedLow: boolean;
  observedDigits: Set<string>;
  sawAndHigh: boolean;
}

export interface CircuitChallenge {
  id: string;
  title: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  goal: string;
  hints: string[];
  checks: (ctx: {
    components: BreadboardComponent[];
    snapshot: SimulationSnapshot;
    tracker: ChallengeTracker;
  }) => {
    steps: Array<{ label: string; done: boolean }>;
    completed: boolean;
  };
}

export function createEmptyChallengeTracker(): ChallengeTracker {
  return {
    sawLedHigh: false,
    sawLedLow: false,
    observedDigits: new Set(),
    sawAndHigh: false,
  };
}

export const CIRCUIT_CHALLENGES: CircuitChallenge[] = [
  {
    id: 'power-5v',
    title: 'Regulated +5V Power Rail',
    difficulty: 'Beginner',
    goal: 'Power the breadboard power rails cleanly at +5.00V using a 9V Battery and a 7805 Voltage Regulator.',
    hints: [
      'Place a 9V Battery and a 7805 Voltage Regulator from the Components drawer.',
      'Wire the 9V Battery (+) pin to 7805 Pin 1 (IN), and connect Battery (-) and 7805 Pin 2 (GND) to the blue (-) GND rail.',
      'Wire 7805 Pin 3 (OUT) to the red (+) power rail. Verify +5.00V with the Multimeter Probe!',
    ],
    checks: ({ components, snapshot }) => {
      const hasBat = components.some((c) => c.type === 'BATTERY_9V');
      const hasReg = components.some((c) => c.type === 'REGULATOR_7805');
      const noShort = !snapshot.shortCircuit;
      const railPowered = snapshot.rail5VActive;
      const steps = [
        { label: 'Place 9V Battery & 7805 Regulator', done: hasBat && hasReg },
        { label: 'No short circuits on power rails', done: noShort },
        { label: 'Regulated +5.00V present on (+) rail', done: railPowered && noShort },
      ];
      return { steps, completed: steps.every((s) => s.done) };
    },
  },
  {
    id: '555-blink',
    title: 'Make an LED Blink with NE555',
    difficulty: 'Beginner',
    goal: 'Build an astable oscillator using the NE555 timer that blinks a resistor-protected LED on and off.',
    hints: [
      'Power the NE555: connect Pin 1 (GND) to GND rail, Pin 8 (VCC) and Pin 4 (RESET) to +5V rail.',
      'Bridge Pin 2 (TRIG) to Pin 6 (THRES) with a wire so the 555 runs in astable clock mode.',
      'Connect Pin 3 (OUT) through a 220Ω or 330Ω resistor to an LED Anode (+), and wire the LED Cathode (-) to GND.',
    ],
    checks: ({ components, snapshot, tracker }) => {
      const has555 = components.some((c) => c.type === 'NE555');
      const ic555Ok =
        has555 &&
        !snapshot.icDiagnostics.some((d) => d.type === 'NE555');
      const hasSafeLed =
        components.some((c) => c.type === 'LED') &&
        Object.values(snapshot.leds).every((l) => !l.burnedOut);
      const blinked = tracker.sawLedHigh && tracker.sawLedLow && hasSafeLed && !snapshot.shortCircuit;

      const steps = [
        { label: 'Power NE555 with +5V (VCC) and 0V (GND)', done: ic555Ok },
        { label: 'Protect LED with a series resistor (no burn-out)', done: hasSafeLed },
        { label: 'Observe LED blinking ON and OFF', done: blinked },
      ];
      return { steps, completed: steps.every((s) => s.done) };
    },
  },
  {
    id: 'and-gate-led',
    title: '2-Input AND Gate Logic (74LS08)',
    difficulty: 'Intermediate',
    goal: 'Wire a 74LS08 Quad AND Gate so its output (Pin 3) drives a safe LED HIGH only when both inputs (Pin 1 & Pin 2) are +5V.',
    hints: [
      'Place the 74LS08 across the center trench and connect Pin 14 (VCC) to +5V and Pin 7 (GND) to 0V.',
      'Drive Pin 1 (1A) and Pin 2 (1B) HIGH using Slide Switches, Push Buttons, or wires to +5V.',
      'Connect Pin 3 (1Y) through a resistor (330Ω) to an LED and wire the LED cathode to GND.',
    ],
    checks: ({ components, snapshot, tracker }) => {
      const andChip = components.find((c) => c.type === 'IC_74LS08');
      const powered = Boolean(andChip && !snapshot.icDiagnostics.some((d) => d.componentId === andChip.id));
      const noBurnout = Object.values(snapshot.leds).every((l) => !l.burnedOut);
      const anyLedLit = Object.values(snapshot.leds).some((l) => l.lit && !l.burnedOut);
      const outHigh = Boolean(
        andChip &&
          snapshot.holes[andChip.pinHoles[2]]?.logic === 'HIGH' &&
          snapshot.holes[andChip.pinHoles[0]]?.logic === 'HIGH' &&
          snapshot.holes[andChip.pinHoles[1]]?.logic === 'HIGH'
      );

      const steps = [
        { label: 'Power 74LS08 (Pin 14 VCC & Pin 7 GND)', done: powered },
        { label: 'Drive gate inputs 1A & 1B HIGH', done: outHigh || tracker.sawAndHigh },
        { label: 'Light resistor-protected LED from gate output', done: powered && noBurnout && anyLedLit && (outHigh || tracker.sawAndHigh) },
      ];
      return { steps, completed: steps.every((s) => s.done) };
    },
  },
  {
    id: 'bcd-counter',
    title: '0–9 Counter with 74LS76 & 74LS48',
    difficulty: 'Advanced',
    goal: 'Drive a Common-Cathode 7-Segment Display through a 74LS48 decoder and 74LS76 JK flip-flops so it counts through multiple digits.',
    hints: [
      'Use Dual Board mode if you need extra rows: place NE555 + two 74LS76s on Board 1, and 74LS00 + 74LS48 + 7-Segment on Board 2.',
      'Remember 74LS76 power pins are Pin 5 (VCC) and Pin 13 (GND), with PRE and CLR held HIGH unless clearing at count 10 (QB & QD).',
      'Connect 74LS48 outputs (a–g) to the 7-Segment pins and tie both COM pins (3 & 8) to GND.',
    ],
    checks: ({ components, snapshot, tracker }) => {
      const has76 = components.some((c) => c.type === 'IC_74LS76');
      const has48 = components.some((c) => c.type === 'IC_74LS48');
      const hasSeg = components.some((c) => c.type === 'SEVEN_SEG');
      const powered =
        has76 &&
        has48 &&
        !snapshot.icDiagnostics.some((d) => d.type === 'IC_74LS76' || d.type === 'IC_74LS48');
      const comOk = Object.values(snapshot.sevenSegs).some((s) => s.commonConnected);
      const multiDigits = tracker.observedDigits.size >= 4;

      const steps = [
        { label: 'Place & power 74LS76, 74LS48, and 7-Seg Display', done: powered && hasSeg },
        { label: 'Ground 7-Segment COM pin to 0V', done: comOk },
        { label: `Cycle through 4+ digits (${tracker.observedDigits.size}/4 seen)`, done: multiDigits },
      ];
      return { steps, completed: steps.every((s) => s.done) };
    },
  },
];
