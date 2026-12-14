import { getConnectedBoardHoles } from './breadboard';
import { evaluateFrequencyCounters } from './frequencyCounter';
import { simulateCircuitStep } from './simulator';
import {
  BreadboardComponent,
  LogicLevel,
  SimulationSnapshot,
  Wire,
} from '../types/circuit';

type SimParams = Parameters<typeof simulateCircuitStep>[0];

function readNetVoltage(snapshot: SimulationSnapshot, holeId: string | undefined): number | null {
  if (!holeId) return null;
  const v = snapshot.holes[holeId]?.voltage;
  return typeof v === 'number' && !Number.isNaN(v) ? v : null;
}

function setHoleGroupElectrical(
  snapshot: SimulationSnapshot,
  params: SimParams,
  holeId: string | undefined,
  voltage: number,
  drivenBy: string
): void {
  if (!holeId) return;
  const connected = getConnectedBoardHoles(holeId, params.protoConfig, params.trackCuts ?? []);
  const queue = [...connected];
  const visited = new Set<string>(connected);

  // Also traverse wires attached to these holes
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const w of params.wires) {
      if (w.fromHole === cur && !visited.has(w.toHole)) {
        visited.add(w.toHole);
        const targetStrip = getConnectedBoardHoles(w.toHole, params.protoConfig, params.trackCuts ?? []);
        for (const t of targetStrip) {
          if (!visited.has(t)) {
            visited.add(t);
            queue.push(t);
          }
        }
      } else if (w.toHole === cur && !visited.has(w.fromHole)) {
        visited.add(w.fromHole);
        const targetStrip = getConnectedBoardHoles(w.fromHole, params.protoConfig, params.trackCuts ?? []);
        for (const t of targetStrip) {
          if (!visited.has(t)) {
            visited.add(t);
            queue.push(t);
          }
        }
      }
    }
  }

  const logic: LogicLevel = voltage >= 2.2 ? 'HIGH' : voltage <= 0.8 ? 'LOW' : 'FLOATING';
  for (const h of queue) {
    const existing = snapshot.holes[h];
    if (existing) {
      snapshot.holes[h] = {
        ...existing,
        voltage: Number(voltage.toFixed(2)),
        logic,
        drivenBy,
      };
    } else {
      snapshot.holes[h] = {
        voltage: Number(voltage.toFixed(2)),
        logic,
        netId: `ext:${drivenBy}`,
        drivenBy,
      };
    }
  }
}

