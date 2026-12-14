import { computePinHoles } from '../engine/breadboard';
import { BreadboardComponent, CircuitProject, ComponentType } from '../types/circuit';

function makeComp(
  id: string,
  type: ComponentType,
  anchorHole: string,
  props: BreadboardComponent['props'] = {}
): BreadboardComponent {
  const pinHoles = computePinHoles(type, anchorHole, props, id) ?? [anchorHole];
  return { id, type, anchorHole, pinHoles, props };
}

export const TEMPLATE_EMPTY: CircuitProject = {
  version: 1,
  name: 'Blank Workbench',
  dualBoard: false,
  components: [],
  wires: [],
};

export const TEMPLATE_555_BLINK: CircuitProject = {
  version: 1,
  name: '555 Blinking LED',
  dualBoard: false,
  components: [
    makeComp('bat1', 'BATTERY_9V', '0:A1', { batteryOn: true }),
    makeComp('reg1', 'REGULATOR_7805', '0:C4', {}),
    makeComp('ic555', 'NE555', '0:E10', { timerMode: 'astable', frequencyHz: 1.5 }),
    makeComp('r_disch', 'RESISTOR', '0:H11', { resistance: 10000, orientation: 'vertical', span: 3 }),
    makeComp('r_led', 'RESISTOR', '0:C12', { resistance: 330, orientation: 'vertical', span: 4 }),
    makeComp('led1', 'LED', '0:B16', { ledColor: 'red', orientation: 'vertical', span: 1 }),
    makeComp('probe1', 'SCOPE_CH1', '0:D12', {}),
  ],
  wires: [
    { id: 'w1', fromHole: '0:B1', toHole: '0:B4', color: '#EF4444' },
    { id: 'w2', fromHole: '0:B2', toHole: '0:L-2', color: '#334155' },
    { id: 'w3', fromHole: '0:B5', toHole: '0:L-5', color: '#334155' },
    { id: 'w4', fromHole: '0:B6', toHole: '0:L+6', color: '#EF4444' },
    { id: 'w5', fromHole: '0:L+1', toHole: '0:R+1', color: '#EF4444' },
    { id: 'w6', fromHole: '0:L-1', toHole: '0:R-1', color: '#334155' },
    { id: 'w7', fromHole: '0:A10', toHole: '0:L-10', color: '#334155' },
    { id: 'w8', fromHole: '0:J10', toHole: '0:R+10', color: '#EF4444' },
    { id: 'w9', fromHole: '0:A13', toHole: '0:L+13', color: '#EF4444' },
    { id: 'w10', fromHole: '0:D11', toHole: '0:G12', color: '#F59E0B' },
    { id: 'w11', fromHole: '0:I14', toHole: '0:R+14', color: '#EF4444' },
    { id: 'w12', fromHole: '0:A17', toHole: '0:L-17', color: '#334155' },
  ],
};

export const TEMPLATE_0_TO_9_COUNTER: CircuitProject = {
  version: 1,
  name: '0–9 Counter with 74LS76 & 74LS48',
  dualBoard: true,
  components: [
    makeComp('c_bat', 'BATTERY_9V', '0:A1', { batteryOn: true }),
    makeComp('c_reg', 'REGULATOR_7805', '0:C4', {}),
    makeComp('c_555', 'NE555', '0:E8', { timerMode: 'astable', frequencyHz: 1.25 }),
    makeComp('c_r1', 'RESISTOR', '0:H9', { resistance: 10000, orientation: 'vertical', span: 2 }),
    makeComp('c_jk1', 'IC_74LS76', '0:E13', { label: 'FF 0-1' }),
    makeComp('c_jk2', 'IC_74LS76', '0:E22', { label: 'FF 2-3' }),
    makeComp('c_nand', 'IC_74LS00', '1:E3', {}),
    makeComp('c_dec', 'IC_74LS48', '1:E12', {}),
    makeComp('c_seg', 'SEVEN_SEG', '1:E22', {}),
    makeComp('c_sc1', 'SCOPE_CH1', '0:C10', {}),
    makeComp('c_sc2', 'SCOPE_CH2', '0:I14', {}),
  ],
  wires: [
    { id: 'cw1', fromHole: '0:B1', toHole: '0:B4', color: '#EF4444' },
    { id: 'cw2', fromHole: '0:B2', toHole: '0:L-2', color: '#334155' },
    { id: 'cw3', fromHole: '0:B5', toHole: '0:L-5', color: '#334155' },
    { id: 'cw4', fromHole: '0:B6', toHole: '0:L+6', color: '#EF4444' },
    { id: 'cw5', fromHole: '0:L+1', toHole: '0:R+1', color: '#EF4444' },
    { id: 'cw6', fromHole: '0:L-1', toHole: '0:R-1', color: '#334155' },
    { id: 'cw7', fromHole: '0:R+30', toHole: '1:L+30', color: '#EF4444' },
    { id: 'cw8', fromHole: '0:R-30', toHole: '1:L-30', color: '#334155' },
    { id: 'cw9', fromHole: '1:L+1', toHole: '1:R+1', color: '#EF4444' },
    { id: 'cw10', fromHole: '1:L-1', toHole: '1:R-1', color: '#334155' },

    { id: 'cw11', fromHole: '0:A8', toHole: '0:L-8', color: '#334155' },
    { id: 'cw12', fromHole: '0:J8', toHole: '0:R+8', color: '#EF4444' },
    { id: 'cw13', fromHole: '0:A11', toHole: '0:L+11', color: '#EF4444' },
    { id: 'cw14', fromHole: '0:D9', toHole: '0:G10', color: '#F59E0B' },
    { id: 'cw15', fromHole: '0:I11', toHole: '0:R+11', color: '#EF4444' },
    { id: 'cw16', fromHole: '0:D10', toHole: '0:D13', color: '#F59E0B' },

    { id: 'cw17', fromHole: '0:A17', toHole: '0:L+17', color: '#EF4444' },
    { id: 'cw18', fromHole: '0:J16', toHole: '0:R-16', color: '#334155' },
    { id: 'cw19', fromHole: '0:A14', toHole: '0:L+14', color: '#EF4444' },
    { id: 'cw20', fromHole: '0:A19', toHole: '0:L+19', color: '#EF4444' },
    { id: 'cw21', fromHole: '0:A16', toHole: '0:L+16', color: '#EF4444' },
    { id: 'cw22', fromHole: '0:J13', toHole: '0:R+13', color: '#EF4444' },
    { id: 'cw23', fromHole: '0:J20', toHole: '0:R+20', color: '#EF4444' },
    { id: 'cw24', fromHole: '0:J17', toHole: '0:R+17', color: '#EF4444' },
    { id: 'cw25', fromHole: '0:G14', toHole: '0:D18', color: '#06B6D4' },

    { id: 'cw26', fromHole: '0:A26', toHole: '0:L+26', color: '#EF4444' },
    { id: 'cw27', fromHole: '0:J25', toHole: '0:R-25', color: '#334155' },
    { id: 'cw28', fromHole: '0:A23', toHole: '0:L+23', color: '#EF4444' },
    { id: 'cw29', fromHole: '0:A28', toHole: '0:L+28', color: '#EF4444' },
    { id: 'cw30', fromHole: '0:A25', toHole: '0:L+25', color: '#EF4444' },
    { id: 'cw31', fromHole: '0:J22', toHole: '0:R+22', color: '#EF4444' },
    { id: 'cw32', fromHole: '0:J29', toHole: '0:R+29', color: '#EF4444' },
    { id: 'cw33', fromHole: '0:J26', toHole: '0:R+26', color: '#EF4444' },
    { id: 'cw34', fromHole: '0:H18', toHole: '0:D22', color: '#10B981' },
    { id: 'cw35', fromHole: '0:G23', toHole: '0:D27', color: '#8B5CF6' },

    { id: 'cw36', fromHole: '1:J3', toHole: '1:R+3', color: '#EF4444' },
    { id: 'cw37', fromHole: '1:A9', toHole: '1:L-9', color: '#334155' },
    { id: 'cw38', fromHole: '0:I18', toHole: '1:B3', color: '#10B981' },
    { id: 'cw39', fromHole: '0:I27', toHole: '1:B4', color: '#E2E8F0' },
    { id: 'cw40', fromHole: '1:D5', toHole: '0:C15', color: '#8B5CF6' },
    { id: 'cw41', fromHole: '0:B15', toHole: '0:B20', color: '#8B5CF6' },
    { id: 'cw42', fromHole: '0:C20', toHole: '0:C24', color: '#8B5CF6' },
    { id: 'cw43', fromHole: '0:B24', toHole: '0:B29', color: '#8B5CF6' },

    { id: 'cw44', fromHole: '1:J12', toHole: '1:R+12', color: '#EF4444' },
    { id: 'cw45', fromHole: '1:A19', toHole: '1:L-19', color: '#334155' },
    { id: 'cw46', fromHole: '1:A14', toHole: '1:L+14', color: '#EF4444' },
    { id: 'cw47', fromHole: '1:A15', toHole: '1:L+15', color: '#EF4444' },
    { id: 'cw48', fromHole: '1:A16', toHole: '1:L+16', color: '#EF4444' },
    { id: 'cw49', fromHole: '0:H14', toHole: '1:C18', color: '#06B6D4' },
    { id: 'cw50', fromHole: '0:J18', toHole: '1:C12', color: '#10B981' },
    { id: 'cw51', fromHole: '0:H23', toHole: '1:C13', color: '#8B5CF6' },
    { id: 'cw52', fromHole: '0:J27', toHole: '1:C17', color: '#E2E8F0' },

    { id: 'cw53', fromHole: '1:H15', toHole: '1:G25', color: '#F59E0B' },
    { id: 'cw54', fromHole: '1:H16', toHole: '1:G26', color: '#F59E0B' },
    { id: 'cw55', fromHole: '1:G17', toHole: '1:D25', color: '#F59E0B' },
    { id: 'cw56', fromHole: '1:G18', toHole: '1:D23', color: '#F59E0B' },
    { id: 'cw57', fromHole: '1:G19', toHole: '1:D22', color: '#F59E0B' },
    { id: 'cw58', fromHole: '1:H13', toHole: '1:G23', color: '#F59E0B' },
    { id: 'cw59', fromHole: '1:H14', toHole: '1:G22', color: '#F59E0B' },
    { id: 'cw60', fromHole: '1:A24', toHole: '1:L-24', color: '#334155' },
    { id: 'cw61', fromHole: '1:J24', toHole: '1:R-24', color: '#334155' },
  ],
};

