import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Loader2,
  Play,
  Send,
  Table2,
  Target,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DEFAULT_STUDIO_PROFILE, MaroSettings, MaroStyleId, StudioLang } from '../types/studio';
import { TUTORIAL_TRACKS } from '../data/tutorials';
import { LearningProgressState, MISSION_BADGES } from '../engine/progressStore';
import { Maro2DCharacter, type MaroEmotion } from './maro/Maro2DCharacter';
import { getVoicePackSpec, MARO_MASRI_REACTIONS, speakWithPack } from '../engine/maroVoice';

const MARO_POKE_QUIPS_AR = [
  'أهلاً يا هندسة! جاهز نبدأ؟',
  'اضغط عليّ لو محتاج مساعدة في أي خطوة!',
  'يلا نركّب دائرة جديدة مع بعض!',
  'شغلك رائع — كمّل كده!',
  'تحب أشرحلك الجزء اللي قدامك؟',
];

const MARO_POKE_QUIPS_EN = [
  'Hey builder! Ready to create?',
  'Tap me anytime you need a quick tip!',
  "Let's wire something cool together!",
  'Awesome progress — keep going!',
  'Want a quick walkthrough of this lab?',
];

export interface MaroLiveEvent {
  nonce: number;
  type:
    | 'step-done'
    | 'wrong-spot'
    | 'short-circuit'
    | 'mission-complete'
    | 'truth-table-pass'
    | 'truth-table-fail'
    | 'badge-earned';
  messageAr: string;
  messageEn?: string;
}

interface MaroStep {
  title: string;
  body: string;
  tip: string;
  state: MaroEmotion;
}

interface MaroModule {
  id: string;
  icon: string;
  badge: string;
  title: string;
  summary: string;
  pages?: string[];
  steps: MaroStep[];
}

