import { BreadboardComponent, CircuitProject, ComponentType, PcbDesign } from '../types/circuit';
import { formatCapacitance, formatOhms, getCatalogForComponent } from './components';

export interface ComponentSourcingInfo {
  mpn: string;
  lcsc: string;
  manufacturer: string;
  packageName: string;
  unitPriceUsd: number;
  voltageRating: string;
  datasheetUrl: string;
  lcscUrl: string;
  digikeyUrl: string;
  jlcpcbBasic: boolean;
  typicalCurrentMa: number;
  logicVoltageV?: 3.3 | 5 | 'both';
}

export interface DatasheetCheckIssue {
  id: string;
  severity: 'error' | 'warning' | 'ok';
  rule: 'VOLTAGE_LEVEL' | 'LED_RESISTOR' | 'HIGH_CURRENT' | 'DECOUPLING' | 'POWER_SOURCE' | 'ALL_CLEAR';
  titleEn: string;
  titleAr: string;
  detailEn: string;
  detailAr: string;
  refs?: string[];
}

function makeLcscUrl(lcsc: string, query: string): string {
  if (/^C\d+$/i.test(lcsc)) {
    return `https://www.lcsc.com/search?q=${encodeURIComponent(lcsc)}`;
  }
  return `https://www.lcsc.com/search?q=${encodeURIComponent(query)}`;
}

function makeDigikeyUrl(mpn: string): string {
  return `https://www.digikey.com/en/products/result?keywords=${encodeURIComponent(mpn)}`;
}