export const TEMPLATE_0_TO_99_COUNTER: CircuitProject = {
  version: 1,
  name: '00–99 Auto/Manual Counter (4× 74LS76 + 2× 74LS48)',
  dualBoard: true,
  boardCount: 3,
  mergedBoards: true,
  bridgePowerRails: true,
  components: [
    // === BOARD 0: Power, NE555 Clock, Auto/Manual Switch, Push Button, 74LS00 Decoder & Units FF1 ===
    makeComp('c99_bat', 'BATTERY_9V', '0:A1', { batteryOn: true }),
    makeComp('c99_reg', 'REGULATOR_7805', '0:C3', {}),
    makeComp('c99_rpwr', 'RESISTOR', '0:G2', { resistance: 330, orientation: 'vertical', span: 2 }),
    makeComp('c99_lpwr', 'LED', '0:H4', { ledColor: 'red', orientation: 'vertical', span: 1, label: 'PWR Check' }),

    makeComp('c99_555', 'NE555', '0:E6', { timerMode: 'astable', frequencyHz: 2.0 }),
    makeComp('c99_r555', 'RESISTOR', '0:H7', { resistance: 10000, orientation: 'vertical', span: 3 }),
    makeComp('c99_rclk', 'RESISTOR', '0:D10', { resistance: 330, orientation: 'vertical', span: 1 }),
    makeComp('c99_lclk', 'LED', '0:C11', { ledColor: 'green', orientation: 'vertical', span: 1, label: '555 Pulse' }),

    makeComp('c99_sw', 'SLIDE_SWITCH', '0:B13', { slideVariant: 'SPDT', switchPos: 'left', label: 'Auto/Manual' }),
    makeComp('c99_btn', 'PUSH_BUTTON', '0:H12', { contactMode: 'NO', label: 'Manual Step' }),
    makeComp('c99_rbtn', 'RESISTOR', '0:G11', { resistance: 1000, orientation: 'vertical', span: 3 }),

    makeComp('c99_nand', 'IC_74LS00', '0:E16', { label: 'Mod-10 Reset Decoder' }),
    makeComp('c99_ujk1', 'IC_74LS76', '0:E23', { label: 'Units FF Q0-Q1' }),

    // === BOARD 1: Units FF2, Tens FF1 & FF2, Check LEDs ===
    makeComp('c99_ujk2', 'IC_74LS76', '1:E2', { label: 'Units FF Q2-Q3' }),
    makeComp('c99_tjk1', 'IC_74LS76', '1:E11', { label: 'Tens FF T0-T1' }),
    makeComp('c99_tjk2', 'IC_74LS76', '1:E20', { label: 'Tens FF T2-T3' }),

    makeComp('c99_rstep', 'RESISTOR', '1:B28', { resistance: 330, orientation: 'vertical', span: 1 }),
    makeComp('c99_lstep', 'LED', '1:C29', { ledColor: 'yellow', orientation: 'vertical', span: 1, label: 'CLK Active' }),
    makeComp('c99_rcarry', 'RESISTOR', '1:G28', { resistance: 330, orientation: 'vertical', span: 1 }),
    makeComp('c99_lcarry', 'LED', '1:H29', { ledColor: 'blue', orientation: 'vertical', span: 1, label: 'Tens Carry' }),

    // === BOARD 2: 2× 74LS48 BCD Decoders & 2× 7-Segment Displays (Tens & Units) ===
    makeComp('c99_dect', 'IC_74LS48', '2:E2', { label: 'Tens 74LS48' }),
    makeComp('c99_segt', 'SEVEN_SEG', '2:E10', { commonType: 'cathode', label: 'Tens Digit' }),
    makeComp('c99_decu', 'IC_74LS48', '2:E17', { label: 'Units 74LS48' }),
    makeComp('c99_segu', 'SEVEN_SEG', '2:E25', { commonType: 'cathode', label: 'Units Digit' }),

    // Virtual Oscilloscope Probes for live waveform inspection (placed on free pins away from switches/ICs)
    makeComp('c99_sc1', 'SCOPE_CH1', '0:B23', {}),
    makeComp('c99_sc2', 'SCOPE_CH2', '1:J28', {}),
  ],
  wires: [
    // Power & 7805 +5V Rails across all 3 boards
    { id: 'c99_w1', fromHole: '0:B1', toHole: '0:B3', color: '#EF4444', label: '+9V' },
    { id: 'c99_w2', fromHole: '0:B2', toHole: '0:L-2', color: '#334155', label: 'GND' },
    { id: 'c99_w3', fromHole: '0:B4', toHole: '0:L-4', color: '#334155' },
    { id: 'c99_w4', fromHole: '0:B5', toHole: '0:L+5', color: '#EF4444', label: '+5V' },
    { id: 'c99_w5', fromHole: '0:L+1', toHole: '0:R+1', color: '#EF4444' },
    { id: 'c99_w6', fromHole: '0:L-1', toHole: '0:R-1', color: '#334155' },
    { id: 'c99_w7', fromHole: '0:R+30', toHole: '1:L+30', color: '#EF4444' },
    { id: 'c99_w8', fromHole: '0:R-30', toHole: '1:L-30', color: '#334155' },
    { id: 'c99_w9', fromHole: '1:L+1', toHole: '1:R+1', color: '#EF4444' },
    { id: 'c99_w10', fromHole: '1:L-1', toHole: '1:R-1', color: '#334155' },
    { id: 'c99_w11', fromHole: '1:R+1', toHole: '2:L+1', color: '#EF4444' },
    { id: 'c99_w12', fromHole: '1:R-1', toHole: '2:L-1', color: '#334155' },
    { id: 'c99_w13', fromHole: '2:L+1', toHole: '2:R+1', color: '#EF4444' },
    { id: 'c99_w14', fromHole: '2:L-1', toHole: '2:R-1', color: '#334155' },

    // Power Check LED
    { id: 'c99_w15', fromHole: '0:J2', toHole: '0:R+2', color: '#EF4444' },
    { id: 'c99_w16', fromHole: '0:J5', toHole: '0:R-5', color: '#334155' },

    // NE555 Clock + 555 Check LED
    { id: 'c99_w17', fromHole: '0:A6', toHole: '0:L-6', color: '#334155' },
    { id: 'c99_w18', fromHole: '0:J6', toHole: '0:R+6', color: '#EF4444' },
    { id: 'c99_w19', fromHole: '0:A9', toHole: '0:L+9', color: '#EF4444' },
    { id: 'c99_w20', fromHole: '0:D7', toHole: '0:G8', color: '#F59E0B' },
    { id: 'c99_w21', fromHole: '0:I10', toHole: '0:R+10', color: '#EF4444' },
    { id: 'c99_w22', fromHole: '0:C8', toHole: '0:A10', color: '#22C55E', label: 'CLK_555' },
    { id: 'c99_w23', fromHole: '0:A12', toHole: '0:L-12', color: '#334155' },

    // Auto / Manual Slide Switch + Push Button
    { id: 'c99_w24', fromHole: '0:B10', toHole: '0:A13', color: '#22C55E', label: 'AUTO_CLK' },
    { id: 'c99_w25', fromHole: '0:F12', toHole: '0:R-12', color: '#334155' },
    { id: 'c99_w26', fromHole: '0:J11', toHole: '0:R+11', color: '#EF4444' },
    { id: 'c99_w27', fromHole: '0:F14', toHole: '0:D15', color: '#EAB308', label: 'MAN_CLK' },
    { id: 'c99_w28', fromHole: '0:D14', toHole: '0:D23', color: '#F59E0B', label: 'SYS_CLK' },
    { id: 'c99_w29', fromHole: '0:C14', toHole: '1:A28', color: '#EAB308' },
    { id: 'c99_w30', fromHole: '1:A30', toHole: '1:L-30', color: '#334155' },

    // 74LS00 Mod-10 BCD Reset Decoder Power
    { id: 'c99_w31', fromHole: '0:J16', toHole: '0:R+16', color: '#EF4444' },
    { id: 'c99_w32', fromHole: '0:A22', toHole: '0:L-22', color: '#334155' },

    // Units 74LS76 #1 (Q0, Q1)
    { id: 'c99_w33', fromHole: '0:A24', toHole: '0:L+24', color: '#EF4444' },
    { id: 'c99_w34', fromHole: '0:A26', toHole: '0:L+26', color: '#EF4444' },
    { id: 'c99_w35', fromHole: '0:A27', toHole: '0:L+27', color: '#EF4444' },
    { id: 'c99_w36', fromHole: '0:A29', toHole: '0:L+29', color: '#EF4444' },
    { id: 'c99_w37', fromHole: '0:J23', toHole: '0:R+23', color: '#EF4444' },
    { id: 'c99_w38', fromHole: '0:J26', toHole: '0:R-26', color: '#334155' },
    { id: 'c99_w39', fromHole: '0:J27', toHole: '0:R+27', color: '#EF4444' },
    { id: 'c99_w40', fromHole: '0:J30', toHole: '0:R+30', color: '#EF4444' },
    { id: 'c99_w41', fromHole: '0:G24', toHole: '0:D28', color: '#06B6D4' }, // Q0 -> 2CLK
    { id: 'c99_w42', fromHole: '0:B18', toHole: '0:B25', color: '#8B5CF6', label: 'U_CLR' },
    { id: 'c99_w43', fromHole: '0:C25', toHole: '0:C30', color: '#8B5CF6' },

    // Units 74LS76 #2 (Q2, Q3)
    { id: 'c99_w44', fromHole: '0:G28', toHole: '1:D2', color: '#10B981' }, // Q1 -> u_jk2 1CLK
    { id: 'c99_w45', fromHole: '0:H28', toHole: '0:D16', color: '#10B981' }, // Q1 -> NAND 1A
    { id: 'c99_w46', fromHole: '1:A3', toHole: '1:L+3', color: '#EF4444' },
    { id: 'c99_w47', fromHole: '1:A5', toHole: '1:L+5', color: '#EF4444' },
    { id: 'c99_w48', fromHole: '1:A6', toHole: '1:L+6', color: '#EF4444' },
    { id: 'c99_w49', fromHole: '1:A8', toHole: '1:L+8', color: '#EF4444' },
    { id: 'c99_w50', fromHole: '1:J2', toHole: '1:R+2', color: '#EF4444' },
    { id: 'c99_w51', fromHole: '1:J5', toHole: '1:R-5', color: '#334155' },
    { id: 'c99_w52', fromHole: '1:J6', toHole: '1:R+6', color: '#EF4444' },
    { id: 'c99_w53', fromHole: '1:J9', toHole: '1:R+9', color: '#EF4444' },
    { id: 'c99_w54', fromHole: '1:G3', toHole: '1:D7', color: '#3B82F6' }, // Q2 -> 2CLK
    { id: 'c99_w55', fromHole: '0:C18', toHole: '1:B4', color: '#8B5CF6' },
    { id: 'c99_w56', fromHole: '1:C4', toHole: '1:C9', color: '#8B5CF6' },
    { id: 'c99_w57', fromHole: '1:H7', toHole: '0:C17', color: '#E2E8F0' }, // Q3 -> NAND 1B
    { id: 'c99_w58', fromHole: '1:G7', toHole: '1:D11', color: '#F97316', label: 'CARRY' }, // Q3 -> Tens 1CLK
    { id: 'c99_w59', fromHole: '1:J7', toHole: '1:F28', color: '#3B82F6' }, // Q3 -> Carry LED
    { id: 'c99_w60', fromHole: '1:J30', toHole: '1:R-30', color: '#334155' },

    // Tens 74LS76 #3 (T0, T1)
    { id: 'c99_w61', fromHole: '1:A12', toHole: '1:L+12', color: '#EF4444' },
    { id: 'c99_w62', fromHole: '1:A14', toHole: '1:L+14', color: '#EF4444' },
    { id: 'c99_w63', fromHole: '1:A15', toHole: '1:L+15', color: '#EF4444' },
    { id: 'c99_w64', fromHole: '1:A17', toHole: '1:L+17', color: '#EF4444' },
    { id: 'c99_w65', fromHole: '1:J11', toHole: '1:R+11', color: '#EF4444' },
    { id: 'c99_w66', fromHole: '1:J14', toHole: '1:R-14', color: '#334155' },
    { id: 'c99_w67', fromHole: '1:J15', toHole: '1:R+15', color: '#EF4444' },
    { id: 'c99_w68', fromHole: '1:J18', toHole: '1:R+18', color: '#EF4444' },
    { id: 'c99_w69', fromHole: '1:G12', toHole: '1:D16', color: '#06B6D4' }, // T0 -> 2CLK
    { id: 'c99_w70', fromHole: '0:C21', toHole: '1:B13', color: '#8B5CF6', label: 'T_CLR' },
    { id: 'c99_w71', fromHole: '1:C13', toHole: '1:C18', color: '#8B5CF6' },

    // Tens 74LS76 #4 (T2, T3)
    { id: 'c99_w72', fromHole: '1:G16', toHole: '1:D20', color: '#10B981' }, // T1 -> t_jk2 1CLK
    { id: 'c99_w73', fromHole: '1:H16', toHole: '0:C19', color: '#10B981' }, // T1 -> NAND 2A
    { id: 'c99_w74', fromHole: '1:A21', toHole: '1:L+21', color: '#EF4444' },
    { id: 'c99_w75', fromHole: '1:A23', toHole: '1:L+23', color: '#EF4444' },
    { id: 'c99_w76', fromHole: '1:A24', toHole: '1:L+24', color: '#EF4444' },
    { id: 'c99_w77', fromHole: '1:A26', toHole: '1:L+26', color: '#EF4444' },
    { id: 'c99_w78', fromHole: '1:J20', toHole: '1:R+20', color: '#EF4444' },
    { id: 'c99_w79', fromHole: '1:J23', toHole: '1:R-23', color: '#334155' },
    { id: 'c99_w80', fromHole: '1:J24', toHole: '1:R+24', color: '#EF4444' },
    { id: 'c99_w81', fromHole: '1:J27', toHole: '1:R+27', color: '#EF4444' },
    { id: 'c99_w82', fromHole: '1:G21', toHole: '1:D25', color: '#3B82F6' }, // T2 -> 2CLK
    { id: 'c99_w83', fromHole: '1:B18', toHole: '1:B22', color: '#8B5CF6' },
    { id: 'c99_w84', fromHole: '1:C22', toHole: '1:C27', color: '#8B5CF6' },
    { id: 'c99_w85', fromHole: '1:H25', toHole: '0:C20', color: '#E2E8F0' }, // T3 -> NAND 2B

    // === TENS 74LS48 & 7-Segment Display ===
    { id: 'c99_w86', fromHole: '2:J2', toHole: '2:R+2', color: '#EF4444' },
    { id: 'c99_w87', fromHole: '2:A9', toHole: '2:L-9', color: '#334155' },
    { id: 'c99_w88', fromHole: '2:A4', toHole: '2:L+4', color: '#EF4444' },
    { id: 'c99_w89', fromHole: '2:A5', toHole: '2:L+5', color: '#EF4444' },
    { id: 'c99_w90', fromHole: '2:A6', toHole: '2:L+6', color: '#EF4444' },
    { id: 'c99_w91', fromHole: '1:I12', toHole: '2:C8', color: '#06B6D4' },  // T0 -> A
    { id: 'c99_w92', fromHole: '1:I16', toHole: '2:C2', color: '#10B981' },  // T1 -> B
    { id: 'c99_w93', fromHole: '1:I21', toHole: '2:C3', color: '#8B5CF6' },  // T2 -> C
    { id: 'c99_w94', fromHole: '1:I25', toHole: '2:C7', color: '#E2E8F0' },  // T3 -> D
    { id: 'c99_w95', fromHole: '2:H5', toHole: '2:G13', color: '#F59E0B' },
    { id: 'c99_w96', fromHole: '2:H6', toHole: '2:G14', color: '#F59E0B' },
    { id: 'c99_w97', fromHole: '2:G7', toHole: '2:D13', color: '#F59E0B' },
    { id: 'c99_w98', fromHole: '2:G8', toHole: '2:D11', color: '#F59E0B' },
    { id: 'c99_w99', fromHole: '2:G9', toHole: '2:D10', color: '#F59E0B' },
    { id: 'c99_w100', fromHole: '2:H3', toHole: '2:G11', color: '#F59E0B' },
    { id: 'c99_w101', fromHole: '2:H4', toHole: '2:G10', color: '#F59E0B' },
    { id: 'c99_w102', fromHole: '2:A12', toHole: '2:L-12', color: '#334155' },
    { id: 'c99_w103', fromHole: '2:J12', toHole: '2:R-12', color: '#334155' },

    // === UNITS 74LS48 & 7-Segment Display ===
    { id: 'c99_w104', fromHole: '2:J17', toHole: '2:R+17', color: '#EF4444' },
    { id: 'c99_w105', fromHole: '2:A24', toHole: '2:L-24', color: '#334155' },
    { id: 'c99_w106', fromHole: '2:A19', toHole: '2:L+19', color: '#EF4444' },
    { id: 'c99_w107', fromHole: '2:A20', toHole: '2:L+20', color: '#EF4444' },
    { id: 'c99_w108', fromHole: '2:A21', toHole: '2:L+21', color: '#EF4444' },
    { id: 'c99_w109', fromHole: '0:H24', toHole: '2:C23', color: '#06B6D4' }, // Q0 -> A
    { id: 'c99_w110', fromHole: '0:I28', toHole: '2:C17', color: '#10B981' }, // Q1 -> B
    { id: 'c99_w111', fromHole: '1:I3', toHole: '2:C18', color: '#8B5CF6' },  // Q2 -> C
    { id: 'c99_w112', fromHole: '1:I7', toHole: '2:C22', color: '#E2E8F0' },  // Q3 -> D
    { id: 'c99_w113', fromHole: '2:H20', toHole: '2:G28', color: '#F59E0B' },
    { id: 'c99_w114', fromHole: '2:H21', toHole: '2:G29', color: '#F59E0B' },
    { id: 'c99_w115', fromHole: '2:G22', toHole: '2:D28', color: '#F59E0B' },
    { id: 'c99_w116', fromHole: '2:G23', toHole: '2:D26', color: '#F59E0B' },
    { id: 'c99_w117', fromHole: '2:G24', toHole: '2:D25', color: '#F59E0B' },
    { id: 'c99_w118', fromHole: '2:H18', toHole: '2:G26', color: '#F59E0B' },
    { id: 'c99_w119', fromHole: '2:H19', toHole: '2:G25', color: '#F59E0B' },
    { id: 'c99_w120', fromHole: '2:A27', toHole: '2:L-27', color: '#334155' },
    { id: 'c99_w121', fromHole: '2:J27', toHole: '2:R-27', color: '#334155' },
  ],
};

