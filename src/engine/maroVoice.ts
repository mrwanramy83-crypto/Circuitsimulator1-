/**
 * Maro Voice Engine & Installable Voice Language Packs.
 *
 * Uses the real Web Speech API (`window.speechSynthesis`) paired with:
 * - Installable/manageable language packs persisted in `localStorage`
 * - Egyptian colloquial pronunciation normalization (technical terms, pauses, diacritics)
 * - Smart voice ranking (prefers native Neural/Google/Microsoft Egyptian voices)
 * - Configurable speaking rate, pitch, and explicit voice override
 */

export type VoicePackId = 'ar-EG-masri' | 'ar-SA-fusha' | 'en-US' | 'en-GB' | 'fr-FR';

export interface VoicePackSpec {
  id: VoicePackId;
  code: string;
  flag: string;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  langPrefix: string; // e.g. 'ar-eg', 'ar-sa', 'en-us'
  fallbackLangPrefix: string; // e.g. 'ar', 'en', 'fr'
  defaultRate: number;
  defaultPitch: number;
  sampleAr: string;
  sampleEn: string;
  approxKb: number;
}

export const VOICE_PACK_CATALOG: VoicePackSpec[] = [
  {
    id: 'ar-EG-masri',
    code: 'ar-EG',
    flag: '🇪🇬',
    nameAr: 'المصرية (عامية مصرية)',
    nameEn: 'Egyptian Arabic (Masri)',
    descAr: 'نطق مصري دافئ مع قاموس مصطلحات الإلكترونيات بالعامية المصرية وتوقيت نبرة طبيعي.',
    descEn: 'Warm Egyptian phrasing with phonetic electronics terms and natural pacing.',
    langPrefix: 'ar-eg',
    fallbackLangPrefix: 'ar',
    defaultRate: 0.96,
    defaultPitch: 1.05,
    sampleAr: 'أهلاً بيك يا هندسة! أنا مارو، جاهز نركّب أحلى دايرة على البريدبورد سوا؟ يلا بينا!',
    sampleEn: 'Ahlan ya handasa! Ana Maro, ready to build a circuit on the breadboard together?',
    approxKb: 140,
  },
  {
    id: 'ar-SA-fusha',
    code: 'ar-SA',
    flag: '🇸🇦',
    nameAr: 'العربية الفصحى التعليمية',
    nameEn: 'Modern Standard Arabic',
    descAr: 'نطق عربي فصيح واضح مناسب للشرح الأكاديمي والمختبرات التعليمية.',
    descEn: 'Clear educational Arabic pronunciation ideal for lab lessons.',
    langPrefix: 'ar-sa',
    fallbackLangPrefix: 'ar',
    defaultRate: 0.94,
    defaultPitch: 1.0,
    sampleAr: 'مرحباً بك في مختبر مارو لاب. سأساعدك خطوة بخطوة في بناء الدائرة واختبارها بدقة.',
    sampleEn: 'Welcome to Maro Lab. I will guide you step by step.',
    approxKb: 120,
  },
  {
    id: 'en-US',
    code: 'en-US',
    flag: '🇺🇸',
    nameAr: 'الإنجليزية (الأمريكية)',
    nameEn: 'English (US)',
    descAr: 'صوت إنجليزي واضح للمصطلحات الهندسية والمشاريع العالمية.',
    descEn: 'Crisp US English voice tuned for electronics and logic labs.',
    langPrefix: 'en-us',
    fallbackLangPrefix: 'en',
    defaultRate: 1.0,
    defaultPitch: 1.02,
    sampleAr: 'Hey builder! I am Maro. Let us wire this breadboard and test every signal live.',
    sampleEn: 'Hey builder! I am Maro. Let us wire this breadboard and test every signal live.',
    approxKb: 95,
  },
  {
    id: 'en-GB',
    code: 'en-GB',
    flag: '🇬🇧',
    nameAr: 'الإنجليزية (البريطانية)',
    nameEn: 'English (UK)',
    descAr: 'لهجة بريطانية هادئة ومناسبة للشروحات التفصيلية.',
    descEn: 'Calm British English accent suited for detailed walkthroughs.',
    langPrefix: 'en-gb',
    fallbackLangPrefix: 'en',
    defaultRate: 0.97,
    defaultPitch: 1.01,
    sampleAr: 'Hello engineer! Everything on the bench is ready whenever you would like to begin.',
    sampleEn: 'Hello engineer! Everything on the bench is ready whenever you would like to begin.',
    approxKb: 95,
  },
  {
    id: 'fr-FR',
    code: 'fr-FR',
    flag: '🇫🇷',
    nameAr: 'الفرنسية (Français)',
    nameEn: 'French (Français)',
    descAr: 'حزمة صوتية باللغة الفرنسية للتفاعل مع المصطلحات والترحيبات.',
    descEn: 'French voice pack for greetings and guided cues.',
    langPrefix: 'fr-fr',
    fallbackLangPrefix: 'fr',
    defaultRate: 0.98,
    defaultPitch: 1.0,
    sampleAr: 'Salut ingénieur ! Je suis Maro, prêt pour notre circuit électronique.',
    sampleEn: 'Salut ingénieur ! Je suis Maro, prêt pour notre circuit électronique.',
    approxKb: 105,
  },
];

