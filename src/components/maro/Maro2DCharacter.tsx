import React, { useEffect, useRef, useState } from 'react';
import { MaroStyleId } from '../../types/studio';

export type MaroEmotion =
  | 'idle'
  | 'explain'
  | 'think'
  | 'celebrate'
  | 'speak'
  | 'fail'
  | 'shock'
  | 'proud'
  | 'encourage';

const STRONG_EMOTIONS: ReadonlySet<MaroEmotion> = new Set([
  'fail',
  'shock',
  'celebrate',
  'proud',
  'encourage',
  'think',
]);

const CONFETTI_SPECS: Array<{ top: string; left: string; tx: string; ty: string; delay: string; color: string }> = [
  { top: '18%', left: '22%', tx: '-26px', ty: '-30px', delay: '0s', color: '#FACC15' },
  { top: '16%', left: '78%', tx: '26px', ty: '-28px', delay: '0.2s', color: '#34D399' },
  { top: '34%', left: '14%', tx: '-30px', ty: '-14px', delay: '0.45s', color: '#38BDF8' },
  { top: '32%', left: '84%', tx: '30px', ty: '-18px', delay: '0.65s', color: '#F472B6' },
  { top: '12%', left: '50%', tx: '8px', ty: '-34px', delay: '0.35s', color: '#FB923C' },
];

export interface Maro2DCharacterProps {
  style: MaroStyleId;
  emotion: MaroEmotion;
  accentHex: string;
  isSpeaking?: boolean;
  isHovered?: boolean;
  pokeNonce?: number;
  interactive?: boolean;
  className?: string;
}

const ROBOT_3D_SRC = '/maro-robot-3d.png';
const ROBOT_2D_SRC = '/maro-robot-2d.png';

