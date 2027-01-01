import React, { useMemo } from 'react';
import { Box, CircuitBoard, Cpu, Play, Sparkles } from 'lucide-react';
import { CircuitProject } from '../types/circuit';
import { isLightColor, StudioLang, StudioPage, StudioProfile, StudioWorkspaceMode } from '../types/studio';
import cardBreadboard from '../assets/images/card_breadboard_1798368183901.jpg';
import cardKl31001 from '../assets/images/card_kl31001_1798368183612.jpg';
import cardSolder from '../assets/images/card_solder_1798368183784.jpg';

interface HomePageProps {
  lang: StudioLang;
  profile: StudioProfile;
  onNavigate: (page: StudioPage) => void;
  onOpenWorkspaceMode?: (mode: StudioWorkspaceMode) => void;
  onOpenProject: (proj: CircuitProject, workspaceMode?: '3d' | 'solder' | 'arena' | 'pcb') => void;
  onStartHardwarePrompt?: (prompt: string) => void;
}

/**
 * Full-bleed glowing isometric microchip & PCB circuit backdrop (pure vector + radial bloom).
 * Scales cleanly at any resolution with zero baked-in text and full dark/light adaptation.
 */
const IsometricChipBackdrop: React.FC<{ isLight: boolean; accent: string; isAr: boolean }> = ({
  isLight,
  accent,
  isAr,
}) => {
  const traceColor = accent;
  const traceSoft = `color-mix(in srgb, ${accent} ${isLight ? '26%' : '28%'}, transparent)`;
  const chipShell = isLight ? 'var(--bg-elevated)' : 'var(--bg-panel)';
  const chipSideL = isLight ? 'var(--border-subtle)' : 'var(--bg-inset)';
  const chipSideR = isLight ? 'var(--grid-line)' : 'var(--bg-viewport)';
  const pinColor = isLight ? '#648C9E' : '#B6D0D8';
  const dieBg = accent;

  // Generate radiating isometric PCB traces outward from the center microchip (cx=620, cy=360)
  const traces = useMemo(
    () => [
      // Upper-left diagonal traces
      { d: 'M535 315 L440 260 L370 260 L260 196', bright: true },
      { d: 'M548 308 L465 258 L465 225 L350 158', bright: false },
      { d: 'M522 325 L415 264 L320 318 L180 238', bright: true },
      { d: 'M562 298 L495 258 L420 214 L305 148', bright: false },
      { d: 'M576 290 L510 250 L510 175 L410 116', bright: true },
      { d: 'M592 282 L548 256 L548 165 L485 128', bright: false },
      // Upper-right diagonal traces
      { d: 'M655 288 L735 242 L820 242 L955 164', bright: true },
      { d: 'M670 296 L760 244 L760 195 L880 126', bright: false },
      { d: 'M686 305 L795 242 L890 296 L1040 210', bright: true },
      { d: 'M640 280 L695 248 L695 170 L785 118', bright: false },
      { d: 'M702 315 L815 250 L920 190', bright: true },
      // Lower-left diagonal traces
      { d: 'M525 362 L410 428 L330 428 L205 500', bright: true },
      { d: 'M540 370 L435 432 L435 495 L325 558', bright: true },
      { d: 'M556 380 L470 430 L380 482 L270 546', bright: false },
      { d: 'M572 390 L510 426 L510 518 L420 570', bright: true },
      { d: 'M512 350 L370 432 L265 372 L120 456', bright: false },
      // Lower-right diagonal traces
      { d: 'M650 388 L740 440 L740 520 L850 584', bright: true },
      { d: 'M668 378 L770 436 L870 436 L995 508', bright: true },
      { d: 'M685 368 L800 434 L910 370 L1055 454', bright: false },
      { d: 'M700 356 L825 428 L945 496', bright: true },
      { d: 'M632 398 L692 432 L692 530 L768 574', bright: false },
    ],
    []
  );

  // Small metallic pin arrays along all 4 sides of the isometric microchip
  const pins = useMemo(() => {
    const out: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      // Front-left edge: (522,334) -> (618,390)
      const flx = 524 + t * 88;
      const fly = 336 + t * 50;
      out.push({ x1: flx, y1: fly, x2: flx - 12, y2: fly + 7 });
      // Front-right edge: (618,390) -> (714,334)
      const frx = 626 + t * 88;
      const fry = 386 - t * 50;
      out.push({ x1: frx, y1: fry, x2: frx + 12, y2: fry + 7 });
    }
    return out;
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{
        transform: isAr ? 'scaleX(-1)' : undefined,
      }}
    >
      {/* Ambient radial energy bloom */}
      <div
        className="absolute inset-0"
        style={{
          background: isLight
            ? `radial-gradient(52% 48% at 56% 52%, color-mix(in srgb, ${accent} 20%, transparent) 0%, color-mix(in srgb, ${accent} 8%, transparent) 42%, transparent 72%)`
            : `radial-gradient(48% 46% at 56% 52%, color-mix(in srgb, ${accent} 28%, transparent) 0%, color-mix(in srgb, ${accent} 12%, transparent) 38%, transparent 72%),
               radial-gradient(38% 36% at 84% 38%, color-mix(in srgb, ${accent} 16%, transparent) 0%, transparent 70%)`,
        }}
      />

      <svg
        viewBox="0 0 1200 720"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full"
      >
        <defs>
          <filter id="maroTraceGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="maroDieBloom" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="16" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="maroDieGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--maro-secondary, #A5F3FC)" />
            <stop offset="52%" stopColor={dieBg} />
            <stop offset="100%" stopColor={accent} stopOpacity={isLight ? 0.85 : 0.72} />
          </linearGradient>
          <linearGradient id="maroGlassCap" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={traceColor} stopOpacity={isLight ? 0.25 : 0.38} />
            <stop offset="100%" stopColor={traceColor} stopOpacity={0.04} />
          </linearGradient>
          <radialGradient id="maroFloorHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={traceColor} stopOpacity={isLight ? 0.32 : 0.55} />
            <stop offset="55%" stopColor={traceColor} stopOpacity={isLight ? 0.08 : 0.14} />
            <stop offset="100%" stopColor={traceColor} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle isometric PCB grid */}
        <g opacity={isLight ? 0.22 : 0.14} stroke={traceColor} strokeWidth="0.7">
          {Array.from({ length: 18 }).map((_, i) => (
            <line key={`g1-${i}`} x1={i * 95 - 300} y1="0" x2={i * 95 + 780} y2="625" />
          ))}
          {Array.from({ length: 18 }).map((_, i) => (
            <line key={`g2-${i}`} x1={i * 95 + 300} y1="0" x2={i * 95 - 780} y2="625" />
          ))}
        </g>

        {/* Floor glow halo beneath center processor */}
        <ellipse cx="618" cy="346" rx="290" ry="155" fill="url(#maroFloorHalo)" />

        {/* Radiating PCB copper traces */}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {traces.map((t, idx) => (
            <path
              key={idx}
              d={t.d}
              stroke={t.bright ? traceColor : traceSoft}
              strokeWidth={t.bright ? 2.1 : 1.3}
              opacity={t.bright ? (isLight ? 0.55 : 0.85) : 0.5}
              filter={t.bright && !isLight ? 'url(#maroTraceGlow)' : undefined}
            />
          ))}
        </g>

        {/* Trace via nodes */}
        <g fill={accent} opacity={isLight ? 0.65 : 0.92}>
          {[
            [260, 196], [350, 158], [180, 238], [410, 116], [955, 164],
            [880, 126], [1040, 210], [920, 190], [205, 500], [325, 558],
            [420, 570], [850, 584], [995, 508], [945, 496], [440, 260],
            [735, 242], [410, 428], [770, 436],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r={idx % 3 === 0 ? 3.8 : 2.6} />
          ))}
        </g>

        {/* Secondary translucent glass SMD block — lower-left */}
        <g opacity={isLight ? 0.72 : 0.86}>
          <polygon points="440,468 518,424 576,458 498,502" fill="url(#maroGlassCap)" stroke={traceColor} strokeWidth="1.2" />
          <polygon points="440,468 498,502 498,536 440,502" fill={chipSideL} fillOpacity="0.65" stroke={traceColor} strokeWidth="0.9" />
          <polygon points="498,502 576,458 576,492 498,536" fill={chipSideR} fillOpacity="0.72" stroke={traceColor} strokeWidth="0.9" />
        </g>

        {/* Secondary translucent glass SMD block — lower-right */}
        <g opacity={isLight ? 0.7 : 0.82}>
          <polygon points="755,442 848,390 906,424 813,476" fill="url(#maroGlassCap)" stroke={traceColor} strokeWidth="1.2" />
          <polygon points="755,442 813,476 813,504 755,470" fill={chipSideL} fillOpacity="0.6" stroke={traceColor} strokeWidth="0.9" />
          <polygon points="813,476 906,424 906,452 813,504" fill={chipSideR} fillOpacity="0.68" stroke={traceColor} strokeWidth="0.9" />
        </g>

        {/* Secondary DIP IC chip — upper-left */}
        <g opacity={isLight ? 0.82 : 0.92}>
          <polygon points="390,224 472,176 516,202 434,250" fill={chipShell} stroke={traceColor} strokeWidth="1.1" strokeOpacity="0.55" />
          <polygon points="390,224 434,250 434,268 390,242" fill={chipSideL} stroke={traceColor} strokeWidth="0.8" strokeOpacity="0.35" />
          <polygon points="434,250 516,202 516,220 434,268" fill={chipSideR} stroke={traceColor} strokeWidth="0.8" strokeOpacity="0.35" />
        </g>

        {/* Center hero isometric microchip */}
        <g className="maro-chip-glow">
          {/* Metallic pins */}
          <g stroke={pinColor} strokeWidth="2.8" strokeLinecap="round" opacity={isLight ? 0.72 : 0.9}>
            {pins.map((p, i) => (
              <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} />
            ))}
          </g>

          {/* Chip body slab */}
          <polygon
            points="518,324 618,266 718,324 618,382"
            fill={chipShell}
            stroke={traceColor}
            strokeWidth="1.6"
          />
          <polygon
            points="518,324 618,382 618,402 518,344"
            fill={chipSideL}
            stroke={traceColor}
            strokeWidth="1"
            strokeOpacity="0.5"
          />
          <polygon
            points="618,382 718,324 718,344 618,402"
            fill={chipSideR}
            stroke={traceColor}
            strokeWidth="1"
            strokeOpacity="0.5"
          />

          {/* Glowing silicon die on top */}
          <polygon
            points="556,324 618,288 680,324 618,360"
            fill="url(#maroDieGrad)"
            opacity={isLight ? 0.85 : 0.92}
            filter={!isLight ? 'url(#maroDieBloom)' : undefined}
          />
          {/* Inner etched die lattice */}
          <g stroke="#FFFFFF" strokeOpacity={isLight ? 0.65 : 0.52} strokeWidth="1" fill="none">
            <polygon points="574,324 618,298 662,324 618,350" />
            <line x1="596" y1="311" x2="640" y2="337" />
            <line x1="640" y1="311" x2="596" y2="337" />
            <rect x="611" y="317" width="14" height="14" transform="rotate(45 618 324)" />
          </g>
        </g>

        {/* Small floating crystal prism behind robot area */}
        <g opacity={isLight ? 0.55 : 0.8}>
          <polygon points="732,148 764,190 732,208 700,190" fill="url(#maroGlassCap)" stroke={traceColor} strokeWidth="1.2" />
          <polygon points="732,148 732,208 764,190" fill={dieBg} fillOpacity="0.22" />
          <polygon points="732,148 732,208 700,190" fill={dieBg} fillOpacity="0.1" />
        </g>
      </svg>

      {/* Directional readability vignette over the start headline side */}
      <div
        className="absolute inset-0"
        style={{
          background: isLight
            ? 'linear-gradient(90deg, color-mix(in srgb, var(--bg-canvas) 92%, transparent) 0%, color-mix(in srgb, var(--bg-canvas) 54%, transparent) 38%, color-mix(in srgb, var(--bg-canvas) 8%, transparent) 72%, color-mix(in srgb, var(--bg-canvas) 22%, transparent) 100%)'
            : 'linear-gradient(90deg, color-mix(in srgb, var(--bg-canvas) 90%, transparent) 0%, color-mix(in srgb, var(--bg-canvas) 50%, transparent) 38%, color-mix(in srgb, var(--bg-canvas) 8%, transparent) 70%, color-mix(in srgb, var(--bg-canvas) 38%, transparent) 100%)',
        }}
      />
    </div>
  );
};

