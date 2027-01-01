import { BreadboardComponent, ICInternalMemory } from '../types/circuit';

export interface IcEvalContext {
  comp: BreadboardComponent;
  mem: ICInternalMemory;
  advanceClocks: boolean;
  pass: number;
  lastPass: number;
  stepEdgeLock?: Set<string>;
  vccV: number;
  gndV: number;
  readLogic: (pinIdx: number, defaultHigh?: boolean) => boolean;
  readVoltage: (pinIdx: number) => number | null;
  drivePin: (pinIdx: number, voltage: number, strong?: boolean, resistorOhms?: number) => void;
}

export const SEVEN_SEG_FONT: Record<number, [boolean, boolean, boolean, boolean, boolean, boolean, boolean]> = {
  0: [true, true, true, true, true, true, false],
  1: [false, true, true, false, false, false, false],
  2: [true, true, false, true, true, false, true],
  3: [true, true, true, true, false, false, true],
  4: [false, true, true, false, false, true, true],
  5: [true, false, true, true, false, true, true],
  6: [false, false, true, true, true, true, true],
  7: [true, true, true, false, false, false, false],
  8: [true, true, true, true, true, true, true],
  9: [true, true, true, false, false, true, true],
  10: [false, false, false, true, true, false, true],
  11: [false, false, true, true, false, false, true],
  12: [false, true, false, false, false, true, true],
  13: [true, false, false, true, false, true, true],
  14: [false, false, false, true, true, true, true],
  15: [false, false, false, false, false, false, false],
};