export function isSafeExternalHttpsUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const SOURCING_DB: Partial<Record<ComponentType, Omit<ComponentSourcingInfo, 'lcscUrl' | 'digikeyUrl'>>> = {
  ESP32: {
    mpn: 'ESP32-WROOM-32E-N4',
    lcsc: 'C701341',
    manufacturer: 'Espressif Systems',
    packageName: 'DevKitC / SMD-38',
    unitPriceUsd: 4.85,
    voltageRating: '3.0–3.6V (5V USB)',
    datasheetUrl: 'https://www.espressif.com/sites/default/files/documentation/esp32-wroom-32e_esp32-wroom-32ue_datasheet_en.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 160,
    logicVoltageV: 3.3,
  },
  ESP8266: {
    mpn: 'ESP-12F (NodeMCU)',
    lcsc: 'C82891',
    manufacturer: 'Ai-Thinker',
    packageName: 'NodeMCU / SMD-16',
    unitPriceUsd: 2.95,
    voltageRating: '3.0–3.6V (5V USB)',
    datasheetUrl: 'https://www.espressif.com/sites/default/files/documentation/0a-esp8266ex_datasheet_en.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 120,
    logicVoltageV: 3.3,
  },
  ARDUINO_UNO: {
    mpn: 'A000066 (ATmega328P)',
    lcsc: 'C14877',
    manufacturer: 'Arduino / Microchip',
    packageName: 'DIP-28 / UNO R3',
    unitPriceUsd: 6.50,
    voltageRating: '5V (7–12V VIN)',
    datasheetUrl: 'https://ww1.microchip.com/downloads/en/DeviceDoc/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf',
    jlcpcbBasic: true,
    typicalCurrentMa: 45,
    logicVoltageV: 5,
  },
  ARDUINO_NANO: {
    mpn: 'ATMEGA328P-AU (Nano V3)',
    lcsc: 'C14877',
    manufacturer: 'Microchip / Arduino',
    packageName: 'TQFP-32 / Nano',
    unitPriceUsd: 3.40,
    voltageRating: '5V (7–12V VIN)',
    datasheetUrl: 'https://ww1.microchip.com/downloads/en/DeviceDoc/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf',
    jlcpcbBasic: true,
    typicalCurrentMa: 30,
    logicVoltageV: 5,
  },
  ARDUINO_MEGA: {
    mpn: 'ATMEGA2560-16AU',
    lcsc: 'C24937',
    manufacturer: 'Microchip',
    packageName: 'TQFP-100 / Mega',
    unitPriceUsd: 11.90,
    voltageRating: '5V (7–12V VIN)',
    datasheetUrl: 'https://ww1.microchip.com/downloads/en/devicedoc/atmel-2549-8-bit-avr-microcontroller-atmega640-1280-1281-2560-2561_datasheet.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 75,
    logicVoltageV: 5,
  },
  RPI_PICO: {
    mpn: 'SC0915 (RP2040)',
    lcsc: 'C2040',
    manufacturer: 'Raspberry Pi',
    packageName: 'QFN-56 / Pico',
    unitPriceUsd: 4.00,
    voltageRating: '3.3V (1.8–5.5V VSYS)',
    datasheetUrl: 'https://datasheets.raspberrypi.com/rp2040/rp2040-datasheet.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 45,
    logicVoltageV: 3.3,
  },
  OLED_DISPLAY: {
    mpn: 'SSD1306-0.96-I2C',
    lcsc: 'C5248082',
    manufacturer: 'Solomon Systech',
    packageName: '0.96" 128×64 I2C',
    unitPriceUsd: 2.65,
    voltageRating: '3.3–5V',
    datasheetUrl: 'https://cdn-shop.adafruit.com/datasheets/SSD1306.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 20,
    logicVoltageV: 'both',
  },
  LCD_16X2: {
    mpn: 'LCD1602A-5V-BL',
    lcsc: 'C2937502',
    manufacturer: 'Hitachi HD44780 eq.',
    packageName: 'Module 80×36mm',
    unitPriceUsd: 2.40,
    voltageRating: '5V DC',
    datasheetUrl: 'https://www.sparkfun.com/datasheets/LCD/HD44780.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 25,
    logicVoltageV: 5,
  },
  LCD_20X4_I2C: {
    mpn: 'LCD2004A-I2C',
    lcsc: 'C2937506',
    manufacturer: 'PCF8574 + HD44780',
    packageName: 'Module 98×60mm',
    unitPriceUsd: 4.60,
    voltageRating: '5V DC',
    datasheetUrl: 'https://www.sparkfun.com/datasheets/LCD/HD44780.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 35,
    logicVoltageV: 5,
  },
  SENSOR_DHT22: {
    mpn: 'AM2302 / DHT22',
    lcsc: 'C2854672',
    manufacturer: 'Aosong Electronics',
    packageName: 'SIP-4 Module',
    unitPriceUsd: 2.80,
    voltageRating: '3.3–5.5V',
    datasheetUrl: 'https://cdn-shop.adafruit.com/datasheets/DHT22.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 2.5,
    logicVoltageV: 'both',
  },
  SENSOR_DHT11: {
    mpn: 'DHT11',
    lcsc: 'C117033',
    manufacturer: 'Aosong Electronics',
    packageName: 'SIP-4 Module',
    unitPriceUsd: 1.15,
    voltageRating: '3.3–5.5V',
    datasheetUrl: 'https://www.mouser.com/datasheet/2/758/DHT11-Technical-Data-Sheet-Translated-Version-1143054.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 2.5,
    logicVoltageV: 'both',
  },
  SENSOR_BMP280: {
    mpn: 'BMP280 (GY-BMP280)',
    lcsc: 'C83291',
    manufacturer: 'Bosch Sensortec',
    packageName: 'LGA-8 / Breakout',
    unitPriceUsd: 1.45,
    voltageRating: '1.8–3.6V',
    datasheetUrl: 'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bmp280-ds001.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 1.2,
    logicVoltageV: 3.3,
  },
  SENSOR_MQ135: {
    mpn: 'MQ-135',
    lcsc: 'C2935455',
    manufacturer: 'Winsen Sensor',
    packageName: 'Module 32×20mm',
    unitPriceUsd: 1.85,
    voltageRating: '5.0V (Heater)',
    datasheetUrl: 'https://www.winsen-sensor.com/d/files/PDF/Semiconductor%20Gas%20Sensor/MQ135%20(Ver1.4)%20-%20Manual.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 150,
    logicVoltageV: 5,
  },
  SENSOR_HCSR04: {
    mpn: 'HC-SR04',
    lcsc: 'C2859401',
    manufacturer: 'Generic Ultrasonic',
    packageName: 'Module 45×20mm',
    unitPriceUsd: 1.10,
    voltageRating: '5.0V DC',
    datasheetUrl: 'https://cdn.sparkfun.com/datasheets/Sensors/Proximity/HCSR04.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 15,
    logicVoltageV: 5,
  },
  SENSOR_SOIL_MOISTURE: {
    mpn: 'SEN0193-v1.2 (Capacitive)',
    lcsc: 'C5381629',
    manufacturer: 'DFRobot eq.',
    packageName: 'PCB Probe 98×23mm',
    unitPriceUsd: 1.35,
    voltageRating: '3.3–5.5V',
    datasheetUrl: 'https://wiki.dfrobot.com/Capacitive_Soil_Moisture_Sensor_SKU_SEN0193',
    jlcpcbBasic: false,
    typicalCurrentMa: 5,
    logicVoltageV: 'both',
  },
  SENSOR_PIR: {
    mpn: 'HC-SR501',
    lcsc: 'C2859402',
    manufacturer: 'Generic PIR',
    packageName: 'Module 32×24mm',
    unitPriceUsd: 1.25,
    voltageRating: '4.5–20V (3.3V OUT)',
    datasheetUrl: 'https://www.mpja.com/download/31227sc.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 65,
    logicVoltageV: 3.3,
  },
  RELAY_1CH: {
    mpn: 'SRD-05VDC-SL-C (Module)',
    lcsc: 'C35449',
    manufacturer: 'Songle Relay',
    packageName: 'Module 1-Ch 10A',
    unitPriceUsd: 1.15,
    voltageRating: '5V Coil / 250VAC',
    datasheetUrl: 'https://www.circuitbasics.com/wp-content/uploads/2015/11/SRD-05VDC-SL-C-Datasheet.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 72,
    logicVoltageV: 'both',
  },
  RELAY_MODULE: {
    mpn: 'SRD-05VDC-SL-C',
    lcsc: 'C35449',
    manufacturer: 'Songle Relay',
    packageName: 'THT-5 / Module',
    unitPriceUsd: 0.95,
    voltageRating: '5V Coil / 10A',
    datasheetUrl: 'https://www.circuitbasics.com/wp-content/uploads/2015/11/SRD-05VDC-SL-C-Datasheet.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 72,
    logicVoltageV: 5,
  },
  WATER_PUMP: {
    mpn: 'JT-DC3L (3–6V Mini)',
    lcsc: 'C2938210',
    manufacturer: 'Micro Submersible',
    packageName: 'DC Pump 24×45mm',
    unitPriceUsd: 2.20,
    voltageRating: '3–6V DC (180mA)',
    datasheetUrl: 'https://www.lcsc.com/search?q=mini+water+pump+5v',
    jlcpcbBasic: false,
    typicalCurrentMa: 180,
    logicVoltageV: 'both',
  },
  SERVO_MOTOR: {
    mpn: 'SG90-9G',
    lcsc: 'C2936811',
    manufacturer: 'TowerPro eq.',
    packageName: 'Micro Servo 9g',
    unitPriceUsd: 1.65,
    voltageRating: '4.8–6.0V',
    datasheetUrl: 'https://www.ee.ic.ac.uk/pcheung/teaching/DE1_EE/stores/sg90_datasheet.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 250,
    logicVoltageV: 'both',
  },
  L298N: {
    mpn: 'L298N-MODULE',
    lcsc: 'C14141',
    manufacturer: 'STMicroelectronics',
    packageName: 'Multiwatt-15 / Mod',
    unitPriceUsd: 1.90,
    voltageRating: '5–35V (2A/ch)',
    datasheetUrl: 'https://www.st.com/resource/en/datasheet/l298.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 36,
    logicVoltageV: 'both',
  },
  L293D: {
    mpn: 'L293DNE',
    lcsc: 'C116758',
    manufacturer: 'Texas Instruments',
    packageName: 'DIP-16',
    unitPriceUsd: 1.45,
    voltageRating: '4.5–36V (600mA)',
    datasheetUrl: 'https://www.ti.com/lit/ds/symlink/l293.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 44,
    logicVoltageV: 5,
  },
  NE555: {
    mpn: 'NE555P',
    lcsc: 'C46749',
    manufacturer: 'Texas Instruments',
    packageName: 'DIP-8',
    unitPriceUsd: 0.22,
    voltageRating: '4.5–16V',
    datasheetUrl: 'https://www.ti.com/lit/ds/symlink/ne555.pdf',
    jlcpcbBasic: true,
    typicalCurrentMa: 6,
    logicVoltageV: 5,
  },
  REGULATOR_7805: {
    mpn: 'L7805CV',
    lcsc: 'C7563',
    manufacturer: 'STMicroelectronics',
    packageName: 'TO-220-3',
    unitPriceUsd: 0.35,
    voltageRating: '7–35V IN → 5V 1.5A',
    datasheetUrl: 'https://www.st.com/resource/en/datasheet/l78.pdf',
    jlcpcbBasic: true,
    typicalCurrentMa: 5,
    logicVoltageV: 5,
  },
  PIEZO_BUZZER: {
    mpn: 'MLT-8530 (Active 5V)',
    lcsc: 'C94599',
    manufacturer: 'Jiangsu Huaneng',
    packageName: '12mm THT',
    unitPriceUsd: 0.28,
    voltageRating: '3–5V DC',
    datasheetUrl: 'https://www.lcsc.com/search?q=C94599',
    jlcpcbBasic: false,
    typicalCurrentMa: 25,
    logicVoltageV: 'both',
  },
  RESISTOR: {
    mpn: 'CFR-25JB-52-330R',
    lcsc: 'C23138',
    manufacturer: 'YAGEO / UNI-ROYAL',
    packageName: 'Axial 1/4W (0805 eq)',
    unitPriceUsd: 0.02,
    voltageRating: '0.25W ±5% 250V',
    datasheetUrl: 'https://www.yageo.com/upload/media/product/productsearch/datasheet/rchip/PYu-RC_Group_51_RoHS_L_12.pdf',
    jlcpcbBasic: true,
    typicalCurrentMa: 0,
    logicVoltageV: 'both',
  },
  RESISTOR_SMD_0805: {
    mpn: '0805W8F3300T5E',
    lcsc: 'C17630',
    manufacturer: 'UNI-ROYAL',
    packageName: '0805',
    unitPriceUsd: 0.01,
    voltageRating: '0.125W ±1%',
    datasheetUrl: 'https://www.lcsc.com/search?q=C17630',
    jlcpcbBasic: true,
    typicalCurrentMa: 0,
    logicVoltageV: 'both',
  },
  CAP_CERAMIC: {
    mpn: 'CL21B104KBCNNNC',
    lcsc: 'C1525',
    manufacturer: 'Samsung Electro',
    packageName: 'Radial / 0805 100nF',
    unitPriceUsd: 0.02,
    voltageRating: '50V X7R ±10%',
    datasheetUrl: 'https://www.lcsc.com/search?q=C1525',
    jlcpcbBasic: true,
    typicalCurrentMa: 0,
    logicVoltageV: 'both',
  },
  CAP_ELECTROLYTIC: {
    mpn: 'UVR1H101MED',
    lcsc: 'C134791',
    manufacturer: 'Nichicon / Lelon',
    packageName: 'Radial 6.3×11mm',
    unitPriceUsd: 0.08,
    voltageRating: '25–50V Polarized',
    datasheetUrl: 'https://www.lcsc.com/search?q=C134791',
    jlcpcbBasic: false,
    typicalCurrentMa: 0,
    logicVoltageV: 'both',
  },
  LED: {
    mpn: '19-217/R6C-AL1M2VY',
    lcsc: 'C2286',
    manufacturer: 'Everlight',
    packageName: '5mm T-1¾ (0603 eq)',
    unitPriceUsd: 0.05,
    voltageRating: '2.0–3.2V · 20mA max',
    datasheetUrl: 'https://www.lcsc.com/search?q=C2286',
    jlcpcbBasic: true,
    typicalCurrentMa: 12,
    logicVoltageV: 'both',
  },
  PUSH_BUTTON: {
    mpn: 'TS-1187A-B-A-B',
    lcsc: 'C318884',
    manufacturer: 'XKB Connection',
    packageName: '6×6mm Tactile 4P',
    unitPriceUsd: 0.06,
    voltageRating: '12V 50mA',
    datasheetUrl: 'https://www.lcsc.com/search?q=C318884',
    jlcpcbBasic: true,
    typicalCurrentMa: 0,
    logicVoltageV: 'both',
  },
  POTENTIOMETER: {
    mpn: 'RK09K1130AH1 (10kΩ)',
    lcsc: 'C411579',
    manufacturer: 'ALPS eq.',
    packageName: 'Trimpot 3P',
    unitPriceUsd: 0.35,
    voltageRating: '0.05W Linear',
    datasheetUrl: 'https://www.lcsc.com/search?q=C411579',
    jlcpcbBasic: false,
    typicalCurrentMa: 0.5,
    logicVoltageV: 'both',
  },
  BATTERY_9V: {
    mpn: 'MN1604 (6LR61) + Snap',
    lcsc: 'C964749',
    manufacturer: 'Generic 9V',
    packageName: '9V Clip Lead',
    unitPriceUsd: 1.50,
    voltageRating: '9.0V 500mAh',
    datasheetUrl: 'https://www.lcsc.com/search?q=9V+battery+holder',
    jlcpcbBasic: false,
    typicalCurrentMa: 0,
    logicVoltageV: 'both',
  },
  TRANSISTOR_NPN: {
    mpn: '2N2222A',
    lcsc: 'C2146',
    manufacturer: 'ON Semi / Changjing',
    packageName: 'TO-92-3',
    unitPriceUsd: 0.05,
    voltageRating: '40V 600mA',
    datasheetUrl: 'https://www.onsemi.com/pdf/datasheet/p2n2222a-d.pdf',
    jlcpcbBasic: true,
    typicalCurrentMa: 0,
    logicVoltageV: 'both',
  },
  MOSFET_N: {
    mpn: 'IRLZ44NPBF',
    lcsc: 'C2871',
    manufacturer: 'Infineon',
    packageName: 'TO-220-3',
    unitPriceUsd: 0.55,
    voltageRating: '55V 47A Logic-Level',
    datasheetUrl: 'https://www.infineon.com/dgdl/Infineon-IRLZ44N-DataSheet-v01_01-EN.pdf?fileId=5546d462533600a40153567217c32725',
    jlcpcbBasic: false,
    typicalCurrentMa: 0,
    logicVoltageV: 'both',
  },
  DIODE_RECTIFIER: {
    mpn: '1N4007',
    lcsc: 'C2480',
    manufacturer: 'MIC / GOOD-ARK',
    packageName: 'DO-41 (SMA eq)',
    unitPriceUsd: 0.03,
    voltageRating: '1000V 1A',
    datasheetUrl: 'https://www.vishay.com/docs/88503/1n4001.pdf',
    jlcpcbBasic: true,
    typicalCurrentMa: 0,
    logicVoltageV: 'both',
  },
  NEOPIXEL_STRIP: {
    mpn: 'WS2812B-8-STICK',
    lcsc: 'C114586',
    manufacturer: 'Worldsemi',
    packageName: '5050 RGB × 8',
    unitPriceUsd: 1.95,
    voltageRating: '5.0V (up to 480mA)',
    datasheetUrl: 'https://cdn-shop.adafruit.com/datasheets/WS2812B.pdf',
    jlcpcbBasic: false,
    typicalCurrentMa: 120,
    logicVoltageV: 5,
  },
  SEVEN_SEG: {
    mpn: '5161AS (0.56" CC)',
    lcsc: 'C52480',
    manufacturer: 'Arkled / XLITX',
    packageName: 'DIP-10 0.56"',
    unitPriceUsd: 0.45,
    voltageRating: '2.0V/seg · 20mA',
    datasheetUrl: 'https://www.lcsc.com/search?q=5161AS',
    jlcpcbBasic: false,
    typicalCurrentMa: 45,
    logicVoltageV: 'both',
  },
};

