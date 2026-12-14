import { ComponentCatalogItem, ComponentCategory, ComponentType } from '../types/circuit';

export type CatalogPrimaryTab =
  | 'all'
  | 'resistor'
  | 'ics'
  | 'sensor'
  | 'power'
  | 'mcu'
  | 'diode_led'
  | 'cap_ind'
  | 'switch'
  | 'discrete'
  | 'actuator'
  | 'instrument'
  | 'smd'
  | 'protoboard'
  | 'kit_bundles'
  | 'custom_modules';

export type IcSubFilter = 'all' | 'logic74' | 'cmos4000' | 'analog' | 'drivers' | 'smd';
export type SensorSubFilter = 'all' | 'env' | 'motion' | 'light' | 'input';

export interface CatalogTabDef {
  id: CatalogPrimaryTab;
  labelEn: string;
  labelAr: string;
}

export const CATALOG_PRIMARY_TABS: CatalogTabDef[] = [
  { id: 'all', labelEn: 'All', labelAr: 'الكل' },
  { id: 'resistor', labelEn: 'Resistors', labelAr: 'المقاومات' },
  { id: 'ics', labelEn: 'ICs', labelAr: 'الشرائح' },
  { id: 'sensor', labelEn: 'Sensors', labelAr: 'الحساسات' },
  { id: 'power', labelEn: 'Power', labelAr: 'الطاقة' },
  { id: 'diode_led', labelEn: 'LEDs & Displays', labelAr: 'الليدات والشاشات' },
  { id: 'mcu', labelEn: 'MCUs & Shields', labelAr: 'المتحكمات' },
  { id: 'cap_ind', labelEn: 'Caps & Coils', labelAr: 'المكثفات' },
  { id: 'switch', labelEn: 'Switches', labelAr: 'المفاتيح' },
  { id: 'discrete', labelEn: 'Transistors', labelAr: 'الترانزستورات' },
  { id: 'actuator', labelEn: 'Robotics & Kits', labelAr: 'الروبوت والمحركات' },
  { id: 'instrument', labelEn: 'Probes', labelAr: 'المجسات' },
  { id: 'smd', labelEn: 'SMD', labelAr: 'سطحي SMD' },
  { id: 'protoboard', labelEn: 'PCBs & Boards', labelAr: 'البوردات' },
  { id: 'kit_bundles', labelEn: 'Arduino Kits', labelAr: 'مجموعات جاهزة' },
  { id: 'custom_modules', labelEn: 'My Modules', labelAr: 'وحداتي' },
];

export const IC_SUB_FILTERS: Array<{ id: IcSubFilter; labelEn: string; labelAr: string }> = [
  { id: 'all', labelEn: 'All ICs', labelAr: 'الكل' },
  { id: 'logic74', labelEn: '74LS Logic', labelAr: '74LS' },
  { id: 'cmos4000', labelEn: '4000 CMOS', labelAr: '4000 CMOS' },
  { id: 'analog', labelEn: 'Timers & Op-Amps', labelAr: 'مؤقتات ومكبرات' },
  { id: 'drivers', labelEn: 'Drivers & IO', labelAr: 'مشغلات واتصال' },
  { id: 'smd', labelEn: 'SMD ICs', labelAr: 'شرائح SMD' },
];

export const SENSOR_SUB_FILTERS: Array<{ id: SensorSubFilter; labelEn: string; labelAr: string }> = [
  { id: 'all', labelEn: 'All Sensors', labelAr: 'الكل' },
  { id: 'env', labelEn: 'Temp, Gas & Weather', labelAr: 'حرارة وطقس' },
  { id: 'motion', labelEn: 'Distance & Motion', labelAr: 'مسافة وحركة' },
  { id: 'light', labelEn: 'Light, IR & Touch', labelAr: 'ضوء ولمس' },
  { id: 'input', labelEn: 'Current & Controls', labelAr: 'تيار وتحكم' },
];

const DISCRETE_SEMI_TYPES = new Set<ComponentType>([
  'TRANSISTOR_NPN',
  'TRANSISTOR_PNP',
  'MOSFET_N',
  'SCR_TRIAC',
  'TRANSISTOR_SOT23',
]);

const DRIVER_OR_INTERFACE_IC_TYPES = new Set<ComponentType>([
  'ULN2003A',
  'L293D',
  'L298N',
  'TB6612FNG',
  'DRIVER_A4988',
  'DRIVER_DRV8825',
  'OPTO_PC817',
  'IC_MAX232',
  'IC_PCF8574',
  'BRIDGE_RECTIFIER',
]);

const ANALOG_TIMER_IC_TYPES = new Set<ComponentType>([
  'NE555',
  'LM556',
  'LM741',
  'LM358',
  'LM393',
  'LM339',
  'IC_TL072',
  'IC_LM386',
  'IC_SOIC8',
]);