export function evaluateDigitalOrAnalogIc(ctx: IcEvalContext): void {
  const { comp, mem, advanceClocks, pass, lastPass, stepEdgeLock, vccV, gndV, readLogic, readVoltage, drivePin } = ctx;
  const canClockEdge = advanceClocks && pass >= 2;
  const oncePerStep = (key: string) => {
    if (!stepEdgeLock) return true;
    const full = `${comp.id}:${key}`;
    if (stepEdgeLock.has(full)) return false;
    stepEdgeLock.add(full);
    return true;
  };
  const vHigh = Math.max(3.3, vccV);
  const vLow = gndV;
  const out = (pinIdx: number, high: boolean) => drivePin(pinIdx, high ? vHigh : vLow, true);

  switch (comp.type) {
    // === 2-INPUT GATES (Standard 74LS00/08/32/86 layout) ===
    case 'IC_74LS00':
    case 'IC_74LS08':
    case 'IC_74LS32':
    case 'IC_74LS86': {
      const gates: Array<[number, number, number]> = [[0, 1, 2], [3, 4, 5], [8, 9, 7], [11, 12, 10]];
      for (const [ia, ib, iy] of gates) {
        const a = readLogic(ia, false);
        const b = readLogic(ib, false);
        let y = false;
        if (comp.type === 'IC_74LS00') y = !(a && b);
        else if (comp.type === 'IC_74LS08') y = a && b;
        else if (comp.type === 'IC_74LS32') y = a || b;
        else y = a !== b;
        out(iy, y);
      }
      break;
    }

    case 'IC_74LS02': {
      const gates: Array<[number, number, number]> = [[1, 2, 0], [4, 5, 3], [7, 8, 9], [10, 11, 12]];
      let nextBits = mem.latchBits ?? 0;
      for (let g = 0; g < gates.length; g++) {
        const [ia, ib, iy] = gates[g];
        const bit = 1 << g;
        const y = pass === 0 ? Boolean(nextBits & bit) : !(readLogic(ia, false) || readLogic(ib, false));
        out(iy, y);
        if (y) nextBits |= bit;
        else nextBits &= ~bit;
      }
      if (pass === lastPass) mem.latchBits = nextBits;
      break;
    }

    case 'IC_74LS266': {
      const gates: Array<[number, number, number]> = [[0, 1, 2], [4, 5, 3], [7, 8, 9], [11, 12, 10]];
      for (const [ia, ib, iy] of gates) {
        out(iy, readLogic(ia, false) === readLogic(ib, false));
      }
      break;
    }

    case 'IC_74LS04':
    case 'CD4069': {
      const pairs: Array<[number, number]> = [[0, 1], [2, 3], [4, 5], [8, 7], [10, 9], [12, 11]];
      for (const [ia, iy] of pairs) {
        out(iy, !readLogic(ia, false));
      }
      break;
    }

    case 'IC_74LS10':
    case 'IC_74LS27': {
      const gates: Array<[number, number, number, number]> = [
        [0, 1, 12, 11],
        [2, 3, 4, 5],
        [8, 9, 10, 7],
      ];
      for (const [ia, ib, ic, iy] of gates) {
        const a = readLogic(ia, false);
        const b = readLogic(ib, false);
        const c = readLogic(ic, false);
        out(iy, comp.type === 'IC_74LS10' ? !(a && b && c) : !(a || b || c));
      }
      break;
    }

    case 'IC_74LS20': {
      const g1 = !(readLogic(0, false) && readLogic(1, false) && readLogic(3, false) && readLogic(4, false));
      const g2 = !(readLogic(8, false) && readLogic(9, false) && readLogic(11, false) && readLogic(12, false));
      out(5, g1);
      out(7, g2);
      break;
    }

    // === 4000 CMOS GATES (CD4001, CD4011, CD4081 share pinout) ===
    case 'CD4001':
    case 'CD4011':
    case 'CD4081': {
      const gates: Array<[number, number, number]> = [[0, 1, 2], [4, 5, 3], [7, 8, 9], [11, 12, 10]];
      for (const [ia, ib, iy] of gates) {
        const a = readLogic(ia, false);
        const b = readLogic(ib, false);
        const y = comp.type === 'CD4001' ? !(a || b) : comp.type === 'CD4011' ? !(a && b) : a && b;
        out(iy, y);
      }
      break;
    }

    // === FLIP-FLOPS & LATCHES ===
    case 'IC_74LS74': {
      // FF1: 1CLR=0, 1D=1, 1CLK=2, 1PRE=3, 1Q=4, 1Q'=5
      const clr1 = readLogic(0, true);
      const d1 = readLogic(1, false);
      const clk1 = readLogic(2, false);
      const pre1 = readLogic(3, true);
      if (!pre1 && clr1) mem.ff1Q = true;
      else if (!clr1 && pre1) mem.ff1Q = false;
      else if (!pre1 && !clr1) mem.ff1Q = true;
      else if (canClockEdge && !mem.ff1PrevClk && clk1 && oncePerStep('ff1')) mem.ff1Q = d1;
      if (advanceClocks && pass === lastPass) mem.ff1PrevClk = clk1;
      out(4, mem.ff1Q);
      out(5, !mem.ff1Q);

      // FF2: 2Q'=7, 2Q=8, 2PRE=9, 2CLK=10, 2D=11, 2CLR=12
      const pre2 = readLogic(9, true);
      const clk2 = readLogic(10, false);
      const d2 = readLogic(11, false);
      const clr2 = readLogic(12, true);
      if (!pre2 && clr2) mem.ff2Q = true;
      else if (!clr2 && pre2) mem.ff2Q = false;
      else if (!pre2 && !clr2) mem.ff2Q = true;
      else if (canClockEdge && !mem.ff2PrevClk && clk2 && oncePerStep('ff2')) mem.ff2Q = d2;
      if (advanceClocks && pass === lastPass) mem.ff2PrevClk = clk2;
      out(8, mem.ff2Q);
      out(7, !mem.ff2Q);
      break;
    }

    case 'CD4013': {
      // FF1: 1Q=0, 1Q'=1, 1CLK=2, 1RST=3, 1D=4, 1SET=5 (active-HIGH SET/RST)
      const clk1 = readLogic(2, false);
      const rst1 = readLogic(3, false);
      const d1 = readLogic(4, false);
      const set1 = readLogic(5, false);
      if (set1 && !rst1) mem.ff1Q = true;
      else if (rst1 && !set1) mem.ff1Q = false;
      else if (set1 && rst1) mem.ff1Q = true;
      else if (canClockEdge && !mem.ff1PrevClk && clk1 && oncePerStep('ff1')) mem.ff1Q = d1;
      if (advanceClocks && pass === lastPass) mem.ff1PrevClk = clk1;
      out(0, mem.ff1Q);
      out(1, !mem.ff1Q);

      // FF2: 2SET=7, 2D=8, 2RST=9, 2CLK=10, 2Q'=11, 2Q=12
      const set2 = readLogic(7, false);
      const d2 = readLogic(8, false);
      const rst2 = readLogic(9, false);
      const clk2 = readLogic(10, false);
      if (set2 && !rst2) mem.ff2Q = true;
      else if (rst2 && !set2) mem.ff2Q = false;
      else if (set2 && rst2) mem.ff2Q = true;
      else if (canClockEdge && !mem.ff2PrevClk && clk2 && oncePerStep('ff2')) mem.ff2Q = d2;
      if (advanceClocks && pass === lastPass) mem.ff2PrevClk = clk2;
      out(12, mem.ff2Q);
      out(11, !mem.ff2Q);
      break;
    }

    case 'IC_74LS76': {
      const pre1 = readLogic(1, true);
      const clr1 = readLogic(2, true);
      const clk1 = readLogic(0, false);
      const j1 = readLogic(3, true);
      const k1 = readLogic(15, true);
      if (!pre1 && clr1) mem.ff1Q = true;
      else if (!clr1 && pre1) mem.ff1Q = false;
      else if (!pre1 && !clr1) mem.ff1Q = true;
      else if (canClockEdge && mem.ff1PrevClk && !clk1 && oncePerStep('ff1')) {
        if (j1 && !k1) mem.ff1Q = true;
        else if (!j1 && k1) mem.ff1Q = false;
        else if (j1 && k1) mem.ff1Q = !mem.ff1Q;
      }
      if (advanceClocks && pass === lastPass) mem.ff1PrevClk = clk1;
      out(14, mem.ff1Q);
      out(13, !mem.ff1Q);

      const pre2 = readLogic(6, true);
      const clr2 = readLogic(7, true);
      const clk2 = readLogic(5, false);
      const j2 = readLogic(8, true);
      const k2 = readLogic(11, true);
      if (!pre2 && clr2) mem.ff2Q = true;
      else if (!clr2 && pre2) mem.ff2Q = false;
      else if (!pre2 && !clr2) mem.ff2Q = true;
      else if (canClockEdge && mem.ff2PrevClk && !clk2 && oncePerStep('ff2')) {
        if (j2 && !k2) mem.ff2Q = true;
        else if (!j2 && k2) mem.ff2Q = false;
        else if (j2 && k2) mem.ff2Q = !mem.ff2Q;
      }
      if (advanceClocks && pass === lastPass) mem.ff2PrevClk = clk2;
      out(10, mem.ff2Q);
      out(9, !mem.ff2Q);
      break;
    }

    case 'IC_74LS75': {
      // E1-2=3, E3-4=12; D1..4 = [1,2,5,6]; Q1..4 = [15,14,9,8], Q1'..4' = [0,13,10,7]
      const e12 = readLogic(3, false);
      const e34 = readLogic(12, false);
      if (e12) {
        let b = mem.latchBits & ~0b0011;
        if (readLogic(1, false)) b |= 1;
        if (readLogic(2, false)) b |= 2;
        mem.latchBits = b;
      }
      if (e34) {
        let b = mem.latchBits & ~0b1100;
        if (readLogic(5, false)) b |= 4;
        if (readLogic(6, false)) b |= 8;
        mem.latchBits = b;
      }
      const q1 = (mem.latchBits & 1) !== 0;
      const q2 = (mem.latchBits & 2) !== 0;
      const q3 = (mem.latchBits & 4) !== 0;
      const q4 = (mem.latchBits & 8) !== 0;
      out(15, q1); out(0, !q1);
      out(14, q2); out(13, !q2);
      out(9, q3); out(10, !q3);
      out(8, q4); out(7, !q4);
      break;
    }

    case 'IC_74LS373':
    case 'IC_74LS573': {
      const oeLow = !readLogic(0, false); // active LOW
      const le = readLogic(10, false);
      const dPins = comp.type === 'IC_74LS373' ? [2, 3, 6, 7, 12, 13, 16, 17] : [1, 2, 3, 4, 5, 6, 7, 8];
      const qPins = comp.type === 'IC_74LS373' ? [1, 4, 5, 8, 11, 14, 15, 18] : [18, 17, 16, 15, 14, 13, 12, 11];
      if (le) {
        let val = 0;
        dPins.forEach((dp, i) => {
          if (readLogic(dp, false)) val |= 1 << i;
        });
        mem.latchBits = val;
      }
      if (oeLow) {
        qPins.forEach((qp, i) => out(qp, ((mem.latchBits >> i) & 1) !== 0));
      }
      break;
    }

    // === COUNTERS ===
    case 'IC_74LS90':
    case 'IC_74LS93': {
      const r01 = readLogic(1, false);
      const r02 = readLogic(2, false);
      const r91 = comp.type === 'IC_74LS90' ? readLogic(5, false) : false;
      const r92 = comp.type === 'IC_74LS90' ? readLogic(6, false) : false;
      const cka = readLogic(13, false);
      const ckb = readLogic(0, false);

      if (r91 && r92) {
        mem.countVal = 9;
      } else if (r01 && r02) {
        mem.countVal = 0;
      } else {
        if (mem.prevClkA && !cka && advanceClocks) {
          // Mod-2 stage (bit 0)
          mem.countVal = (mem.countVal & 0b1110) | ((mem.countVal & 1) ^ 1);
        }
        if (mem.prevClkB && !ckb && advanceClocks) {
          const upper = (mem.countVal >> 1) & 0b111;
          const nextUpper = comp.type === 'IC_74LS90' ? (upper + 1) % 5 : (upper + 1) % 8;
          mem.countVal = (nextUpper << 1) | (mem.countVal & 1);
        }
      }
      if (advanceClocks) {
        mem.prevClkA = cka;
        mem.prevClkB = ckb;
      }
      out(11, (mem.countVal & 1) !== 0); // QA
      out(8, (mem.countVal & 2) !== 0);  // QB
      out(7, (mem.countVal & 4) !== 0);  // QC
      out(10, (mem.countVal & 8) !== 0); // QD
      break;
    }

    case 'IC_74LS161': {
      const clrN = readLogic(0, true);
      const clk = readLogic(1, false);
      const loadN = readLogic(8, true);
      const enp = readLogic(6, true);
      const ent = readLogic(9, true);
      if (!clrN) {
        mem.countVal = 0;
      } else if (!mem.prevClkA && clk && advanceClocks) {
        if (!loadN) {
          mem.countVal =
            (readLogic(2, false) ? 1 : 0) |
            (readLogic(3, false) ? 2 : 0) |
            (readLogic(4, false) ? 4 : 0) |
            (readLogic(5, false) ? 8 : 0);
        } else if (enp && ent) {
          mem.countVal = (mem.countVal + 1) & 15;
        }
      }
      if (advanceClocks) mem.prevClkA = clk;
      out(13, (mem.countVal & 1) !== 0);
      out(12, (mem.countVal & 2) !== 0);
      out(11, (mem.countVal & 4) !== 0);
      out(10, (mem.countVal & 8) !== 0);
      out(14, mem.countVal === 15 && ent);
      break;
    }

    case 'IC_74LS192':
    case 'IC_74LS193': {
      const clr = readLogic(13, false);
      const loadN = readLogic(10, true);
      const up = readLogic(4, true);
      const down = readLogic(3, true);
      const mod = comp.type === 'IC_74LS192' ? 10 : 16;

      if (clr) {
        mem.countVal = 0;
      } else if (!loadN) {
        mem.countVal =
          (readLogic(14, false) ? 1 : 0) |
          (readLogic(0, false) ? 2 : 0) |
          (readLogic(9, false) ? 4 : 0) |
          (readLogic(8, false) ? 8 : 0);
      } else if (advanceClocks) {
        if (!mem.prevClkA && up && down) mem.countVal = (mem.countVal + 1) % mod;
        if (!mem.prevClkB && down && up) mem.countVal = (mem.countVal - 1 + mod) % mod;
      }
      if (advanceClocks) {
        mem.prevClkA = up;
        mem.prevClkB = down;
      }
      out(2, (mem.countVal & 1) !== 0); // QA
      out(1, (mem.countVal & 2) !== 0); // QB
      out(5, (mem.countVal & 4) !== 0); // QC
      out(6, (mem.countVal & 8) !== 0); // QD
      out(11, !(mem.countVal === mod - 1 && !up)); // CO'
      out(12, !(mem.countVal === 0 && !down));     // BO'
      break;
    }

    case 'CD4017': {
      const rst = readLogic(14, false);
      const inh = readLogic(12, false);
      const clk = readLogic(13, false);
      if (rst) mem.countVal = 0;
      else if (!inh && !mem.prevClkA && clk && advanceClocks) {
        mem.countVal = (mem.countVal + 1) % 10;
      }
      if (advanceClocks) mem.prevClkA = clk;
      const qPins = [2, 1, 3, 6, 9, 0, 4, 5, 8, 10]; // Q0..Q9
      qPins.forEach((qp, i) => out(qp, mem.countVal === i));
      out(11, mem.countVal < 5); // CO
      break;
    }

    case 'CD4026': {
      const clk = readLogic(0, false);
      const inh = readLogic(1, false);
      const dei = readLogic(2, true);
      const rst = readLogic(14, false);
      if (rst) mem.countVal = 0;
      else if (!inh && !mem.prevClkA && clk && advanceClocks) {
        mem.countVal = (mem.countVal + 1) % 10;
      }
      if (advanceClocks) mem.prevClkA = clk;
      const font = SEVEN_SEG_FONT[mem.countVal] ?? SEVEN_SEG_FONT[0];
      // a=9, b=11, c=12, d=8, e=10, f=5, g=6
      const segPins = [9, 11, 12, 8, 10, 5, 6];
      segPins.forEach((sp, i) => out(sp, dei && font[i]));
      out(3, dei);
      out(4, mem.countVal < 5);
      out(13, mem.countVal !== 2);
      break;
    }

    // === SHIFT REGISTERS ===
    case 'IC_74LS164': {
      const clrN = readLogic(8, true);
      const clk = readLogic(7, false);
      const ser = readLogic(0, false) && readLogic(1, false);
      if (!clrN) mem.shiftBits = 0;
      else if (!mem.prevClkA && clk && advanceClocks) {
        mem.shiftBits = ((mem.shiftBits << 1) | (ser ? 1 : 0)) & 0xff;
      }
      if (advanceClocks) mem.prevClkA = clk;
      const qPins = [2, 3, 4, 5, 9, 10, 11, 12];
      qPins.forEach((qp, i) => out(qp, ((mem.shiftBits >> i) & 1) !== 0));
      break;
    }

    case 'IC_74LS165': {
      const shLdN = readLogic(0, true);
      const clk = readLogic(1, false);
      const inh = readLogic(14, false);
      const ser = readLogic(9, false);
      if (!shLdN) {
        const parPins = [10, 11, 12, 13, 2, 3, 4, 5]; // A..H
        let v = 0;
        parPins.forEach((pp, i) => {
          if (readLogic(pp, false)) v |= 1 << i;
        });
        mem.shiftBits = v;
      } else if (!inh && !mem.prevClkA && clk && advanceClocks) {
        mem.shiftBits = ((mem.shiftBits << 1) | (ser ? 1 : 0)) & 0xff;
      }
      if (advanceClocks) mem.prevClkA = clk;
      const qh = (mem.shiftBits & 0x80) !== 0;
      out(8, qh);
      out(6, !qh);
      break;
    }

    case 'IC_74LS595': {
      const srclrN = readLogic(9, true);
      const srclk = readLogic(10, false);
      const rclk = readLogic(11, false);
      const oeN = readLogic(12, false);
      const ser = readLogic(13, false);

      if (!srclrN) mem.shiftBits = 0;
      else if (!mem.prevClkA && srclk && advanceClocks) {
        mem.shiftBits = ((mem.shiftBits << 1) | (ser ? 1 : 0)) & 0xff;
      }
      if (!mem.prevClkB && rclk && advanceClocks) {
        mem.latchBits = mem.shiftBits;
      }
      if (advanceClocks) {
        mem.prevClkA = srclk;
        mem.prevClkB = rclk;
      }

      out(8, (mem.shiftBits & 0x80) !== 0); // QH'
      if (!oeN) {
        const qPins = [14, 0, 1, 2, 3, 4, 5, 6]; // QA..QH
        qPins.forEach((qp, i) => out(qp, ((mem.latchBits >> i) & 1) !== 0));
      }
      break;
    }

    // === ARITHMETIC & COMPARATORS ===
    case 'IC_74LS83':
    case 'IC_74LS283': {
      const is83 = comp.type === 'IC_74LS83';
      const aPins = is83 ? [9, 7, 2, 0] : [4, 2, 13, 11];
      const bPins = is83 ? [10, 6, 3, 15] : [5, 1, 14, 10];
      const c0Pin = is83 ? 12 : 6;
      const sPins = is83 ? [8, 5, 1, 14] : [3, 0, 12, 9];
      const c4Pin = is83 ? 13 : 8;

      const a = aPins.reduce((acc, idx, i) => acc + (readLogic(idx, false) ? 1 << i : 0), 0);
      const b = bPins.reduce((acc, idx, i) => acc + (readLogic(idx, false) ? 1 << i : 0), 0);
      const c0 = readLogic(c0Pin, false) ? 1 : 0;
      const sum = a + b + c0;
      sPins.forEach((sp, i) => out(sp, ((sum >> i) & 1) !== 0));
      out(c4Pin, sum >= 16);
      break;
    }

    case 'IC_74LS85': {
      const a =
        (readLogic(9, false) ? 1 : 0) |
        (readLogic(11, false) ? 2 : 0) |
        (readLogic(12, false) ? 4 : 0) |
        (readLogic(14, false) ? 8 : 0);
      const b =
        (readLogic(8, false) ? 1 : 0) |
        (readLogic(10, false) ? 2 : 0) |
        (readLogic(13, false) ? 4 : 0) |
        (readLogic(0, false) ? 8 : 0);
      const gtIn = readLogic(3, false);
      const eqIn = readLogic(2, true);
      const ltIn = readLogic(1, false);
      const gt = a > b || (a === b && gtIn && !eqIn && !ltIn);
      const eq = a === b && eqIn;
      const lt = a < b || (a === b && ltIn && !eqIn && !gtIn);
      out(4, gt);
      out(5, eq);
      out(6, lt);
      break;
    }

    // === DECODERS, ENCODERS & MUXES ===
    case 'IC_74LS47':
    case 'IC_74LS48': {
      const activeLow = comp.type === 'IC_74LS47';
      const val =
        (readLogic(6, false) ? 1 : 0) +
        (readLogic(0, false) ? 2 : 0) +
        (readLogic(1, false) ? 4 : 0) +
        (readLogic(5, false) ? 8 : 0);
      const lt = readLogic(2, true);
      const bi = readLogic(3, true);
      const rbi = readLogic(4, true);

      let segs: [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
      if (!bi) segs = [false, false, false, false, false, false, false];
      else if (!lt) segs = [true, true, true, true, true, true, true];
      else if (!rbi && val === 0) segs = [false, false, false, false, false, false, false];
      else segs = SEVEN_SEG_FONT[val] ?? SEVEN_SEG_FONT[15];

      const outPins = [12, 11, 10, 9, 8, 14, 13];
      outPins.forEach((pinIdx, i) => out(pinIdx, activeLow ? !segs[i] : segs[i]));
      break;
    }

    case 'IC_74LS138': {
      const sel =
        (readLogic(0, false) ? 1 : 0) |
        (readLogic(1, false) ? 2 : 0) |
        (readLogic(2, false) ? 4 : 0);
      const enabled = !readLogic(3, false) && !readLogic(4, false) && readLogic(5, false);
      const yPins = [14, 13, 12, 11, 10, 9, 8, 6]; // Y0'..Y7'
      yPins.forEach((yp, i) => out(yp, !(enabled && sel === i)));
      break;
    }

    case 'IC_74LS147': {
      // Active-LOW inputs I1..I9 -> [10,11,12,0,1,2,3,4,9]
      const inPins = [10, 11, 12, 0, 1, 2, 3, 4, 9];
      let highest = 0;
      inPins.forEach((ip, idx) => {
        if (!readLogic(ip, true)) highest = idx + 1;
      });
      out(8, (highest & 1) === 0);
      out(6, (highest & 2) === 0);
      out(5, (highest & 4) === 0);
      out(13, (highest & 8) === 0);
      break;
    }

    case 'IC_74LS148': {
      const eiLow = !readLogic(4, false);
      const inPins = [9, 10, 11, 12, 0, 1, 2, 3]; // I0..I7 active LOW
      let highest = -1;
      if (eiLow) {
        inPins.forEach((ip, idx) => {
          if (!readLogic(ip, true)) highest = idx;
        });
      }
      if (!eiLow || highest < 0) {
        out(8, true); out(6, true); out(5, true);
        out(13, true); // GS
        out(14, !eiLow); // EO
      } else {
        out(8, (highest & 1) === 0);
        out(6, (highest & 2) === 0);
        out(5, (highest & 4) === 0);
        out(13, false); // GS active LOW
        out(14, true);
      }
      break;
    }

    case 'IC_74LS151': {
      const gLow = !readLogic(6, false);
      const sel =
        (readLogic(10, false) ? 1 : 0) |
        (readLogic(9, false) ? 2 : 0) |
        (readLogic(8, false) ? 4 : 0);
      const dPins = [3, 2, 1, 0, 14, 13, 12, 11];
      const y = gLow ? readLogic(dPins[sel], false) : false;
      out(4, y);
      out(5, !y);
      break;
    }

    case 'IC_74LS157': {
      const sel = readLogic(0, false);
      const gLow = !readLogic(14, false);
      const muxes: Array<[number, number, number]> = [[1, 2, 3], [4, 5, 6], [10, 9, 8], [13, 12, 11]];
      for (const [ia, ib, iy] of muxes) {
        out(iy, gLow ? readLogic(sel ? ib : ia, false) : false);
      }
      break;
    }

    // === TIMERS (NE555 & LM556) ===
    case 'NE555': {
      const trigV = readVoltage(1);
      const resetHigh = readLogic(3, true);
      const thresV = readVoltage(5);
      const mode = comp.props.timerMode ?? 'astable';
      const duty = Math.max(0.05, Math.min(0.95, (comp.props.pwmDutyPct ?? 52) / 100));

      let outHigh = false;
      let rcCapV = vLow;
      const vThird = vLow + (vHigh - vLow) / 3;
      const vTwoThird = vLow + ((vHigh - vLow) * 2) / 3;

      if (!resetHigh) {
        outHigh = false;
        rcCapV = vLow;
      } else if (mode === 'astable' || mode === 'pwm') {
        const threshDuty = mode === 'pwm' ? duty : 0.52;
        outHigh = mem.timerPhase < threshDuty;
        if (outHigh) {
          const frac = mem.timerPhase / Math.max(0.01, threshDuty);
          // Exponential RC charging curve from 1/3 VCC toward 2/3 VCC
          const expCurve = (1 - Math.exp(-1.1 * frac)) / (1 - Math.exp(-1.1));
          rcCapV = vThird + (vTwoThird - vThird) * expCurve;
        } else {
          const frac = (mem.timerPhase - threshDuty) / Math.max(0.01, 1 - threshDuty);
          // Exponential RC discharge curve from 2/3 VCC toward 1/3 VCC
          const expCurve = (1 - Math.exp(-1.1 * frac)) / (1 - Math.exp(-1.1));
          rcCapV = vTwoThird - (vTwoThird - vThird) * expCurve;
        }
        // Provide weak analog capacitor voltage on Pin 2 (TRIG) & Pin 6 (THRES) for oscilloscope visualization
        drivePin(1, rcCapV, false);
        drivePin(5, rcCapV, false);
      } else {
        const trigHigh = readLogic(1, true);
        if (pass === 0 && advanceClocks && mem.prevTrigHigh && !trigHigh) {
          mem.monoRemainingMs = comp.props.monostablePulseMs ?? 1800;
        }
        if (pass === lastPass) mem.prevTrigHigh = trigHigh;
        outHigh = mem.monoRemainingMs > 0 || (trigV !== null && trigV < 1.67 && (thresV === null || thresV < 3.33));
        if (mem.monoRemainingMs > 0) {
          const totalMono = Math.max(100, comp.props.monostablePulseMs ?? 1800);
          const frac = Math.max(0, Math.min(1, 1 - mem.monoRemainingMs / totalMono));
          drivePin(5, vLow + (vTwoThird - vLow) * frac, false);
        }
      }
      mem.timerOut = outHigh;
      out(2, outHigh);
      break;
    }

    case 'LM556': {
      const mode = comp.props.timerMode ?? 'astable';
      const duty = Math.max(0.05, Math.min(0.95, (comp.props.pwmDutyPct ?? 52) / 100));
      const vThird = vLow + (vHigh - vLow) / 3;
      const vTwoThird = vLow + ((vHigh - vLow) * 2) / 3;
      // Timer 1: 1RST=3, 1OUT=4, 1TRIG=5, 1THRES=1
      const rst1 = readLogic(3, true);
      let out1 = false;
      if (rst1) {
        if (mode === 'monostable') {
          const trig1 = readLogic(5, true);
          if (pass === 0 && advanceClocks && mem.prevTrigHigh && !trig1) {
            mem.monoRemainingMs = comp.props.monostablePulseMs ?? 1500;
          }
          if (pass === lastPass) mem.prevTrigHigh = trig1;
          out1 = mem.monoRemainingMs > 0;
        } else {
          out1 = mem.timerPhase < duty;
          const rc1 = out1
            ? vThird + ((vTwoThird - vThird) * mem.timerPhase) / Math.max(0.01, duty)
            : vTwoThird - ((vTwoThird - vThird) * (mem.timerPhase - duty)) / Math.max(0.01, 1 - duty);
          drivePin(5, rc1, false);
          drivePin(1, rc1, false);
        }
      }
      mem.timerOut = out1;
      out(4, out1);

      // Timer 2: 2TRIG=7, 2OUT=8, 2RST=9, 2THRES=11
      const rst2 = readLogic(9, true);
      let out2 = false;
      if (rst2) {
        if (mode === 'monostable') {
          const trig2 = readLogic(7, true);
          if (pass === 0 && advanceClocks && (mem.prevTrigHigh2 ?? true) && !trig2) {
            mem.monoRemainingMs2 = comp.props.monostablePulseMs ?? 1500;
          }
          if (pass === lastPass) mem.prevTrigHigh2 = trig2;
          out2 = (mem.monoRemainingMs2 ?? 0) > 0;
        } else {
          const p2 = mem.timerPhase2 ?? 0;
          out2 = p2 < duty;
          const rc2 = out2
            ? vThird + ((vTwoThird - vThird) * p2) / Math.max(0.01, duty)
            : vTwoThird - ((vTwoThird - vThird) * (p2 - duty)) / Math.max(0.01, 1 - duty);
          drivePin(7, rc2, false);
          drivePin(11, rc2, false);
        }
      }
      mem.timerOut2 = out2;
      out(8, out2);
      break;
    }

    // === OP-AMPS & COMPARATORS ===
    case 'LM741': {
      // IN-=1, IN+=2, V-=3, OUT=5, V+=6
      const vNegIn = readVoltage(1) ?? 0;
      const vPosIn = readVoltage(2) ?? 0;
      // Check if negative feedback exists (OUT wired or near IN- voltage -> buffer/amp behavior)
      const diff = vPosIn - vNegIn;
      const vOut = diff >= 0.01 ? vHigh : diff <= -0.01 ? vLow : vPosIn;
      drivePin(5, Math.max(vLow, Math.min(vHigh, vOut)), true);
      break;
    }

    case 'LM358':
    case 'LM393': {
      // Ch1: OUT=0, IN-=1, IN+=2 | Ch2: IN+=4, IN-=5, OUT=6
      const evalOp = (pInIdx: number, nInIdx: number, outIdx: number) => {
        const vp = readVoltage(pInIdx);
        const vn = readVoltage(nInIdx);
        if (vp === null && vn === null) return;
        const diff = (vp ?? 0) - (vn ?? 0);
        if (comp.type === 'LM393') {
          if (diff < 0) drivePin(outIdx, vLow, true); // Open-collector pulls LOW
        } else {
          drivePin(outIdx, diff >= 0 ? Math.max(vLow, vHigh - 0.8) : vLow, true);
        }
      };
      evalOp(2, 1, 0);
      evalOp(4, 5, 6);
      break;
    }

    case 'LM339': {
      const pairs: Array<[number, number, number]> = [[4, 3, 1], [6, 5, 0], [8, 7, 13], [10, 9, 12]];
      for (const [pIdx, nIdx, outIdx] of pairs) {
        const vp = readVoltage(pIdx) ?? 0;
        const vn = readVoltage(nIdx) ?? 0;
        if (vp < vn) drivePin(outIdx, vLow, true);
      }
      break;
    }

    // === DRIVERS & OPTOCOUPLER ===
    case 'ULN2003A': {
      // IN1..7 = 0..6 -> OUT1..7 = 15..9 (sinks to GND when IN is HIGH)
      for (let i = 0; i < 7; i++) {
        if (readLogic(i, false)) {
          drivePin(15 - i, vLow, true);
        }
      }
      break;
    }

    case 'L293D': {
      // H-bridge channels: EN12=0, 1A=1, 1Y=2, 2Y=5, 2A=6, VCC2=7 | EN34=8, 3A=9, 3Y=10, 4Y=13, 4A=14
      const vMotor = readVoltage(7) ?? vHigh;
      const en12 = readLogic(0, false);
      if (en12) {
        drivePin(2, readLogic(1, false) ? vMotor : vLow, true);
        drivePin(5, readLogic(6, false) ? vMotor : vLow, true);
      }
      const en34 = readLogic(8, false);
      if (en34) {
        drivePin(10, readLogic(9, false) ? vMotor : vLow, true);
        drivePin(13, readLogic(14, false) ? vMotor : vLow, true);
      }
      break;
    }

    default:
      break;
  }
}