export const HomePage: React.FC<HomePageProps> = ({
  lang,
  profile,
  onNavigate,
  onOpenWorkspaceMode,
  onOpenProject,
  onStartHardwarePrompt,
}) => {
  const isAr = lang === 'ar';
  const isLight = isLightColor(profile.customColors.panelBgHex);
  const accent = profile.customColors.accentHex || '#1FD2E7';

  // Suppress unused prop lint warnings safely without altering App.tsx contract
  void [onOpenProject, onStartHardwarePrompt];

  const handleLaunchStudio = (mode: StudioWorkspaceMode = '3d') => {
    if (onOpenWorkspaceMode) {
      onOpenWorkspaceMode(mode);
    } else {
      onNavigate('studio');
    }
  };

  const previewCards: Array<{
    id: string;
    title: string;
    img: string;
    accentColor: string;
    overlayTone: string;
    onClick: () => void;
  }> = [
    {
      id: 'breadboard',
      title: isAr ? 'محاكي لوحة التجارب' : 'Breadboard Sim',
      img: cardBreadboard,
      accentColor: accent,
      overlayTone: 'from-black/75 via-black/15 to-transparent',
      onClick: () => handleLaunchStudio('3d'),
    },
    {
      id: 'kl31001',
      title: isAr ? 'مختبر KL-31001' : 'KL-31001 Lab',
      img: cardKl31001,
      accentColor: 'var(--maro-secondary, #65D4E6)',
      overlayTone: 'from-black/75 via-black/15 to-transparent',
      onClick: () => onNavigate('kl31001'),
    },
    {
      id: 'solder',
      title: isAr ? 'وضع اللحام الحراري' : 'Soldering Cycle',
      img: cardSolder,
      accentColor: accent,
      overlayTone: 'from-black/80 via-black/20 to-amber-500/15',
      onClick: () => handleLaunchStudio('solder'),
    },
  ];

  return (
    <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col justify-between text-[var(--text-primary)]">
      {/* Full-bleed glowing isometric PCB & Microchip backdrop */}
      <IsometricChipBackdrop isLight={isLight} accent={accent} isAr={isAr} />

      {/* ===== HERO MIDDLE STAGE: Headline (start) + Floating Robot Cat (end) ===== */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col lg:flex-row items-start lg:items-center justify-center lg:justify-between gap-6 px-6 sm:px-10 lg:px-14 pt-6 pb-2">
        {/* Headline & Capabilities */}
        <div className="max-w-[460px] space-y-5 lg:mt-4">
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.95rem)] font-bold leading-[1.12] tracking-[-0.025em] text-balance drop-shadow-[0_2px_20px_rgba(0,0,0,0.45)]">
            {isAr
              ? 'محاكي إلكترونيات ولوحات تجارب ومختبر منطق رقمي تفاعلي.'
              : 'Interactive 2D/3D electronics, breadboard, and logic lab simulator.'}
          </h1>

          {/* Hairline divider matching reference */}
          <div className="h-px w-full max-w-[360px] bg-[var(--maro-hairline)]" />

          {/* Clean real capability strip (2D / 3D / PCB / WebGL) */}
          <div className="flex flex-wrap items-center gap-3.5 text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-85">
              <Cpu className="w-4 h-4" style={{ color: accent }} />
              <span>2D</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-85">
              <Box className="w-4 h-4" style={{ color: accent }} />
              <span>3D</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-85">
              <CircuitBoard className="w-4 h-4" style={{ color: accent }} />
              <span>PCB</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-[var(--maro-hairline)] bg-[var(--bg-panel)]/55 text-[10.5px] font-mono-tech font-bold text-[var(--text-primary)]">
              <Sparkles className="w-3 h-3" style={{ color: accent }} />
              <span>WebGL</span>
            </span>
          </div>
        </div>

        {/* Frameless Floating 3D Robot Cat + Translucent Speech Bubble */}
        <div className="relative self-end lg:self-center me-0 lg:me-4 hidden sm:flex items-center justify-center shrink-0">
          {/* Speech Bubble */}
          <div
            className="maro-bubble-glass relative -top-20 lg:-top-24 me-[-26px] z-20 px-4 py-2 rounded-xl text-[13px] font-semibold whitespace-nowrap"
          >
            {isAr ? 'جاهز للمحاكاة؟' : 'Ready to simulate?'}
            <span
              aria-hidden="true"
              className="absolute top-1/2 -translate-y-1/2 end-[-6px] w-3 h-3 rotate-45"
              style={{
                background: 'color-mix(in srgb, var(--bg-panel) 90%, transparent)',
                borderTop: isAr ? 'none' : '1px solid var(--maro-copper-line, var(--border-subtle))',
                borderRight: isAr ? 'none' : '1px solid var(--maro-copper-line, var(--border-subtle))',
                borderBottom: isAr ? '1px solid var(--maro-copper-line, var(--border-subtle))' : 'none',
                borderLeft: isAr ? '1px solid var(--maro-copper-line, var(--border-subtle))' : 'none',
              }}
            />
          </div>

          {/* Ground glow aura */}
          <div
            aria-hidden="true"
            className="absolute bottom-6 w-48 h-14 rounded-full blur-2xl opacity-55"
            style={{ backgroundColor: accent }}
          />

          {/* Reserved slot for the live morphing MaroGuideWidget character */}
          <div
            data-maro-hero-slot
            aria-hidden="true"
            className="relative z-10 w-[200px] h-[220px] lg:w-[270px] lg:h-[300px] xl:w-[300px] xl:h-[330px] pointer-events-none select-none"
          />
        </div>
      </div>

      {/* ===== BOTTOM LAUNCH ZONE: Signature Cyan Curved Ribbon + LAUNCH Button + 3 Preview Cards ===== */}
      <div className="relative z-20 shrink-0 min-h-[126px] sm:min-h-[146px] flex flex-col justify-end">
        {/* Sweeping Electric-Cyan Curved Ribbon */}
        <svg
          viewBox="0 0 1200 150"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full"
          style={{ transform: isAr ? 'scaleX(-1)' : undefined }}
        >
          <defs>
            <linearGradient id="maroRibbonFill" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={accent} />
              <stop offset="55%" stopColor="var(--maro-secondary, #22D9EF)" />
              <stop offset="100%" stopColor={accent} stopOpacity="0.82" />
            </linearGradient>
            <linearGradient id="maroDockBg" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--bg-panel)" stopOpacity="0.96" />
              <stop offset="100%" stopColor="var(--chrome-frame-bg)" stopOpacity="0.99" />
            </linearGradient>
          </defs>

          {/* Dark/Light docked corner fill under the curved launch wave */}
          <path
            d="M0,18 L245,18 C320,18 338,136 420,136 L1200,136 L1200,150 L0,150 Z"
            fill="url(#maroDockBg)"
          />
          {/* Bold sweeping cyan ribbon lip */}
          <path
            d="M0,12 L245,12 C328,12 346,130 422,130 L1200,130 L1200,136 L420,136 C338,136 320,24 245,24 L0,24 Z"
            fill="url(#maroRibbonFill)"
          />
        </svg>

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4 px-5 sm:px-7 pb-4 pt-6">
          {/* Glowing Cyan LAUNCH Pill Button */}
          <button
            type="button"
            onClick={() => handleLaunchStudio('3d')}
            className="maro-launch-btn h-[60px] sm:h-[66px] min-w-[215px] sm:min-w-[244px] px-6 rounded-full inline-flex items-center justify-center gap-4 shrink-0 self-start sm:self-end"
          >
            <span
              className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-inner"
              style={{ backgroundColor: 'var(--bg-inset)', color: accent }}
            >
              <Play className="w-4 h-4 fill-current ms-0.5" />
            </span>
            <span className="flex flex-col items-start leading-tight">
              <span className="font-display text-[20px] font-black tracking-wide uppercase">
                {isAr ? 'ابدأ الآن' : 'LAUNCH'}
              </span>
              <span className="text-[10.5px] font-mono-tech font-bold opacity-80 tracking-wider">
                {isAr ? 'v2.4 • جاهز' : 'v2.4 • ONLINE'}
              </span>
            </span>
          </button>

          {/* 3 Sleek Bottom-End Thumbnail Preview Cards */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5 w-full sm:w-auto sm:max-w-[540px] lg:max-w-[600px]">
            {previewCards.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={card.onClick}
                className="maro-os-card group relative h-[76px] sm:h-[94px] w-full sm:w-[162px] lg:w-[180px] text-start"
              >
                <img
                  src={card.img}
                  alt={card.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-300"
                />
                <div className={`absolute inset-0 bg-gradient-to-t ${card.overlayTone}`} />
                <div
                  aria-hidden="true"
                  className="absolute top-2 end-2 w-2 h-2 rounded-full ring-2 ring-black/45"
                  style={{ backgroundColor: card.accentColor }}
                />
                <span className="absolute bottom-2 inset-x-2.5 text-[11px] sm:text-[12px] font-bold text-white truncate drop-shadow">
                  {card.title}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