const PORTRAIT_MAP: Record<MaroStyleId, { src: string; alt: string }> = {
  classic: {
    src: ROBOT_3D_SRC,
    alt: 'مارو — الروبوت 3D',
  },
  tech: {
    src: ROBOT_2D_SRC,
    alt: 'مارو — الروبوت 2D',
  },
  chibi: {
    src: ROBOT_2D_SRC,
    alt: 'مارو — الروبوت 2D',
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const Maro2DCharacter: React.FC<Maro2DCharacterProps> = ({
  style,
  emotion,
  accentHex,
  isSpeaking = false,
  isHovered = false,
  pokeNonce = 0,
  interactive = true,
  className = '',
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const tiltRef = useRef<HTMLDivElement | null>(null);
  const targetPtrRef = useRef({ x: 0, y: 0 });
  const currentPtrRef = useRef({ x: 0, y: 0 });

  const [pokeActive, setPokeActive] = useState(false);
  const [selfHover, setSelfHover] = useState(false);
  const prevPokeRef = useRef(pokeNonce);

  const effectiveAccent =
    accentHex && /^#[0-9a-fA-F]{3,6}$/.test(accentHex) ? accentHex : '#1FD2E7';

  const hovered = isHovered || selfHover;
  const effectiveEmotion: MaroEmotion = pokeActive
    ? 'celebrate'
    : STRONG_EMOTIONS.has(emotion)
    ? emotion
    : isSpeaking
    ? 'speak'
    : emotion;

  const portrait = PORTRAIT_MAP[style] ?? PORTRAIT_MAP.classic;

  useEffect(() => {
    if (pokeNonce === prevPokeRef.current) return;
    prevPokeRef.current = pokeNonce;
    setPokeActive(true);
    const t = window.setTimeout(() => setPokeActive(false), 950);
    return () => window.clearTimeout(t);
  }, [pokeNonce]);

  // Subtle 3D tilt following cursor directly on the floating cat silhouette
  useEffect(() => {
    if (!interactive) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const onPointerMove = (e: PointerEvent) => {
      const el = wrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = (e.clientX - cx) / Math.max(180, window.innerWidth * 0.36);
      const dy = (e.clientY - cy) / Math.max(180, window.innerHeight * 0.36);
      targetPtrRef.current.x = clamp(dx, -1, 1);
      targetPtrRef.current.y = clamp(dy, -1, 1);
    };

    const onPointerLeave = () => {
      targetPtrRef.current.x = 0;
      targetPtrRef.current.y = 0;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);

    let rafId = 0;
    const tick = () => {
      if (!document.hidden) {
        const cur = currentPtrRef.current;
        const tgt = targetPtrRef.current;
        cur.x += (tgt.x - cur.x) * 0.12;
        cur.y += (tgt.y - cur.y) * 0.12;

        if (tiltRef.current) {
          const rotY = (cur.x * 8).toFixed(2);
          const rotX = (-cur.y * 6).toFixed(2);
          tiltRef.current.style.transform = `perspective(560px) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [interactive]);

  const stateClass = pokeActive
    ? 'maro2d-state-poke'
    : effectiveEmotion === 'shock'
    ? 'maro2d-state-shock'
    : effectiveEmotion === 'fail'
    ? 'maro2d-state-fail'
    : effectiveEmotion === 'proud'
    ? 'maro2d-state-proud'
    : effectiveEmotion === 'encourage'
    ? 'maro2d-state-encourage'
    : effectiveEmotion === 'celebrate'
    ? 'maro2d-state-celebrate'
    : effectiveEmotion === 'think'
    ? 'maro2d-state-think'
    : effectiveEmotion === 'speak'
    ? 'maro2d-state-speak'
    : effectiveEmotion === 'explain'
    ? 'maro2d-state-explain'
    : 'maro2d-state-idle';

  const isCompact = !interactive;
  const glowColor =
    effectiveEmotion === 'shock'
      ? '#FB7185'
      : effectiveEmotion === 'fail'
      ? '#F59E0B'
      : effectiveEmotion === 'proud'
      ? '#FACC15'
      : effectiveEmotion === 'encourage'
      ? '#34D399'
      : effectiveAccent;
  const activeGlow =
    hovered ||
    isSpeaking ||
    effectiveEmotion === 'speak' ||
    effectiveEmotion === 'celebrate' ||
    effectiveEmotion === 'shock' ||
    effectiveEmotion === 'fail' ||
    effectiveEmotion === 'proud' ||
    effectiveEmotion === 'encourage';

  const silhouetteFilter = isCompact
    ? 'drop-shadow(0 2px 4px rgba(0,0,0,0.45))'
    : activeGlow
    ? `drop-shadow(0 0 14px ${glowColor}88) drop-shadow(0 12px 18px rgba(0,0,0,0.52))`
    : 'drop-shadow(0 10px 16px rgba(0,0,0,0.48))';

  const showAuraRing =
    !isCompact && (isSpeaking || effectiveEmotion === 'speak' || effectiveEmotion === 'shock' || effectiveEmotion === 'celebrate' || effectiveEmotion === 'proud');
  const showConfetti = !isCompact && (effectiveEmotion === 'celebrate' || effectiveEmotion === 'proud');

  return (
    <div
      ref={wrapRef}
      className={`relative w-full h-full flex items-center justify-center select-none bg-transparent ${className}`}
      onPointerEnter={() => interactive && setSelfHover(true)}
      onPointerLeave={() => interactive && setSelfHover(false)}
    >
      {/* Floating Character Wrapper — completely frameless with no box */}
      <div className={`relative w-full h-full flex items-center justify-center ${interactive ? stateClass : ''}`}>
        {/* Soft circular speaking / alert / celebration aura behind cat silhouette */}
        {showAuraRing && (
          <>
            <span
              className="absolute inset-2 rounded-full border-2 pointer-events-none maro2d-speak-ring opacity-65"
              style={{ borderColor: glowColor }}
            />
            <span
              className="absolute inset-2 rounded-full border pointer-events-none maro2d-speak-ring-delayed opacity-45"
              style={{ borderColor: glowColor }}
            />
          </>
        )}

        {/* Orbiting celebration confetti sparkles */}
        {showConfetti &&
          CONFETTI_SPECS.map((sp, i) => (
            <span
              key={i}
              aria-hidden="true"
              className="absolute w-2 h-2 rounded-sm pointer-events-none maro2d-confetti shadow-sm"
              style={
                {
                  top: sp.top,
                  left: sp.left,
                  backgroundColor: i === 2 ? effectiveAccent : sp.color,
                  animationDelay: sp.delay,
                  '--tx': sp.tx,
                  '--ty': sp.ty,
                } as React.CSSProperties
              }
            />
          ))}

        {/* Transparent Floating Robot Cat Cutout — no box, no border, no background */}
        <div
          ref={tiltRef}
          className="relative w-full h-full flex items-center justify-center bg-transparent transition-[filter] duration-200"
          style={{ filter: silhouetteFilter }}
        >
          <img
            src={portrait.src}
            alt={portrait.alt}
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-full h-full object-contain block pointer-events-none select-none"
          />
        </div>

        {/* Live Voice Equalizer Strip (floating beneath paws whenever speaking) */}
        {(isSpeaking || effectiveEmotion === 'speak') && !isCompact && (
          <div
            className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex items-end gap-[2.5px] px-2.5 py-1 rounded-full bg-[#0C0D11]/90 border shadow-lg"
            style={{ borderColor: `${glowColor}bb` }}
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className="w-[3px] rounded-full maro2d-eq-bar"
                style={{
                  backgroundColor: glowColor,
                  animationDelay: `${i * 0.11}s`,
                }}
              />
            ))}
          </div>
        )}

        {/* Thinking Dots Badge */}
        {effectiveEmotion === 'think' && !isCompact && (
          <div
            className="absolute -top-1 -end-1 flex items-center gap-1 px-2 py-1 rounded-full bg-[#0C0D11]/90 border shadow-lg"
            style={{ borderColor: `${effectiveAccent}aa` }}
          >
            <span className="w-1.5 h-1.5 rounded-full maro2d-think-dot-1" style={{ backgroundColor: effectiveAccent }} />
            <span className="w-1.5 h-1.5 rounded-full maro2d-think-dot-2" style={{ backgroundColor: effectiveAccent }} />
            <span className="w-1.5 h-1.5 rounded-full maro2d-think-dot-3" style={{ backgroundColor: effectiveAccent }} />
          </div>
        )}

        {/* Explain </> Corner Badge */}
        {effectiveEmotion === 'explain' && !isCompact && (
          <div
            className="absolute -bottom-1 -end-1 px-1.5 py-0.5 rounded-md bg-[#0C0D11]/90 border text-[9px] font-mono font-bold shadow-lg maro2d-burst"
            style={{ borderColor: effectiveAccent, color: effectiveAccent }}
          >
            &lt;/&gt;
          </div>
        )}

        {/* Celebrate / Poke Checkmark Badge */}
        {effectiveEmotion === 'celebrate' && !isCompact && (
          <div
            className="absolute -top-1 -end-1 w-6 h-6 rounded-full flex items-center justify-center text-[#0C0D11] text-xs font-black shadow-lg border-2 border-[#0C0D11] maro2d-burst"
            style={{ backgroundColor: effectiveAccent }}
          >
            ★
          </div>
        )}

        {/* Proud Trophy/Star Badge */}
        {effectiveEmotion === 'proud' && !isCompact && (
          <div
            className="absolute -top-1.5 -end-1.5 w-7 h-7 rounded-full flex items-center justify-center text-[#0C0D11] text-[13px] font-black shadow-lg border-2 border-[#0C0D11] maro2d-burst"
            style={{ backgroundColor: '#FACC15', boxShadow: '0 0 12px rgba(250,204,21,0.7)' }}
          >
            🏆
          </div>
        )}

        {/* Encourage Sparkle Badge */}
        {effectiveEmotion === 'encourage' && !isCompact && (
          <div
            className="absolute -top-1 -end-1 w-6 h-6 rounded-full flex items-center justify-center text-[#0C0D11] text-xs font-black shadow-lg border-2 border-[#0C0D11] maro2d-burst"
            style={{ backgroundColor: '#34D399', boxShadow: '0 0 10px rgba(52,211,153,0.65)' }}
          >
            ✦
          </div>
        )}

        {/* Fail Supportive Badge */}
        {effectiveEmotion === 'fail' && !isCompact && (
          <div
            className="absolute -top-1 -end-1 w-6 h-6 rounded-full flex items-center justify-center text-[#0C0D11] text-xs font-black shadow-lg border-2 border-[#0C0D11] maro2d-burst"
            style={{ backgroundColor: '#F59E0B', boxShadow: '0 0 10px rgba(245,158,11,0.65)' }}
          >
            !
          </div>
        )}

        {/* Shock Short-Circuit Alert Badge */}
        {effectiveEmotion === 'shock' && !isCompact && (
          <div
            className="absolute -top-1.5 -end-1.5 w-7 h-7 rounded-full flex items-center justify-center text-white text-[13px] font-black shadow-lg border-2 border-[#0C0D11] maro2d-burst"
            style={{ backgroundColor: '#EF4444', boxShadow: '0 0 14px rgba(239,68,68,0.85)' }}
          >
            ⚡
          </div>
        )}
      </div>

      {/* Subtle ambient shadow floating under the cat's paws */}
      {!isCompact && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-[52%] h-2.5 rounded-full bg-black/50 blur-[6px] pointer-events-none"
        />
      )}
    </div>
  );
};
