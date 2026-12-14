import { BreadboardComponent, SimulationSnapshot } from '../types/circuit';

export type BatteryIndicatorStateLabel =
  | 'HEALTHY'
  | 'LOW POWER'
  | 'CRITICAL'
  | 'REVERSE'
  | 'DISCONNECTED';

export interface BatteryIndicatorStatus {
  connected: boolean;
  vPos: number | null;
  vNeg: number | null;
  voltage: number | null;
  thresholdV: number;
  nominalV: number;
  chargePct: number;
  isLowPower: boolean;
  isCritical: boolean;
  isReversedPolarity: boolean;
  formattedVoltage: string;
  stateLabel: BatteryIndicatorStateLabel;
}

export function evaluateBatteryIndicator(
  comp: BreadboardComponent,
  snapshot: SimulationSnapshot
): BatteryIndicatorStatus {
  const thresholdV = Math.max(0.5, comp.props.lowVoltageThresholdV ?? 3.3);
  const nominalV = Math.max(thresholdV + 0.5, comp.props.nominalVoltageV ?? 9.0);

  const posHole = comp.pinHoles[0];
  const negHole = comp.pinHoles[1];
  const vPos = posHole ? snapshot.holes[posHole]?.voltage ?? null : null;
  const vNeg = negHole ? snapshot.holes[negHole]?.voltage ?? null : null;

  if (vPos === null || vNeg === null) {
    return {
      connected: false,
      vPos,
      vNeg,
      voltage: null,
      thresholdV,
      nominalV,
      chargePct: 0,
      isLowPower: false,
      isCritical: false,
      isReversedPolarity: false,
      formattedVoltage: '--.-V',
      stateLabel: 'DISCONNECTED',
    };
  }

  const diff = vPos - vNeg;
  const isReversedPolarity = diff < -0.15;
  const isLowPower = diff < thresholdV;
  const isCritical = diff < Math.min(1.0, thresholdV * 0.45);
  const chargePct = isReversedPolarity
    ? 0
    : Math.max(0, Math.min(100, Math.round((Math.max(0, diff) / nominalV) * 100)));

  let stateLabel: BatteryIndicatorStateLabel = 'HEALTHY';
  if (isReversedPolarity) stateLabel = 'REVERSE';
  else if (isCritical) stateLabel = 'CRITICAL';
  else if (isLowPower) stateLabel = 'LOW POWER';

  return {
    connected: true,
    vPos,
    vNeg,
    voltage: diff,
    thresholdV,
    nominalV,
    chargePct,
    isLowPower,
    isCritical,
    isReversedPolarity,
    formattedVoltage: `${diff.toFixed(2)}V`,
    stateLabel,
  };
}