const INSTALLED_PACKS_KEY = 'maro_installed_voice_packs_v1';
const VOICE_DICT_PREFIX = 'maro_voice_dict_';

/** Default installed pack so voice always works immediately out of the box. */
export function loadInstalledVoicePacks(): VoicePackId[] {
  if (typeof window === 'undefined') return ['ar-EG-masri', 'en-US'];
  try {
    const raw = window.localStorage.getItem(INSTALLED_PACKS_KEY);
    if (!raw) return ['ar-EG-masri', 'en-US'];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter((id): id is VoicePackId =>
        VOICE_PACK_CATALOG.some((p) => p.id === id)
      );
      if (valid.length > 0) return valid;
    }
  } catch {
    // ignore storage errors
  }
  return ['ar-EG-masri', 'en-US'];
}

export function saveInstalledVoicePacks(ids: VoicePackId[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(INSTALLED_PACKS_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore quota errors
  }
}

export function getVoicePackSpec(id: string | undefined): VoicePackSpec {
  return VOICE_PACK_CATALOG.find((p) => p.id === id) ?? VOICE_PACK_CATALOG[0];
}

/**
 * Egyptian pronunciation lexicon: transforms stiff technical acronyms/words and
 * formal Arabic connectors into smooth, natural Egyptian-spoken Arabic.
 */
const EGYPTIAN_TECH_MAP: Array<[RegExp, string]> = [
  [/\bBreadboard\b/gi, 'البْريد بُورد'],
  [/\bShort Circuit\b/gi, 'شُورت سِيرْكِت'],
  [/\bTruth Table\b/gi, 'جَدْوَل الحَقِيقَة'],
  [/\bSerial Monitor\b/gi, 'سِيرْيَال مُونِيتُور'],
  [/\bFlip-Flops?\b/gi, 'فْلِب فْلُوب'],
  [/\bOscilloscope\b/gi, 'أوسيلوسكوب'],
  [/\bSoldering\b/gi, 'اللِّحَام'],
  [/\bSolder Bridges?\b/gi, 'جِسْر قَصْدِير'],
  [/\bArduino\b/gi, 'أرْدُوينُو'],
  [/\bProteus\b/gi, 'بْرُوتْيُوس'],
  [/\bKL-31001\b/gi, 'كيه إل واحد وتلاتين ألف وواحد'],
  [/\bCommon GND\b/gi, 'أرضي مشترك'],
  [/\bGND\b/gi, 'جي إن دي'],
  [/\bVCC\b/gi, 'في سي سي'],
  [/\bPWM\b/gi, 'بي دبليو إم'],
  [/\bMCAD\b/gi, 'إم كاد'],
  [/\bSTL\b/gi, 'إس تي إل'],
  [/\bLED\b/gi, 'لِيد'],
  [/\bICs?\b/gi, 'آي سي'],
  [/\bPins?\b/gi, 'بِن'],
  [/\bPads?\b/gi, 'بَاد'],
  [/\bFloating\b/gi, 'عايم'],
  [/\bLogic Probe\b/gi, 'لوجيك بروب'],
  [/\bPulser\b/gi, 'بَالسَر'],
  [/\b3D\b/g, 'ثري دي'],
  [/\b2D\b/g, 'تو دي'],
  [/\bAI\b/g, 'الذكاء الاصطناعي'],
  [/\bXP\b/g, 'إكس بي'],
  [/\bC\+\+\b/g, 'سي بلس بلس'],
  [/\b5V\b/gi, 'خمسة فولت'],
  [/\b9V\b/gi, 'تسعة فولت'],
  [/\b3\.3V\b/gi, 'تلاتة وتلاتة من عشرة فولت'],
  [/\bdelay\(\)/gi, 'دِيليه'],
  [/\bmillis\(\)/gi, 'مِيلِّيز'],
  [/\bsetup\(\)/gi, 'سِت أب'],
  [/\bloop\(\)/gi, 'لُوب'],
  [/\bdigitalRead\b/gi, 'ديجيتال ريد'],
  [/\bdigitalWrite\b/gi, 'ديجيتال رايت'],
  [/\banalogRead\b/gi, 'أنالوج ريد'],
  [/\banalogWrite\b/gi, 'أنالوج رايت'],
];

const EGYPTIAN_COLLOQUIAL_TWEAKS: Array<[RegExp, string]> = [
  [/أهلاً بك يا هندسة/g, 'أهلاً بيك يا هندسة'],
  [/مرحباً بك/g, 'أهلاً بيك'],
  [/اختر الوحدة التي تريد/g, 'اختار الوحدة اللي عايز'],
  [/اضغط تشغيل وشاهد/g, 'اضغط تشغيل وشوف'],
  [/هل أنت جاهز/g, 'جاهز'],
  [/إذا لم تعمل الدائرة/g, 'لو الدايرة مشتغلتش'],
  [/إذا ظهرت رسالة خطأ/g, 'لو طلعت رسالة خطأ'],
  [/تجنب وضع/g, 'بلاش تحط'],
  [/لا تترك/g, 'ماتسيبش'],
  [/الخاصة بك/g, 'بتاعتك'],
  [/خطوة بخطوة/g, 'خطوة، بخطوة'],
  [/\s*[—–]\s*/g, '، '],
  [/\s*·\s*/g, '، '],
  [/[✓✔✨🔥🔌📟🤖🔢⚙️🌌💡👋🎉🏆⚡]/gu, ''],
  [/\s{2,}/g, ' '],
];

/**
 * Normalize text so Web Speech voices pronounce it naturally in the selected pack.
 */
export function prepareSpeechText(raw: string, packId: VoicePackId): string {
  let clean = raw
    .replace(/[*_#`<>]/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .trim();

  if (packId === 'ar-EG-masri') {
    for (const [pattern, replacement] of EGYPTIAN_TECH_MAP) {
      clean = clean.replace(pattern, replacement);
    }
    for (const [pattern, replacement] of EGYPTIAN_COLLOQUIAL_TWEAKS) {
      clean = clean.replace(pattern, replacement);
    }
    // Natural pause before Egyptian punchlines
    clean = clean.replace(/!/g, '. ');
  } else if (packId === 'ar-SA-fusha') {
    for (const [pattern, replacement] of EGYPTIAN_TECH_MAP) {
      clean = clean.replace(pattern, replacement);
    }
    clean = clean.replace(/[✓✔✨🔥🔌📟🤖🔢⚙️🌌💡👋🎉🏆⚡]/gu, '');
  } else {
    clean = clean.replace(/[✓✔✨🔥🔌📟🤖🔢⚙️🌌💡👋🎉🏆⚡]/gu, '');
  }

  return clean.replace(/\s{2,}/g, ' ').trim();
}

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    return window.speechSynthesis.getVoices() || [];
  } catch {
    return [];
  }
}

/**
 * Rank & pick the best matching voice on the user's OS/browser for a voice pack.
 * Heavily favors native Egyptian Neural/Google/Microsoft voices for `ar-EG-masri`.
 */
export function resolveVoiceForPack(
  pack: VoicePackSpec,
  preferredVoiceName?: string,
  voicesInput?: SpeechSynthesisVoice[]
): { voice: SpeechSynthesisVoice | null; isNativeMatch: boolean } {
  const voices = voicesInput ?? getAvailableVoices();
  if (voices.length === 0) return { voice: null, isNativeMatch: false };

  if (preferredVoiceName) {
    const exact = voices.find((v) => v.name === preferredVoiceName);
    if (exact) {
      const langLow = exact.lang.toLowerCase();
      return {
        voice: exact,
        isNativeMatch: langLow.startsWith(pack.langPrefix),
      };
    }
  }

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const lang = v.lang.toLowerCase();
    const name = v.name.toLowerCase();
    let score = 0;

    if (lang === pack.langPrefix || lang.startsWith(pack.langPrefix)) score += 100;
    else if (lang.startsWith(pack.fallbackLangPrefix)) score += 45;
    else return -1;

    // Prefer high-quality neural/natural voices when available
    if (name.includes('natural') || name.includes('neural') || name.includes('online')) score += 32;
    if (name.includes('google')) score += 26;
    if (name.includes('salma') || name.includes('shakir') || name.includes('hoda') || name.includes('egypt')) {
      score += pack.id === 'ar-EG-masri' ? 40 : 12;
    }
    if (name.includes('hamed') || name.includes('zariyah') || name.includes('maged')) {
      score += pack.id === 'ar-SA-fusha' ? 28 : 8;
    }
    if (name.includes('microsoft')) score += 14;
    if (!v.localService) score += 6;
    return score;
  };

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  for (const v of voices) {
    const sc = scoreVoice(v);
    if (sc > bestScore) {
      bestScore = sc;
      best = v;
    }
  }

  if (!best) return { voice: null, isNativeMatch: false };
  return {
    voice: best,
    isNativeMatch: best.lang.toLowerCase().startsWith(pack.langPrefix),
  };
}