function collectConductionBridges(
  components: BreadboardComponent[],
  snap: SimulationSnapshot,
  trippedFuses: Set<string>
): {
  virtualWires: Wire[];
  conductMap: Map<string, { active: boolean; currentMa?: number; blown?: boolean; label: string }>;
} {
  const virtualWires: Wire[] = [];
  const conductMap = new Map<
    string,
    { active: boolean; currentMa?: number; blown?: boolean; label: string }
  >();

  for (const c of components) {
    if (c.type === 'FUSE_GLASS' && c.pinHoles.length >= 2) {
      const ratingMa = Math.max(50, c.props.fuseRatingMa ?? 500);
      const blown = Boolean(c.props.fuseBlown) || trippedFuses.has(c.id);
      const va = readNetVoltage(snap, c.pinHoles[0]);
      const vb = readNetVoltage(snap, c.pinHoles[1]);
      // Sum actual load currents (resistor-limited LEDs, motors, or energized rail draw ~25mA)
      let loadMa = 0;
      for (const led of Object.values(snap.leds)) {
        if (led.lit || led.burnedOut) {
          loadMa += led.burnedOut ? 450 : Math.max(12, led.brightness * 22);
        }
      }
      if (loadMa === 0 && (va !== null || vb !== null)) {
        loadMa = va !== null && Math.abs(va) > 0.1 ? 18 : 0;
      }
      const trippedNow = blown || loadMa > ratingMa;
      if (!trippedNow) {
        virtualWires.push({
          id: `__virt_fuse_${c.id}`,
          fromHole: c.pinHoles[0],
          toHole: c.pinHoles[1],
          color: '#94A3B8',
        });
      }
      conductMap.set(c.id, {
        active: !trippedNow,
        currentMa: Number((trippedNow ? 0 : loadMa).toFixed(1)),
        blown: trippedNow,
        label: trippedNow ? `BLOWN (>${ratingMa}mA)` : `${ratingMa}mA OK`,
      });
    } else if (c.type === 'TRANSISTOR_NPN' && c.pinHoles.length >= 3) {
      // Pins: 0=Emitter, 1=Base, 2=Collector
      const ve = readNetVoltage(snap, c.pinHoles[0]) ?? 0;
      const vb = readNetVoltage(snap, c.pinHoles[1]);
      const vc = readNetVoltage(snap, c.pinHoles[2]);
      const vbe = vb !== null ? vb - ve : 0;
      const conducting = vb !== null && vbe >= 0.65;
      if (conducting) {
        virtualWires.push({
          id: `__virt_npn_${c.id}`,
          fromHole: c.pinHoles[0],
          toHole: c.pinHoles[2],
          color: '#334155',
        });
      }
      const hfe = c.props.transistorGainHfe ?? 150;
      const icMa = conducting && vc !== null ? Math.min(800, Math.max(4, ((vb! - 0.65) / 10) * hfe)) : 0;
      conductMap.set(c.id, {
        active: conducting,
        currentMa: Number(icMa.toFixed(1)),
        label: conducting ? `ON (Vbe=${vbe.toFixed(2)}V)` : `CUTOFF (Vbe=${vbe.toFixed(2)}V)`,
      });
    } else if (c.type === 'TRANSISTOR_PNP' && c.pinHoles.length >= 3) {
      // Pins: 0=Emitter, 1=Base, 2=Collector
      const ve = readNetVoltage(snap, c.pinHoles[0]);
      const vb = readNetVoltage(snap, c.pinHoles[1]);
      const veb = ve !== null && vb !== null ? ve - vb : 0;
      const conducting = ve !== null && vb !== null && veb >= 0.65;
      if (conducting) {
        virtualWires.push({
          id: `__virt_pnp_${c.id}`,
          fromHole: c.pinHoles[0],
          toHole: c.pinHoles[2],
          color: '#334155',
        });
      }
      conductMap.set(c.id, {
        active: conducting,
        currentMa: conducting ? 28 : 0,
        label: conducting ? `ON (Veb=${veb.toFixed(2)}V)` : `CUTOFF (Veb=${veb.toFixed(2)}V)`,
      });
    } else if (c.type === 'MOSFET_N' && c.pinHoles.length >= 3) {
      // Pins: 0=Gate, 1=Drain, 2=Source
      const vg = readNetVoltage(snap, c.pinHoles[0]);
      const vs = readNetVoltage(snap, c.pinHoles[2]) ?? 0;
      const vth = c.props.mosfetVgsTh ?? 2.2;
      const vgs = vg !== null ? vg - vs : 0;
      const conducting = vg !== null && vgs >= vth;
      if (conducting) {
        virtualWires.push({
          id: `__virt_fet_${c.id}`,
          fromHole: c.pinHoles[1],
          toHole: c.pinHoles[2],
          color: '#06B6D4',
        });
      }
      conductMap.set(c.id, {
        active: conducting,
        currentMa: conducting ? 450 : 0,
        label: conducting ? `RDS(on) Vgs=${vgs.toFixed(1)}V` : `OFF (Vth=${vth.toFixed(1)}V)`,
      });
    } else if (c.type === 'SCR_TRIAC' && c.pinHoles.length >= 3) {
      // Pins: 0=MT1, 1=MT2, 2=Gate
      const v1 = readNetVoltage(snap, c.pinHoles[0]) ?? 0;
      const vg = readNetVoltage(snap, c.pinHoles[2]);
      const gated = vg !== null && Math.abs(vg - v1) >= 1.1;
      if (gated) {
        virtualWires.push({
          id: `__virt_triac_${c.id}`,
          fromHole: c.pinHoles[0],
          toHole: c.pinHoles[1],
          color: '#F59E0B',
        });
      }
      conductMap.set(c.id, {
        active: gated,
        currentMa: gated ? 620 : 0,
        label: gated ? 'TRIGGERED' : 'BLOCKING',
      });
    }
  }

  return { virtualWires, conductMap };
}

/**
 * Extended Proteus-grade simulation step wrapping core `simulateCircuitStep` (untouched).
 * Performs two-pass conductive bridge evaluation for BJTs, MOSFETs, TRIACs, and Fuses,
 * then computes active telemetry and outputs for Bridge Rectifier, Crystal, Op-Amps (TL072, LM386),
 * MAX232, PCF8574, ATtiny85, 10-Segment Bar Graph, and ACS712 Current Sensor.
 */