export const TEMPLATE_CD4017_CHASER: CircuitProject = {
  version: 1,
  name: 'CD4017 4-LED Chaser Sequencer',
  dualBoard: false,
  components: [
    makeComp('ch_bat', 'BATTERY_9V', '0:A1', { batteryOn: true }),
    makeComp('ch_reg', 'REGULATOR_7805', '0:C4', {}),
    makeComp('ch_555', 'NE555', '0:E8', { timerMode: 'astable', frequencyHz: 2.0 }),
    makeComp('ch_rdis', 'RESISTOR', '0:H9', { resistance: 10000, orientation: 'vertical', span: 2 }),
    makeComp('ch_4017', 'CD4017', '0:E14', {}),
    // 4 Chaser LEDs (Q0 Red, Q1 Yellow, Q2 Green, Q3 Blue)
    makeComp('ch_r1', 'RESISTOR', '0:B23', { resistance: 220, orientation: 'vertical', span: 1 }),
    makeComp('ch_led1', 'LED', '0:C24', { ledColor: 'red', orientation: 'vertical', span: 1 }),
    makeComp('ch_r2', 'RESISTOR', '0:G23', { resistance: 220, orientation: 'vertical', span: 1 }),
    makeComp('ch_led2', 'LED', '0:H24', { ledColor: 'yellow', orientation: 'vertical', span: 1 }),
    makeComp('ch_r3', 'RESISTOR', '0:B27', { resistance: 220, orientation: 'vertical', span: 1 }),
    makeComp('ch_led3', 'LED', '0:C28', { ledColor: 'green', orientation: 'vertical', span: 1 }),
    makeComp('ch_r4', 'RESISTOR', '0:G27', { resistance: 220, orientation: 'vertical', span: 1 }),
    makeComp('ch_led4', 'LED', '0:H28', { ledColor: 'blue', orientation: 'vertical', span: 1 }),
    // Logic Analyzer D0..D3 watching Q0..Q3
    makeComp('ch_l0', 'LOGIC_CH0', '0:B16', {}),
    makeComp('ch_l1', 'LOGIC_CH1', '0:B15', {}),
    makeComp('ch_l2', 'LOGIC_CH2', '0:B17', {}),
    makeComp('ch_l3', 'LOGIC_CH3', '0:B20', {}),
  ],
  wires: [
    { id: 'chw1', fromHole: '0:B1', toHole: '0:B4', color: '#EF4444' },
    { id: 'chw2', fromHole: '0:B2', toHole: '0:L-2', color: '#334155' },
    { id: 'chw3', fromHole: '0:B5', toHole: '0:L-5', color: '#334155' },
    { id: 'chw4', fromHole: '0:B6', toHole: '0:L+6', color: '#EF4444' },
    { id: 'chw5', fromHole: '0:L+1', toHole: '0:R+1', color: '#EF4444' },
    { id: 'chw6', fromHole: '0:L-1', toHole: '0:R-1', color: '#334155' },
    // 555 Clock
    { id: 'chw7', fromHole: '0:A8', toHole: '0:L-8', color: '#334155' },
    { id: 'chw8', fromHole: '0:J8', toHole: '0:R+8', color: '#EF4444' },
    { id: 'chw9', fromHole: '0:A11', toHole: '0:L+11', color: '#EF4444' },
    { id: 'chw10', fromHole: '0:D9', toHole: '0:G10', color: '#F59E0B' },
    { id: 'chw11', fromHole: '0:I11', toHole: '0:R+11', color: '#EF4444' },
    { id: 'chw12', fromHole: '0:D10', toHole: '0:G16', color: '#F59E0B' }, // 555 OUT -> CD4017 CLK
    // CD4017 Power & Control
    { id: 'chw13', fromHole: '0:J14', toHole: '0:R+14', color: '#EF4444' }, // VDD
    { id: 'chw14', fromHole: '0:A21', toHole: '0:L-21', color: '#334155' }, // VSS
    { id: 'chw15', fromHole: '0:J15', toHole: '0:R-15', color: '#334155' }, // RST LOW
    { id: 'chw16', fromHole: '0:J17', toHole: '0:R-17', color: '#334155' }, // INH LOW
    // Q0..Q3 -> LEDs + GND
    { id: 'chw17', fromHole: '0:D16', toHole: '0:A23', color: '#EF4444' },
    { id: 'chw18', fromHole: '0:D25', toHole: '0:L-25', color: '#334155' },
    { id: 'chw19', fromHole: '0:D15', toHole: '0:F23', color: '#EAB308' },
    { id: 'chw20', fromHole: '0:J25', toHole: '0:R-25', color: '#334155' },
    { id: 'chw21', fromHole: '0:D17', toHole: '0:A27', color: '#22C55E' },
    { id: 'chw22', fromHole: '0:D29', toHole: '0:L-29', color: '#334155' },
    { id: 'chw23', fromHole: '0:D20', toHole: '0:F27', color: '#3B82F6' },
    { id: 'chw24', fromHole: '0:J29', toHole: '0:R-29', color: '#334155' },
  ],
};