/**
 * Simulated-offline install step that warms up speechSynthesis voices and stores
 * the pack's local pronunciation lexicon metadata in localStorage.
 */
export async function installVoicePack(packId: VoicePackId): Promise<{
  installed: VoicePackId[];
  matchedVoice: string | null;
  isNativeMatch: boolean;
}> {
  const pack = getVoicePackSpec(packId);

  // Wait briefly for browser async voice registry if empty
  let voices = getAvailableVoices();
  if (voices.length === 0 && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    voices = await new Promise<SpeechSynthesisVoice[]>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve(getAvailableVoices());
      };
      const timer = window.setTimeout(finish, 750);
      window.speechSynthesis.onvoiceschanged = () => {
        window.clearTimeout(timer);
        finish();
      };
    });
  }

  const resolved = resolveVoiceForPack(pack, undefined, voices);
  const current = loadInstalledVoicePacks();
  const next = Array.from(new Set<VoicePackId>([...current, packId]));
  saveInstalledVoicePacks(next);

  try {
    window.localStorage.setItem(
      `${VOICE_DICT_PREFIX}${packId}`,
      JSON.stringify({
        installedAt: new Date().toISOString(),
        version: '2.0',
        voiceName: resolved.voice?.name ?? null,
        isNativeMatch: resolved.isNativeMatch,
      })
    );
  } catch {
    // ignore storage errors
  }

  return {
    installed: next,
    matchedVoice: resolved.voice?.name ?? null,
    isNativeMatch: resolved.isNativeMatch,
  };
}