export function getComponentSourcing(comp: Pick<BreadboardComponent, 'type' | 'props'>): ComponentSourcingInfo {
  const cat = getCatalogForComponent({
    id: 'src_tmp',
    type: comp.type,
    anchorHole: '0:A1',
    pinHoles: [],
    props: comp.props ?? {},
  });
  const base = SOURCING_DB[comp.type];
  if (base) {
    let mpn = base.mpn;
    let lcsc = base.lcsc;
    if (comp.type === 'RESISTOR' && comp.props?.resistance) {
      const r = comp.props.resistance;
      mpn = `CFR-25JB-${formatOhms(r).replace(/\s+/g, '')}`;
      if (r === 220) lcsc = 'C17557';
      else if (r === 330) lcsc = 'C17630';
      else if (r === 1000) lcsc = 'C17513';
      else if (r === 4700) lcsc = 'C17673';
      else if (r === 10000) lcsc = 'C17414';
      else if (r === 100000) lcsc = 'C149504';
    } else if (comp.type === 'CAP_CERAMIC' && comp.props?.capacitanceF) {
      mpn = `MLCC-${formatCapacitance(comp.props.capacitanceF).replace(/\s+/g, '')}-50V`;
    } else if (comp.type === 'LED' && comp.props?.ledColor) {
      const clr = comp.props.ledColor.toUpperCase();
      mpn = `LED-5MM-${clr}`;
      if (comp.props.ledColor === 'green') lcsc = 'C72043';
      else if (comp.props.ledColor === 'blue') lcsc = 'C72041';
      else if (comp.props.ledColor === 'yellow') lcsc = 'C72038';
    }
    return {
      ...base,
      mpn,
      lcsc,
      lcscUrl: makeLcscUrl(lcsc, mpn),
      digikeyUrl: makeDigikeyUrl(mpn),
    };
  }

  // Fallback derived from real catalog metadata
  const isLogic74 = comp.type.startsWith('IC_74LS');
  const isCmos = comp.type.startsWith('CD40');
  const isProbe = cat.placement === 'probe';
  const cleanMpn = isLogic74
    ? `SN${comp.type.replace('IC_', '')}N`
    : isCmos
    ? `${comp.type}BE`
    : comp.type.replace(/_/g, '-');
  const fallbackLcsc = isProbe
    ? 'N/A'
    : isLogic74
    ? 'C6074'
    : isCmos
    ? 'C7595'
    : 'EXT';
  const unitPriceUsd = isProbe
    ? 0
    : cat.category === 'mcu'
    ? 4.9
    : cat.category === 'sensor' || cat.category.startsWith('kit_')
    ? 1.95
    : cat.category === 'actuator'
    ? 2.2
    : isLogic74 || isCmos
    ? 0.45
    : cat.isDipIc
    ? 0.65
    : 0.25;

  return {
    mpn: cleanMpn,
    lcsc: fallbackLcsc,
    manufacturer: isLogic74 || isCmos ? 'Texas Instruments' : 'Standard Module',
    packageName: cat.isDipIc ? `DIP-${cat.pinCount}` : cat.placement === 'workspace' ? 'Module' : `THT-${cat.pinCount}P`,
    unitPriceUsd,
    voltageRating: isLogic74 ? '4.75–5.25V' : isCmos ? '3–15V' : '5V typ.',
    datasheetUrl: `https://www.lcsc.com/search?q=${encodeURIComponent(cleanMpn)}`,
    lcscUrl: makeLcscUrl(fallbackLcsc, cleanMpn),
    digikeyUrl: makeDigikeyUrl(cleanMpn),
    jlcpcbBasic: false,
    typicalCurrentMa: isProbe ? 0 : cat.isDipIc ? 8 : 5,
    logicVoltageV: isLogic74 ? 5 : 'both',
  };
}