export const TEMPLATE_AND_GATE_LAB: CircuitProject = {
  version: 1,
  name: '74LS08 AND Logic Gate Lab',
  dualBoard: false,
  components: [
    makeComp('ag_bat', 'BATTERY_9V', '0:A1', { batteryOn: true }),
    makeComp('ag_reg', 'REGULATOR_7805', '0:C4', {}),
    makeComp('ag_sw', 'SLIDE_SWITCH', '0:B8', { slideVariant: 'SPDT', switchPos: 'left' }),
    makeComp('ag_btn', 'PUSH_BUTTON', '0:A12', { contactMode: 'NO', latched: true }),
    makeComp('ag_pd', 'RESISTOR', '0:B14', { resistance: 10000, orientation: 'vertical', span: 2 }),
    makeComp('ag_and', 'IC_74LS08', '0:E17', {}),
    makeComp('ag_rled', 'RESISTOR', '0:C25', { resistance: 220, orientation: 'vertical', span: 2 }),
    makeComp('ag_led', 'LED', '0:B27', { ledColor: 'blue', orientation: 'vertical', span: 1 }),
    makeComp('ag_l0', 'LOGIC_CH0', '0:B17', {}),
    makeComp('ag_l1', 'LOGIC_CH1', '0:B18', {}),
    makeComp('ag_l2', 'LOGIC_CH2', '0:B19', {}),
  ],
  wires: [
    { id: 'agw1', fromHole: '0:B1', toHole: '0:B4', color: '#EF4444' },
    { id: 'agw2', fromHole: '0:B2', toHole: '0:L-2', color: '#334155' },
    { id: 'agw3', fromHole: '0:B5', toHole: '0:L-5', color: '#334155' },
    { id: 'agw4', fromHole: '0:B6', toHole: '0:L+6', color: '#EF4444' },
    { id: 'agw5', fromHole: '0:L+1', toHole: '0:R+1', color: '#EF4444' },
    { id: 'agw6', fromHole: '0:L-1', toHole: '0:R-1', color: '#334155' },
    // Slide Switch A -> 74LS08 Pin 1 (E17)
    { id: 'agw7', fromHole: '0:A8', toHole: '0:L+8', color: '#EF4444' },
    { id: 'agw8', fromHole: '0:A10', toHole: '0:L-10', color: '#334155' },
    { id: 'agw9', fromHole: '0:C9', toHole: '0:C17', color: '#06B6D4', label: 'IN_A' },
    // Push Button B + 10k pull-down -> 74LS08 Pin 2 (E18)
    { id: 'agw10', fromHole: '0:B12', toHole: '0:L+12', color: '#EF4444' },
    { id: 'agw11', fromHole: '0:A16', toHole: '0:L-16', color: '#334155' },
    { id: 'agw12', fromHole: '0:D14', toHole: '0:C18', color: '#22C55E', label: 'IN_B' },
    // 74LS08 Power & Output
    { id: 'agw13', fromHole: '0:J17', toHole: '0:R+17', color: '#EF4444' },
    { id: 'agw14', fromHole: '0:A23', toHole: '0:L-23', color: '#334155' },
    { id: 'agw15', fromHole: '0:D19', toHole: '0:D25', color: '#F59E0B', label: 'OUT_Y' },
    { id: 'agw16', fromHole: '0:A28', toHole: '0:L-28', color: '#334155' },
  ],
};

export const TEMPLATE_ARDUINO_LAB: CircuitProject = {
  version: 1,
  name: 'Arduino Uno R3 + Servo & NeoPixel',
  dualBoard: false,
  components: [
    makeComp('uno1', 'ARDUINO_UNO', 'ws:418,44', {
      mcuMode: 'code',
      mcuRunning: true,
      mcuCode: `// Blink D13 + Servo PWM on D9
void setup() {
  pinMode(13, OUTPUT);
  pinMode(9, OUTPUT);
  Serial.println("Arduino Uno Lab Started");
}

void loop() {
  digitalWrite(13, HIGH);
  analogWrite(9, 200);
  delay(600);
  digitalWrite(13, LOW);
  analogWrite(9, 60);
  delay(600);
}`,
    }),
    makeComp('srv1', 'SERVO_MOTOR', 'ws:440,264', {}),
    makeComp('neo1', 'NEOPIXEL_STRIP', 'ws:418,418', {}),
    makeComp('lcd1', 'LCD_16X2', 'ws:418,528', { lcdText: 'Arduino Uno R3  |D13 Blink + PWM' }),
    makeComp('r_uno', 'RESISTOR', '0:B10', { resistance: 220, orientation: 'vertical', span: 3 }),
    makeComp('led_uno', 'LED', '0:C13', { ledColor: 'green', orientation: 'vertical', span: 1 }),
    makeComp('sc_uno', 'SCOPE_CH1', '0:E10', {}),
  ],
  wires: [
    { id: 'uw1', fromHole: 'mod:uno1:2', toHole: '0:L+1', color: '#EF4444', label: '+5V' },
    { id: 'uw2', fromHole: 'mod:uno1:1', toHole: '0:L-1', color: '#334155', label: 'GND' },
    { id: 'uw3', fromHole: '0:L+1', toHole: '0:R+1', color: '#EF4444' },
    { id: 'uw4', fromHole: '0:L-1', toHole: '0:R-1', color: '#334155' },
    { id: 'uw5', fromHole: 'mod:uno1:24', toHole: '0:A10', color: '#22C55E', label: 'D13' },
    { id: 'uw6', fromHole: '0:A14', toHole: '0:L-14', color: '#334155' },
    // Servo wiring (D9 PWM + 5V + GND)
    { id: 'uw7', fromHole: 'mod:uno1:20', toHole: 'mod:srv1:0', color: '#F97316', label: 'D9~' },
    { id: 'uw8', fromHole: '0:R+6', toHole: 'mod:srv1:1', color: '#EF4444' },
    { id: 'uw9', fromHole: '0:R-6', toHole: 'mod:srv1:2', color: '#334155' },
    // NeoPixel strip wiring
    { id: 'uw10', fromHole: '0:R+12', toHole: 'mod:neo1:0', color: '#EF4444' },
    { id: 'uw11', fromHole: '0:D10', toHole: 'mod:neo1:1', color: '#8B5CF6', label: 'DIN' },
    { id: 'uw12', fromHole: '0:R-12', toHole: 'mod:neo1:2', color: '#334155' },
    // LCD 16x2 power
    { id: 'uw13', fromHole: '0:R-18', toHole: 'mod:lcd1:0', color: '#334155' },
    { id: 'uw14', fromHole: '0:R+18', toHole: 'mod:lcd1:1', color: '#EF4444' },
  ],
};