const MARO_MODULES: MaroModule[] = [
  {
    id: 'breadboard',
    icon: '🔌',
    badge: 'الوحدة ١',
    title: 'الإلكترونيات والـ Breadboard',
    summary: 'تعلّم التوصيل السليم، مسارات الطاقة، وتجميع أول دائرة عملية بدون لحام.',
    pages: ['studio', 'home', 'templates'],
    steps: [
      {
        title: 'فهم مسارات الـ Breadboard',
        body: 'الصفوف الجانبية (+ و -) متصلة طولياً لتوزيع الطاقة والأرضي، بينما الفتحات الوسطى متصلة عرضياً بمجموعات من 5 نقاط يفصل بينها الممر الأوسط.',
        tip: 'تجنب وضع أرجل المقاومة أو الـ LED في نفس العمود المتصل حتى لا يحدث قصر (Short Circuit).',
        state: 'explain',
      },
      {
        title: 'تحديد القطبية قبل التشغيل',
        body: 'تأكد من الرجل الطويلة للـ LED (+) وتوصيل مقاومة حماية معها على التوالي قبل ربطها بمصدر الجهد.',
        tip: 'استخدم ألوان واضحة للأسلاك: أسود لـ GND، أحمر لـ VCC، وأزرق أو أصفر للإشارات.',
        state: 'explain',
      },
      {
        title: 'اختبار الدائرة وتصحيح الأخطاء',
        body: 'راجع التوصيلات من المصدر حتى الأرضي. إذا لم تعمل الدائرة، تحقق أولاً من القطبية وقيمة المقاومة.',
        tip: 'ابدأ دائماً بدائرة بسيطة ثم أضف الحساسات خطوة بخطوة لسهولة تتبع أي خطأ.',
        state: 'celebrate',
      },
    ],
  },
  {
    id: 'proteus',
    icon: '📟',
    badge: 'الوحدة ٢',
    title: 'محاكاة الدوائر (بأسلوب Proteus)',
    summary: 'اختبر الجهد والتيار وإشارات الأوسيلوسكوب افتراضياً قبل التنفيذ العملي.',
    pages: ['studio'],
    steps: [
      {
        title: 'اختيار العناصر ورسم المخطط',
        body: 'اسحب المقاومات والمكثفات والترانزستورات والمتحكمات إلى مساحة العمل، ثم صل بين أطرافها بمسارات واضحة ومنظمة.',
        tip: 'استخدم أسماء العقد (Net Labels) بدل تشابك الأسلاك الطويلة لتسهيل قراءة الدائرة.',
        state: 'explain',
      },
      {
        title: 'إضافة أجهزة القياس',
        body: 'وصّل الفولتميتر على التوازي لقياس الجهد، والأميتر على التوالي لقياس التيار، والأوسيلوسكوب لمتابعة الإشارات المتغيرة.',
        tip: 'راقب قيمة الجهد عند كل عقدة لتكتشف سريعاً أي انخفاض مفاجئ أو توصيل مفتوح.',
        state: 'think',
      },
      {
        title: 'تشغيل المحاكاة وتحليل الأخطاء',
        body: 'اضغط تشغيل وشاهد حركة التيار والجهد. إذا ظهرت رسالة خطأ، راجع توصيل الأرضي (Ground) ومصدر الطاقة.',
        tip: 'تأكد من وجود مسار أرضي مشترك (Common GND) عند ربط أكثر من مصدر جهد.',
        state: 'celebrate',
      },
    ],
  },
  {
    id: 'soldering',
    icon: '🔥',
    badge: 'الوحدة ٣',
    title: 'دورة محاكاة اللحام (Soldering)',
    summary: 'تدرّب على درجة الحرارة المناسبة وتكوين وصلة لحام لامعة بدون أضرار.',
    pages: ['studio'],
    steps: [
      {
        title: 'تجهيز الكاوية والقصدير',
        body: 'اضبط حرارة الكاوية عادةً بين 320 و350 درجة مئوية، ونظف السن جيداً قبل البدء في لحام أي عنصر.',
        tip: 'الحرارة المنخفضة تسبب لحاماً بارداً، والحرارة العالية قد تتلف النحاس أو العنصر الحساس.',
        state: 'explain',
      },
      {
        title: 'التسخين المتوازن وتكوين المفصل',
        body: 'المس طرف العنصر والـ Pad معاً لثانية أو ثانيتين، ثم قرّب سلك القصدير ليذوب وينساب بشكل مخروطي لامع.',
        tip: 'لا تضع القصدير مباشرة على سن الكاوية فقط؛ دعه ينساب على النحاس الساخن ليضمن تماسكاً قوياً.',
        state: 'think',
      },
      {
        title: 'الفحص البصري والأمان',
        body: 'ابعد القصدير أولاً ثم الكاوية، واترك الوصلة تبرد بدون حركة. الوصلة الناجحة تكون لامعة وناعمة.',
        tip: 'تأكد من عدم وجود جسور قصدير (Solder Bridges) تلامس بين رجلين متجاورتين.',
        state: 'celebrate',
      },
    ],
  },
  {
    id: 'arduino',
    icon: '🤖',
    badge: 'الوحدة ٤',
    title: 'تعلّم Arduino والكود',
    summary: 'اربط الحساسات والمحركات واكتب كود C++ مع شرح فوري لكل سطر.',
    pages: ['studio', 'projects'],
    steps: [
      {
        title: 'هيكل الكود الأساسي',
        body: 'كل برنامج Arduino يبدأ بدالة setup() التي تُنفّذ مرة واحدة لتهيئة الـ Pins، ودالة loop() التي تتكرر باستمرار.',
        tip: 'عرّف أرقام الـ Pins في متغيرات واضحة أعلى الملف (const int ledPin = 13;) لتسهيل التعديل.',
        state: 'explain',
      },
      {
        title: 'قراءة الحساسات والتحكم بالخارج',
        body: 'استخدم digitalRead وanalogRead لقراءة الحساسات، وdigitalWrite وanalogWrite للتحكم في الإضاءة والسرعة.',
        tip: 'تجنب delay() الطويلة داخل المشاريع المتقدمة واستبدلها بـ millis() حتى لا يتوقف باقي النظام.',
        state: 'think',
      },
      {
        title: 'الرفع والتجربة مع Serial Monitor',
        body: 'اطبع القراءات على Serial Monitor لمتابعة عمل الحساسات واكتشاف أي خلل في القيم أو التوقيت.',
        tip: 'طابق سرعة Serial.begin(9600) في الكود مع نفس السرعة في نافذة المراقب التسلسلي.',
        state: 'celebrate',
      },
    ],
  },
  {
    id: 'kl31001',
    icon: '🔢',
    badge: 'الوحدة ٥',
    title: 'معمل المنطق الرقمي KL-31001',
    summary: 'نفّذ تجارب البوابات المنطقية، العدّادات، ومحوّلات الإشارة على اللوحة الكلاسيكية.',
    pages: ['kl31001'],
    steps: [
      {
        title: 'التغذية والأرضي أولاً',
        body: 'قبل توصيل أي سلك منطقي، وصّل طرفي VCC (+5V) وGND للـ IC المثبت على البريدبورد من مصدر التغذية الثابت.',
        tip: 'في شرائح 74LS عادةً يكون طرف GND في الزاوية السفلية اليمنى أو اليسرى وVCC في المقابل لها قطرياً.',
        state: 'explain',
      },
      {
        title: 'استخدام المفاتيح ومصباح الفحص',
        body: 'استعمل مفاتيح البيانات لإدخال 0 أو 1، وتابع الخرج على مصابيح LED أو باستخدام Logic Probe لمعرفة الحالة بدقة.',
        tip: 'لا تترك مدخل بوابة منطقية عائماً (Floating)؛ اربطه دائماً بمفتاح أو مقاومة سحب.',
        state: 'think',
      },
      {
        title: 'التحقق من جدول الحقيقة',
        body: 'غيّر جميع تركيبات الدخل بالتسلسل ودوّن الخرج لمطابقته مع جدول الحقيقة (Truth Table) للدارة.',
        tip: 'استخدم نبضة الساعة (Pulser) عند اختبار القلابات (Flip-Flops) والعدّادات خطوة بخطوة.',
        state: 'celebrate',
      },
    ],
  },
  {
    id: 'mcad',
    icon: '⚙️',
    badge: 'الوحدة ٦',
    title: 'استوديو الروبوتات و MCAD',
    summary: 'صمّم القطع الميكانيكية واربطها بمفاصل حقيقية مع محاكاة فيزياء وتوليد AI 3D.',
    pages: ['robotics'],
    steps: [
      {
        title: 'بناء القطع وإضافتها للتجميع',
        body: 'افتح زر القطع لإضافة قواعد وتروس وأذرع ومحركات، أو صمّم قطعة مخصصة بالذكاء الاصطناعي من وصف نصي أو صورة.',
        tip: 'على الموبايل افتح القوائم الجانبية من أزرار الشاشة العلوية لتبقى مساحة الـ 3D واضحة وكاملة.',
        state: 'explain',
      },
      {
        title: 'تحديد المفاصل الميكانيكية (Mates)',
        body: 'اختر أي قطعة ثم حدد نوع المفصل مع الأب: ثابت، دوّار، أو منزلق، مع ضبط المحور والحدود الدنيا والقصوى.',
        tip: 'اضبط قيمة العزم (Torque Limit) لتنبيهك الفيزياء إذا كان الوزن أكبر من قدرة الموتور.',
        state: 'think',
      },
      {
        title: 'العرض التفكيكي وتصدير STL',
        body: 'فعّل التفكيك الهندسي لرؤية ترتيب الأجزاء، ثم صدّر النموذج بصيغة STL جاهز للطباعة ثلاثية الأبعاد.',
        tip: 'جرّب وضع السقوط الحر لمراقبة توازن مركز الكتلة (CoM) قبل تنفيذ المشروع عملياً.',
        state: 'celebrate',
      },
    ],
  },
  {
    id: 'arena',
    icon: '🌌',
    badge: 'الوحدة ٧',
    title: 'ساحة التخيل ومنشئ الأجهزة AI',
    summary: 'اكتب وصفاً لتحويل فكرتك إلى بيئة اختبار 3D أو مخطط هندسي كامل تلقائياً.',
    pages: ['builder', 'robotics'],
    steps: [
      {
        title: 'وصف الفكرة بدقة',
        body: 'اكتب هدف مشروعك أو شكل بيئة الاختبار بوضوح: نوع التضاريس، الجاذبية، الطقس، والعقبات المطلوبة.',
        tip: 'كلما كان الوصف واضحاً (مثل: صحراء مريخية صخرية بجاذبية ضعيفة) جاءت النتيجة أدق.',
        state: 'explain',
      },
      {
        title: 'اختبار الحركة والفيزياء',
        body: 'تحكم في الروبوت داخل الساحة بأسهم لوحة المفاتيح أو أزرار اللمس لمراقبة السرعة والاحتكاك والمرتفعات.',
        tip: 'جرّب تغيير الكاميرا بين التتبع والمنظور العلوي لتقييم مسار الروبوت وسط العقبات.',
        state: 'think',
      },
      {
        title: 'حفظ ومراجعة النتائج',
        body: 'راجع القياسات الحية على الشاشة مثل الجاذبية والسرعة والارتفاع، ثم عدّل تصميمك حتى تصل لأفضل أداء.',
        tip: 'احفظ أفضل تصميم في استوديو التجميع لاستدعائه لاحقاً في مشاريعك القادمة.',
        state: 'celebrate',
      },
    ],
  },
];