export function uninstallVoicePack(packId: VoicePackId): VoicePackId[] {
  const current = loadInstalledVoicePacks();
  const next = current.filter((id) => id !== packId);
  const safe = next.length > 0 ? next : (['ar-EG-masri'] as VoicePackId[]);
  saveInstalledVoicePacks(safe);
  try {
    window.localStorage.removeItem(`${VOICE_DICT_PREFIX}${packId}`);
  } catch {
    // ignore
  }
  return safe;
}

export interface SpeakOptions {
  packId?: VoicePackId;
  rate?: number;
  pitch?: number;
  voiceName?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export function speakWithPack(rawText: string, opts: SpeakOptions = {}): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    opts.onError?.();
    return false;
  }
  try {
    const pack = getVoicePackSpec(opts.packId);
    const spoken = prepareSpeechText(rawText, pack.id);
    if (!spoken) return false;

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(spoken);
    const { voice } = resolveVoiceForPack(pack, opts.voiceName);
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    } else {
      utter.lang = pack.code;
    }
    utter.rate = Math.max(0.65, Math.min(1.45, opts.rate ?? pack.defaultRate));
    utter.pitch = Math.max(0.7, Math.min(1.4, opts.pitch ?? pack.defaultPitch));
    utter.onstart = () => opts.onStart?.();
    utter.onend = () => opts.onEnd?.();
    utter.onerror = () => opts.onError?.();
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    opts.onError?.();
    return false;
  }
}

/** Expressive Egyptian colloquial situational lines for training events. */
export const MARO_MASRI_REACTIONS = {
  'short-circuit': [
    'يا نهار أبيض! في شورت سيركت يا هندسة! افصل بسرعة وراجع التوصيلات.',
    'حاسب حاسب! القفلة دي ممكن تحرق الليد، راجع الأرضي والجهد حالاً.',
  ],
  'wrong-spot': [
    'ولا يهمك يا بطل! المكان ده مش مظبوط أوي، جرّب الثقوب المنوّرة وهتظبط معاك.',
    'قريب جداً يا هندسة! بس محتاج تحرك القطعة خطوة في مكانها الصح.',
  ],
  'truth-table-fail': [
    'محاولة حلوة يا صاحبي! في صف واحد بس محتاج يتظبط، ركّز معايا وهتجيبها صح.',
    'معلش يا بطل، الغلط بيعلمنا! راجع الدخل والخرج تاني وجرب مرة كمان.',
  ],
  'step-done': [
    'الله ينوّر عليك! الخطوة دي خلصت زي الفل.',
    'شاطر جداً يا هندسة! كمّل كده على نفس المستوى.',
  ],
  'mission-complete': [
    'عاش يا وحش! خلّصت المهمة بنجاح باهر، فخور بيك والله!',
    'ممتاز ممتاز! شغل مهندسين بجد، يلا على التحدي اللي بعده!',
  ],
  'truth-table-pass': [
    'برافو عليك! جدول الحقيقة صح مية في المية!',
    'يا سلام عليك يا هندسة! كده إنت أستاذ منطق رقمي.',
  ],
  'badge-earned': [
    'ألف مبروك! كسبت وسام جديد يا بطل، شد حيلك!',
    'يا جامد! وسام جديد اتضاف لسجلك، كمّل يا نجم!',
  ],
} as const;
