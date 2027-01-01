import React, { useMemo, useRef, useState } from 'react';
import { Copy, Play, Square } from 'lucide-react';
import { ARDUINO_CPP_PRESETS, LAB_SCRIPT_PRESETS } from '../../data/roboticsLabData';
import { StudioLang } from '../../types/studio';

export const RoboticsPidAndIkPanel: React.FC<{
  lang: StudioLang;
  onApplyArmAngles: (shoulderDeg: number, elbowDeg: number) => void;
}> = ({ lang, onApplyArmAngles }) => {
  const isAr = lang === 'ar';
  const [mode, setMode] = useState<'pid' | 'ik'>('pid');

  // PID params
  const [kp, setKp] = useState(2.2);
  const [ki, setKi] = useState(0.6);
  const [kd, setKd] = useState(0.35);

  const pidTrace = useMemo(() => {
    const target = 1.0;
    let y = 0;
    let v = 0;
    let integ = 0;
    let prevErr = target - y;
    const dt = 0.04;
    const pts: number[] = [];
    let maxVal = 0;
    for (let i = 0; i < 120; i++) {
      const err = target - y;
      integ = Math.max(-5, Math.min(5, integ + err * dt));
      const deriv = (err - prevErr) / dt;
      prevErr = err;
      const u = kp * err + ki * integ + kd * deriv;
      const acc = u - 1.2 * v;
      v += acc * dt;
      y += v * dt;
      pts.push(y);
      if (y > maxVal) maxVal = y;
    }
    const steadyErr = Math.abs(target - (pts[pts.length - 1] ?? 0));
    const overshoot = Math.max(0, (maxVal - target) * 100);
    const poly = pts
      .map((val, i) => {
        const x = 16 + (i / 119) * 288;
        const py = 112 - Math.max(-0.2, Math.min(1.6, val)) * 62;
        return `${x.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(' ');
    return { poly, overshoot, steadyErr };
  }, [kp, ki, kd]);

  // 2-Link IK
  const L1 = 68;
  const L2 = 56;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [target, setTarget] = useState<{ x: number; y: number }>({ x: 76, y: 54 });
  const draggingRef = useRef(false);

  const ik = useMemo(() => {
    const dRaw = Math.hypot(target.x, target.y);
    const d = Math.max(18, Math.min(L1 + L2 - 2, dRaw));
    const nx = (target.x / Math.max(1, dRaw)) * d;
    const ny = (target.y / Math.max(1, dRaw)) * d;
    const cos2 = Math.max(-1, Math.min(1, (d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2)));
    const theta2 = Math.acos(cos2);
    const k1 = L1 + L2 * Math.cos(theta2);
    const k2 = L2 * Math.sin(theta2);
    const theta1 = Math.atan2(ny, nx) - Math.atan2(k2, k1);
    const elbowX = L1 * Math.cos(theta1);
    const elbowY = L1 * Math.sin(theta1);
    const handX = elbowX + L2 * Math.cos(theta1 + theta2);
    const handY = elbowY + L2 * Math.sin(theta1 + theta2);
    const t1Deg = Math.round((theta1 * 180) / Math.PI);
    const t2Deg = Math.round((theta2 * 180) / Math.PI);
    return { elbowX, elbowY, handX, handY, t1Deg, t2Deg };
  }, [target]);

  const updateIkFromClient = (clientX: number, clientY: number) => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * 300;
    const sy = ((clientY - rect.top) / rect.height) * 190;
    setTarget({ x: sx - 150, y: Math.max(6, 160 - sy) });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 studio-inset border border-[var(--border-subtle)] p-1 studio-ui-radius-sm">
        <button
          type="button"
          onClick={() => setMode('pid')}
          className={`py-1.5 studio-ui-radius-sm text-xs font-medium transition-colors ${
            mode === 'pid' ? 'studio-elevated text-[var(--text-primary)] font-semibold' : 'text-[var(--text-muted)]'
          }`}
        >
          {isAr ? 'ضبط متحكم PID' : 'PID Loop Tuner'}
        </button>
        <button
          type="button"
          onClick={() => setMode('ik')}
          className={`py-1.5 studio-ui-radius-sm text-xs font-medium transition-colors ${
            mode === 'ik' ? 'studio-elevated text-[var(--text-primary)] font-semibold' : 'text-[var(--text-muted)]'
          }`}
        >
          {isAr ? 'الكينماتيكا العكسية IK' : 'Inverse Kinematics'}
        </button>
      </div>

      {mode === 'pid' ? (
        <div className="space-y-3.5">
          <svg viewBox="0 0 320 130" className="w-full h-36 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm">
            <line x1="16" y1={112 - 62} x2="304" y2={112 - 62} stroke="var(--text-muted)" strokeDasharray="4 4" strokeWidth="1" />
            <text x="20" y={112 - 67} fill="var(--text-muted)" fontSize="9">Setpoint (1.0)</text>
            <polyline points={pidTrace.poly} fill="none" stroke="var(--accent-primary)" strokeWidth="2.2" />
          </svg>
          <div className="grid grid-cols-2 gap-2">
            <div className="studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm px-2.5 py-2">
              <div className="text-[11px] text-[var(--text-muted)]">{isAr ? 'التجاوز (Overshoot)' : 'Overshoot'}</div>
              <div className="font-mono-tech text-sm font-semibold">{pidTrace.overshoot.toFixed(1)}%</div>
            </div>
            <div className="studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm px-2.5 py-2">
              <div className="text-[11px] text-[var(--text-muted)]">{isAr ? 'الخطأ المستقر' : 'Steady Error'}</div>
              <div className="font-mono-tech text-sm font-semibold">{pidTrace.steadyErr.toFixed(3)}</div>
            </div>
          </div>
          <div className="space-y-2.5">
            {([['Kp (Proportional)', kp, 0, 8, 0.1, setKp], ['Ki (Integral)', ki, 0, 4, 0.05, setKi], ['Kd (Derivative)', kd, 0, 2, 0.05, setKd]] as const).map(([lbl, val, mn, mx, st, set]) => (
              <div key={lbl} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">{lbl}</span>
                  <span className="font-mono-tech font-semibold">{val.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={mn}
                  max={mx}
                  step={st}
                  value={val}
                  onChange={(e) => set(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)] h-1.5"
                />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          <p className="text-xs text-[var(--text-secondary)]">
            {isAr
              ? 'اسحب أو انقر داخل نطاق الذراع لحساب زاويتي الكتف والمرفق وإرسالهما مباشرةً للنموذج ثلاثي الأبعاد.'
              : 'Click or drag inside the reach arc to solve shoulder and elbow angles, then send them to the 3D arm.'}
          </p>
          <svg
            ref={svgRef}
            viewBox="0 0 300 190"
            onPointerDown={(e) => {
              draggingRef.current = true;
              updateIkFromClient(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (draggingRef.current) updateIkFromClient(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            onPointerLeave={() => {
              draggingRef.current = false;
            }}
            className="w-full h-48 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm cursor-crosshair touch-none"
          >
            <circle cx="150" cy="160" r={L1 + L2} fill="none" stroke="var(--border-subtle)" strokeDasharray="4 4" />
            <line x1="20" y1="160" x2="280" y2="160" stroke="var(--border-subtle)" strokeWidth="1.5" />
            <line x1="150" y1="160" x2={150 + ik.elbowX} y2={160 - ik.elbowY} stroke="var(--text-primary)" strokeWidth="6" strokeLinecap="round" />
            <line x1={150 + ik.elbowX} y1={160 - ik.elbowY} x2={150 + ik.handX} y2={160 - ik.handY} stroke="var(--accent-primary)" strokeWidth="5" strokeLinecap="round" />
            <circle cx="150" cy="160" r="6" fill="var(--text-primary)" />
            <circle cx={150 + ik.elbowX} cy={160 - ik.elbowY} r="5" fill="var(--accent-primary)" />
            <circle cx={150 + ik.handX} cy={160 - ik.handY} r="6.5" fill="#f97316" />
          </svg>
          <div className="grid grid-cols-2 gap-2">
            <div className="studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm px-2.5 py-2">
              <div className="text-[11px] text-[var(--text-muted)]">θ1 ({isAr ? 'الكتف' : 'Shoulder'})</div>
              <div className="font-mono-tech text-sm font-semibold">{ik.t1Deg}°</div>
            </div>
            <div className="studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm px-2.5 py-2">
              <div className="text-[11px] text-[var(--text-muted)]">θ2 ({isAr ? 'المرفق' : 'Elbow'})</div>
              <div className="font-mono-tech text-sm font-semibold">{ik.t2Deg}°</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onApplyArmAngles(Math.max(15, Math.min(165, 180 - ik.t1Deg)), Math.max(25, Math.min(175, 180 - ik.t2Deg)))}
            className="w-full py-2 studio-accent-btn studio-ui-radius-sm text-xs font-semibold hover:opacity-95 transition-opacity"
          >
            {isAr ? 'إرسال الزوايا إلى الذراع 3D' : 'Send Angles to 3D Arm'}
          </button>
        </div>
      )}
    </div>
  );
};

export const RoboticsCodeLabPanel: React.FC<{
  lang: StudioLang;
  sonarDistCm: number;
  onSetJoint: (id: string, val: number) => void;
  onHome: () => void;
  onSetDrive: (patch: { f?: boolean; b?: boolean; l?: boolean; r?: boolean }) => void;
}> = ({ lang, sonarDistCm, onSetJoint, onHome, onSetDrive }) => {
  const isAr = lang === 'ar';
  const [mode, setMode] = useState<'script' | 'ino'>('script');
  const [code, setCode] = useState(LAB_SCRIPT_PRESETS[0].code);
  const [selectedIno, setSelectedIno] = useState(ARDUINO_CPP_PRESETS[0].id);
  const [logs, setLogs] = useState<string[]>([isAr ? 'جاهز للتشغيل.' : 'Ready.']);
  const [running, setRunning] = useState(false);
  const cancelRef = useRef(false);

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, ms);
    });

  const expandLines = (src: string): string[] => {
    const out: string[] = [];
    const lines = src.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].replace(/\/\/.*$/, '').trim();
      if (!l) continue;
      const rep = l.match(/^repeat\s*\(\s*(\d+)\s*\)\s*\{$/);
      if (rep) {
        const count = Math.min(8, Number(rep[1]));
        const block: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('}')) {
          const b = lines[i].replace(/\/\/.*$/, '').trim();
          if (b) block.push(b);
          i++;
        }
        for (let k = 0; k < count; k++) out.push(...block);
      } else {
        out.push(l);
      }
    }
    return out;
  };

  const runScript = async (src: string) => {
    cancelRef.current = false;
    setRunning(true);
    setLogs([isAr ? '▶ جاري تنفيذ الأوامر...' : '▶ Executing sequence...']);
    const lines = expandLines(src);
    for (const line of lines) {
      if (cancelRef.current) break;
      const m = line.match(/^([a-zA-Z]+)\((.*)\)$/);
      if (!m) continue;
      const cmd = m[1].toLowerCase();
      const args = m[2].split(',').map((a) => a.trim().replace(/^["']|["']$/g, ''));
      if (cmd === 'base' || cmd === 'shoulder' || cmd === 'elbow' || cmd === 'wrist') {
        onSetJoint(cmd, Number(args[0]) || 90);
        await sleep(160);
      } else if (cmd === 'grip') {
        const v = args[0] === 'open' ? 95 : args[0] === 'close' ? 12 : Number(args[0]) || 45;
        onSetJoint('grip', v);
        await sleep(180);
      } else if (cmd === 'home') {
        onHome();
        await sleep(240);
      } else if (cmd === 'wait') {
        await sleep(Math.min(2000, Math.max(50, Number(args[0]) || 250)));
      } else if (cmd === 'drive') {
        const dir = args[0] === 'back' ? 'b' : 'f';
        onSetDrive({ [dir]: true });
        await sleep(Math.min(2000, Number(args[1]) || 600));
        onSetDrive({ f: false, b: false, l: false, r: false });
      } else if (cmd === 'turn') {
        const dir = args[0] === 'left' ? 'l' : 'r';
        onSetDrive({ [dir]: true });
        await sleep(Math.min(1800, Number(args[1]) || 450));
        onSetDrive({ f: false, b: false, l: false, r: false });
      } else if (cmd === 'print') {
        const val = args[0] === 'distance()' ? `${sonarDistCm.toFixed(1)} cm` : args[0];
        setLogs((prev) => [...prev.slice(-6), `> ${val}`]);
      }
    }
    onSetDrive({ f: false, b: false, l: false, r: false });
    setLogs((prev) => [...prev.slice(-6), cancelRef.current ? (isAr ? '■ تم الإيقاف' : '■ Stopped') : (isAr ? '✓ اكتمل التنفيذ' : '✓ Done')]);
    setRunning(false);
  };

  const activeIno = ARDUINO_CPP_PRESETS.find((p) => p.id === selectedIno) ?? ARDUINO_CPP_PRESETS[0];

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 gap-1 studio-inset border border-[var(--border-subtle)] p-1 studio-ui-radius-sm">
        <button
          type="button"
          onClick={() => setMode('script')}
          className={`py-1.5 studio-ui-radius-sm text-xs font-medium ${mode === 'script' ? 'studio-elevated font-semibold' : 'text-[var(--text-muted)]'}`}
        >
          {isAr ? 'سكربت مباشر' : 'Live Script'}
        </button>
        <button
          type="button"
          onClick={() => setMode('ino')}
          className={`py-1.5 studio-ui-radius-sm text-xs font-medium ${mode === 'ino' ? 'studio-elevated font-semibold' : 'text-[var(--text-muted)]'}`}
        >
          Arduino C++
        </button>
      </div>

      {mode === 'script' ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {LAB_SCRIPT_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setCode(p.code)}
                className="px-2 py-1 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)] text-[11px] font-medium hover:border-[var(--accent-primary)] transition-colors"
              >
                {isAr ? p.labelAr : p.label}
              </button>
            ))}
          </div>
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            rows={8}
            spellCheck={false}
            dir="ltr"
            className="w-full studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm p-2.5 font-mono-tech text-[11.5px] leading-relaxed focus:outline-none focus:border-[var(--accent-primary)]"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={running}
              onClick={() => void runScript(code)}
              className="flex-1 py-2 studio-accent-btn studio-ui-radius-sm text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{isAr ? 'تشغيل على الروبوت' : 'Run on 3D Robot'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                cancelRef.current = true;
                onSetDrive({ f: false, b: false, l: false, r: false });
              }}
              className="px-3 py-2 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-sm text-xs font-medium inline-flex items-center gap-1"
            >
              <Square className="w-3 h-3" />
              <span>{isAr ? 'إيقاف' : 'Stop'}</span>
            </button>
          </div>
          <div dir="ltr" className="studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm p-2 font-mono-tech text-[11px] text-[var(--text-secondary)] space-y-0.5 max-h-24 overflow-y-auto">
            {logs.map((l, idx) => (
              <div key={idx}>{l}</div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {ARDUINO_CPP_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedIno(p.id)}
                className={`px-2 py-1 studio-ui-radius-sm text-[11px] font-medium border transition-colors ${
                  selectedIno === p.id
                    ? 'studio-accent-btn border-transparent'
                    : 'studio-elevated border-[var(--border-subtle)]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <pre
            dir="ltr"
            className="studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm p-2.5 font-mono-tech text-[11px] leading-relaxed overflow-x-auto max-h-56"
          >
            <code>{activeIno.code}</code>
          </pre>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void navigator.clipboard?.writeText(activeIno.code)}
              className="flex-1 py-2 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-sm text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:border-[var(--accent-primary)]"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{isAr ? 'نسخ كود أردوينو' : 'Copy Sketch'}</span>
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => void runScript(activeIno.demoScript)}
              className="flex-1 py-2 studio-accent-btn studio-ui-radius-sm text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{isAr ? 'معاينة الحركة' : 'Preview 3D'}</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