export function estimateBomTotalUsd(components: BreadboardComponent[]): {
  totalUsd: number;
  billableParts: number;
  totalCurrentMa: number;
} {
  let totalUsd = 0;
  let billableParts = 0;
  let totalCurrentMa = 0;
  for (const c of components) {
    const cat = getCatalogForComponent(c);
    if (cat.placement === 'probe') continue;
    const src = getComponentSourcing(c);
    totalUsd += src.unitPriceUsd;
    billableParts += 1;
    totalCurrentMa += src.typicalCurrentMa;
  }
  return {
    totalUsd: Math.round(totalUsd * 100) / 100,
    billableParts,
    totalCurrentMa: Math.round(totalCurrentMa),
  };
}

export function buildJlcpcbBomCsv(
  groupedRows: Array<{ value: string; refs: string[]; pkg: string; lcsc: string }>
): string {
  const esc = (s: string) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const lines = ['Comment,Designator,Footprint,LCSC Part #'];
  for (const g of groupedRows) {
    if (g.lcsc === 'N/A') continue;
    lines.push([esc(g.value), esc(g.refs.join(',')), esc(g.pkg), esc(g.lcsc === 'EXT' ? '' : g.lcsc)].join(','));
  }
  return lines.join('\n');
}

export function buildJlcpcbCplCsv(pcb: PcbDesign): string {
  const lines = ['Designator,Mid X,Mid Y,Layer,Rotation'];
  for (const fp of pcb.footprints) {
    lines.push(
      [
        fp.refDes,
        `${fp.xMm.toFixed(2)}mm`,
        `${fp.yMm.toFixed(2)}mm`,
        fp.side === 'bottom' ? 'Bottom' : 'Top',
        `${fp.rotationDeg}`,
      ].join(',')
    );
  }
  return lines.join('\n');
}