const EXTRA_SENSOR_TYPES = new Set<ComponentType>([
  'LDR',
  'THERMISTOR',
  'SENSOR_DHT22',
  'SENSOR_MQ135',
  'SENSOR_RAIN',
  'SENSOR_SOIL_MOISTURE',
  'SENSOR_BMP280',
  'SENSOR_BH1750',
  'SENSOR_DS18B20',
  'IR_LINE_1CH',
  'IR_LINE_3CH',
  'IR_LINE_5CH',
  'ROTARY_ENCODER_KY040',
  'IR_RECEIVER_TX',
]);

const ENV_SENSOR_TYPES = new Set<ComponentType>([
  'THERMISTOR',
  'SENSOR_DHT11',
  'SENSOR_DHT22',
  'SENSOR_LM35',
  'SENSOR_DS18B20',
  'SENSOR_BMP280',
  'SENSOR_MQ135',
  'SENSOR_GAS',
  'SENSOR_RAIN',
  'SENSOR_SOIL_MOISTURE',
  'SENSOR_FLAME',
]);

const MOTION_SENSOR_TYPES = new Set<ComponentType>([
  'SENSOR_HCSR04',
  'SENSOR_PIR',
  'SENSOR_TILT',
  'SENSOR_HALL',
  'ROTARY_ENCODER_KY040',
  'LIMIT_SWITCH',
]);

const LIGHT_IR_SENSOR_TYPES = new Set<ComponentType>([
  'LDR',
  'SENSOR_BH1750',
  'SENSOR_IR',
  'IR_LINE_1CH',
  'IR_LINE_3CH',
  'IR_LINE_5CH',
  'IR_RECEIVER_TX',
  'SENSOR_TOUCH_TTP223',
]);

export function isIcComponent(item: ComponentCatalogItem): boolean {
  if (DISCRETE_SEMI_TYPES.has(item.type)) return false;
  if (item.category === 'logic74' || item.category === 'cmos4000') return true;
  if (ANALOG_TIMER_IC_TYPES.has(item.type) || DRIVER_OR_INTERFACE_IC_TYPES.has(item.type)) return true;
  if (item.type.startsWith('IC_')) return true;
  if (item.isDipIc && item.category !== 'diode_led' && item.category !== 'switch' && item.category !== 'mcu') {
    return true;
  }
  return false;
}

export function isSensorComponent(item: ComponentCatalogItem): boolean {
  return (
    item.category === 'sensor' ||
    item.type.startsWith('SENSOR_') ||
    item.type.startsWith('IR_LINE_') ||
    EXTRA_SENSOR_TYPES.has(item.type)
  );
}

export function matchesPrimaryTab(
  item: ComponentCatalogItem,
  tab: CatalogPrimaryTab,
  icSub: IcSubFilter = 'all',
  sensorSub: SensorSubFilter = 'all'
): boolean {
  switch (tab) {
    case 'all':
      return true;
    case 'resistor':
      return item.category === 'resistor';
    case 'ics': {
      if (!isIcComponent(item)) return false;
      if (icSub === 'all') return true;
      if (icSub === 'logic74') return item.category === 'logic74';
      if (icSub === 'cmos4000') return item.category === 'cmos4000';
      if (icSub === 'analog') return ANALOG_TIMER_IC_TYPES.has(item.type);
      if (icSub === 'drivers') return DRIVER_OR_INTERFACE_IC_TYPES.has(item.type);
      if (icSub === 'smd') return item.placement === 'smd';
      return true;
    }
    case 'sensor': {
      if (!isSensorComponent(item)) return false;
      if (sensorSub === 'all') return true;
      if (sensorSub === 'env') return ENV_SENSOR_TYPES.has(item.type);
      if (sensorSub === 'motion') return MOTION_SENSOR_TYPES.has(item.type);
      if (sensorSub === 'light') return LIGHT_IR_SENSOR_TYPES.has(item.type);
      if (sensorSub === 'input') {
        return (
          item.type === 'SENSOR_ACS712' ||
          item.type === 'SENSOR_SOUND' ||
          item.type === 'SENSOR_JOYSTICK' ||
          item.type === 'KEYPAD_4X4'
        );
      }
      return true;
    }
    case 'power':
      return item.category === 'power';
    case 'mcu':
      return item.category === 'mcu' || item.category === 'shield';
    case 'diode_led':
      return item.category === 'diode_led';
    case 'cap_ind':
      return item.category === 'cap_ind';
    case 'switch':
      return item.category === 'switch';
    case 'discrete':
      return DISCRETE_SEMI_TYPES.has(item.type) || item.type.startsWith('DIODE_');
    case 'actuator':
      return (
        item.category === 'actuator' ||
        item.category === 'kit_robotics' ||
        item.category === 'kit_smarthome' ||
        item.category === 'kit_cnc' ||
        item.category === 'kit_weather'
      );
    case 'instrument':
      return item.category === 'instrument';
    case 'smd':
      return item.placement === 'smd';
    case 'protoboard':
    case 'kit_bundles':
    case 'custom_modules':
      return false;
  }
}