export const TEMPLATE_LDR_NIGHT_LIGHT: CircuitProject = {
  version: 1,
  name: 'LM358 Light Sensor Comparator',
  dualBoard: false,
  components: [
    makeComp('ldr_psu', 'DC_POWER_SUPPLY', 'ws:418,66', { supplyVoltage: 5.0, supplyOn: true, currentLimitMa: 1000 }),
    makeComp('ldr_cell', 'LDR', '0:B5', { lux: 120 }),
    makeComp('ldr_rdiv', 'RESISTOR', '0:C7', { resistance: 10000, orientation: 'vertical', span: 3 }),
    makeComp('ldr_pot', 'POTENTIOMETER', '0:H5', { resistance: 10000, wiperPos: 50, potStyle: 'rotary-linear' }),
    makeComp('ldr_opamp', 'LM358', '0:E13', {}),
    makeComp('ldr_rled', 'RESISTOR', '0:B20', { resistance: 220, orientation: 'vertical', span: 2 }),
    makeComp('ldr_led', 'LED', '0:C22', { ledColor: 'yellow', orientation: 'vertical', span: 1 }),
    makeComp('ldr_dmm_p', 'DMM_POS', '0:A15', {}),
    makeComp('ldr_dmm_n', 'DMM_NEG', '0:L-15', {}),
  ],
  wires: [
    { id: 'lw1', fromHole: 'mod:ldr_psu:0', toHole: '0:L+1', color: '#EF4444', label: '+5V' },
    { id: 'lw2', fromHole: 'mod:ldr_psu:1', toHole: '0:L-1', color: '#334155', label: 'GND' },
    { id: 'lw3', fromHole: '0:L+1', toHole: '0:R+1', color: '#EF4444' },
    { id: 'lw4', fromHole: '0:L-1', toHole: '0:R-1', color: '#334155' },
    // LDR divider
    { id: 'lw5', fromHole: '0:A5', toHole: '0:L+5', color: '#EF4444' },
    { id: 'lw6', fromHole: '0:A10', toHole: '0:L-10', color: '#334155' },
    { id: 'lw7', fromHole: '0:D7', toHole: '0:D15', color: '#EAB308', label: 'VSENS' }, // -> LM358 1IN+
    // Potentiometer reference threshold -> LM358 1IN-
    { id: 'lw8', fromHole: '0:J5', toHole: '0:R+5', color: '#EF4444' },
    { id: 'lw9', fromHole: '0:J7', toHole: '0:R-7', color: '#334155' },
    { id: 'lw10', fromHole: '0:G6', toHole: '0:C14', color: '#06B6D4', label: 'VREF' },
    // LM358 Power & Output LED
    { id: 'lw11', fromHole: '0:J13', toHole: '0:R+13', color: '#EF4444' },
    { id: 'lw12', fromHole: '0:A16', toHole: '0:L-16', color: '#334155' },
    { id: 'lw13', fromHole: '0:D13', toHole: '0:C20', color: '#22C55E', label: 'OUT' },
    { id: 'lw14', fromHole: '0:A23', toHole: '0:L-23', color: '#334155' },
  ],
};

export const TEMPLATE_SR_LATCH_NOR: CircuitProject = {
  version: 1,
  name: 'SR Latch with 74LS02 NOR Gates',
  dualBoard: false,
  components: [
    makeComp('sr_bat', 'BATTERY_9V', '0:A1', { batteryOn: true }),
    makeComp('sr_reg', 'REGULATOR_7805', '0:C4', {}),
    makeComp('sr_btn_s', 'PUSH_BUTTON', '0:B8', { contactMode: 'NO', label: 'SET (S)' }),
    makeComp('sr_pd_s', 'RESISTOR', '0:C11', { resistance: 10000, orientation: 'vertical', span: 2 }),
    makeComp('sr_btn_r', 'PUSH_BUTTON', '0:H8', { contactMode: 'NO', label: 'RESET (R)' }),
    makeComp('sr_pd_r', 'RESISTOR', '0:I11', { resistance: 10000, orientation: 'vertical', span: 2 }),
    makeComp('sr_nor', 'IC_74LS02', '0:E15', { label: '74LS02 NOR' }),
    makeComp('sr_rq', 'RESISTOR', '0:C23', { resistance: 330, orientation: 'vertical', span: 3 }),
    makeComp('sr_lq', 'LED', '0:B26', { ledColor: 'green', orientation: 'vertical', span: 1, label: 'Q' }),
    makeComp('sr_rqb', 'RESISTOR', '0:G23', { resistance: 330, orientation: 'vertical', span: 3 }),
    makeComp('sr_lqb', 'LED', '0:H26', { ledColor: 'red', orientation: 'vertical', span: 1, label: 'Q̅' }),
  ],
  wires: [
    { id: 'srw1', fromHole: '0:B1', toHole: '0:B4', color: '#EF4444' },
    { id: 'srw2', fromHole: '0:B2', toHole: '0:L-2', color: '#334155' },
    { id: 'srw3', fromHole: '0:B5', toHole: '0:L-5', color: '#334155' },
    { id: 'srw4', fromHole: '0:B6', toHole: '0:L+6', color: '#EF4444' },
    { id: 'srw5', fromHole: '0:L+1', toHole: '0:R+1', color: '#EF4444' },
    { id: 'srw6', fromHole: '0:L-1', toHole: '0:R-1', color: '#334155' },
    // SET & RESET buttons
    { id: 'srw7', fromHole: '0:A8', toHole: '0:L+8', color: '#EF4444' },
    { id: 'srw8', fromHole: '0:B10', toHole: '0:B11', color: '#22C55E' },
    { id: 'srw9', fromHole: '0:D13', toHole: '0:L-13', color: '#334155' },
    { id: 'srw10', fromHole: '0:J8', toHole: '0:R+8', color: '#EF4444' },
    { id: 'srw11', fromHole: '0:H10', toHole: '0:H11', color: '#F59E0B' },
    { id: 'srw12', fromHole: '0:J13', toHole: '0:R-13', color: '#334155' },
    // 74LS02 Power & Cross-Coupled Latch
    { id: 'srw13', fromHole: '0:J15', toHole: '0:R+15', color: '#EF4444' },
    { id: 'srw14', fromHole: '0:A21', toHole: '0:L-21', color: '#334155' },
    { id: 'srw15', fromHole: '0:G11', toHole: '0:D16', color: '#F59E0B', label: 'R' },
    { id: 'srw16', fromHole: '0:D11', toHole: '0:D20', color: '#22C55E', label: 'S' },
    { id: 'srw17', fromHole: '0:D15', toHole: '0:C19', color: '#06B6D4', label: 'Q' },
    { id: 'srw18', fromHole: '0:D18', toHole: '0:C17', color: '#8B5CF6', label: 'Q̅' },
    // Output LEDs
    { id: 'srw19', fromHole: '0:B15', toHole: '0:A23', color: '#06B6D4' },
    { id: 'srw20', fromHole: '0:A27', toHole: '0:L-27', color: '#334155' },
    { id: 'srw21', fromHole: '0:B18', toHole: '0:F23', color: '#8B5CF6' },
    { id: 'srw22', fromHole: '0:J27', toHole: '0:R-27', color: '#334155' },
  ],
};

export const TEMPLATE_VOLTAGE_DIVIDER: CircuitProject = {
  version: 1,
  name: 'Precision Voltage Divider + DMM Lab',
  dualBoard: false,
  components: [
    makeComp('vd_psu', 'DC_POWER_SUPPLY', 'ws:418,66', { supplyVoltage: 10.0, supplyOn: true, currentLimitMa: 1000 }),
    makeComp('vd_r1', 'RESISTOR', '0:C5', { resistance: 10000, orientation: 'vertical', span: 3, label: 'R1 10k' }),
    makeComp('vd_r2', 'RESISTOR', '0:C9', { resistance: 10000, orientation: 'vertical', span: 3, label: 'R2 10k' }),
    makeComp('vd_pot', 'POTENTIOMETER', '0:H15', { resistance: 10000, wiperPos: 50, potStyle: 'rotary-linear' }),
    makeComp('vd_dmm_p', 'DMM_POS', '0:A8', {}),
    makeComp('vd_dmm_n', 'DMM_NEG', '0:L-8', {}),
    makeComp('vd_sc1', 'SCOPE_CH1', '0:B9', {}),
  ],
  wires: [
    { id: 'vdw1', fromHole: 'mod:vd_psu:0', toHole: '0:L+1', color: '#EF4444', label: '+10V' },
    { id: 'vdw2', fromHole: 'mod:vd_psu:1', toHole: '0:L-1', color: '#334155', label: 'GND' },
    { id: 'vdw3', fromHole: '0:L+1', toHole: '0:R+1', color: '#EF4444' },
    { id: 'vdw4', fromHole: '0:L-1', toHole: '0:R-1', color: '#334155' },
    { id: 'vdw5', fromHole: '0:A5', toHole: '0:L+5', color: '#EF4444' },
    { id: 'vdw6', fromHole: '0:D8', toHole: '0:D9', color: '#F59E0B', label: 'VOUT' },
    { id: 'vdw7', fromHole: '0:A12', toHole: '0:L-12', color: '#334155' },
    { id: 'vdw8', fromHole: '0:J15', toHole: '0:R+15', color: '#EF4444' },
    { id: 'vdw9', fromHole: '0:J17', toHole: '0:R-17', color: '#334155' },
  ],
};

