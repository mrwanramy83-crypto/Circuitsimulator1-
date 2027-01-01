import type { StudioPage, StudioWorkspaceMode } from '../types/studio';
import { GUIDE_SEO_LIST } from './seoMeta';

export interface GuideStep {
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
}

export interface GuideArticle {
  slug: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  categoryAr: string;
  categoryEn: string;
  difficulty: 'beginner' | 'intermediate';
  readMinutes: number;
  lastmod: string;
  partsAr: string[];
  partsEn: string[];
  steps: GuideStep[];
  codeLabel?: string;
  codeSnippet?: string;
  tipAr: string;
  tipEn: string;
  faq: Array<{ qAr: string; aAr: string; qEn: string; aEn: string }>;
  launchLabelAr: string;
  launchLabelEn: string;
  launchPage: StudioPage;
  launchMode?: StudioWorkspaceMode;
  launchTemplateId?: string;
}

const seoBySlug = Object.fromEntries(GUIDE_SEO_LIST.map((g) => [g.slug, g]));

export const GUIDE_ARTICLES: GuideArticle[] = [
  {
    slug: 'arduino-uno-r3-beginner',
    titleAr: seoBySlug['arduino-uno-r3-beginner'].titleAr,
    titleEn: seoBySlug['arduino-uno-r3-beginner'].titleEn,
    summaryAr: seoBySlug['arduino-uno-r3-beginner'].descriptionAr,
    summaryEn: seoBySlug['arduino-uno-r3-beginner'].descriptionEn,
    categoryAr: 'أردوينو',
    categoryEn: 'Arduino',
    difficulty: 'beginner',
    readMinutes: 5,
    lastmod: '2026-12-29',
    partsAr: ['لوحة Arduino Uno R3', 'مصباح LED (5mm)', 'مقاومة 220Ω', 'محرك سيرفو SG90 ومقاومة متغيرة 10kΩ'],
    partsEn: ['Arduino Uno R3 board', '5mm LED', '220Ω resistor', 'SG90 servo & 10kΩ potentiometer'],
    steps: [
      {
        titleAr: 'تعرّف على مجموعات المنافذ',
        titleEn: 'Know the pin groups',
        bodyAr: 'المنافذ D0–D13 رقمية (والعلامة ~ تدعم PWM للتحكم في الإضاءة أو السرعة). المنافذ A0–A5 لقراءة الحساسات التماثلية، و5V/GND للطاقة.',
        bodyEn: 'Pins D0–D13 are digital (~ pins support PWM for brightness or speed). A0–A5 read analog sensors, and 5V/GND provide power.',
      },
      {
        titleAr: 'وصّل أول LED بأمان',
        titleEn: 'Wire your first LED safely',
        bodyAr: 'وصّل المنفذ D13 بمقاومة 220Ω ثم الطرف الطويل للـ LED (+)، وارجع بالطرف القصير (-) إلى منفذ GND.',
        bodyEn: 'Connect pin D13 to a 220Ω resistor, into the LED longer leg (+), and route the shorter leg (-) back to GND.',
      },
      {
        titleAr: 'اختبر كود الوميض والتشغيل',
        titleEn: 'Run your blink sketch',
        bodyAr: 'اضبط المنفذ كمخرج داخل setup()، ثم بدّل حالته بين HIGH وLOW داخل loop() مع تأخير زمني delay().',
        bodyEn: 'Set the pin as OUTPUT in setup(), then toggle HIGH and LOW inside loop() with delay().',
      },
    ],
    codeLabel: 'Arduino Blink (Uno R3)',
    codeSnippet: `const int LED_PIN = 13;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(500);
  digitalWrite(LED_PIN, LOW);
  delay(500);
}`,
    tipAr: 'لا توصّل محركات كبيرة أو أكثر من 20mA مباشرة بأحد منافذ Arduino؛ استخدم ترانزستور أو وحدة قيادة مناسبة.',
    tipEn: 'Never drive heavy motors or draw more than 20mA directly from a GPIO pin; use a driver or transistor.',
    faq: seoBySlug['arduino-uno-r3-beginner'].faq ?? [],
    launchLabelAr: 'افتح مختبر Arduino Uno 3D',
    launchLabelEn: 'Open Arduino Uno 3D Lab',
    launchPage: 'virtual-lab',
  },
  {
    slug: 'ne555-blinking-led',
    titleAr: seoBySlug['ne555-blinking-led'].titleAr,
    titleEn: seoBySlug['ne555-blinking-led'].titleEn,
    summaryAr: seoBySlug['ne555-blinking-led'].descriptionAr,
    summaryEn: seoBySlug['ne555-blinking-led'].descriptionEn,
    categoryAr: 'إلكترونيات تماثلية',
    categoryEn: 'Analog',
    difficulty: 'beginner',
    readMinutes: 6,
    lastmod: '2026-12-29',
    partsAr: ['آي سي مؤقت NE555', 'مقاومة 1kΩ و10kΩ', 'مكثف كيميائي 100µF', 'مقاومة 220Ω + LED ومصدر 5V'],
    partsEn: ['NE555 timer IC', '1kΩ & 10kΩ resistors', '100µF electrolytic capacitor', '220Ω resistor + LED + 5V rail'],
    steps: [
      {
        titleAr: 'ضبط التغذية الأساسية للأطراف',
        titleEn: 'Wire core power pins',
        bodyAr: 'ضع شريحة NE555 عبر الفاصل الأوسط للـ Breadboard، ثم وصّل الطرف 1 بالأرضي GND، والأطراف 4 و8 بخط +5V.',
        bodyEn: 'Straddle the center trench with NE555. Connect pin 1 to GND, and tie pins 4 & 8 to +5V.',
      },
      {
        titleAr: 'توصيل شبكة التوقيت (RC)',
        titleEn: 'Build the RC timing network',
        bodyAr: 'وصّل المقاومة R1 بين +5V والطرف 7، والمقاومة R2 بين الطرف 7 والطرفين 6 و2 معاً، ثم المكثف بين الطرف 2 وGND.',
        bodyEn: 'Connect R1 from +5V to pin 7, R2 from pin 7 to tied pins 6 & 2, and the capacitor from pin 2 to GND.',
      },
      {
        titleAr: 'توصيل خرج النبضات للـ LED',
        titleEn: 'Connect the output LED',
        bodyAr: 'يخرج التردد المربع من الطرف 3؛ وصّله بمقاومة 220Ω ثم الـ LED إلى الأرضي وشاهد الموجة على راسم الإشارة.',
        bodyEn: 'Pin 3 outputs the square wave; feed it through a 220Ω resistor and LED to GND, then inspect it on the oscilloscope.',
      },
    ],
    codeLabel: 'Frequency Formula',
    codeSnippet: `f ≈ 1.44 / ((R1 + 2 * R2) * C)
Example: R1 = 1kΩ, R2 = 10kΩ, C = 100µF
f ≈ 1.44 / (21000 * 0.0001) ≈ 0.68 Hz`,
    tipAr: 'تأكد من قطبية المكثف الكيميائي: الطرف الموجب ناحية الطرف 2 والسالب ناحية الأرضي GND.',
    tipEn: 'Double-check electrolytic capacitor polarity: positive leg to pin 2, negative leg to GND.',
    faq: seoBySlug['ne555-blinking-led'].faq ?? [],
    launchLabelAr: 'جرّب دائرة 555 داخل الاستوديو',
    launchLabelEn: 'Launch 555 in 3D Studio',
    launchPage: 'studio',
    launchMode: '3d',
    launchTemplateId: '555-blink',
  },
  {
    slug: 'esp32-robot-car-hcsr04',
    titleAr: seoBySlug['esp32-robot-car-hcsr04'].titleAr,
    titleEn: seoBySlug['esp32-robot-car-hcsr04'].titleEn,
    summaryAr: seoBySlug['esp32-robot-car-hcsr04'].descriptionAr,
    summaryEn: seoBySlug['esp32-robot-car-hcsr04'].descriptionEn,
    categoryAr: 'روبوتات وESP32',
    categoryEn: 'Robotics & ESP32',
    difficulty: 'intermediate',
    readMinutes: 7,
    lastmod: '2026-12-29',
    partsAr: ['متحكم ESP32', 'حساس HC-SR04', 'وحدة قيادة محركات L298N', 'موتورين TT مع بطارية 2×18650'],
    partsEn: ['ESP32 dev board', 'HC-SR04 ultrasonic sensor', 'L298N motor driver', '2× TT gear motors & 2×18650 pack'],
    steps: [
      {
        titleAr: 'ربط حساس المسافة بأمان',
        titleEn: 'Wire the ultrasonic sensor safely',
        bodyAr: 'وصّل VCC بـ 5V وGND بالأرضي المشترك. أرسل نبضة Trigger من ESP32 واستقبل Echo عبر مقسم جهد لحماية منفذ 3.3V.',
        bodyEn: 'Power VCC with 5V and share GND. Drive TRIG from ESP32 and read ECHO through a voltage divider to protect the 3.3V input.',
      },
      {
        titleAr: 'تحويل زمن الصدى إلى مسافة بالسنتيمتر',
        titleEn: 'Convert echo duration to centimeters',
        bodyAr: 'اقرأ زمن النبضة بـ pulseIn ثم اقسمه على 58 تقريباً (أو اضرب في 0.034/2) للحصول على المسافة الفعلية.',
        bodyEn: 'Measure echo duration with pulseIn and divide by ~58 (or multiply by 0.034/2) to compute distance in cm.',
      },
      {
        titleAr: 'برمجة منطق تفادي العوائق',
        titleEn: 'Implement obstacle avoidance',
        bodyAr: 'إذا كانت المسافة أكبر من 25 سم تقدّم للأمام؛ وإلا توقف لحظة ثم التفت لجهة خالية قبل المتابعة.',
        bodyEn: 'Drive forward while clearance exceeds 25 cm; otherwise pause, turn toward open space, and continue.',
      },
    ],
    codeLabel: 'ESP32 Distance Helper',
    codeSnippet: `float readDistanceCm(int trigPin, int echoPin) {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);
  long duration = pulseIn(echoPin, HIGH, 30000);
  return duration * 0.034f / 2.0f;
}`,
    tipAr: 'احرص دائماً على ربط أرضي (GND) بطارية المحركات مع أرضي لوحة ESP32 لتجنب القراءات العشوائية.',
    tipEn: 'Always connect the motor battery GND to ESP32 GND for stable reference signals.',
    faq: seoBySlug['esp32-robot-car-hcsr04'].faq ?? [],
    launchLabelAr: 'افتح سيارة ESP32 في الساحة 3D',
    launchLabelEn: 'Launch ESP32 Car in 3D Arena',
    launchPage: 'robotics',
  },
  {
    slug: 'digital-logic-gates-kl31001',
    titleAr: seoBySlug['digital-logic-gates-kl31001'].titleAr,
    titleEn: seoBySlug['digital-logic-gates-kl31001'].titleEn,
    summaryAr: seoBySlug['digital-logic-gates-kl31001'].descriptionAr,
    summaryEn: seoBySlug['digital-logic-gates-kl31001'].descriptionEn,
    categoryAr: 'منطق رقمي',
    categoryEn: 'Digital Logic',
    difficulty: 'beginner',
    readMinutes: 5,
    lastmod: '2026-12-29',
    partsAr: ['وحدة KL-31001 الافتراضية', 'بوابات 74LS08 / 74LS32 / 74LS04', 'أسلاك توصيل Patch Cords', 'مؤشرات LED وSwitches'],
    partsEn: ['Virtual KL-31001 trainer', '74LS08 / 74LS32 / 74LS04 gates', 'Patch cords', 'Data switches & LED indicators'],
    steps: [
      {
        titleAr: 'اختبر البوابات الأساسية أولاً',
        titleEn: 'Verify the core gates first',
        bodyAr: 'جرّب جميع احتمالات الإدخال (00، 01، 10، 11) لبوابات AND وOR وXOR وسجّل الخرج في جدول الحقيقة.',
        bodyEn: 'Test all input pairs (00, 01, 10, 11) on AND, OR, and XOR gates and record each output in the truth table.',
      },
      {
        titleAr: 'اربط دائرة الجامع النصفي (Half Adder)',
        titleEn: 'Wire a Half Adder',
        bodyAr: 'المجموع Sum = A XOR B، والحمل Carry = A AND B. هذه الخطوة أساس كل دوائر الجمع داخل المعالجات.',
        bodyEn: 'Sum = A XOR B and Carry = A AND B. This pairing forms the foundation of binary arithmetic in CPUs.',
      },
      {
        titleAr: 'راقب مخطط التوقيت (Timing Diagram)',
        titleEn: 'Read the timing diagram',
        bodyAr: 'بدّل المفاتيح بالتتابع وراقب لحظة تغيّر كل موجة رقمية للتأكد من غياب أي تأخير أو توصيل معكوس.',
        bodyEn: 'Toggle switches sequentially and verify each rising/falling edge matches the expected logic equation.',
      },
    ],
    tipAr: 'عند اختبار شرائح عائلة 74LS فعلياً، لا تنسَ توصيل VCC (+5V) وGND لكل شريحة قبل قراءة أي خرج.',
    tipEn: 'When building with real 74LS ICs, always power VCC (+5V) and GND on every chip before probing outputs.',
    faq: seoBySlug['digital-logic-gates-kl31001'].faq ?? [],
    launchLabelAr: 'افتح مختبر البوابات KL-31001',
    launchLabelEn: 'Open KL-31001 Logic Lab',
    launchPage: 'kl31001',
  },
  {
    slug: 'breadboard-basics-led-safety',
    titleAr: seoBySlug['breadboard-basics-led-safety'].titleAr,
    titleEn: seoBySlug['breadboard-basics-led-safety'].titleEn,
    summaryAr: seoBySlug['breadboard-basics-led-safety'].descriptionAr,
    summaryEn: seoBySlug['breadboard-basics-led-safety'].descriptionEn,
    categoryAr: 'أساسيات',
    categoryEn: 'Fundamentals',
    difficulty: 'beginner',
    readMinutes: 4,
    lastmod: '2026-12-29',
    partsAr: ['لوحة تجارب Breadboard 400/830', 'مصباح LED', 'مقاومة 220Ω–330Ω', 'أسلاك Jumper ملونة'],
    partsEn: ['400/830 tie-point breadboard', 'LED', '220Ω–330Ω resistor', 'Color-coded jumper wires'],
    steps: [
      {
        titleAr: 'افهم خريطة الثقوب الداخلية',
        titleEn: 'Learn the internal hole map',
        bodyAr: 'صفوف المنتصف (A–E وF–J) متصلة أفقياً بـ 5 ثقوب لكل جانب مع فاصل أوسط. أما خطوط الطاقة (+/-) فمتصلة طولياً.',
        bodyEn: 'Middle rows (A–E and F–J) connect in 5-hole groups split by the trench, while +/- power rails run vertically.',
      },
      {
        titleAr: 'اختر ألوان الأسلاك بوضوح',
        titleEn: 'Color-code your wiring',
        bodyAr: 'اجعل الأحمر دائماً لـ VCC الموجب والأسود/الأزرق للأرضي GND، وأي لون آخر للإشارات لتسهل مراجعة الأخطاء.',
        bodyEn: 'Keep red for positive rails, black/dark blue for GND, and distinct colors for signals to debug fast.',
      },
      {
        titleAr: 'راجع القطبية والمقاومة قبل التشغيل',
        titleEn: 'Check polarity and resistance first',
        bodyAr: 'تأكد من أن الـ LED على التوالي مع مقاومة واقية وأنه لا يوجد أي سلك يربط + مباشرة بـ -.',
        bodyEn: 'Confirm the LED is in series with a resistor and no wire directly shorts + to -.',
      },
    ],
    tipAr: 'إذا لم يضئ الـ LED في المحاكاة أو الواقع، جرّب عكس طرفيه أولاً ثم راجع توصيل خط الأرضي.',
    tipEn: 'If an LED stays dark, check its orientation first, then verify continuity back to GND.',
    faq: seoBySlug['breadboard-basics-led-safety'].faq ?? [],
    launchLabelAr: 'افتح درس الـ LED التفاعلي 3D',
    launchLabelEn: 'Open 3D LED Lesson',
    launchPage: 'interactive-lab',
  },
  {
    slug: 'pcb-2layer-design-gerber',
    titleAr: seoBySlug['pcb-2layer-design-gerber'].titleAr,
    titleEn: seoBySlug['pcb-2layer-design-gerber'].titleEn,
    summaryAr: seoBySlug['pcb-2layer-design-gerber'].descriptionAr,
    summaryEn: seoBySlug['pcb-2layer-design-gerber'].descriptionEn,
    categoryAr: 'تصميم PCB',
    categoryEn: 'PCB Design',
    difficulty: 'intermediate',
    readMinutes: 6,
    lastmod: '2026-12-29',
    partsAr: ['مخطط دائرة مختبَر بدون أخطاء ERC', 'مسارات نحاس Top/Bottom', 'طبقة Ground Pour', 'ملفات تصنيع Gerber'],
    partsEn: ['ERC-clean circuit schematic', 'Top/Bottom copper layers', 'Ground pour polygon', 'Gerber export package'],
    steps: [
      {
        titleAr: 'رتّب المكونات حسب تدفق الإشارة',
        titleEn: 'Place parts by signal flow',
        bodyAr: 'ضع مصدر الطاقة والمنظم في طرف، المتحكم في الوسط، والمداخل/المخارج عند الحواف لتقليل طول المسارات.',
        bodyEn: 'Group power at one edge, the MCU in the center, and connectors around the perimeter to shorten traces.',
      },
      {
        titleAr: 'مرّر المسارات وتجنّب الزوايا الحادة',
        titleEn: 'Route cleanly without sharp corners',
        bodyAr: 'استخدم زوايا 45°، واجعل مسارات الطاقة أعرض من مسارات الإشارات لتتحمل التيار دون هبوط جهد.',
        bodyEn: 'Use 45° bends and widen power traces compared to signal traces to minimize voltage drop.',
      },
      {
        titleAr: 'أضف Ground Pour وتحقق من التصدير',
        titleEn: 'Add ground pour and verify Gerbers',
        bodyAr: 'صب النحاس الأرضي في الطبقة السفلية لتقليل الضوضاء ثم راجع طبقة الطباعة Silkscreen قبل تصدير ملفات Gerber.',
        bodyEn: 'Fill the bottom layer with a ground pour to cut noise and inspect silkscreen labels before exporting Gerbers.',
      },
    ],
    tipAr: 'دائماً ابدأ باختبار دائرتك عملياً على Breadboard 3D والتأكد من عدم وجود قصر أو خطأ توصيل قبل التحويل إلى PCB.',
    tipEn: 'Always validate your circuit on the 3D breadboard with zero ERC errors before switching to PCB layout.',
    faq: seoBySlug['pcb-2layer-design-gerber'].faq ?? [],
    launchLabelAr: 'افتح وضع PCB CAD في الاستوديو',
    launchLabelEn: 'Open PCB CAD in Studio',
    launchPage: 'studio',
    launchMode: 'pcb',
  },
];