const CATEGORY_ALIASES: Record<ComponentCategory, string> = {
  power: 'power battery supply regulator voltage source طاقة بطارية منظم جهد محول',
  resistor: 'resistor resistance ohm kohm mohm pot potentiometer مقاومة مقاومات أوم متغيرة',
  cap_ind: 'capacitor cap condenser inductor coil crystal مكنف مكثف ملف كريستال',
  diode_led: 'led diode light display lcd oled 7segment bargraph ليد دايود شاشة إضاءة',
  switch: 'switch button toggle dip rotary endstop مفتاح زر سويتش ضاغط',
  analog_drv: 'ic chip timer opamp comparator driver transistor mosfet شريحة مؤقت مكبر مشغل ترانزستور',
  logic74: 'ic chip 74ls ttl logic gate flip-flop counter decoder mux شريحة منطق بوابة عداد قلاب',
  cmos4000: 'ic chip cmos 4000 cd40 logic gate counter flip-flop شريحة سيموس منطق عداد',
  mcu: 'mcu microcontroller arduino esp32 pico attiny متحكم أردوينو معالج',
  shield: 'shield expansion board arduino شيلد لوحة توسعة',
  kit_robotics: 'robot motor wheel servo chassis arm line ir روبوت موتور عجلة سيرفو ذراع',
  kit_smarthome: 'smart home relay pump fan rfid bluetooth wifi iot منزل ذكي ريلاي مضخة بلوتوث واي فاي',
  kit_cnc: 'cnc stepper nema17 a4988 drv8825 rail encoder سي إن سي محرك خطوي',
  kit_weather: 'weather sensor bmp280 bh1750 ds18b20 rtc ds3231 sd solar طقس حساس ساعة شمسية',
  sensor: 'sensor detector module probe input حساس مستشعر وحدة قياس',
  actuator: 'motor servo stepper buzzer speaker relay actuator محرك سيرفو جرس سماعة ريلاي',
  instrument: 'probe scope oscilloscope logic analyzer dmm multimeter frequency counter مجس أوسيلوسكوب أفوميتر تردد',
  protoboard: 'breadboard perfboard stripboard pcb protoboard بوردة لوحة تجارب لحام',
  custom_modules: 'custom module block subcircuit وحدة مخصصة',
};

const TYPE_ALIASES: Partial<Record<ComponentType, string>> = {
  RESISTOR: 'axial 4band 5band resistor ohm pullup pulldown مقاومة كربونية',
  RESISTOR_SMD_0805: 'smd 0805 resistor surface mount مقاومة سطحية',
  POTENTIOMETER: 'pot trimpot variable resistor divider مقاومة متغيرة بوتنشميتر',
  LDR: 'photoresistor light sensor cds cell مقاومة ضوئية حساس ضوء',
  THERMISTOR: 'ntc temperature resistor sensor مقاومة حرارية حساس حرارة',
  NE555: '555 timer ic oscillator pwm astable monostable مؤقت شريحة',
  LM556: '556 dual timer ic مؤقت مزدوج شريحة',
  LM741: '741 opamp op-amp operational amplifier ic مكبر عمليات شريحة',
  LM358: '358 dual opamp op-amp ic مكبر عمليات مزدوج',
  IC_TL072: 'tl072 jfet dual opamp op-amp ic مكبر عمليات',
  IC_LM386: 'lm386 audio amplifier ic مكبر صوت',
  LM393: '393 dual comparator ic مقارن جهد',
  LM339: '339 quad comparator ic مقارن رباعي',
  IC_74LS00: 'nand gate logic ic بوابة ناند',
  IC_74LS02: 'nor gate sr latch logic ic بوابة نور',
  IC_74LS04: 'not inverter hex logic ic بوابة نفي عاكس',
  IC_74LS08: 'and gate logic ic بوابة آند',
  IC_74LS32: 'or gate logic ic بوابة أور',
  IC_74LS86: 'xor gate logic ic بوابة إكس أور',
  IC_74LS74: 'd flip-flop flip flop logic ic قلاب',
  IC_74LS76: 'jk flip-flop flip flop counter logic ic قلاب',
  IC_74LS47: 'bcd 7 segment decoder driver ic مفكك شاشة',
  IC_74LS48: 'bcd 7 segment decoder driver ic مفكك شاشة',
  IC_74LS90: 'decade counter bcd ic عداد عشري',
  IC_74LS93: '4-bit binary counter ic عداد ثنائي',
  IC_74LS595: 'shift register serial parallel ic مسجل إزاحة',
  CD4017: 'decade counter johnson 10 output cmos ic عداد حلقي',
  CD4026: 'decade counter 7 segment driver cmos ic عداد شاشة',
  SENSOR_HCSR04: 'ultrasonic distance sonar ping sensor حساس مسافة موجات فوق صوتية',
  SENSOR_DHT11: 'humidity temperature sensor حساس حرارة ورطوبة',
  SENSOR_DHT22: 'humidity temperature am2302 sensor حساس حرارة ورطوبة دقيق',
  SENSOR_LM35: 'analog temperature sensor حساس حرارة',
  SENSOR_PIR: 'motion infrared human detector sensor حساس حركة',
  SENSOR_IR: 'obstacle infrared proximity sensor حساس أشعة تحت حمراء',
  SENSOR_GAS: 'mq2 smoke gas leak sensor حساس غاز ودخان',
  SENSOR_MQ135: 'air quality gas co2 sensor حساس جودة هواء وغاز',
  SENSOR_FLAME: 'fire flame ir sensor حساس لهب ونار',
  SENSOR_SOUND: 'microphone mic audio sound sensor حساس صوت ميكروفون',
  SENSOR_TOUCH_TTP223: 'capacitive touch button sensor حساس لمس',
  SENSOR_HALL: 'magnetic hall effect sensor حساس مغناطيسي',
  SENSOR_ACS712: 'current hall sensor حساس تيار',
  SENSOR_BMP280: 'barometer pressure altitude temperature sensor حساس ضغط جوي',
  SENSOR_BH1750: 'lux light intensity i2c sensor حساس شدة إضاءة',
  SENSOR_DS18B20: 'waterproof onewire temperature sensor حساس حرارة رقمي',
  FREQ_COUNTER: 'frequency counter clock hz khz mhz probe قياس تردد',
  BATTERY_INDICATOR: 'battery voltage indicator low power led مؤشر بطارية فولت',
  FUSE_GLASS: 'fuse overcurrent protection فيوز منصهر حماية',
};