export const TEMPLATE_ROBOT_OBSTACLE_CAR: CircuitProject = {
  version: 1,
  name: 'Obstacle-Avoiding Robot Car (Kit A)',
  dualBoard: false,
  components: [
    makeComp('rob_uno', 'ARDUINO_UNO', 'ws:418,44', {
      mcuMode: 'code',
      mcuRunning: true,
      mcuCode: `// Kit A: Obstacle-Avoiding 2WD Rover
void setup() {
  pinMode(5, OUTPUT); // Left Motor PWM
  pinMode(6, OUTPUT); // Right Motor PWM
  pinMode(9, OUTPUT); // Servo Scan
  Serial.println("Obstacle Rover Active");
}

void loop() {
  analogWrite(5, 210);
  analogWrite(6, 210);
  analogWrite(9, 128);
  delay(800);
  analogWrite(5, 220);
  analogWrite(6, 0);
  analogWrite(9, 45);
  Serial.println("Scanning clear path");
  delay(450);
}`,
    }),
    makeComp('rob_ch', 'CHASSIS_2WD', 'ws:418,200', {}),
    makeComp('rob_drv', 'L298N', '0:E8', {}),
    makeComp('rob_ml', 'TT_GEAR_MOTOR', 'ws:640,200', { label: 'Left TT Motor' }),
    makeComp('rob_mr', 'TT_GEAR_MOTOR', 'ws:640,290', { label: 'Right TT Motor' }),
    makeComp('rob_wl', 'ROBOT_WHEEL', 'ws:780,200', {}),
    makeComp('rob_wr', 'ROBOT_WHEEL', 'ws:780,300', {}),
    makeComp('rob_us', 'SENSOR_HCSR04', 'ws:418,360', { distanceCm: 48 }),
    makeComp('rob_srv', 'SERVO_MOTOR', 'ws:418,460', {}),
    makeComp('rob_bat', 'HOLDER_18650_2X', 'ws:570,360', { batteryOn: true }),
  ],
  wires: [
    { id: 'rw1', fromHole: 'mod:rob_uno:3', toHole: '0:L+1', color: '#EF4444', label: '+5V' },
    { id: 'rw2', fromHole: 'mod:rob_uno:4', toHole: '0:L-1', color: '#334155', label: 'GND' },
    { id: 'rw3', fromHole: 'mod:rob_bat:0', toHole: '0:R+1', color: '#EF4444', label: '+7.4V' },
    { id: 'rw4', fromHole: 'mod:rob_bat:1', toHole: '0:R-1', color: '#334155' },
    { id: 'rw5', fromHole: 'mod:rob_uno:17', toHole: 'mod:rob_ml:0', color: '#22C55E', label: 'L_PWM D5' },
    { id: 'rw6', fromHole: '0:L-4', toHole: 'mod:rob_ml:1', color: '#334155' },
    { id: 'rw7', fromHole: 'mod:rob_uno:18', toHole: 'mod:rob_mr:0', color: '#06B6D4', label: 'R_PWM D6' },
    { id: 'rw8', fromHole: '0:L-5', toHole: 'mod:rob_mr:1', color: '#334155' },
    { id: 'rw9', fromHole: 'mod:rob_uno:21', toHole: 'mod:rob_srv:0', color: '#F59E0B', label: 'D9~' },
    { id: 'rw10', fromHole: '0:L+6', toHole: 'mod:rob_srv:1', color: '#EF4444' },
    { id: 'rw11', fromHole: '0:L-6', toHole: 'mod:rob_srv:2', color: '#334155' },
    { id: 'rw12', fromHole: '0:L+10', toHole: 'mod:rob_us:0', color: '#EF4444' },
    { id: 'rw13', fromHole: 'mod:rob_uno:14', toHole: 'mod:rob_us:1', color: '#EAB308', label: 'TRIG' },
    { id: 'rw14', fromHole: 'mod:rob_uno:15', toHole: 'mod:rob_us:2', color: '#3B82F6', label: 'ECHO' },
    { id: 'rw15', fromHole: '0:L-10', toHole: 'mod:rob_us:3', color: '#334155' },
  ],
};

export const TEMPLATE_LINE_FOLLOWER: CircuitProject = {
  version: 1,
  name: 'PID Line-Follower Car (Kit A)',
  dualBoard: false,
  components: [
    makeComp('lf_uno', 'ARDUINO_UNO', 'ws:418,44', {
      mcuMode: 'code',
      mcuRunning: true,
      mcuCode: `// Kit A: 3-Channel IR Line Follower
void setup() {
  pinMode(5, OUTPUT);
  pinMode(6, OUTPUT);
  Serial.println("Line Follower Locked");
}

void loop() {
  analogWrite(5, 195);
  analogWrite(6, 195);
  delay(700);
  analogWrite(5, 220);
  analogWrite(6, 110);
  delay(300);
}`,
    }),
    makeComp('lf_ch', 'CHASSIS_2WD', 'ws:418,200', {}),
    makeComp('lf_ir', 'IR_LINE_3CH', 'ws:418,360', { irLineMask: 2 }),
    makeComp('lf_ml', 'TT_GEAR_MOTOR', 'ws:640,200', { label: 'Left Motor' }),
    makeComp('lf_mr', 'TT_GEAR_MOTOR', 'ws:640,290', { label: 'Right Motor' }),
    makeComp('lf_bat', 'HOLDER_18650_2X', 'ws:570,360', { batteryOn: true }),
  ],
  wires: [
    { id: 'lfw1', fromHole: 'mod:lf_uno:3', toHole: '0:L+1', color: '#EF4444' },
    { id: 'lfw2', fromHole: 'mod:lf_uno:4', toHole: '0:L-1', color: '#334155' },
    { id: 'lfw3', fromHole: '0:L+2', toHole: 'mod:lf_ir:0', color: '#EF4444' },
    { id: 'lfw4', fromHole: '0:L-2', toHole: 'mod:lf_ir:1', color: '#334155' },
    { id: 'lfw5', fromHole: 'mod:lf_uno:17', toHole: 'mod:lf_ml:0', color: '#22C55E' },
    { id: 'lfw6', fromHole: '0:L-4', toHole: 'mod:lf_ml:1', color: '#334155' },
    { id: 'lfw7', fromHole: 'mod:lf_uno:18', toHole: 'mod:lf_mr:0', color: '#06B6D4' },
    { id: 'lfw8', fromHole: '0:L-5', toHole: 'mod:lf_mr:1', color: '#334155' },
  ],
};

export const TEMPLATE_RFID_SMART_DOOR: CircuitProject = {
  version: 1,
  name: 'RFID Smart Door Lock (Kit B)',
  dualBoard: false,
  components: [
    makeComp('rf_uno', 'ARDUINO_UNO', 'ws:418,44', {
      mcuMode: 'code',
      mcuRunning: true,
      mcuCode: `// Kit B: RFID RC522 + Solenoid Lock
void setup() {
  pinMode(7, OUTPUT); // Relay / Lock control
  pinMode(13, OUTPUT);
  Serial.println("RFID Door Ready");
}

void loop() {
  digitalWrite(7, HIGH);
  digitalWrite(13, HIGH);
  Serial.println("Access Granted - Door Unlocked");
  delay(900);
  digitalWrite(7, LOW);
  digitalWrite(13, LOW);
  delay(900);
}`,
    }),
    makeComp('rf_rc522', 'RFID_RC522', 'ws:418,210', { rfidCardPresent: true, rfidUid: 'A4:7C:19:F2' }),
    makeComp('rf_rel', 'RELAY_1CH', 'ws:590,210', {}),
    makeComp('rf_lock', 'SOLENOID_LOCK', 'ws:418,340', {}),
    makeComp('rf_buz', 'PIEZO_BUZZER', '0:B12', {}),
  ],
  wires: [
    { id: 'rfw1', fromHole: 'mod:rf_uno:3', toHole: '0:L+1', color: '#EF4444' },
    { id: 'rfw2', fromHole: 'mod:rf_uno:4', toHole: '0:L-1', color: '#334155' },
    { id: 'rfw3', fromHole: '0:L+2', toHole: 'mod:rf_rel:0', color: '#EF4444' },
    { id: 'rfw4', fromHole: '0:L-2', toHole: 'mod:rf_rel:1', color: '#334155' },
    { id: 'rfw5', fromHole: 'mod:rf_uno:19', toHole: 'mod:rf_rel:2', color: '#22C55E', label: 'D7 LOCK' },
    { id: 'rfw6', fromHole: 'mod:rf_uno:19', toHole: 'mod:rf_lock:0', color: '#F59E0B' },
    { id: 'rfw7', fromHole: '0:L-4', toHole: 'mod:rf_lock:1', color: '#334155' },
    { id: 'rfw8', fromHole: 'mod:rf_uno:25', toHole: '0:A12', color: '#06B6D4' },
    { id: 'rfw9', fromHole: '0:A13', toHole: '0:L-13', color: '#334155' },
  ],
};

