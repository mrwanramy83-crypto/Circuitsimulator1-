import React, { useMemo, useState } from 'react';
import { StudioLang } from '../../types/studio';

const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];

function nearestE12(r: number): number {
  if (r <= 0) return 0;
  const dec = Math.pow(10, Math.floor(Math.log10(r)));
  let best = r;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const m of [dec / 10, dec, dec * 10]) {
    for (const e of E12) {
      const v = (e * m) / 10;
      if (v >= r && v - r < bestDiff) {
        bestDiff = v - r;
        best = v;
      }
    }
  }
  return best;
}

function fmtR(r: number): string {
  if (!Number.isFinite(r) || r <= 0) return '—';
  return r >= 1000 ? `${(r / 1000).toFixed(r >= 10000 ? 0 : 1)} kΩ` : `${r.toFixed(r < 10 ? 1 : 0)} Ω`;
}

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, display, disabled, onChange }) => (
  <div className={`space-y-1 ${disabled ? 'opacity-50' : ''}`}>
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <span className="font-mono-tech font-semibold text-[var(--text-primary)]">{display}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-[var(--accent-primary)] h-1.5 cursor-pointer"
    />
  </div>
);

const ReadoutGrid: React.FC<{ items: Array<{ label: string; value: string; tone?: 'ok' | 'warn' | 'bad' }> }> = ({
  items,
}) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
    {items.map((it) => (
      <div
        key={it.label}
        className="studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm px-2.5 py-2"
      >
        <div className="text-[11px] text-[var(--text-muted)] truncate">{it.label}</div>
        <div
          className={`font-mono-tech text-sm font-semibold mt-0.5 ${
            it.tone === 'ok'
              ? 'text-emerald-600 dark:text-emerald-400'
              : it.tone === 'warn'
              ? 'text-amber-600 dark:text-amber-400'
              : it.tone === 'bad'
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-[var(--text-primary)]'
          }`}
        >
          {it.value}
        </div>
      </div>
    ))}
  </div>
);