const STORAGE_KEY = 'maro_guide_progress_v1';

interface MaroGuideWidgetProps {
  currentPage: string;
  lang: StudioLang;
  isLightMode?: boolean;
  accentHex?: string;
  settings: MaroSettings;
  progress?: LearningProgressState;
  liveEvent?: MaroLiveEvent | null;
  onUpdateSettings: (patch: Partial<MaroSettings>) => void;
  onLaunchMission?: (trackId: string, resetBoard: boolean) => void;
}

function loadCompletedSteps(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCompletedSteps(map: Record<string, boolean>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function pickRandomLine(lines: readonly string[]): string {
  return lines[Math.floor(Math.random() * lines.length)] ?? lines[0] ?? '';
}

export const MaroGuideWidget: React.FC<MaroGuideWidgetProps> = ({
  currentPage,
  lang,
  isLightMode = false,
  accentHex = '#1FD2E7',
  settings,
  progress,
  liveEvent,
  onUpdateSettings,
  onLaunchMission,
}) => {
  const isAr = lang === 'ar';
  const safeSettings: MaroSettings = {
    ...DEFAULT_STUDIO_PROFILE.maro,
    ...(settings ?? {}),
  };
  const effectiveAccent = safeSettings.accentHex || accentHex || '#1FD2E7';
  const soundEnabled = safeSettings.voiceEnabled;
  const activeStyle: MaroStyleId = safeSettings.style === 'tech' ? 'tech' : 'classic';

  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [pokeNonce, setPokeNonce] = useState(0);
  const [avatarHovered, setAvatarHovered] = useState(false);
  const pokeToastTimerRef = useRef<number>(0);
  const showHint = safeSettings.showHint && !hintDismissed;
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [emotion, setEmotion] = useState<MaroEmotion>('idle');

  const [activeModuleId, setActiveModuleId] = useState<string | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [completedMap, setCompletedMap] = useState<Record<string, boolean>>(() => loadCompletedSteps());
  const [liveToast, setLiveToast] = useState<{
    text: string;
    tone: 'good' | 'warn' | 'shock' | 'proud' | 'encourage';
  } | null>(null);
  const lastEventNonceRef = useRef<number>(0);

  // Quick AI Chat
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatAnswer, setChatAnswer] = useState<string | null>(null);

  // Drag position (offset from bottom-left/bottom-start anchor)
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  // Live morph docking onto HomePage hero slot
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined' ? { w: window.innerWidth, h: window.innerHeight } : { w: 1280, h: 720 }
  );
  const [heroRect, setHeroRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [morphReady, setMorphReady] = useState(false);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    const raf = window.requestAnimationFrame(() => setMorphReady(true));
    return () => {
      window.removeEventListener('resize', onResize);
      window.cancelAnimationFrame(raf);
    };
  }, []);

  useLayoutEffect(() => {
    if (currentPage !== 'home') {
      setHeroRect(null);
      return;
    }

    let ro: ResizeObserver | null = null;
    let rafId = 0;

    const measure = () => {
      const el = document.querySelector<HTMLElement>('[data-maro-hero-slot]');
      if (!el) {
        setHeroRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) {
        setHeroRect(null);
        return;
      }
      setHeroRect((prev) => {
        if (
          prev &&
          Math.abs(prev.left - r.left) < 0.5 &&
          Math.abs(prev.top - r.top) < 0.5 &&
          Math.abs(prev.width - r.width) < 0.5 &&
          Math.abs(prev.height - r.height) < 0.5
        ) {
          return prev;
        }
        return { left: r.left, top: r.top, width: r.width, height: r.height };
      });
    };

    const attach = () => {
      const el = document.querySelector<HTMLElement>('[data-maro-hero-slot]');
      measure();
      if (el && typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(measure);
        ro.observe(el);
        if (el.parentElement) ro.observe(el.parentElement);
      }
    };

    attach();
    rafId = window.requestAnimationFrame(measure);
    const t1 = window.setTimeout(measure, 120);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      if (ro) ro.disconnect();
    };
  }, [currentPage, viewport.w, viewport.h]);

  const isHeroDocked = currentPage === 'home' && Boolean(heroRect && heroRect.width > 0) && !minimized && !open;

  const activeModule = useMemo(
    () => MARO_MODULES.find((m) => m.id === activeModuleId) ?? null,
    [activeModuleId]
  );

  const recommendedModule = useMemo(
    () => MARO_MODULES.find((m) => m.pages?.includes(currentPage)) ?? MARO_MODULES[0],
    [currentPage]
  );

  const totalStepsCount = useMemo(
    () => MARO_MODULES.reduce((acc, m) => acc + m.steps.length, 0),
    []
  );
  const doneStepsCount = useMemo(
    () => Object.values(completedMap).filter(Boolean).length,
    [completedMap]
  );
  const totalProgressPct = Math.round((doneStepsCount / Math.max(1, totalStepsCount)) * 100);

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const activePack = getVoicePackSpec(safeSettings.voicePackId);

  const speakArabic = useCallback(
    (text: string) => {
      if (!soundEnabled) return;
      speakWithPack(text, {
        packId: activePack.id,
        rate: safeSettings.voiceRate ?? activePack.defaultRate,
        pitch: safeSettings.voicePitch ?? activePack.defaultPitch,
        voiceName: safeSettings.selectedVoiceName,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    },
    [
      soundEnabled,
      activePack.id,
      activePack.defaultRate,
      activePack.defaultPitch,
      safeSettings.voiceRate,
      safeSettings.voicePitch,
      safeSettings.selectedVoiceName,
    ]
  );

  useEffect(() => {
    return () => stopSpeech();
  }, [stopSpeech]);

  // React live to tutorial steps, wrong placements, short circuits, truth tables, and badges
  useEffect(() => {
    if (!liveEvent || liveEvent.nonce === lastEventNonceRef.current) return;
    lastEventNonceRef.current = liveEvent.nonce;

    const nextEmotion: MaroEmotion =
      liveEvent.type === 'short-circuit'
        ? 'shock'
        : liveEvent.type === 'wrong-spot' || liveEvent.type === 'truth-table-fail'
        ? 'fail'
        : liveEvent.type === 'step-done'
        ? 'encourage'
        : liveEvent.type === 'mission-complete'
        ? 'celebrate'
        : liveEvent.type === 'truth-table-pass' || liveEvent.type === 'badge-earned'
        ? 'proud'
        : 'explain';

    const tone: 'good' | 'warn' | 'shock' | 'proud' | 'encourage' =
      nextEmotion === 'shock'
        ? 'shock'
        : nextEmotion === 'fail'
        ? 'warn'
        : nextEmotion === 'proud'
        ? 'proud'
        : nextEmotion === 'encourage'
        ? 'encourage'
        : 'good';

    setEmotion(nextEmotion);

    const masriQuip =
      activePack.id === 'ar-EG-masri'
        ? pickRandomLine(MARO_MASRI_REACTIONS[liveEvent.type])
        : '';

    const toastText = isAr
      ? liveEvent.messageAr || masriQuip
      : liveEvent.messageEn ?? liveEvent.messageAr;
    setLiveToast({ text: toastText, tone });

    if (soundEnabled && safeSettings.enabled) {
      const spokenLine =
        activePack.id === 'ar-EG-masri' && masriQuip
          ? `${masriQuip} ${liveEvent.messageAr && liveEvent.messageAr !== masriQuip ? liveEvent.messageAr : ''}`.trim()
          : isAr
          ? liveEvent.messageAr
          : liveEvent.messageEn ?? liveEvent.messageAr;
      speakArabic(spokenLine);
    }

    const holdMs = nextEmotion === 'shock' || nextEmotion === 'celebrate' || nextEmotion === 'proud' ? 6200 : 5200;
    const timer = window.setTimeout(() => {
      setLiveToast((prev) => (prev?.text === toastText ? null : prev));
      setEmotion('idle');
    }, holdMs);
    return () => window.clearTimeout(timer);
  }, [liveEvent, isAr, activePack.id, soundEnabled, safeSettings.enabled, speakArabic]);

  // Open a module lesson & mark progress
  const openModuleStep = useCallback(
    (mod: MaroModule, idx: number, shouldSpeak = true) => {
      const clamped = Math.max(0, Math.min(mod.steps.length - 1, idx));
      const step = mod.steps[clamped];
      setActiveModuleId(mod.id);
      setStepIdx(clamped);
      setEmotion(step.state);
      setChatAnswer(null);
      setHintDismissed(true);
      setOpen(true);

      const key = `${mod.id}:${clamped}`;
      setCompletedMap((prev) => {
        if (prev[key]) return prev;
        const next = { ...prev, [key]: true };
        saveCompletedSteps(next);
        return next;
      });

      if (shouldSpeak) {
        speakArabic(`${step.title}. ${step.body}`);
      }
    },
    [speakArabic]
  );

  // Quick Ask powered by existing /api/ai-tutor backend
  const handleAskMaro = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = chatInput.trim();
    if (!q || chatLoading) return;
    setChatLoading(true);
    setEmotion('think');
    setChatAnswer(null);
    stopSpeech();

    try {
      const res = await fetch('/api/ai-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: q,
          lang: 'ar',
          circuitSummary: `الصفحة الحالية: ${currentPage}`,
        }),
      });
      const data = await res.json();
      const reply =
        typeof data?.reply === 'string' && data.reply.trim()
          ? data.reply.trim()
          : 'أهلاً بك يا هندسة! لم أستطع جلب إجابة حالياً، جرّب إعادة السؤال بعد لحظة.';
      setChatAnswer(reply);
      setChatInput('');
      setEmotion('explain');
      speakArabic(reply);
    } catch {
      setChatAnswer('تعذر الاتصال بالمساعد الآن. يمكنك تصفح الوحدات السبع بالأعلى مباشرة!');
      setEmotion('idle');
    } finally {
      setChatLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      window.clearTimeout(pokeToastTimerRef.current);
    };
  }, []);

  const triggerPokeReaction = useCallback(() => {
    setPokeNonce((n) => n + 1);
    const list = isAr ? MARO_POKE_QUIPS_AR : MARO_POKE_QUIPS_EN;
    const text = list[Math.floor(Math.random() * list.length)];
    setLiveToast({ text, tone: 'good' });
    window.clearTimeout(pokeToastTimerRef.current);
    pokeToastTimerRef.current = window.setTimeout(() => {
      setLiveToast((prev) => (prev?.text === text ? null : prev));
    }, 2800);
  }, [isAr]);

  // Drag vs Click handling on the 2D interactive avatar
  const handleAvatarPointerDown = (e: React.PointerEvent) => {
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originX: dragOffset.x,
      originY: dragOffset.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleAvatarPointerMove = (e: React.PointerEvent) => {
    const ds = dragStateRef.current;
    if (!ds.active || isHeroDocked) return;
    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;
    if (Math.hypot(dx, dy) > 6) ds.moved = true;
    const maxW = Math.max(0, window.innerWidth - 130);
    const maxH = Math.max(0, window.innerHeight - 150);
    const nextX = Math.max(-maxW, Math.min(maxW, ds.originX + dx));
    const nextY = Math.max(-maxH, Math.min(16, ds.originY + dy));
    setDragOffset({ x: nextX, y: nextY });
  };

  const handleAvatarPointerUp = (e: React.PointerEvent) => {
    const ds = dragStateRef.current;
    if (!ds.active) return;
    ds.active = false;
    if (!ds.moved) {
      setHintDismissed(true);
      setPokeNonce((n) => n + 1);
      setOpen((prev) => {
        const next = !prev;
        if (next && soundEnabled && !activeModuleId) {
          speakArabic('أهلاً بك يا هندسة! أنا مارو، اختر الوحدة التي تريد أن أشرحها لك خطوة بخطوة.');
        } else if (!next) {
          stopSpeech();
        }
        return next;
      });
    }
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const glassClass = isLightMode
    ? 'bg-white/95 border border-slate-900/12 ring-1 ring-slate-900/5 text-slate-900 backdrop-blur-xl shadow-[0_20px_50px_-16px_rgba(15,23,42,0.28)]'
    : 'bg-slate-900/92 border border-slate-400/25 ring-1 ring-white/10 text-slate-50 backdrop-blur-xl shadow-[0_24px_60px_-16px_rgba(0,0,0,0.62)]';

  if (!safeSettings.enabled) return null;

  const isWide = viewport.w >= 640;
  const compactW =
    safeSettings.size === 'sm' ? (isWide ? 110 : 96) : safeSettings.size === 'lg' ? (isWide ? 158 : 136) : isWide ? 132 : 114;
  const compactH =
    safeSettings.size === 'sm' ? (isWide ? 128 : 112) : safeSettings.size === 'lg' ? (isWide ? 184 : 158) : isWide ? 154 : 132;

  const isEndCorner = safeSettings.corner === 'bottom-end';
  const anchorOnRight = isAr ? !isEndCorner : isEndCorner;
  const cornerLeft = anchorOnRight ? Math.max(12, viewport.w - 12 - compactW) : 12;
  const cornerTop = Math.max(12, viewport.h - 12 - compactH);

  const activeW = isHeroDocked && heroRect ? heroRect.width : compactW;
  const activeH = isHeroDocked && heroRect ? heroRect.height : compactH;
  const activeLeft = isHeroDocked && heroRect ? heroRect.left : cornerLeft;
  const activeTop = isHeroDocked && heroRect ? heroRect.top : cornerTop;

  const anchorClass = isHeroDocked
    ? 'fixed items-center justify-end'
    : isEndCorner
    ? 'fixed items-end justify-end'
    : 'fixed items-start justify-end';

  const morphTransition =
    morphReady && !reducedMotion && !dragStateRef.current.active
      ? 'left 560ms cubic-bezier(0.22, 1, 0.36, 1), top 560ms cubic-bezier(0.22, 1, 0.36, 1), width 560ms cubic-bezier(0.22, 1, 0.36, 1), height 560ms cubic-bezier(0.22, 1, 0.36, 1), transform 320ms cubic-bezier(0.22, 1, 0.36, 1)'
      : 'none';

  const avatarTransition =
    morphReady && !reducedMotion
      ? 'width 560ms cubic-bezier(0.22, 1, 0.36, 1), height 560ms cubic-bezier(0.22, 1, 0.36, 1)'
      : 'none';

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className={`${anchorClass} z-[60] flex flex-col select-none pointer-events-none`}
      style={{
        left: `${activeLeft}px`,
        top: `${activeTop}px`,
        width: `${activeW}px`,
        height: `${activeH}px`,
        transform: isHeroDocked ? 'translate3d(0, 0, 0)' : `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
        transition: morphTransition,
      }}
    >
      {/* Educational Tour Popover */}
      {open && (
        <div
          className={`pointer-events-auto shrink-0 mb-2 w-[min(92vw,330px)] max-h-[66vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden maro-pop-in ${glassClass}`}
        >
          {/* Header */}
          <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-slate-500/20 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: effectiveAccent, boxShadow: `0 0 8px ${effectiveAccent}` }}
              />
              <span className="text-xs font-bold truncate">
                {isAr ? 'مارو — المرشد التفاعلي' : 'Maro — Interactive Guide'}
              </span>
              {isSpeaking && (
                <div className="flex items-center gap-0.5 shrink-0">
                  <span className="w-1 h-1 rounded-full maro-speaking-dot" style={{ backgroundColor: effectiveAccent }} />
                  <span className="w-1 h-1 rounded-full maro-speaking-dot" style={{ backgroundColor: effectiveAccent }} />
                  <span className="w-1 h-1 rounded-full maro-speaking-dot" style={{ backgroundColor: effectiveAccent }} />
                </div>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (soundEnabled) stopSpeech();
                  onUpdateSettings({ voiceEnabled: !soundEnabled });
                }}
                title="تفعيل أو كتم صوت مارو"
                className="w-7 h-7 rounded-lg hover:bg-slate-500/20 flex items-center justify-center transition"
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 opacity-60" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  setOpen(false);
                }}
                title="إغلاق"
                className="w-7 h-7 rounded-lg hover:bg-slate-500/20 flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick 2D / 3D Robot Switcher Bar */}
          <div className="px-3 py-1.5 border-b border-slate-500/15 flex items-center justify-between gap-1.5 shrink-0">
            <span className="text-[10px] opacity-65 shrink-0">{isAr ? 'الروبوت:' : 'Model:'}</span>
            <div className="grid grid-cols-2 gap-1.5 flex-1">
              {(
                [
                  { id: 'classic', label: isAr ? 'روبوت 3D' : '3D Robot' },
                  { id: 'tech', label: isAr ? 'روبوت 2D' : '2D Robot' },
                ] as Array<{ id: MaroStyleId; label: string }>
              ).map((item) => {
                const selected = activeStyle === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ style: item.id });
                      setPokeNonce((n) => n + 1);
                    }}
                    className={`py-1 rounded-lg text-[10px] font-bold transition border ${
                      selected
                        ? 'text-slate-950 border-transparent'
                        : 'border-slate-500/20 hover:bg-slate-500/15 opacity-80'
                    }`}
                    style={selected ? { backgroundColor: effectiveAccent } : undefined}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Live Reaction & Egyptian Voice Test Strip */}
          <div className="px-3 py-1.5 border-b border-slate-500/15 flex items-center gap-1 overflow-x-auto shrink-0">
            <span className="text-[9.5px] opacity-60 shrink-0">{isAr ? 'تجربة:' : 'Test:'}</span>
            {(
              [
                { emotion: 'encourage', labelAr: 'تشجيع', labelEn: 'Cheer', color: '#34D399', lineAr: MARO_MASRI_REACTIONS['step-done'][0], lineEn: 'Awesome! Step complete.' },
                { emotion: 'celebrate', labelAr: 'فوز', labelEn: 'Win', color: effectiveAccent, lineAr: MARO_MASRI_REACTIONS['mission-complete'][0], lineEn: 'Mission complete!' },
                { emotion: 'proud', labelAr: 'وسام', labelEn: 'Badge', color: '#FACC15', lineAr: MARO_MASRI_REACTIONS['badge-earned'][0], lineEn: 'New badge earned!' },
                { emotion: 'fail', labelAr: 'خطأ', labelEn: 'Fail', color: '#F59E0B', lineAr: MARO_MASRI_REACTIONS['wrong-spot'][0], lineEn: 'Try the lit holes!' },
                { emotion: 'shock', labelAr: 'شورت⚡', labelEn: 'Shock⚡', color: '#EF4444', lineAr: MARO_MASRI_REACTIONS['short-circuit'][0], lineEn: 'Short circuit alert!' },
              ] as Array<{ emotion: MaroEmotion; labelAr: string; labelEn: string; color: string; lineAr: string; lineEn: string }>
            ).map((btn) => (
              <button
                key={btn.emotion}
                type="button"
                onClick={() => {
                  setEmotion(btn.emotion);
                  setLiveToast({
                    text: isAr ? btn.lineAr : btn.lineEn,
                    tone:
                      btn.emotion === 'shock'
                        ? 'shock'
                        : btn.emotion === 'fail'
                        ? 'warn'
                        : btn.emotion === 'proud'
                        ? 'proud'
                        : btn.emotion === 'encourage'
                        ? 'encourage'
                        : 'good',
                  });
                  if (soundEnabled) speakArabic(isAr ? btn.lineAr : btn.lineEn);
                  window.clearTimeout(pokeToastTimerRef.current);
                  pokeToastTimerRef.current = window.setTimeout(() => {
                    setEmotion('idle');
                    setLiveToast(null);
                  }, 4200);
                }}
                className="px-1.5 py-0.5 rounded-md text-[9.5px] font-bold border transition shrink-0 hover:scale-105"
                style={{
                  borderColor: `${btn.color}88`,
                  backgroundColor: emotion === btn.emotion ? btn.color : `${btn.color}18`,
                  color: emotion === btn.emotion ? '#0C0D11' : btn.color,
                }}
              >
                {isAr ? btn.labelAr : btn.labelEn}
              </button>
            ))}
          </div>

          {liveToast && (
            <div
              className={`mx-3 mt-2 px-2.5 py-1.5 rounded-lg text-[10.5px] font-semibold border shrink-0 ${
                liveToast.tone === 'shock'
                  ? 'bg-rose-500/15 border-rose-400/60 text-rose-200'
                  : liveToast.tone === 'warn'
                  ? 'bg-amber-500/15 border-amber-400/60 text-amber-200'
                  : liveToast.tone === 'proud'
                  ? 'bg-yellow-500/15 border-yellow-400/60 text-yellow-200'
                  : liveToast.tone === 'encourage'
                  ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
                  : 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200'
              }`}
            >
              {liveToast.text}
            </div>
          )}

          {/* Body */}
          <div className="p-3 overflow-y-auto space-y-2.5 flex-1">
            {!activeModule ? (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs leading-relaxed opacity-90">
                    أهلاً بك يا هندسة! أنا <strong>مارو</strong> 👋 اختر الوحدة التي تريد شرحها بصوتي خطوة بخطوة:
                  </p>
                  <span className="text-[10px] font-bold tabular-nums px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-400/20 shrink-0">
                    {totalProgressPct}%
                  </span>
                </div>

                {/* Quick Page Guide Button */}
                <button
                  type="button"
                  onClick={() => openModuleStep(recommendedModule, 0)}
                  className="w-full py-2 px-3 rounded-xl text-xs font-bold text-slate-950 flex items-center justify-between transition hover:opacity-95"
                  style={{ backgroundColor: accentHex }}
                >
                  <span>✨ اشرح لي هذه الصفحة: {recommendedModule.title}</span>
                  <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                </button>

                {/* Badges & Streak Tracker */}
                {progress && (
                  <div className="p-2.5 rounded-xl border border-amber-400/25 bg-amber-500/8 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      <span className="flex items-center gap-1.5 text-amber-400">
                        <Flame className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {progress.currentStreakDays}{' '}
                          {isAr ? 'يوم متتالي' : progress.currentStreakDays === 1 ? 'day streak' : 'days streak'}
                        </span>
                      </span>
                      <span className="flex items-center gap-1 font-mono-tech tabular-nums text-[10.5px] opacity-85">
                        <Award className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{progress.xp} XP</span>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {MISSION_BADGES.map((b) => {
                        const unlocked = progress.badges.includes(b.id);
                        return (
                          <span
                            key={b.id}
                            title={isAr ? b.descAr : b.descEn}
                            className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold border transition ${
                              unlocked
                                ? 'text-slate-950 border-transparent'
                                : 'opacity-40 border-slate-500/25'
                            }`}
                            style={unlocked ? { backgroundColor: b.color } : undefined}
                          >
                            {isAr ? b.titleAr : b.titleEn}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Interactive Circuit Missions with Automated Verification */}
                {onLaunchMission && (
                  <div className="p-2.5 rounded-xl border border-cyan-400/35 bg-cyan-500/8 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: effectiveAccent }}>
                        <Target className="w-3.5 h-3.5 shrink-0" />
                        <span>{isAr ? 'مهام مارو التفاعلية (تحقق تلقائي)' : 'Interactive Missions (Auto-Verify)'}</span>
                      </span>
                      <span className="text-[9.5px] font-mono-tech opacity-70">
                        {progress ? `${progress.completedMissions.length}/${TUTORIAL_TRACKS.length}` : TUTORIAL_TRACKS.length}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {TUTORIAL_TRACKS.map((track) => {
                        const isDone = Boolean(progress?.completedMissions.includes(track.id));
                        const ttPassed = Boolean(progress?.truthTablePassed.includes(track.id));
                        return (
                          <button
                            key={track.id}
                            type="button"
                            onClick={() => {
                              const label = isAr && track.titleAr ? track.titleAr : track.title;
                              setEmotion('celebrate');
                              setOpen(false);
                              speakArabic(`هيا نبني ${label} خطوة بخطوة! اتبع الثقوب المضيئة وسأتحقق من صحة التوصيل تلقائياً.`);
                              onLaunchMission(track.id, true);
                            }}
                            className={`w-full text-start px-2.5 py-2 rounded-lg border transition flex items-center justify-between gap-2 ${
                              isDone
                                ? 'border-emerald-400/45 bg-emerald-500/10'
                                : 'border-slate-500/20 hover:border-cyan-400/70 hover:bg-cyan-500/12'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold truncate flex items-center gap-1">
                                <span className="truncate">
                                  {isAr && track.titleAr ? track.titleAr : track.title}
                                </span>
                                {isDone && <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />}
                                {ttPassed && <Table2 className="w-3 h-3 text-cyan-400 shrink-0" />}
                              </div>
                              <div className="text-[9.5px] opacity-65 truncate">
                                {isAr
                                  ? `${track.steps.length} خطوات · ~${track.estimatedMinutes} د · ${track.difficulty === 'Beginner' ? 'مبتدئ' : 'متوسط'}`
                                  : `${track.steps.length} steps · ~${track.estimatedMinutes}m · ${track.difficulty}`}
                              </div>
                            </div>
                            <span
                              className="shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold text-slate-950"
                              style={{ backgroundColor: isDone ? '#34d399' : effectiveAccent }}
                            >
                              {isDone ? (isAr ? 'مراجعة' : 'Replay') : isAr ? 'ابدأ' : 'Start'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 7 Platform Modules List */}
                <div className="flex flex-col gap-1.5">
                  {MARO_MODULES.map((mod) => {
                    const modDone = mod.steps.filter((_, i) => completedMap[`${mod.id}:${i}`]).length;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => openModuleStep(mod, 0)}
                        className="w-full text-start p-2 rounded-xl border border-slate-500/20 hover:border-cyan-400/60 hover:bg-cyan-500/10 hover:shadow-sm transition-all flex items-center gap-2"
                      >
                        <span className="text-base shrink-0">{mod.icon}</span>
                        <div className="flex-1 min-w-0">
                          <div className="text-[11.5px] font-bold truncate">{mod.title}</div>
                          <div className="text-[10px] opacity-65 truncate">{mod.badge} · {modDone}/{mod.steps.length} خطوات</div>
                        </div>
                        <ChevronLeft className="w-3.5 h-3.5 opacity-60 shrink-0" />
                      </button>
                    );
                  })}
                </div>

                {/* Quick AI Answer Box */}
                {chatAnswer && (
                  <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-xs leading-relaxed">
                    <div className="flex items-start justify-between gap-2">
                      <span>{chatAnswer}</span>
                      <button
                        type="button"
                        onClick={() => speakArabic(chatAnswer)}
                        className="shrink-0 p-1 rounded-lg hover:bg-cyan-500/20"
                        title="إعادة النطق"
                      >
                        <Play className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Quick Ask Form */}
                <form onSubmit={handleAskMaro} className="pt-1 flex gap-1.5">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="اسأل مارو أي سؤال سريع..."
                    className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-[11px] border outline-none focus:ring-1 focus:ring-cyan-400 ${
                      isLightMode
                        ? 'bg-slate-100 border-slate-300 text-slate-900 placeholder-slate-500'
                        : 'bg-slate-950/60 border-slate-600/40 text-white placeholder-slate-400'
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={chatLoading || !chatInput.trim()}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-950 inline-flex items-center gap-1 disabled:opacity-50 shrink-0"
                    style={{ backgroundColor: accentHex }}
                  >
                    {chatLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3 h-3" />}
                    <span>اسأل</span>
                  </button>
                </form>
              </div>
            ) : (
              /* Active Step-by-Step Lesson */
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      stopSpeech();
                      setActiveModuleId(null);
                      setEmotion('idle');
                    }}
                    className="font-semibold hover:underline inline-flex items-center gap-0.5"
                    style={{ color: accentHex }}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span>كل الوحدات</span>
                  </button>
                  <span className="opacity-70">
                    خطوة {stepIdx + 1} من {activeModule.steps.length}
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-slate-500/25 overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${((stepIdx + 1) / activeModule.steps.length) * 100}%`,
                      backgroundColor: accentHex,
                    }}
                  />
                </div>

                <div className="flex items-start gap-2">
                  <div className="flex-1 space-y-1">
                    <h4 className="text-xs font-bold" style={{ color: accentHex }}>
                      {activeModule.steps[stepIdx].title}
                    </h4>
                    <p className="text-xs leading-relaxed opacity-95">
                      {activeModule.steps[stepIdx].body}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      speakArabic(`${activeModule.steps[stepIdx].title}. ${activeModule.steps[stepIdx].body}`)
                    }
                    title="إعادة نطق الشرح"
                    className="shrink-0 w-7 h-7 rounded-lg border border-slate-500/30 hover:bg-cyan-500/15 flex items-center justify-center transition"
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-2.5 rounded-xl bg-amber-500/12 border border-amber-400/30 text-[11px] leading-relaxed">
                  <strong className="text-amber-400">💡 نصيحة عملية: </strong>
                  <span>{activeModule.steps[stepIdx].tip}</span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={stepIdx === 0}
                    onClick={() => openModuleStep(activeModule, stepIdx - 1)}
                    className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-500/30 hover:bg-slate-500/15 disabled:opacity-35 transition"
                  >
                    السابق
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (stepIdx + 1 < activeModule.steps.length) {
                        openModuleStep(activeModule, stepIdx + 1);
                      } else {
                        stopSpeech();
                        setActiveModuleId(null);
                        setEmotion('celebrate');
                      }
                    }}
                    className="flex-1 py-1.5 rounded-lg text-[11px] font-bold text-slate-950 transition"
                    style={{ backgroundColor: effectiveAccent }}
                  >
                    {stepIdx + 1 < activeModule.steps.length ? 'التالي' : 'إنهاء الوحدة ✓'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Reaction Bubble during missions */}
      {!open && !minimized && liveToast && (
        <div
          className={`pointer-events-auto maro-pop-in mb-1.5 max-w-[248px] px-3 py-1.5 rounded-xl text-[11px] font-semibold shadow-xl border ${
            liveToast.tone === 'shock'
              ? 'bg-rose-950/95 border-rose-400/80 text-rose-100 shadow-rose-950/60'
              : liveToast.tone === 'warn'
              ? 'bg-amber-950/92 border-amber-400/70 text-amber-100 shadow-amber-950/50'
              : liveToast.tone === 'proud'
              ? 'bg-yellow-950/90 border-yellow-400/75 text-yellow-100 shadow-yellow-950/50'
              : liveToast.tone === 'encourage'
              ? 'bg-emerald-950/92 border-emerald-400/70 text-emerald-100 shadow-emerald-950/50'
              : 'bg-slate-900/95 border-cyan-400/60 text-cyan-100'
          }`}
        >
          {liveToast.text}
        </div>
      )}

      {/* Hint Pill (hidden on HomePage where the hero speech bubble sits beside Maro) */}
      {!open && !minimized && !liveToast && showHint && !isHeroDocked && (
        <button
          type="button"
          onClick={() => {
            setHintDismissed(true);
            setOpen(true);
            speakArabic('أهلاً بك يا هندسة! أنا مارو، جاهز لمساعدتك في كل جزء بالمنصة.');
          }}
          className={`pointer-events-auto maro-hint-bob mb-1 px-2.5 py-1 rounded-full text-[10.5px] font-semibold shadow-lg flex items-center gap-1.5 ${glassClass}`}
        >
          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: effectiveAccent }} />
          <span className="whitespace-nowrap">{isAr ? 'اسأل مارو عن أي جزء في المنصة' : 'Ask Maro about any tool'}</span>
        </button>
      )}

      {/* Interactive 2D/3D Animated Maro Mascot OR Minimized Pill */}
      {!minimized ? (
        <div
          className={`pointer-events-auto relative shrink-0 touch-none group ${isHeroDocked ? 'maro-robot-float drop-shadow-[0_18px_36px_rgba(0,0,0,0.62)]' : ''}`}
          style={{
            width: `${activeW}px`,
            height: `${activeH}px`,
            transition: avatarTransition,
          }}
          onPointerEnter={() => setAvatarHovered(true)}
          onPointerLeave={() => setAvatarHovered(false)}
        >
          <div
            onPointerDown={handleAvatarPointerDown}
            onPointerMove={handleAvatarPointerMove}
            onPointerUp={handleAvatarPointerUp}
            onDoubleClick={(e) => {
              e.stopPropagation();
              triggerPokeReaction();
            }}
            title={
              isAr
                ? isHeroDocked
                  ? 'اضغط للتحدث مع مارو أو اضغط مرتين للتفاعل'
                  : 'اضغط لفتح الشرح، اضغط مرتين للتفاعل، أو اسحب لنقل مارو'
                : isHeroDocked
                ? 'Click to chat with Maro or double-click to play'
                : 'Click to chat, double-click to play, or drag to move Maro'
            }
            className={`w-full h-full cursor-pointer transition-transform duration-200 group-hover:scale-[1.04] ${
              isHeroDocked ? '' : 'active:cursor-grabbing'
            }`}
          >
            <Maro2DCharacter
              style={activeStyle}
              emotion={emotion}
              accentHex={effectiveAccent}
              isSpeaking={isSpeaking}
              isHovered={avatarHovered}
              pokeNonce={pokeNonce}
            />
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerPokeReaction();
            }}
            title={isAr ? 'تفاعل مع مارو' : 'Wave at Maro'}
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute top-0 end-0 w-6 h-6 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white text-[11px] leading-none flex items-center justify-center border border-slate-500/50 transition"
          >
            ✨
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              stopSpeech();
              setOpen(false);
              setMinimized(true);
            }}
            title={isAr ? 'تصغير مارو' : 'Minimize Maro'}
            className="opacity-0 group-hover:opacity-90 focus:opacity-100 hover:opacity-100 absolute top-0 start-0 w-5 h-5 rounded-full bg-slate-900/85 text-white text-[11px] leading-none flex items-center justify-center border border-slate-500/60 transition"
          >
            –
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setMinimized(false);
            setPokeNonce((n) => n + 1);
          }}
          className={`pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-full shadow-xl hover:scale-105 transition ${glassClass}`}
        >
          <span className="w-8 h-8 shrink-0 -my-1.5">
            <Maro2DCharacter
              style={activeStyle}
              emotion="idle"
              accentHex={effectiveAccent}
              interactive={false}
            />
          </span>
          <span className="text-xs font-bold">{isAr ? 'مارو' : 'Maro'}</span>
        </button>
      )}
    </div>
  );
};