export const TEMPLATE_SMART_PLANT_WATERING: CircuitProject = {
  version: 1,
  name: 'Automated Plant Watering & Fan (Kit B)',
  dualBoard: false,
  components: [
    makeComp('pl_uno', 'ARDUINO_UNO', 'ws:418,44', {
      mcuMode: 'code',
      mcuRunning: true,
      mcuCode: `// Kit B: Soil Moisture + Water Pump + DHT22 + Fan
void setup() {
  pinMode(4, OUTPUT); // Pump relay
  pinMode(5, OUTPUT); // Cooling fan
  Serial.println("Greenhouse Controller Online");
}

void loop() {
  digitalWrite(4, HIGH);
  digitalWrite(5, HIGH);
  Serial.println("Irrigating & Ventilating");
  delay(800);
  digitalWrite(4, LOW);
  digitalWrite(5, HIGH);
  delay(600);
}`,
    }),
    makeComp('pl_soil', 'SENSOR_SOIL_MOISTURE', 'ws:418,210', { soilMoisturePct: 28 }),
    makeComp('pl_dht', 'SENSOR_DHT22', '0:B4', { tempC: 34, humidityPct: 48 }),
    makeComp('pl_pump', 'WATER_PUMP', 'ws:560,210', {}),
    makeComp('pl_fan', 'COOLING_FAN', 'ws:418,320', {}),
    makeComp('pl_oled', 'OLED_DISPLAY', 'ws:560,320', {}),
  ],
  wires: [
    { id: 'plw1', fromHole: 'mod:pl_uno:3', toHole: '0:L+1', color: '#EF4444' },
    { id: 'plw2', fromHole: 'mod:pl_uno:4', toHole: '0:L-1', color: '#334155' },
    { id: 'plw3', fromHole: '0:L+4', toHole: '0:A4', color: '#EF4444' },
    { id: 'plw4', fromHole: '0:A6', toHole: '0:L-6', color: '#334155' },
    { id: 'plw5', fromHole: 'mod:pl_uno:16', toHole: 'mod:pl_pump:0', color: '#06B6D4', label: 'D4 PUMP' },
    { id: 'plw6', fromHole: '0:L-10', toHole: 'mod:pl_pump:1', color: '#334155' },
    { id: 'plw7', fromHole: 'mod:pl_uno:17', toHole: 'mod:pl_fan:0', color: '#22C55E', label: 'D5 FAN' },
    { id: 'plw8', fromHole: '0:L-12', toHole: 'mod:pl_fan:1', color: '#334155' },
    { id: 'plw9', fromHole: '0:L-14', toHole: 'mod:pl_oled:0', color: '#334155' },
    { id: 'plw10', fromHole: '0:L+14', toHole: 'mod:pl_oled:1', color: '#EF4444' },
  ],
};

export const TEMPLATE_CNC_STEPPER_CONTROLLER: CircuitProject = {
  version: 1,
  name: 'CNC Shield V3 & Stepper Controller (Kit C)',
  dualBoard: false,
  components: [
    makeComp('cnc_uno', 'ARDUINO_UNO', 'ws:418,44', {
      mcuMode: 'code',
      mcuRunning: true,
      mcuCode: `// Kit C: CNC Gantry X/Y Stepper Controller
void setup() {
  pinMode(2, OUTPUT); // X_STEP
  pinMode(3, OUTPUT); // Y_STEP
  pinMode(5, OUTPUT); // X_DIR
  Serial.println("CNC Gantry Homed");
}

void loop() {
  digitalWrite(5, HIGH);
  digitalWrite(2, HIGH);
  digitalWrite(3, HIGH);
  delay(250);
  digitalWrite(2, LOW);
  digitalWrite(3, LOW);
  delay(250);
}`,
    }),
    makeComp('cnc_sh', 'SHIELD_CNC_V3', 'ws:418,44', { stackedOnId: 'cnc_uno' }),
    makeComp('cnc_drv1', 'DRIVER_A4988', '0:E4', { label: 'X-Axis A4988' }),
    makeComp('cnc_sx', 'STEPPER_NEMA17', 'ws:418,210', { label: 'NEMA 17 X' }),
    makeComp('cnc_sy', 'STEPPER_NEMA17', 'ws:570,210', { label: 'NEMA 17 Y' }),
    makeComp('cnc_rail', 'LINEAR_RAIL', 'ws:418,330', {}),
    makeComp('cnc_lim', 'LIMIT_SWITCH', '0:B20', { contactMode: 'NO' }),
  ],
  wires: [
    { id: 'cnw1', fromHole: 'mod:cnc_uno:3', toHole: '0:L+1', color: '#EF4444' },
    { id: 'cnw2', fromHole: 'mod:cnc_uno:4', toHole: '0:L-1', color: '#334155' },
    { id: 'cnw3', fromHole: 'mod:cnc_uno:14', toHole: 'mod:cnc_sx:0', color: '#F59E0B', label: 'X_STEP D2' },
    { id: 'cnw4', fromHole: 'mod:cnc_uno:15', toHole: 'mod:cnc_sy:0', color: '#06B6D4', label: 'Y_STEP D3' },
    { id: 'cnw5', fromHole: 'mod:cnc_uno:14', toHole: 'mod:cnc_rail:0', color: '#22C55E' },
  ],
};

export const TEMPLATE_CD4026_DECADE: CircuitProject = {
  version: 1,
  name: 'CD4026 Decade Counter + 7-Segment',
  dualBoard: false,
  components: [
    makeComp('c26_bat', 'BATTERY_9V', '0:A1', { batteryOn: true }),
    makeComp('c26_reg', 'REGULATOR_7805', '0:C4', {}),
    makeComp('c26_555', 'NE555', '0:E8', { timerMode: 'astable', frequencyHz: 1.5 }),
    makeComp('c26_rdis', 'RESISTOR', '0:H9', { resistance: 10000, orientation: 'vertical', span: 2 }),
    makeComp('c26_ic', 'CD4026', '0:E13', { label: 'CD4026BE' }),
    makeComp('c26_seg', 'SEVEN_SEG', '0:E23', { commonType: 'cathode', label: '7-Seg Display' }),
    makeComp('c26_sc1', 'SCOPE_CH1', '0:C10', {}),
  ],
  wires: [
    { id: 'c26w1', fromHole: '0:B1', toHole: '0:B4', color: '#EF4444' },
    { id: 'c26w2', fromHole: '0:B2', toHole: '0:L-2', color: '#334155' },
    { id: 'c26w3', fromHole: '0:B5', toHole: '0:L-5', color: '#334155' },
    { id: 'c26w4', fromHole: '0:B6', toHole: '0:L+6', color: '#EF4444' },
    { id: 'c26w5', fromHole: '0:L+1', toHole: '0:R+1', color: '#EF4444' },
    { id: 'c26w6', fromHole: '0:L-1', toHole: '0:R-1', color: '#334155' },
    { id: 'c26w7', fromHole: '0:A8', toHole: '0:L-8', color: '#334155' },
    { id: 'c26w8', fromHole: '0:J8', toHole: '0:R+8', color: '#EF4444' },
    { id: 'c26w9', fromHole: '0:A11', toHole: '0:L+11', color: '#EF4444' },
    { id: 'c26w10', fromHole: '0:D9', toHole: '0:G10', color: '#F59E0B' },
    { id: 'c26w11', fromHole: '0:I11', toHole: '0:R+11', color: '#EF4444' },
    { id: 'c26w12', fromHole: '0:D10', toHole: '0:D13', color: '#22C55E', label: 'CLK' },
    { id: 'c26w13', fromHole: '0:J13', toHole: '0:R+13', color: '#EF4444' }, // VDD
    { id: 'c26w14', fromHole: '0:A20', toHole: '0:L-20', color: '#334155' }, // VSS
    { id: 'c26w15', fromHole: '0:A14', toHole: '0:L-14', color: '#334155' }, // INH LOW
    { id: 'c26w16', fromHole: '0:A15', toHole: '0:L+15', color: '#EF4444' }, // DEI HIGH
    { id: 'c26w17', fromHole: '0:J14', toHole: '0:R-14', color: '#334155' }, // RST LOW
    { id: 'c26w18', fromHole: '0:G19', toHole: '0:G26', color: '#F59E0B', label: 'seg_a' },
    { id: 'c26w19', fromHole: '0:G17', toHole: '0:G27', color: '#F59E0B', label: 'seg_b' },
    { id: 'c26w20', fromHole: '0:G16', toHole: '0:D26', color: '#F59E0B', label: 'seg_c' },
    { id: 'c26w21', fromHole: '0:G18', toHole: '0:D24', color: '#F59E0B', label: 'seg_e' },
    { id: 'c26w22', fromHole: '0:G20', toHole: '0:D23', color: '#F59E0B', label: 'seg_d' },
    { id: 'c26w23', fromHole: '0:D18', toHole: '0:G24', color: '#F59E0B', label: 'seg_f' },
    { id: 'c26w24', fromHole: '0:D19', toHole: '0:G23', color: '#F59E0B', label: 'seg_g' },
    { id: 'c26w25', fromHole: '0:A25', toHole: '0:L-25', color: '#334155' },
    { id: 'c26w26', fromHole: '0:J25', toHole: '0:R-25', color: '#334155' },
  ],
};

