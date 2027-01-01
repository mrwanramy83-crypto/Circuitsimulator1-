export type SeoPageId =
  | 'home'
  | 'studio'
  | 'builder'
  | 'projects'
  | 'templates'
  | 'robotics'
  | 'kl31001'
  | 'interactive-lab'
  | 'virtual-lab'
  | 'guides';

export interface SeoEntry {
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  keywords: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

export interface GuideSeoSpec {
  slug: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  categoryAr: string;
  categoryEn: string;
  lastmod: string;
  faq?: Array<{ qAr: string; aAr: string; qEn: string; aEn: string }>;
}

export const SEO_SITE_NAME_AR = 'مارو لاب — Maro Lab';
export const SEO_SITE_NAME_EN = 'Maro Lab — مارو لاب';
export const SEO_DEFAULT_IMAGE = '/pwa-512x512.png';

export const PAGE_SEO_MAP: Record<SeoPageId, SeoEntry> = {
  home: {
    titleAr: 'مارو لاب — مختبر إلكترونيات وأردوينو وروبوتكس 3D',
    titleEn: 'Maro Lab — 3D Electronics, Arduino & Robotics Simulator',
    descriptionAr:
      'صمّم وجرّب دوائر Breadboard وArduino وESP32 وPCB ثلاثية الأبعاد مع راسم إشارة ومهام تفاعلية بالعربية والإنجليزية داخل مارو لاب.',
    descriptionEn:
      'Design and simulate 3D breadboard, Arduino, ESP32, and PCB circuits with a live oscilloscope and guided labs in Maro Lab.',
    keywords: 'مارو لاب, Maro Lab, محاكي إلكترونيات, أردوينو اونلاين, ESP32, Breadboard 3D, Arduino simulator, PCB CAD',
    changefreq: 'weekly',
    priority: '1.0',
  },
  studio: {
    titleAr: 'الاستوديو ثلاثي الأبعاد للدوائر والـ PCB | مارو لاب',
    titleEn: '3D Circuit & 2-Layer PCB Studio | Maro Lab',
    descriptionAr:
      'ابنِ دوائرك على لوحة التجارب 3D أو 2D، اختبر الإشارات براسم الذبذبات والملتيميتر، والحم المكونات وصمّم PCB ثنائية الطبقة.',
    descriptionEn:
      'Build circuits on 3D/2D breadboards, probe live waveforms with an oscilloscope and multimeter, solder parts, and design 2-layer PCBs.',
    keywords: 'Breadboard 3D, محاكي دوائر كهربائية, PCB designer, oscilloscope, multimeter, soldering simulator',
    changefreq: 'weekly',
    priority: '0.9',
  },
  'virtual-lab': {
    titleAr: 'مختبر Arduino Uno R3 التفاعلي 3D | مارو لاب',
    titleEn: 'Virtual Arduino Uno R3 3D Lab | Maro Lab',
    descriptionAr:
      'تعلّم لوحة Arduino Uno R3 وتعرّف على المنافذ والمكونات، حل تحديات التجميع وركّب دائرة السيرفو والمقاومة المتغيرة ثلاثية الأبعاد.',
    descriptionEn:
      'Explore Arduino Uno R3 pins, pass interactive quizzes, assemble components, and build a servo-potentiometer circuit in 3D.',
    keywords: 'Arduino Uno R3, تعليم أردوينو, مختبر أردوينو 3D, Arduino pins, servo motor tutorial',
    changefreq: 'weekly',
    priority: '0.9',
  },
  'interactive-lab': {
    titleAr: 'درس الـ LED التفاعلي 3D وتدفق التيار | مارو لاب',
    titleEn: 'Interactive 3D LED Circuit & Current Flow Lesson | Maro Lab',
    descriptionAr:
      'افهم أساسيات التيار والمقاومة والمفتاح الكهربائي عبر تجربة LED ثلاثية الأبعاد تفاعلية مع محاكاة حية لاتجاه التيار.',
    descriptionEn:
      'Learn voltage, resistance, switches, and current flow through an interactive 3D LED circuit simulation.',
    keywords: 'دائرة LED, تعليم كهرباء, قانون أوم, resistance calculator, breadboard LED lesson',
    changefreq: 'monthly',
    priority: '0.8',
  },
  kl31001: {
    titleAr: 'مختبر البوابات المنطقية الرقمية KL-31001 | مارو لاب',
    titleEn: 'KL-31001 Digital Logic Lab Simulator | Maro Lab',
    descriptionAr:
      'طبّق تجارب البوابات المنطقية AND وOR وNOT وHalf/Full Adder وجدول الحقيقة ومخطط التوقيت الرقمي على جهاز KL-31001 الافتراضي.',
    descriptionEn:
      'Practice AND, OR, NOT gates, truth tables, adders, and digital timing diagrams on the virtual KL-31001 logic trainer.',
    keywords: 'KL-31001, بوابات منطقية, جدول الحقيقة, digital logic lab, truth table simulator',
    changefreq: 'monthly',
    priority: '0.8',
  },
  robotics: {
    titleAr: 'مختبر الروبوتات والساحة الفيزيائية 3D وسيارة ESP32 | مارو لاب',
    titleEn: 'Robotics, ESP32 Car & 3D Arena | Maro Lab',
    descriptionAr:
      'اختبر سيارة روبوت ESP32 وحساس HC-SR04، تفادي الحواجز، الكود المباشر، الاختبارات، PID وIK داخل الساحة ثلاثية الأبعاد.',
    descriptionEn:
      'Test the 3D ESP32 robot car with HC-SR04 raycasting, obstacle avoidance, live code, diagnostics, PID, and IK inside the Arena.',
    keywords: 'robotics simulator, ESP32 robot car, HC-SR04, PID controller, inverse kinematics, محاكي روبوتات, 3D arena',
    changefreq: 'weekly',
    priority: '0.9',
  },
  builder: {
    titleAr: 'منشئ الأجهزة والـ Blueprint الإلكتروني | مارو لاب',
    titleEn: 'Hardware Blueprint & System Builder | Maro Lab',
    descriptionAr:
      'حوّل فكرة مشروعك إلى مخطط معماري كامل وقائمة مكونات BOM وتوصيلات جاهزة للنقل المباشر إلى استوديو المحاكاة.',
    descriptionEn:
      'Turn project ideas into structured hardware blueprints, wiring plans, and BOM lists ready for 3D simulation.',
    keywords: 'hardware builder, BOM generator, مخطط مشروع الكترونيات, تصميم دوائر',
    changefreq: 'weekly',
    priority: '0.8',
  },
  projects: {
    titleAr: 'المشاريع والقوالب الجاهزة للدوائر | مارو لاب',
    titleEn: 'Circuit Projects & Starter Templates | Maro Lab',
    descriptionAr:
      'استعرض مشاريعك المحفوظة ومجموعات Arduino الجاهزة وقوالب الدوائر الرقمية والتماثلية وافتح أي مشروع في الاستوديو بنقرة واحدة.',
    descriptionEn:
      'Browse saved projects, Arduino kit bundles, and analog or digital starter templates and launch them in 1 click.',
    keywords: 'مشاريع أردوينو جاهزة, Arduino templates, circuit projects, قوالب دوائر إلكترونية',
    changefreq: 'weekly',
    priority: '0.8',
  },
  templates: {
    titleAr: 'قوالب دوائر Arduino وNE555 الجاهزة | مارو لاب',
    titleEn: 'Ready Arduino & NE555 Circuit Templates | Maro Lab',
    descriptionAr:
      'حمّل قوالب عملية لمؤقت 555 والعداد الرقمي وبوابات المنطق وحساسات Arduino وابدأ التعديل والاختبار فوراً.',
    descriptionEn:
      'Load ready-made NE555 timer, digital counter, logic gate, and Arduino sensor templates and start simulating instantly.',
    keywords: 'NE555 template, قوالب دوائر, Arduino starter projects, digital counter circuit',
    changefreq: 'weekly',
    priority: '0.8',
  },
  guides: {
    titleAr: 'أدلة تعليم الإلكترونيات وArduino وESP32 | مارو لاب',
    titleEn: 'Arduino, ESP32 & Electronics Guides | Maro Lab',
    descriptionAr:
      'شروحات عملية مبسّطة بالعربية والإنجليزية: Arduino Uno R3 ومؤقت NE555 وسيارة ESP32 والبوابات المنطقية وتصميم PCB مع تطبيق مباشر.',
    descriptionEn:
      'Practical Arabic & English guides for Arduino Uno R3, NE555 timers, ESP32 robot cars, logic gates, and 2-layer PCB design.',
    keywords: 'تعليم أردوينو للمبتدئين, شرح ESP32, شرح مؤقت 555, شرح Breadboard, Arduino tutorial Arabic',
    changefreq: 'weekly',
    priority: '0.95',
  },
};

export const GUIDE_SEO_LIST: GuideSeoSpec[] = [
  {
    slug: 'arduino-uno-r3-beginner',
    titleAr: 'دليل Arduino Uno R3 للمبتدئين: المنافذ وأول دائرة 3D',
    titleEn: 'Arduino Uno R3 Beginner Guide: Pins & First 3D Circuit',
    descriptionAr:
      'تعلّم وظائف منافذ Arduino Uno R3 الرقمية والتماثلية وPWM، وكيف توصّل LED وسيرفو بأمان مع كود عملي وتجربة تفاعلية ثلاثية الأبعاد.',
    descriptionEn:
      'Learn Arduino Uno R3 digital, analog, and PWM pins, safe LED and servo wiring, working code, and launch an interactive 3D lab.',
    categoryAr: 'أردوينو',
    categoryEn: 'Arduino',
    lastmod: '2026-12-29',
    faq: [
      {
        qAr: 'ما الجهد الآمن لتشغيل Arduino Uno R3؟',
        aAr: 'التغذية عبر USB هي 5V مباشرة، أو 7–12V عبر مدخل VIN أو مقبس الطاقة المستدير.',
        qEn: 'What is the safe power voltage for Arduino Uno R3?',
        aEn: 'Use 5V directly via USB, or 7–12V through VIN or the barrel jack.',
      },
      {
        qAr: 'ما الفرق بين المنافذ الرقمية والتماثلية؟',
        aAr: 'المنافذ الرقمية تقرأ وتخرج HIGH/LOW (0 أو 5V)، بينما التماثلية A0–A5 تقرأ جهداً متغيراً من 0 إلى 5V بدقة 10-bit.',
        qEn: 'What is the difference between digital and analog pins?',
        aEn: 'Digital pins handle HIGH/LOW states (0/5V), while analog pins A0–A5 read variable voltages with 10-bit resolution.',
      },
    ],
  },
  {
    slug: 'ne555-blinking-led',
    titleAr: 'شرح دائرة وميض LED بمؤقت NE555 خطوة بخطوة',
    titleEn: 'NE555 Astable Blinking LED Circuit Step by Step',
    descriptionAr:
      'افهم أطراف مؤقت NE555 وحساب تردد الوميض بالمقاومات والمكثف، وتجنب احتراق الـ LED ثم طبّق الدائرة فوراً في الاستوديو ثلاثي الأبعاد.',
    descriptionEn:
      'Understand NE555 pins, calculate blinking frequency with resistors and capacitors, protect the LED, and simulate it live in 3D.',
    categoryAr: 'إلكترونيات تماثلية',
    categoryEn: 'Analog',
    lastmod: '2026-12-29',
    faq: [
      {
        qAr: 'لماذا نضع مقاومة مع الـ LED في دائرة 555؟',
        aAr: 'المقاومة (عادة 220Ω–330Ω) تحدد التيار المار في الـ LED وتحميه من التلف الفوري عند ارتفاع الجهد.',
        qEn: 'Why is a series resistor required with the LED?',
        aEn: 'A 220Ω–330Ω resistor limits current to prevent burning out the LED.',
      },
    ],
  },
  {
    slug: 'esp32-robot-car-hcsr04',
    titleAr: 'دليل سيارة الروبوت ESP32 وحساس المسافة HC-SR04',
    titleEn: 'ESP32 Obstacle-Avoiding Robot Car with HC-SR04',
    descriptionAr:
      'تعلّم ربط حساس الموجات فوق الصوتية HC-SR04 مع ESP32 وتفادي العوائق برمجياً وتحديد جهد التغذية الصحيح مع محاكاة 3D كاملة.',
    descriptionEn:
      'Wire an HC-SR04 ultrasonic sensor to ESP32, program autonomous obstacle avoidance, handle logic levels safely, and test it in 3D.',
    categoryAr: 'روبوتات وESP32',
    categoryEn: 'Robotics & ESP32',
    lastmod: '2026-12-29',
    faq: [
      {
        qAr: 'هل يمكن توصيل طرف ECHO من HC-SR04 مباشرة بـ ESP32؟',
        aAr: 'يُفضّل استخدام مقسم جهد لأن طرف ECHO يُخرج 5V بينما منافذ ESP32 تتحمل 3.3V فقط.',
        qEn: 'Can HC-SR04 ECHO connect directly to ESP32?',
        aEn: 'Use a voltage divider because ECHO outputs 5V while ESP32 GPIOs are 3.3V logic.',
      },
    ],
  },
  {
    slug: 'digital-logic-gates-kl31001',
    titleAr: 'شرح البوابات المنطقية وجدول الحقيقة (KL-31001)',
    titleEn: 'Digital Logic Gates & Truth Tables Guide (KL-31001)',
    descriptionAr:
      'مرجع عملي لفهم بوابات AND وOR وNOT وXOR والجامع النصفي والكامل واختبار جداول الحقيقة ومخططات التوقيت في المختبر الرقمي.',
    descriptionEn:
      'A practical guide to AND, OR, NOT, XOR gates, half/full adders, truth tables, and timing diagrams in the virtual logic lab.',
    categoryAr: 'منطق رقمي',
    categoryEn: 'Digital Logic',
    lastmod: '2026-12-29',
    faq: [
      {
        qAr: 'متى يكون خرج بوابة AND مساوياً لـ 1؟',
        aAr: 'فقط عندما تكون جميع مداخلها تساوي 1 في نفس الوقت.',
        qEn: 'When does an AND gate output 1?',
        aEn: 'Only when all of its inputs are HIGH (1) simultaneously.',
      },
    ],
  },
  {
    slug: 'breadboard-basics-led-safety',
    titleAr: 'دليل لوحة التجارب Breadboard وتجنب الأخطاء الشائعة',
    titleEn: 'Breadboard Basics & Safe LED Wiring Guide',
    descriptionAr:
      'كيف تقرأ توصيلات الصفوف الداخلية وخطوط التغذية في الـ Breadboard، وكيف تتجنب القصر الكهربائي وتركّب الـ LED بالقطبية الصحيحة.',
    descriptionEn:
      'Understand internal breadboard rail connections, avoid short circuits, identify LED polarity, and debug wiring fast.',
    categoryAr: 'أساسيات',
    categoryEn: 'Fundamentals',
    lastmod: '2026-12-29',
    faq: [
      {
        qAr: 'كيف أميز بين الطرف الموجب والسالب للـ LED؟',
        aAr: 'الطرف الأطول هو الأنود (+) والطرف الأقصر بجوار الحافة المسطحة هو الكاثود (-).',
        qEn: 'How do I tell LED positive and negative legs apart?',
        aEn: 'The longer leg is the anode (+) and the shorter leg next to the flat edge is the cathode (-).',
      },
    ],
  },
  {
    slug: 'pcb-2layer-design-gerber',
    titleAr: 'دليل تصميم PCB ثنائية الطبقة وتصدير ملفات Gerber',
    titleEn: '2-Layer PCB Design & Gerber Export Essentials',
    descriptionAr:
      'خطوات عملية لتنظيم المكونات على لوحة مطبوعة ثنائية الطبقة، وتمرير المسارات وصب الأرضي GND وتجهيز ملفات التصنيع Gerber.',
    descriptionEn:
      'Practical rules for placing parts on a 2-layer PCB, routing clean traces, adding a ground pour, and preparing Gerber outputs.',
    categoryAr: 'تصميم PCB',
    categoryEn: 'PCB Design',
    lastmod: '2026-12-29',
    faq: [
      {
        qAr: 'ما فائدة طبقة الأرضي (Ground Pour) في الـ PCB؟',
        aAr: 'تقلل الضوضاء الكهرومغناطيسية، تحسّن جودة الإشارة وتسهّل التوصيل الأرضي لجميع المكونات.',
        qEn: 'Why add a ground pour on a 2-layer PCB?',
        aEn: 'It lowers noise, improves signal integrity, and simplifies ground return paths.',
      },
    ],
  },
];

export function isValidSeoPage(value: string | null | undefined): value is SeoPageId {
  return Boolean(value && value in PAGE_SEO_MAP);
}

export function resolvePageSeo(
  page: string | null | undefined,
  guideSlug?: string | null,
  lang: 'ar' | 'en' = 'ar'
): {
  page: SeoPageId;
  guide: GuideSeoSpec | null;
  title: string;
  description: string;
  keywords: string;
  canonicalPath: string;
} {
  const safePage: SeoPageId = isValidSeoPage(page) ? page : 'home';
  const safeGuide =
    safePage === 'guides' && guideSlug
      ? GUIDE_SEO_LIST.find((g) => g.slug === guideSlug) ?? null
      : null;

  if (safeGuide) {
    return {
      page: safePage,
      guide: safeGuide,
      title: lang === 'ar' ? `${safeGuide.titleAr} | مارو لاب` : `${safeGuide.titleEn} | Maro Lab`,
      description: lang === 'ar' ? safeGuide.descriptionAr : safeGuide.descriptionEn,
      keywords: `${safeGuide.categoryAr}, ${safeGuide.categoryEn}, مارو لاب, Maro Lab`,
      canonicalPath: `/?page=guides&guide=${encodeURIComponent(safeGuide.slug)}`,
    };
  }

  const entry = PAGE_SEO_MAP[safePage];
  return {
    page: safePage,
    guide: null,
    title: lang === 'ar' ? entry.titleAr : entry.titleEn,
    description: lang === 'ar' ? entry.descriptionAr : entry.descriptionEn,
    keywords: entry.keywords,
    canonicalPath: safePage === 'home' ? '/' : `/?page=${encodeURIComponent(safePage)}`,
  };
}

export function buildJsonLd(
  page: string | null | undefined,
  guideSlug: string | null | undefined,
  lang: 'ar' | 'en',
  origin: string
): Record<string, unknown> {
  const resolved = resolvePageSeo(page, guideSlug, lang);
  const cleanOrigin = origin.replace(/\/+$/, '');
  const url = `${cleanOrigin}${resolved.canonicalPath}`;

  if (resolved.guide) {
    const graph: Record<string, unknown>[] = [
      {
        '@type': 'TechArticle',
        headline: lang === 'ar' ? resolved.guide.titleAr : resolved.guide.titleEn,
        description: resolved.description,
        inLanguage: lang,
        dateModified: resolved.guide.lastmod,
        mainEntityOfPage: url,
        author: { '@type': 'Organization', name: 'Maro Lab' },
        publisher: {
          '@type': 'Organization',
          name: 'Maro Lab',
          logo: { '@type': 'ImageObject', url: `${cleanOrigin}/pwa-512x512.png` },
        },
        image: `${cleanOrigin}${SEO_DEFAULT_IMAGE}`,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: lang === 'ar' ? 'مارو لاب' : 'Maro Lab', item: `${cleanOrigin}/` },
          { '@type': 'ListItem', position: 2, name: lang === 'ar' ? 'الأدلة التعليمية' : 'Guides', item: `${cleanOrigin}/?page=guides` },
          { '@type': 'ListItem', position: 3, name: lang === 'ar' ? resolved.guide.titleAr : resolved.guide.titleEn, item: url },
        ],
      },
    ];
    if (resolved.guide.faq && resolved.guide.faq.length > 0) {
      graph.push({
        '@type': 'FAQPage',
        mainEntity: resolved.guide.faq.map((item) => ({
          '@type': 'Question',
          name: lang === 'ar' ? item.qAr : item.qEn,
          acceptedAnswer: {
            '@type': 'Answer',
            text: lang === 'ar' ? item.aAr : item.aEn,
          },
        })),
      });
    }
    return { '@context': 'https://schema.org', '@graph': graph };
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: 'Maro Lab — مارو لاب',
        alternateName: ['مارو لاب', 'Maro Lab', 'ProtoLab Circuit Studio'],
        url,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'All',
        inLanguage: ['ar', 'en'],
        description: resolved.description,
        image: `${cleanOrigin}${SEO_DEFAULT_IMAGE}`,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
      {
        '@type': 'Organization',
        name: 'Maro Lab — مارو لاب',
        url: `${cleanOrigin}/`,
        logo: `${cleanOrigin}/pwa-512x512.png`,
      },
    ],
  };
}