export function getSearchableCatalogText(item: ComponentCatalogItem): string {
  const pinText = item.pins.map((p) => p.name).join(' ');
  const catAliases = CATEGORY_ALIASES[item.category] ?? '';
  const typeAliases = TYPE_ALIASES[item.type] ?? '';
  const extraRole = isIcComponent(item)
    ? 'ic integrated circuit chip شريحة'
    : isSensorComponent(item)
    ? 'sensor detector حساس مستشعر'
    : '';
  return [
    item.name,
    item.shortName,
    item.type,
    item.description,
    `${item.pinCount}p`,
    `${item.pinCount} pin`,
    item.placement,
    item.isDipIc ? 'dip' : '',
    catAliases,
    typeAliases,
    extraRole,
    pinText,
  ]
    .join(' ')
    .toLowerCase();
}

export function scoreCatalogQueryMatch(item: ComponentCatalogItem, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 1;

  const name = item.name.toLowerCase();
  const shortName = item.shortName.toLowerCase();
  const type = item.type.toLowerCase();
  const haystack = getSearchableCatalogText(item);

  for (const tok of tokens) {
    if (!haystack.includes(tok)) return 0;
  }

  let score = 10;
  if (shortName === q || type === q) score += 100;
  else if (shortName.startsWith(q) || name.startsWith(q) || type.startsWith(q)) score += 60;
  else if (name.includes(q) || shortName.includes(q)) score += 35;

  for (const tok of tokens) {
    if (shortName.includes(tok)) score += 15;
    if (name.includes(tok)) score += 10;
  }
  return score;
}

export function filterCatalogItems(params: {
  items: ComponentCatalogItem[];
  tab: CatalogPrimaryTab;
  icSub?: IcSubFilter;
  sensorSub?: SensorSubFilter;
  query: string;
  semanticScores?: Map<string, number> | null;
}): ComponentCatalogItem[] {
  const { items, tab, icSub = 'all', sensorSub = 'all', query, semanticScores } = params;
  const q = query.trim();

  const scored: Array<{ item: ComponentCatalogItem; score: number }> = [];
  for (const item of items) {
    if (!matchesPrimaryTab(item, tab, icSub, sensorSub)) continue;

    if (!q) {
      scored.push({ item, score: 1 });
      continue;
    }

    const localScore = scoreCatalogQueryMatch(item, q);
    const semScore = semanticScores?.get(item.type) ?? 0;
    if (localScore > 0 || semScore > 0) {
      scored.push({ item, score: localScore + semScore * 50 });
    }
  }

  if (q) {
    scored.sort((a, b) => b.score - a.score);
  }
  return scored.map((entry) => entry.item);
}

export function getPrimaryTabLabel(tab: CatalogTabDef, lang: 'en' | 'ar'): string {
  return lang === 'ar' ? tab.labelAr : tab.labelEn;
}