export const TEMPLATE_74LS00_UNIVERSAL: CircuitProject = {
  version: 1,
  name: '74LS00 Universal Gates Lab (NOT / AND / OR)',
  dualBoard: false,
  components: [
    makeComp('ug_bat', 'BATTERY_9V', '0:A1', { batteryOn: true }),
    makeComp('ug_reg', 'REGULATOR_7805', '0:C4', {}),
    makeComp('ug_sw1', 'SLIDE_SWITCH', '0:B8', { slideVariant: 'SPDT', switchPos: 'left', label: 'Input A' }),
    makeComp('ug_sw2', 'SLIDE_SWITCH', '0:H8', { slideVariant: 'SPDT', switchPos: 'right', label: 'Input B' }),
    makeComp('ug_nand', 'IC_74LS00', '0:E14', { label: '74LS00 Quad NAND' }),
    makeComp('ug_r1', 'RESISTOR', '0:B23', { resistance: 330, orientation: 'vertical', span: 2 }),
    makeComp('ug_l1', 'LED', '0:C25', { ledColor: 'blue', ledCustomHex: '#06B6D4', orientation: 'vertical', span: 1, label: 'NAND Y1' }),
    makeComp('ug_r2', 'RESISTOR', '0:H23', { resistance: 330, orientation: 'vertical', span: 2 }),
    makeComp('ug_l2', 'LED', '0:G25', { ledColor: 'green', orientation: 'vertical', span: 1, label: 'AND (NAND+NOT)' }),
    makeComp('ug_d0', 'LOGIC_CH0', '0:D14', {}),
    makeComp('ug_d1', 'LOGIC_CH1', '0:D15', {}),
    makeComp('ug_d2', 'LOGIC_CH2', '0:D16', {}),
    makeComp('ug_d3', 'LOGIC_CH3', '0:D19', {}),
  ],
  wires: [
    { id: 'ugw1', fromHole: '0:B1', toHole: '0:B4', color: '#EF4444' },
    { id: 'ugw2', fromHole: '0:B2', toHole: '0:L-2', color: '#334155' },
    { id: 'ugw3', fromHole: '0:B5', toHole: '0:L-5', color: '#334155' },
    { id: 'ugw4', fromHole: '0:B6', toHole: '0:L+6', color: '#EF4444' },
    { id: 'ugw5', fromHole: '0:L+1', toHole: '0:R+1', color: '#EF4444' },
    { id: 'ugw6', fromHole: '0:L-1', toHole: '0:R-1', color: '#334155' },
    { id: 'ugw7', fromHole: '0:A8', toHole: '0:L+8', color: '#EF4444' },
    { id: 'ugw8', fromHole: '0:A10', toHole: '0:L-10', color: '#334155' },
    { id: 'ugw9', fromHole: '0:J8', toHole: '0:R+8', color: '#EF4444' },
    { id: 'ugw10', fromHole: '0:J10', toHole: '0:R-10', color: '#334155' },
    { id: 'ugw11', fromHole: '0:C9', toHole: '0:C14', color: '#06B6D4', label: 'A' },
    { id: 'ugw12', fromHole: '0:G9', toHole: '0:C15', color: '#10B981', label: 'B' },
    { id: 'ugw13', fromHole: '0:J14', toHole: '0:R+14', color: '#EF4444' },
    { id: 'ugw14', fromHole: '0:A20', toHole: '0:L-20', color: '#334155' },
    // Gate 1 (NAND) -> LED 1 and Gate 2 inverter (pins 4 & 5 tied together)
    { id: 'ugw15', fromHole: '0:B16', toHole: '0:A23', color: '#06B6D4' },
    { id: 'ugw16', fromHole: '0:D26', toHole: '0:L-26', color: '#334155' },
    { id: 'ugw17', fromHole: '0:C16', toHole: '0:C17', color: '#F59E0B' },
    { id: 'ugw18', fromHole: '0:B17', toHole: '0:B18', color: '#F59E0B' },
    // Gate 2 (NOT of NAND = AND) -> LED 2
    { id: 'ugw19', fromHole: '0:B19', toHole: '0:G23', color: '#22C55E' },
    { id: 'ugw20', fromHole: '0:I26', toHole: '0:R-26', color: '#334155' },
  ],
};

export type TemplateCategory =
  | 'All'
  | 'Basic Electronics'
  | 'Digital Logic ICs'
  | '555 Timers'
  | 'Counters & Displays'
  | 'Microcontrollers'
  | 'Arduino Kits';

export interface TemplateEntry {
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<TemplateCategory, 'All'>;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  project: CircuitProject;
}

export const STARTER_TEMPLATES: TemplateEntry[] = [
  {
    id: 'cd4026-decade',
    title: 'CD4026 Decade Counter + 7-Seg',
    subtitle: 'NE555 clock + CMOS CD4026 integrated decade counter & 7-segment display',
    category: 'Counters & Displays',
    difficulty: 'Beginner',
    project: TEMPLATE_CD4026_DECADE,
  },
  {
    id: '74ls00-universal',
    title: '74LS00 Universal Gates Lab',
    subtitle: 'Dual SPDT switches + Quad NAND wired as NAND & AND (inverted NAND)',
    category: 'Digital Logic ICs',
    difficulty: 'Beginner',
    project: TEMPLATE_74LS00_UNIVERSAL,
  },
  {
    id: 'robot-obstacle-car',
    title: 'Obstacle-Avoiding Robot Car (Kit A)',
    subtitle: 'Arduino Uno + 2WD Chassis + L298N + TT Motors + HC-SR04 + Servo',
    category: 'Arduino Kits',
    difficulty: 'Intermediate',
    project: TEMPLATE_ROBOT_OBSTACLE_CAR,
  },
  {
    id: 'line-follower-car',
    title: 'Line-Follower Robot Car (Kit A)',
    subtitle: '2WD Chassis + 3-Ch IR Array + Differential Drive Motors',
    category: 'Arduino Kits',
    difficulty: 'Intermediate',
    project: TEMPLATE_LINE_FOLLOWER,
  },
  {
    id: 'rfid-smart-door',
    title: 'RFID Smart Door Lock (Kit B)',
    subtitle: 'RC522 13.56MHz RFID + Opto Relay + 12V Solenoid Deadbolt + Buzzer',
    category: 'Arduino Kits',
    difficulty: 'Intermediate',
    project: TEMPLATE_RFID_SMART_DOOR,
  },
  {
    id: 'smart-plant-watering',
    title: 'Automated Plant Watering System (Kit B)',
    subtitle: 'Soil Moisture + DHT22 + Water Pump + Cooling Fan + I2C OLED',
    category: 'Arduino Kits',
    difficulty: 'Intermediate',
    project: TEMPLATE_SMART_PLANT_WATERING,
  },
  {
    id: 'cnc-stepper-controller',
    title: 'CNC Stepper Controller (Kit C)',
    subtitle: 'CNC Shield V3 + A4988 + Dual NEMA 17 + Linear Rail + Endstop',
    category: 'Arduino Kits',
    difficulty: 'Advanced',
    project: TEMPLATE_CNC_STEPPER_CONTROLLER,
  },
  {
    id: 'bcd-00-99-counter',
    title: '00–99 Auto/Manual Counter (4× 74LS76)',
    subtitle: 'NE555 + Auto/Manual Switch + Button + 2× 74LS48 + 7-Seg + Check LEDs',
    category: 'Counters & Displays',
    difficulty: 'Advanced',
    project: TEMPLATE_0_TO_99_COUNTER,
  },
  {
    id: '555-blink',
    title: '555 Astable Timer Blinking LED',
    subtitle: 'NE555 astable oscillator + 7805 regulated +5V supply',
    category: '555 Timers',
    difficulty: 'Beginner',
    project: TEMPLATE_555_BLINK,
  },
  {
    id: 'sr-latch-nor',
    title: 'SR Latch with 74LS02 NOR Gates',
    subtitle: 'Cross-coupled NOR memory cell with SET/RESET buttons & Q/Q̅ LEDs',
    category: 'Digital Logic ICs',
    difficulty: 'Beginner',
    project: TEMPLATE_SR_LATCH_NOR,
  },
  {
    id: 'voltage-divider',
    title: 'Voltage Divider & Potentiometer Lab',
    subtitle: '10V Dual 10kΩ divider + interactive pot & live DMM readout',
    category: 'Basic Electronics',
    difficulty: 'Beginner',
    project: TEMPLATE_VOLTAGE_DIVIDER,
  },
  {
    id: 'and-gate-lab',
    title: '74LS08 AND Logic Gate Lab',
    subtitle: 'Slide switch + tactile button inputs with Logic Analyzer',
    category: 'Digital Logic ICs',
    difficulty: 'Beginner',
    project: TEMPLATE_AND_GATE_LAB,
  },
  {
    id: 'cd4017-chaser',
    title: 'CD4017 4-LED Chaser Sequencer',
    subtitle: 'NE555 clock driving CMOS 4017 decade sequencer LEDs',
    category: 'Counters & Displays',
    difficulty: 'Intermediate',
    project: TEMPLATE_CD4017_CHASER,
  },
  {
    id: 'bcd-counter',
    title: '0–9 Counter (74LS76 & 74LS48)',
    subtitle: 'Dual JK decade counter + BCD decoder + 7-Segment display',
    category: 'Counters & Displays',
    difficulty: 'Intermediate',
    project: TEMPLATE_0_TO_9_COUNTER,
  },
  {
    id: 'arduino-smart-lab',
    title: 'Arduino Uno + Servo & NeoPixel Demos',
    subtitle: 'ATmega328P sketch blinking LED, sweeping servo & RGB strip',
    category: 'Microcontrollers',
    difficulty: 'Intermediate',
    project: TEMPLATE_ARDUINO_LAB,
  },
  {
    id: 'ldr-comparator',
    title: 'LM358 Light Sensor Comparator',
    subtitle: 'Interactive LDR Lux + Potentiometer threshold + DMM readout',
    category: 'Basic Electronics',
    difficulty: 'Intermediate',
    project: TEMPLATE_LDR_NIGHT_LIGHT,
  },
  {
    id: 'blank',
    title: 'Blank Workbench',
    subtitle: 'Start from an empty 30-row breadboard',
    category: 'Basic Electronics',
    difficulty: 'Beginner',
    project: TEMPLATE_EMPTY,
  },
];