/** Real deterministic datasheet cross-check inspired by Blinkproof's hardware validator */
export function runDatasheetCrossCheck(project: CircuitProject): DatasheetCheckIssue[] {
  const issues: DatasheetCheckIssue[] = [];
  const comps = project.components.filter((c) => getCatalogForComponent(c).placement !== 'probe');
  if (comps.length === 0) return issues;

  const has3v3Mcu = comps.some((c) => c.type === 'ESP32' || c.type === 'ESP8266' || c.type === 'RPI_PICO');
  const has5vMcu = comps.some(
    (c) => c.type === 'ARDUINO_UNO' || c.type === 'ARDUINO_NANO' || c.type === 'ARDUINO_MEGA' || c.type === 'ARDUINO_LEONARDO'
  );
  const fiveVoltOnlyParts = comps.filter((c) => getComponentSourcing(c).logicVoltageV === 5 && getCatalogForComponent(c).category !== 'mcu');
  const threeVoltOnlyParts = comps.filter((c) => getComponentSourcing(c).logicVoltageV === 3.3 && getCatalogForComponent(c).category !== 'mcu');

  if (has3v3Mcu && fiveVoltOnlyParts.length > 0) {
    const names = Array.from(new Set(fiveVoltOnlyParts.map((p) => getCatalogForComponent(p).shortName)));
    issues.push({
      id: 'ds-3v3-5v-mismatch',
      severity: 'warning',
      rule: 'VOLTAGE_LEVEL',
      titleEn: '3.3V MCU paired with 5V component(s)',
      titleAr: 'متحكم 3.3V متصل بمكونات تعمل بجهد 5V',
      detailEn: `${names.join(', ')} require 5V supply/logic. Power them from 5V VIN/USB and use a logic level shifter or voltage divider on 3.3V GPIO inputs.`,
      detailAr: `المكونات (${names.join('، ')}) تحتاج تغذية أو منطق 5V. غذيها من خط 5V واستخدم محول مستوى جهد (Level Shifter) أو مقسم جهد لحماية أرجل 3.3V.`,
      refs: names,
    });
  }

  if (has5vMcu && threeVoltOnlyParts.length > 0) {
    const names = Array.from(new Set(threeVoltOnlyParts.map((p) => getCatalogForComponent(p).shortName)));
    issues.push({
      id: 'ds-5v-3v3-sensor',
      severity: 'warning',
      rule: 'VOLTAGE_LEVEL',
      titleEn: '3.3V-only sensor on 5V MCU',
      titleAr: 'حساس 3.3V مع متحكم 5V',
      detailEn: `${names.join(', ')} is rated for 1.8–3.6V max. Connect VCC to the 3.3V pin (not 5V) and use a breakout with I2C level shifting.`,
      detailAr: `المكون (${names.join('، ')}) أقصى جهد له 3.6V. صِل VCC برجل 3.3V وليس 5V، وتأكد من وجود موائم جهد لخطوط I2C.`,
      refs: names,
    });
  }

  const ledCount = comps.filter((c) => c.type === 'LED' || c.type === 'LED_RGB').length;
  const resistorCount = comps.filter((c) => c.type === 'RESISTOR' || c.type === 'RESISTOR_SMD_0805').length;
  if (ledCount > 0 && resistorCount === 0) {
    issues.push({
      id: 'ds-led-no-res',
      severity: 'error',
      rule: 'LED_RESISTOR',
      titleEn: 'LED detected without current-limiting resistor',
      titleAr: 'يوجد LED بدون مقاومة محددة للتيار',
      detailEn: 'Standard 5mm LEDs require a 220Ω–330Ω series resistor to limit forward current below 20mA.',
      detailAr: 'مصابيح LED القياسية تحتاج مقاومة على التوالي (220Ω إلى 330Ω) لتحديد التيار تحت 20mA ومنع احتراقها.',
    });
  }

  const hasInductiveLoad = comps.some(
    (c) => c.type === 'DC_MOTOR' || c.type === 'WATER_PUMP' || c.type === 'SOLENOID_LOCK' || c.type === 'TT_GEAR_MOTOR'
  );
  const hasDriverOrRelay = comps.some(
    (c) =>
      c.type === 'L298N' ||
      c.type === 'L293D' ||
      c.type === 'TB6612FNG' ||
      c.type === 'RELAY_1CH' ||
      c.type === 'RELAY_2CH' ||
      c.type === 'RELAY_4CH' ||
      c.type === 'RELAY_MODULE' ||
      c.type === 'MOSFET_N' ||
      c.type === 'TRANSISTOR_NPN'
  );
  if (hasInductiveLoad && !hasDriverOrRelay) {
    issues.push({
      id: 'ds-inductive-no-driver',
      severity: 'error',
      rule: 'HIGH_CURRENT',
      titleEn: 'Motor / pump requires a driver stage',
      titleAr: 'المحرك أو المضخة تحتاج مرحلة قيادة (Relay / MOSFET / L298N)',
      detailEn: 'MCU GPIOs can only source 12–40mA. Drive motors, pumps, or solenoids through a relay module, MOSFET, or H-bridge with flyback protection.',
      detailAr: 'أرجل المتحكم توفر 12–40mA فقط. لا تشغل المحركات أو المضخات مباشرة؛ استخدم Relay أو MOSFET أو L298N لحماية المتحكم.',
    });
  }

  const hasPowerOrMcu = comps.some((c) => {
    const cat = getCatalogForComponent(c);
    return cat.category === 'power' || cat.category === 'mcu';
  });
  if (!hasPowerOrMcu) {
    issues.push({
      id: 'ds-no-power',
      severity: 'warning',
      rule: 'POWER_SOURCE',
      titleEn: 'No power source or microcontroller found',
      titleAr: 'لا يوجد مصدر تغذية أو متحكم في الدائرة',
      detailEn: 'Add a 9V Battery, DC Power Supply, Arduino, or ESP32 before running live simulation.',
      detailAr: 'أضف بطارية 9V أو مصدر DC أو لوحة Arduino / ESP32 قبل تشغيل المحاكاة.',
    });
  }

  const hasDipIc = comps.some((c) => getCatalogForComponent(c).isDipIc);
  const hasDecouplingCap = comps.some((c) => c.type.startsWith('CAP_'));
  if (hasDipIc && !hasDecouplingCap) {
    issues.push({
      id: 'ds-decoupling',
      severity: 'warning',
      rule: 'DECOUPLING',
      titleEn: 'Consider adding 100nF decoupling capacitor',
      titleAr: 'يُنصح بإضافة مكثف فصل 100nF بجوار الشرائح',
      detailEn: 'Place a 100nF ceramic capacitor between VCC and GND close to each IC on the final PCB to suppress switching noise.',
      detailAr: 'ضع مكثفاً سيراميكياً 100nF بين VCC و GND بالقرب من كل IC في لوحة الـ PCB النهائية لتقليل ضوضاء التبديل.',
    });
  }

  if (issues.length === 0) {
    issues.push({
      id: 'ds-all-clear',
      severity: 'ok',
      rule: 'ALL_CLEAR',
      titleEn: 'Datasheet cross-check passed',
      titleAr: 'نجح فحص توافق أوراق البيانات (Datasheet)',
      detailEn: 'Logic voltage domains, LED current limiting, and actuator drive stages match component ratings.',
      detailAr: 'مستويات الجهد ومقاومات حماية الـ LED ومراحل قيادة المشغلات متوافقة مع مواصفات المكونات.',
    });
  }

  return issues;
}