export function simulateExtendedCircuitStep(params: SimParams): SimulationSnapshot {
  const hasPassSwitchParts = params.components.some((c) =>
    ['FUSE_GLASS', 'TRANSISTOR_NPN', 'TRANSISTOR_PNP', 'MOSFET_N', 'SCR_TRIAC'].includes(c.type)
  );

  // Intact fuses start closed so supply voltages propagate to series loads & transistor gates
  const intactFuseWires: Wire[] = params.components
    .filter((c) => c.type === 'FUSE_GLASS' && !c.props.fuseBlown && c.pinHoles.length >= 2)
    .map((c) => ({
      id: `__init_fuse_${c.id}`,
      fromHole: c.pinHoles[0],
      toHole: c.pinHoles[1],
      color: '#94A3B8',
    }));

  let snap = simulateCircuitStep(
    intactFuseWires.length > 0
      ? { ...params, wires: [...params.wires, ...intactFuseWires] }
      : params
  );
  const trippedFuses = new Set<string>();
  if (snap.shortCircuit && intactFuseWires.length > 0) {
    for (const c of params.components) {
      if (c.type === 'FUSE_GLASS') trippedFuses.add(c.id);
    }
    snap = simulateCircuitStep(params);
  }

  let conductMap = new Map<
    string,
    { active: boolean; currentMa?: number; blown?: boolean; label: string }
  >();

  if (hasPassSwitchParts) {
    const pass1 = collectConductionBridges(params.components, snap, trippedFuses);
    conductMap = pass1.conductMap;
    if (pass1.virtualWires.length > 0) {
      snap = simulateCircuitStep({
        ...params,
        wires: [...params.wires, ...pass1.virtualWires],
      });
      if (snap.shortCircuit && intactFuseWires.length > 0) {
        for (const c of params.components) {
          if (c.type === 'FUSE_GLASS') {
            trippedFuses.add(c.id);
            const ratingMa = Math.max(50, c.props.fuseRatingMa ?? 500);
            conductMap.set(c.id, {
              active: false,
              currentMa: 0,
              blown: true,
              label: `BLOWN (>${ratingMa}mA)`,
            });
          }
        }
        const safeWires = pass1.virtualWires.filter((w) => !w.id.startsWith('__virt_fuse_'));
        snap = simulateCircuitStep({
          ...params,
          wires: [...params.wires, ...safeWires],
        });
      }
    }
  }

  const proteusPartStates: NonNullable<SimulationSnapshot['proteusPartStates']> = {};
  const tSec = (params.simTimeMs ?? 0) / 1000;

  for (const c of params.components) {
    if (conductMap.has(c.id)) {
      const info = conductMap.get(c.id)!;
      proteusPartStates[c.id] = {
        label: info.label,
        active: info.active,
        conducting: info.active,
        currentMa: info.currentMa,
        blown: info.blown,
      };
      if (info.blown) {
        snap.alerts.push({
          id: `fuse-blown-${c.id}`,
          severity: 'error',
          title: `Fuse Tripped (${c.props.label || '5×20mm'})`,
          detail: `Overcurrent exceeded ${c.props.fuseRatingMa ?? 500}mA limit — circuit opened for protection.`,
          componentId: c.id,
        });
      }
    } else if (c.type === 'BRIDGE_RECTIFIER' && c.pinHoles.length >= 4) {
      // Pins: 0=AC1, 1=+DC, 2=AC2, 3=-DC
      const vAc1 = readNetVoltage(snap, c.pinHoles[0]);
      const vAc2 = readNetVoltage(snap, c.pinHoles[2]);
      const diff = vAc1 !== null && vAc2 !== null ? Math.abs(vAc1 - vAc2) : vAc1 !== null ? Math.abs(vAc1) : 0;
      const dcOut = diff > 1.4 ? Math.max(0, diff - 1.4) : 0;
      if (dcOut > 0) {
        setHoleGroupElectrical(snap, params, c.pinHoles[1], dcOut, c.id);
        setHoleGroupElectrical(snap, params, c.pinHoles[3], 0, c.id);
      }
      proteusPartStates[c.id] = {
        label: dcOut > 0 ? `+${dcOut.toFixed(2)}V DC` : 'NO AC INPUT',
        active: dcOut > 0,
        voltageOut: Number(dcOut.toFixed(2)),
      };
    } else if (c.type === 'CRYSTAL_16MHZ' && c.pinHoles.length >= 2) {
      const mhz = c.props.crystalFreqMhz ?? 16;
      const v1 = readNetVoltage(snap, c.pinHoles[0]);
      const v2 = readNetVoltage(snap, c.pinHoles[1]);
      const active = v1 !== null || v2 !== null || snap.rail5VActive;
      const osc = active ? 2.5 + 2.2 * Math.sin(tSec * 14) : 0;
      if (active && params.advanceClocks) {
        setHoleGroupElectrical(snap, params, c.pinHoles[0], osc, c.id);
        setHoleGroupElectrical(snap, params, c.pinHoles[1], 5 - osc, c.id);
      }
      proteusPartStates[c.id] = {
        label: active ? `${mhz} MHz OSC` : `${mhz} MHz IDLE`,
        active,
        voltageOut: active ? Number(osc.toFixed(2)) : 0,
      };
    } else if (c.type === 'SCREW_TERMINAL_2P' && c.pinHoles.length >= 2) {
      const v1 = readNetVoltage(snap, c.pinHoles[0]);
      const v2 = readNetVoltage(snap, c.pinHoles[1]);
      proteusPartStates[c.id] = {
        label: v1 !== null || v2 !== null ? `T1:${v1?.toFixed(1) ?? '-'}V T2:${v2?.toFixed(1) ?? '-'}V` : '2-PIN TERM',
        active: v1 !== null || v2 !== null,
      };
    } else if ((c.type === 'IC_TL072' || c.type === 'IC_LM386') && c.pinHoles.length >= 8) {
      // TL072: 0=1OUT,1=1IN-,2=1IN+,3=VCC-,4=2IN+,5=2IN-,6=2OUT,7=VCC+
      // LM386: 0=G1,1=IN-,2=IN+,3=GND,4=VOUT,5=VS,6=BYP,7=G8
      const isTl = c.type === 'IC_TL072';
      const vPlus = readNetVoltage(snap, c.pinHoles[isTl ? 7 : 5]);
      const vMinus = readNetVoltage(snap, c.pinHoles[3]);
      const powered = vPlus !== null && vPlus >= 3.0 && vMinus !== null;
      const gain = c.props.opAmpGain ?? (isTl ? 10 : 20);
      if (powered) {
        const inPos = readNetVoltage(snap, c.pinHoles[2]) ?? 0;
        const inNeg = readNetVoltage(snap, c.pinHoles[1]) ?? 0;
        const rawOut = (inPos - inNeg) * gain + (isTl ? 0 : vPlus! * 0.5);
        const clampedOut = Math.max(vMinus ?? 0, Math.min(vPlus!, rawOut));
        setHoleGroupElectrical(snap, params, c.pinHoles[isTl ? 0 : 4], clampedOut, c.id);
        if (isTl) {
          const inPos2 = readNetVoltage(snap, c.pinHoles[4]) ?? 0;
          const inNeg2 = readNetVoltage(snap, c.pinHoles[5]) ?? 0;
          const out2 = Math.max(vMinus ?? 0, Math.min(vPlus!, (inPos2 - inNeg2) * gain));
          setHoleGroupElectrical(snap, params, c.pinHoles[6], out2, c.id);
        }
        proteusPartStates[c.id] = {
          label: `${isTl ? 'TL072' : 'LM386'} ${clampedOut.toFixed(2)}V (${gain}x)`,
          active: true,
          voltageOut: Number(clampedOut.toFixed(2)),
          gain,
        };
      } else {
        proteusPartStates[c.id] = {
          label: 'UNPOWERED',
          active: false,
          gain,
        };
      }
    } else if (c.type === 'IC_MAX232' && c.pinHoles.length >= 16) {
      const vcc = readNetVoltage(snap, c.pinHoles[15]);
      const gnd = readNetVoltage(snap, c.pinHoles[14]);
      const ok = Boolean(vcc !== null && vcc >= 4.2 && gnd !== null && gnd <= 0.6);
      if (ok) {
        const t1in = readNetVoltage(snap, c.pinHoles[10]) ?? 5;
        const rs232Out = t1in >= 2.2 ? -8.5 : 8.5;
        setHoleGroupElectrical(snap, params, c.pinHoles[1], 8.5, c.id);
        setHoleGroupElectrical(snap, params, c.pinHoles[5], -8.5, c.id);
        setHoleGroupElectrical(snap, params, c.pinHoles[13], rs232Out, c.id);
      }
      proteusPartStates[c.id] = {
        label: ok ? 'RS232 ±8.5V READY' : 'UNPOWERED',
        active: ok,
      };
    } else if (c.type === 'IC_PCF8574' && c.pinHoles.length >= 16) {
      const vdd = readNetVoltage(snap, c.pinHoles[15]);
      const vss = readNetVoltage(snap, c.pinHoles[7]);
      const ok = Boolean(vdd !== null && vdd >= 2.5 && vss !== null && vss <= 0.6);
      const scl = readNetVoltage(snap, c.pinHoles[13]);
      const sda = readNetVoltage(snap, c.pinHoles[14]);
      const busActive = ok && (scl !== null || sda !== null);
      if (busActive) {
        const pattern = Math.floor(tSec * 2) % 256;
        for (let b = 0; b < 4; b++) {
          setHoleGroupElectrical(snap, params, c.pinHoles[3 + b], (pattern >> b) & 1 ? vdd! : 0, c.id);
          setHoleGroupElectrical(snap, params, c.pinHoles[8 + b], (pattern >> (b + 4)) & 1 ? vdd! : 0, c.id);
        }
      }
      proteusPartStates[c.id] = {
        label: busActive ? 'I2C 0x20 ACTIVE' : ok ? 'I2C STANDBY' : 'UNPOWERED',
        active: ok,
      };
    } else if (c.type === 'IC_ATTINY85' && c.pinHoles.length >= 8) {
      const vcc = readNetVoltage(snap, c.pinHoles[7]);
      const gnd = readNetVoltage(snap, c.pinHoles[3]);
      const rst = readNetVoltage(snap, c.pinHoles[0]);
      const ok = Boolean(vcc !== null && vcc >= 2.7 && gnd !== null && gnd <= 0.6 && (rst === null || rst > 1.2));
      if (ok && c.props.mcuRunning !== false) {
        const blinkHigh = Math.floor(tSec * 2) % 2 === 0;
        const pwmV = (0.5 + 0.5 * Math.sin(tSec * 3.1)) * vcc!;
        setHoleGroupElectrical(snap, params, c.pinHoles[4], blinkHigh ? vcc! : 0, c.id);
        setHoleGroupElectrical(snap, params, c.pinHoles[5], pwmV, c.id);
      }
      proteusPartStates[c.id] = {
        label: ok ? 'AVR 8MHz RUN' : 'UNPOWERED',
        active: ok,
      };
    } else if (c.type === 'BARGRAPH_10SEG' && c.pinHoles.length >= 20) {
      // Left 0..9 = Anodes A1..A10; Right 19..10 = Cathodes K1..K10
      const bars: boolean[] = [];
      let litCount = 0;
      for (let i = 0; i < 10; i++) {
        const aHole = c.pinHoles[i];
        const kHole = c.pinHoles[19 - i];
        const va = readNetVoltage(snap, aHole);
        const vk = readNetVoltage(snap, kHole);
        const isLit = Boolean(va !== null && vk !== null && va - vk >= 1.6);
        bars.push(isLit);
        if (isLit) litCount++;
      }
      proteusPartStates[c.id] = {
        label: `${litCount}/10 SEGMENTS`,
        active: litCount > 0,
        bars,
      };
    } else if (c.type === 'SENSOR_ACS712' && c.pinHoles.length >= 3) {
      // Pins: 0=VCC, 1=OUT, 2=GND
      const vcc = readNetVoltage(snap, c.pinHoles[0]);
      const gnd = readNetVoltage(snap, c.pinHoles[2]);
      const ok = Boolean(vcc !== null && vcc >= 4.0 && gnd !== null && gnd <= 0.6);
      const amps = c.props.measuredCurrentA ?? 1.2;
      const vOut = ok ? Math.max(0.2, Math.min(4.8, 2.5 + amps * 0.185)) : 0;
      if (ok) {
        setHoleGroupElectrical(snap, params, c.pinHoles[1], vOut, c.id);
      }
      proteusPartStates[c.id] = {
        label: ok ? `${amps.toFixed(2)}A → ${vOut.toFixed(2)}V` : 'UNPOWERED',
        active: ok,
        voltageOut: Number(vOut.toFixed(2)),
        currentMa: Math.round(amps * 1000),
      };
    }
  }

  snap.proteusPartStates = proteusPartStates;
  snap.freqCounters = evaluateFrequencyCounters({
    components: params.components,
    wires: params.wires,
    snapshot: snap,
    simTimeMs: params.simTimeMs ?? 0,
    advanceClocks: Boolean(params.advanceClocks),
    functionGen: params.functionGen,
    protoConfig: params.protoConfig,
    trackCuts: params.trackCuts,
  });
  return snap;
}