export const RoboticsCalculatorsPanel: React.FC<{ lang: StudioLang }> = ({ lang }) => {
  const isAr = lang === 'ar';
  const [tool, setTool] = useState<'ohm' | 'gear' | 'torque' | 'lipo' | 'div' | 'wheel'>('ohm');

  // Ohm + LED
  const [solveFor, setSolveFor] = useState<'I' | 'R' | 'V'>('I');
  const [oV, setOV] = useState(5);
  const [oI, setOI] = useState(20);
  const [oR, setOR] = useState(250);
  const [lS, setLS] = useState(5);
  const [lF, setLF] = useState(2.0);
  const [lI, setLI] = useState(15);

  // Gear
  const [gA, setGA] = useState(12);
  const [gB, setGB] = useState(36);
  const [gRpm, setGRpm] = useState(6000);
  const [gTq, setGTq] = useState(0.3);

  // Torque
  const [tPayload, setTPayload] = useState(200);
  const [tLen, setTLen] = useState(15);
  const [tArm, setTArm] = useState(80);
  const [tServo, setTServo] = useState(9.4);

  // LiPo
  const [bS, setBS] = useState(2);
  const [bCap, setBCap] = useState(2500);
  const [bC, setBC] = useState(20);
  const [bDraw, setBDraw] = useState(1.5);

  // Divider
  const [dVin, setDVin] = useState(8.4);
  const [dR1, setDR1] = useState(10);
  const [dR2, setDR2] = useState(10);

  // Wheel
  const [wRpm, setWRpm] = useState(180);
  const [wDia, setWDia] = useState(65);

  const ohmComputed = useMemo(() => {
    const V = solveFor === 'V' ? (oI / 1000) * oR : oV;
    const I = solveFor === 'I' ? (oV / Math.max(1, oR)) * 1000 : oI;
    const R = solveFor === 'R' ? oV / Math.max(0.001, oI / 1000) : oR;
    const P = V * (I / 1000) * 1000;
    const ledR = (lS - lF) / (lI / 1000);
    return { V, I, R, P, ledR, e12: nearestE12(ledR) };
  }, [solveFor, oV, oI, oR, lS, lF, lI]);

  const torqueNeed = (tPayload / 1000) * tLen + ((tArm / 1000) * tLen) / 2;
  const torqueSafe = torqueNeed * 2;
  const torqueTone: 'ok' | 'warn' | 'bad' =
    torqueSafe <= tServo ? 'ok' : torqueNeed <= tServo ? 'warn' : 'bad';

  const dVout = dVin * (dR2 / Math.max(0.1, dR1 + dR2));
  const dAdc = Math.min(1023, Math.round((dVout / 5) * 1023));
  const divSafe = dVout <= 5.0;

  const lipoMaxA = (bC * bCap) / 1000;
  const lipoHours = ((bCap / 1000) * 0.8) / Math.max(0.05, bDraw);

  const gearRatio = gB / gA;
  const wheelSpeedMs = (Math.PI * (wDia / 1000) * wRpm) / 60;

  const tabs: Array<[typeof tool, string]> = [
    ['ohm', isAr ? 'أوم وLED' : "Ohm & LED"],
    ['gear', isAr ? 'التروس' : 'Gears'],
    ['torque', isAr ? 'عزم السيرفو' : 'Torque'],
    ['lipo', isAr ? 'بطارية LiPo' : 'Battery'],
    ['div', isAr ? 'مقسم الجهد' : 'Divider'],
    ['wheel', isAr ? 'سرعة العجلة' : 'Wheel'],
  ];

  const r1 = Math.max(18, Math.min(48, gA * 0.9));
  const r2 = Math.max(24, Math.min(58, gB * 0.72));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1 studio-inset border border-[var(--border-subtle)] p-1 studio-ui-radius-sm">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTool(id)}
            className={`px-2.5 py-1.5 studio-ui-radius-sm text-[11.5px] font-medium whitespace-nowrap transition-colors ${
              tool === id
                ? 'studio-elevated text-[var(--text-primary)] font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tool === 'ohm' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1 studio-inset border border-[var(--border-subtle)] p-1 studio-ui-radius-sm">
            {([['I', isAr ? 'احسب I' : 'Find I'], ['R', isAr ? 'احسب R' : 'Find R'], ['V', isAr ? 'احسب V' : 'Find V']] as const).map(([u, lbl]) => (
              <button
                key={u}
                type="button"
                onClick={() => setSolveFor(u)}
                className={`py-1 studio-ui-radius-sm text-xs font-medium transition-colors ${
                  solveFor === u ? 'studio-accent-btn' : 'text-[var(--text-muted)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="space-y-3">
            <SliderRow label={isAr ? 'الجهد (V)' : 'Voltage'} value={ohmComputed.V} min={0} max={24} step={0.1} display={`${ohmComputed.V.toFixed(1)} V`} disabled={solveFor === 'V'} onChange={setOV} />
            <SliderRow label={isAr ? 'التيار (I)' : 'Current'} value={Math.min(3000, ohmComputed.I)} min={1} max={3000} step={1} display={`${ohmComputed.I.toFixed(1)} mA`} disabled={solveFor === 'I'} onChange={setOI} />
            <SliderRow label={isAr ? 'المقاومة (R)' : 'Resistance'} value={Math.min(10000, ohmComputed.R)} min={1} max={10000} step={1} display={fmtR(ohmComputed.R)} disabled={solveFor === 'R'} onChange={setOR} />
          </div>
          <ReadoutGrid
            items={[
              { label: isAr ? 'النتيجة' : 'Result', value: solveFor === 'I' ? `${ohmComputed.I.toFixed(1)} mA` : solveFor === 'R' ? fmtR(ohmComputed.R) : `${ohmComputed.V.toFixed(2)} V` },
              { label: isAr ? 'القدرة' : 'Power', value: `${ohmComputed.P.toFixed(0)} mW` },
              { label: isAr ? 'المعادلة' : 'Formula', value: 'V = I × R' },
            ]}
          />

          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
            <h4 className="text-xs font-semibold text-[var(--text-primary)]">
              {isAr ? 'حاسبة مقاومة الـ LED (قيم E12 القياسية)' : 'LED Series Resistor (E12 Standard)'}
            </h4>
            <SliderRow label={isAr ? 'جهد المصدر' : 'Supply Voltage'} value={lS} min={3} max={12} step={0.1} display={`${lS.toFixed(1)} V`} onChange={setLS} />
            <SliderRow label={isAr ? 'جهد LED الأمامي' : 'LED Forward Voltage (Vf)'} value={lF} min={1.6} max={3.4} step={0.1} display={`${lF.toFixed(1)} V`} onChange={setLF} />
            <SliderRow label={isAr ? 'تيار LED' : 'LED Current (If)'} value={lI} min={2} max={30} step={1} display={`${lI} mA`} onChange={setLI} />
            <ReadoutGrid
              items={[
                { label: isAr ? 'القيمة الدقيقة' : 'Exact R', value: ohmComputed.ledR > 0 ? fmtR(ohmComputed.ledR) : (isAr ? 'الجهد منخفض' : 'V too low') },
                { label: isAr ? 'أقرب E12' : 'Nearest E12', value: ohmComputed.ledR > 0 ? fmtR(ohmComputed.e12) : '—', tone: ohmComputed.ledR > 0 ? 'ok' : 'bad' },
              ]}
            />
          </div>
        </div>
      )}

      {tool === 'gear' && (
        <div className="space-y-4">
          <div className="space-y-3">
            <SliderRow label={isAr ? 'أسنان الترس القائد' : 'Driver Gear Teeth'} value={gA} min={8} max={60} step={1} display={`${gA} T`} onChange={setGA} />
            <SliderRow label={isAr ? 'أسنان الترس المقود' : 'Driven Gear Teeth'} value={gB} min={8} max={96} step={1} display={`${gB} T`} onChange={setGB} />
            <SliderRow label={isAr ? 'سرعة المحرك' : 'Motor Speed'} value={gRpm} min={100} max={20000} step={100} display={`${gRpm} RPM`} onChange={setGRpm} />
            <SliderRow label={isAr ? 'عزم المحرك' : 'Motor Torque'} value={gTq} min={0.05} max={2} step={0.05} display={`${gTq.toFixed(2)} kg·cm`} onChange={setGTq} />
          </div>
          <ReadoutGrid
            items={[
              { label: isAr ? 'نسبة التخفيض' : 'Ratio', value: `${gearRatio.toFixed(2)} : 1` },
              { label: isAr ? 'سرعة الخرج' : 'Output Speed', value: `${Math.round(gRpm / gearRatio)} RPM` },
              { label: isAr ? 'عزم الخرج' : 'Output Torque', value: `${(gTq * gearRatio).toFixed(2)} kg·cm`, tone: 'ok' },
            ]}
          />
          <svg viewBox="0 0 320 140" className="w-full h-36 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm">
            <g transform={`translate(${120 - r1 * 0.25}, 70)`}>
              <circle r={r1} fill="none" stroke="var(--accent-primary)" strokeWidth="2.5" strokeDasharray="6 4" />
              <circle r={r1 * 0.3} fill="var(--accent-primary)" opacity="0.25" />
              <text y="4" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="600">{gA}T</text>
            </g>
            <g transform={`translate(${120 - r1 * 0.25 + r1 + r2 + 4}, 70)`}>
              <circle r={r2} fill="none" stroke="var(--text-secondary)" strokeWidth="2.5" strokeDasharray="7 5" />
              <circle r={r2 * 0.28} fill="var(--text-muted)" opacity="0.25" />
              <text y="4" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="600">{gB}T</text>
            </g>
          </svg>
        </div>
      )}

      {tool === 'torque' && (
        <div className="space-y-4">
          <div className="space-y-3">
            <SliderRow label={isAr ? 'الحمولة' : 'Payload'} value={tPayload} min={0} max={1000} step={10} display={`${tPayload} g`} onChange={setTPayload} />
            <SliderRow label={isAr ? 'طول الذراع من المفصل' : 'Reach Distance'} value={tLen} min={2} max={40} step={0.5} display={`${tLen} cm`} onChange={setTLen} />
            <SliderRow label={isAr ? 'وزن الذراع' : 'Arm Weight'} value={tArm} min={0} max={500} step={10} display={`${tArm} g`} onChange={setTArm} />
          </div>
          <div className="grid grid-cols-3 gap-1 studio-inset border border-[var(--border-subtle)] p-1 studio-ui-radius-sm">
            {([['SG90 (1.8)', 1.8], ['MG996R (9.4)', 9.4], ['20 kg·cm', 20]] as const).map(([lbl, v]) => (
              <button
                key={lbl}
                type="button"
                onClick={() => setTServo(v)}
                className={`py-1.5 studio-ui-radius-sm text-[11px] font-medium transition-colors ${
                  tServo === v ? 'studio-accent-btn' : 'text-[var(--text-muted)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <ReadoutGrid
            items={[
              { label: isAr ? 'المطلوب' : 'Required', value: `${torqueNeed.toFixed(2)} kg·cm` },
              { label: isAr ? 'مع هامش 2×' : 'With 2× Margin', value: `${torqueSafe.toFixed(2)} kg·cm` },
              {
                label: isAr ? 'النتيجة' : 'Verdict',
                value: torqueTone === 'ok' ? (isAr ? 'آمن' : 'Holds') : torqueTone === 'warn' ? (isAr ? 'حرج' : 'Tight') : (isAr ? 'ضعيف' : 'Too weak'),
                tone: torqueTone,
              },
            ]}
          />
          <div className="w-full h-2.5 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm overflow-hidden">
            <div
              className={`h-full transition-all ${
                torqueTone === 'ok' ? 'bg-emerald-500' : torqueTone === 'warn' ? 'bg-amber-500' : 'bg-rose-500'
              }`}
              style={{ width: `${Math.min(100, (torqueNeed / tServo) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {tool === 'lipo' && (
        <div className="space-y-4">
          <div className="space-y-3">
            <SliderRow label={isAr ? 'عدد الخلايا (S)' : 'Series Cells (S)'} value={bS} min={1} max={6} step={1} display={`${bS}S`} onChange={setBS} />
            <SliderRow label={isAr ? 'السعة' : 'Capacity'} value={bCap} min={300} max={6000} step={50} display={`${bCap} mAh`} onChange={setBCap} />
            <SliderRow label={isAr ? 'معدل التفريغ (C)' : 'C-Rating'} value={bC} min={1} max={100} step={1} display={`${bC}C`} onChange={setBC} />
            <SliderRow label={isAr ? 'متوسط السحب' : 'Average Draw'} value={bDraw} min={0.1} max={40} step={0.1} display={`${bDraw.toFixed(1)} A`} onChange={setBDraw} />
          </div>
          <ReadoutGrid
            items={[
              { label: isAr ? 'اسمي / كامل' : 'Nominal / Full', value: `${(bS * 3.7).toFixed(1)} / ${(bS * 4.2).toFixed(1)} V` },
              { label: isAr ? 'أقصى تيار' : 'Max Current', value: `${lipoMaxA.toFixed(1)} A`, tone: bDraw > lipoMaxA ? 'bad' : 'ok' },
              { label: isAr ? 'وقت التشغيل (80%)' : 'Runtime @ 80%', value: lipoHours >= 1 ? `${Math.floor(lipoHours)}h ${Math.round((lipoHours % 1) * 60)}m` : `${Math.round(lipoHours * 60)} min` },
            ]}
          />
        </div>
      )}

      {tool === 'div' && (
        <div className="space-y-4">
          <div className="space-y-3">
            <SliderRow label={isAr ? 'جهد الدخل (Vin)' : 'Input Voltage (Vin)'} value={dVin} min={1} max={16} step={0.1} display={`${dVin.toFixed(1)} V`} onChange={setDVin} />
            <SliderRow label="R1 (Top)" value={dR1} min={1} max={100} step={1} display={`${dR1} kΩ`} onChange={setDR1} />
            <SliderRow label="R2 (Bottom)" value={dR2} min={1} max={100} step={1} display={`${dR2} kΩ`} onChange={setDR2} />
          </div>
          <ReadoutGrid
            items={[
              { label: 'Vout', value: `${dVout.toFixed(2)} V`, tone: divSafe ? 'ok' : 'bad' },
              { label: 'analogRead()', value: `${dAdc} / 1023` },
              { label: isAr ? 'حماية طرف 5V' : '5V Pin Safety', value: divSafe ? (isAr ? 'آمن' : 'Safe') : (isAr ? 'جهد زائد' : 'Over 5V'), tone: divSafe ? 'ok' : 'bad' },
            ]}
          />
          <svg viewBox="0 0 320 120" className="w-full h-28 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm">
            <line x1="60" y1="22" x2="170" y2="22" stroke="var(--text-primary)" strokeWidth="2" />
            <line x1="170" y1="22" x2="170" y2="34" stroke="var(--text-primary)" strokeWidth="2" />
            <rect x="158" y="34" width="24" height="24" rx="3" fill="none" stroke="var(--accent-primary)" strokeWidth="2" />
            <text x="192" y="50" fill="var(--text-secondary)" fontSize="10">R1 {dR1}k</text>
            <line x1="170" y1="58" x2="170" y2="70" stroke="var(--text-primary)" strokeWidth="2" />
            <line x1="170" y1="64" x2="236" y2="64" stroke="var(--accent-primary)" strokeWidth="2" />
            <circle cx="170" cy="64" r="3" fill="var(--accent-primary)" />
            <text x="242" y="68" fill="var(--text-primary)" fontSize="10" fontWeight="600">Vout {dVout.toFixed(2)}V</text>
            <rect x="158" y="70" width="24" height="24" rx="3" fill="none" stroke="var(--text-secondary)" strokeWidth="2" />
            <text x="192" y="86" fill="var(--text-secondary)" fontSize="10">R2 {dR2}k</text>
            <line x1="170" y1="94" x2="170" y2="108" stroke="var(--text-primary)" strokeWidth="2" />
            <line x1="158" y1="108" x2="182" y2="108" stroke="var(--text-primary)" strokeWidth="2" />
            <text x="24" y="26" fill="var(--text-primary)" fontSize="10" fontWeight="600">+{dVin.toFixed(1)}V</text>
          </svg>
        </div>
      )}

      {tool === 'wheel' && (
        <div className="space-y-4">
          <div className="space-y-3">
            <SliderRow label={isAr ? 'سرعة العجلة (RPM)' : 'Wheel Speed'} value={wRpm} min={20} max={1000} step={10} display={`${wRpm} RPM`} onChange={setWRpm} />
            <SliderRow label={isAr ? 'قطر العجلة' : 'Wheel Diameter'} value={wDia} min={20} max={200} step={1} display={`${wDia} mm`} onChange={setWDia} />
          </div>
          <ReadoutGrid
            items={[
              { label: isAr ? 'المحيط' : 'Circumference', value: `${(Math.PI * wDia).toFixed(0)} mm` },
              { label: isAr ? 'السرعة (م/ث)' : 'Linear Speed', value: `${wheelSpeedMs.toFixed(2)} m/s`, tone: 'ok' },
              { label: isAr ? 'السرعة (كم/س)' : 'Speed (km/h)', value: `${(wheelSpeedMs * 3.6).toFixed(2)} km/h` },
            ]}
          />
        </div>
      )}
    </div>
  );
};

export const RoboticsSensorsPlayground: React.FC<{
  lang: StudioLang;
  sonarDistCm: number;
  onChangeSonarDist: (cm: number) => void;
  onSetServoAngle: (deg: number) => void;
}> = ({ lang, sonarDistCm, onChangeSonarDist, onSetServoAngle }) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<'sonar' | 'pwm'>('sonar');
  const [pulseUs, setPulseUs] = useState(1500);

  const echoUs = Math.round((sonarDistCm * 2) / 0.0343);
  const echoPct = Math.min(100, (echoUs / 23300) * 100);
  const servoAngle = Math.round(((pulseUs - 1000) / 1000) * 180);
  const dutyPct = ((pulseUs / 20000) * 100).toFixed(1);
  const pulseDrawW = Math.max(12, Math.min(110, ((pulseUs - 1000) / 1000) * 90 + 18));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 studio-inset border border-[var(--border-subtle)] p-1 studio-ui-radius-sm">
        <button
          type="button"
          onClick={() => setTab('sonar')}
          className={`py-1.5 studio-ui-radius-sm text-xs font-medium transition-colors ${
            tab === 'sonar' ? 'studio-elevated text-[var(--text-primary)] font-semibold' : 'text-[var(--text-muted)]'
          }`}
        >
          {isAr ? 'مسافة HC-SR04' : 'HC-SR04 Sonar'}
        </button>
        <button
          type="button"
          onClick={() => setTab('pwm')}
          className={`py-1.5 studio-ui-radius-sm text-xs font-medium transition-colors ${
            tab === 'pwm' ? 'studio-elevated text-[var(--text-primary)] font-semibold' : 'text-[var(--text-muted)]'
          }`}
        >
          {isAr ? 'نبضة PWM للسيرفو' : 'Servo PWM'}
        </button>
      </div>

      {tab === 'sonar' ? (
        <div className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)]">
            {isAr
              ? 'اسحب المسافة لمشاهدة زمن الصدى وإشارة الموجة وتحديث الجدار ثلاثي الأبعاد أمام الروبوت.'
              : 'Adjust target wall distance to see echo duration and move the live reference wall in 3D.'}
          </p>
          <SliderRow
            label={isAr ? 'مسافة الجدار' : 'Wall Distance'}
            value={sonarDistCm}
            min={5}
            max={400}
            step={1}
            display={`${sonarDistCm} cm`}
            onChange={onChangeSonarDist}
          />
          <ReadoutGrid
            items={[
              { label: isAr ? 'زمن الصدى' : 'Echo Time', value: `${echoUs.toLocaleString()} µs` },
              { label: isAr ? 'القراءة المحسوبة' : 'Measured', value: `${sonarDistCm.toFixed(1)} cm`, tone: 'ok' },
            ]}
          />
          <svg viewBox="0 0 320 92" className="w-full h-24 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm">
            <text x="8" y="18" fill="var(--text-muted)" fontSize="9.5">TRIG (10 µs)</text>
            <polyline points="8,36 32,36 32,14 44,14 44,36 312,36" fill="none" stroke="var(--accent-primary)" strokeWidth="2" />
            <text x="8" y="58" fill="var(--text-muted)" fontSize="9.5">ECHO ({echoUs} µs)</text>
            <polyline
              points={`8,80 54,80 54,60 ${54 + Math.max(12, echoPct * 2.3)},60 ${54 + Math.max(12, echoPct * 2.3)},80 312,80`}
              fill="none"
              stroke="#10b981"
              strokeWidth="2"
            />
          </svg>
          <div className="font-mono-tech text-[11px] text-[var(--text-muted)] studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm px-2.5 py-2">
            distance = echo_us × 0.0343 ÷ 2
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)]">
            {isAr
              ? 'غيّر عرض النبضة بين 1000 و2000 ميكروثانية ليتم تدوير سيرفو القاعدة ثلاثي الأبعاد مباشرة.'
              : 'Slide pulse width between 1000 µs and 2000 µs to rotate the 3D base servo live.'}
          </p>
          <SliderRow
            label={isAr ? 'عرض النبضة' : 'Pulse Width'}
            value={pulseUs}
            min={1000}
            max={2000}
            step={10}
            display={`${pulseUs} µs`}
            onChange={(v) => {
              setPulseUs(v);
              onSetServoAngle(Math.round(((v - 1000) / 1000) * 180));
            }}
          />
          <ReadoutGrid
            items={[
              { label: isAr ? 'زاوية السيرفو' : 'Servo Angle', value: `${servoAngle}°`, tone: 'ok' },
              { label: isAr ? 'دورة العمل' : 'Duty Cycle', value: `${dutyPct}%` },
            ]}
          />
          <svg viewBox="0 0 320 92" className="w-full h-24 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm">
            <text x="10" y="18" fill="var(--text-muted)" fontSize="9.5">50 Hz PWM · 20 ms period</text>
            <polyline
              points={`10,72 30,72 30,30 ${30 + pulseDrawW},30 ${30 + pulseDrawW},72 280,72 280,30 306,30`}
              fill="none"
              stroke="var(--accent-primary)"
              strokeWidth="2.2"
            />
            <text x={30 + pulseDrawW / 2} y="24" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontWeight="600">
              {pulseUs} µs
            </text>
          </svg>
        </div>
      )}
    </div>
  );
};
