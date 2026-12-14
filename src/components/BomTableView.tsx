import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Layers, List, MousePointer2 } from 'lucide-react';
import {
  formatCapacitance,
  formatInductance,
  formatOhms,
  getCatalogForComponent,
  getEffectiveLedVisual,
} from '../data/components';
import { buildXlsxBlob, downloadBlob } from '../engine/bomExport';
import { slugifyFilename } from '../engine/shareExport';
import { BreadboardComponent, SimulationSnapshot, Wire } from '../types/circuit';

interface BomTableViewProps {
  projectName: string;
  components: BreadboardComponent[];
  wires: Wire[];
  snapshot: SimulationSnapshot;
  selectedId: string | null;
  onSelectAndView3D: (id: string) => void;
}

export const BomTableView: React.FC<BomTableViewProps> = ({
  projectName,
  components,
  wires,
  snapshot,
  selectedId,
  onSelectAndView3D,
}) => {
  const [groupedMode, setGroupedMode] = useState(true);

  const rows = useMemo(() => {
    const counts: Record<string, number> = {};
    const nextRef = (prefix: string) => {
      counts[prefix] = (counts[prefix] ?? 0) + 1;
      return `${prefix}${counts[prefix]}`;
    };

    return components.map((comp) => {
      const cat = getCatalogForComponent(comp);
      const prefix =
        comp.type === 'RESISTOR' || comp.type === 'POTENTIOMETER' || comp.type === 'LDR' || comp.type === 'THERMISTOR'
          ? 'R'
          : comp.type.startsWith('CAP_')
          ? 'C'
          : comp.type === 'INDUCTOR'
          ? 'L'
          : comp.type === 'LED' || comp.type === 'LED_RGB' || comp.type.startsWith('DIODE_')
          ? 'D'
          : comp.type.includes('SWITCH') || comp.type === 'PUSH_BUTTON'
          ? 'SW'
          : comp.type === 'BATTERY_9V' || comp.type === 'DC_POWER_SUPPLY'
          ? 'BT'
          : cat.placement === 'probe'
          ? 'TP'
          : 'U';

      let spec = cat.shortName;
      let rating = 'Standard';
      let pkg =
        comp.type === 'CUSTOM_IC'
          ? `${comp.props.customIcSpec?.packageType ?? 'DIP'}-${cat.pinCount}`
          : cat.isDipIc
          ? `DIP-${cat.pinCount}`
          : cat.placement === 'workspace'
          ? 'Module'
          : cat.placement === 'probe'
          ? 'Test Probe'
          : `THT-${cat.pinCount}P`;

      if (comp.type === 'RESISTOR') {
        spec = formatOhms(comp.props.resistance ?? 330);
        const tol = comp.props.bandMode === '5-band' ? '±1%' : '±5%';
        rating = `${comp.props.powerRatingW ?? 0.25}W ${tol}`;
        pkg = 'Axial 0.1"';
      } else if (comp.type === 'POTENTIOMETER') {
        spec = formatOhms(comp.props.resistance ?? 10000);
        rating = `Wiper ${comp.props.wiperPos ?? 50}%`;
        pkg = 'Trimpot 3P';
      } else if (comp.type.startsWith('CAP_')) {
        spec = formatCapacitance(comp.props.capacitanceF ?? 100e-9);
        rating = comp.type === 'CAP_ELECTROLYTIC' ? '50V Polarized' : '50V ±10%';
        pkg = comp.type === 'CAP_ELECTROLYTIC' ? 'Radial 5mm' : 'Ceramic Disc';
      } else if (comp.type === 'INDUCTOR') {
        spec = formatInductance(comp.props.inductanceH ?? 1e-3);
        rating = '500mA Ferrite';
      } else if (comp.type === 'LED') {
        const vis = getEffectiveLedVisual(comp.props);
        spec = comp.props.wavelengthNm ? `${comp.props.wavelengthNm}nm LED` : `${(comp.props.ledColor ?? 'red').toUpperCase()} LED`;
        rating = `Vf ${vis.vf.toFixed(1)}V · 20mA max`;
        pkg = 'T-1¾ (5mm)';
      } else if (comp.type === 'BATTERY_9V') {
        spec = '9.0V DC Alkaline';
        rating = '9V / 500mAh';
      } else if (comp.type === 'DC_POWER_SUPPLY') {
        spec = `${(comp.props.supplyVoltage ?? 5).toFixed(1)}V DC`;
        rating = `${comp.props.currentLimitMa ?? 1000}mA Max`;
      } else if (comp.type === 'NE555' || comp.type === 'LM556') {
        spec = `${comp.props.timerMode ?? 'astable'} · ${(comp.props.frequencyHz ?? 1.5).toFixed(1)}Hz`;
        rating = '4.5–16V';
      }

      let status = 'Ready';
      let statusTone = 'text-emerald-400';
      const led = snapshot.leds[comp.id];
      const res = snapshot.resistors[comp.id];
      const act = snapshot.actuators[comp.id];
      const seg = snapshot.sevenSegs[comp.id];
      const diag = snapshot.icDiagnostics.find((d) => d.componentId === comp.id);
      const dmgAlert = snapshot.alerts.find((d) => d.severity === 'error' && d.componentId === comp.id);

      if (dmgAlert) {
        status = dmgAlert.title;
        statusTone = 'text-red-400';
      } else if (led) {
        status = led.burnedOut ? 'Burned Out' : led.lit ? `Lit (${Math.round(led.brightness * 100)}%)` : 'Off';
        statusTone = led.burnedOut ? 'text-red-400' : led.lit ? 'text-emerald-400' : 'text-slate-400';
      } else if (res) {
        status = `${res.currentMa.toFixed(1)} mA · ${res.powerMw.toFixed(1)} mW`;
        statusTone = res.overPower ? 'text-red-400' : 'text-amber-300';
      } else if (seg) {
        status = seg.digit !== null ? `Digit: ${seg.digit}` : 'Segments Active';
        statusTone = 'text-rose-300';
      } else if (act?.servoAngle !== undefined) {
        status = `Angle ${Math.round(act.servoAngle)}°`;
        statusTone = 'text-cyan-300';
      } else if (act?.motorRpm !== undefined) {
        status = `${act.motorRpm} RPM`;
        statusTone = 'text-amber-300';
      } else if (diag) {
        status = diag.message;
        statusTone = 'text-red-400';
      }

      return {
        comp,
        cat,
        ref: nextRef(prefix),
        spec,
        rating,
        pkg,
        status,
        statusTone,
      };
    });
  }, [components, snapshot]);

  const groupedRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        partName: string;
        category: string;
        value: string;
        rating: string;
        pkg: string;
        qty: number;
        refs: string[];
        firstCompId: string;
      }
    >();
    for (const r of rows) {
      const k = `${r.cat.name}|${r.spec}|${r.rating}|${r.pkg}`;
      const existing = map.get(k);
      if (existing) {
        existing.qty += 1;
        existing.refs.push(r.ref);
      } else {
        map.set(k, {
          key: k,
          partName: r.cat.name,
          category: r.cat.category,
          value: r.spec,
          rating: r.rating,
          pkg: r.pkg,
          qty: 1,
          refs: [r.ref],
          firstCompId: r.comp.id,
        });
      }
    }
    return Array.from(map.values());
  }, [rows]);

  const handleExportCsv = () => {
    const header = groupedMode
      ? ['Qty', 'Refs', 'Part Name', 'Category', 'Value', 'Tolerance/Rating', 'Package'].join(',')
      : ['Ref', 'Part Name', 'Category', 'Value', 'Tolerance/Rating', 'Package', 'Pins', 'Location', 'Live State'].join(',');

    const body = groupedMode
      ? groupedRows.map((g) =>
          [
            g.qty,
            `"${g.refs.join(', ')}"`,
            `"${g.partName.replace(/"/g, '""')}"`,
            g.category,
            `"${g.value.replace(/"/g, '""')}"`,
            `"${g.rating.replace(/"/g, '""')}"`,
            `"${g.pkg.replace(/"/g, '""')}"`,
          ].join(',')
        )
      : rows.map((r) =>
          [
            r.ref,
            `"${r.cat.name.replace(/"/g, '""')}"`,
            r.cat.category,
            `"${r.spec.replace(/"/g, '""')}"`,
            `"${r.rating.replace(/"/g, '""')}"`,
            `"${r.pkg.replace(/"/g, '""')}"`,
            r.cat.pinCount,
            `"${r.comp.anchorHole}"`,
            `"${r.status.replace(/"/g, '""')}"`,
          ].join(',')
        );

    const csv = [header, ...body].join('\n');
    downloadBlob(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `${slugifyFilename(projectName)}-bom.csv`
    );
  };

  const handleExportExcel = () => {
    const headers = ['Qty', 'Designators', 'Part Name', 'Category', 'Value', 'Rating / Tolerance', 'Package'];
    const dataRows = groupedRows.map((g) => [
      g.qty,
      g.refs.join(', '),
      g.partName,
      g.category,
      g.value,
      g.rating,
      g.pkg,
    ]);
    if (wires.length > 0) {
      dataRows.push([wires.length, 'W*', 'Jumper / Hookup Wires', 'wiring', 'Assorted Lengths', '22–26 AWG', 'Point-to-Point']);
    }
    const blob = buildXlsxBlob('Bill of Materials', headers, dataRows);
    downloadBlob(blob, `${slugifyFilename(projectName)}-bom.xlsx`);
  };

  return (
    <div className="w-full h-full bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-auto p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-4 pb-16">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Bill of Materials (BOM)</h2>
            <p className="text-xs opacity-70 font-mono-tech mt-0.5">
              {projectName} · {groupedRows.length} Unique Line Items · {rows.length} Parts · {wires.length} Wires
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-lg studio-inset border border-[var(--border-subtle)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setGroupedMode(true)}
                className={`px-2.5 py-1.5 rounded-md flex items-center gap-1 font-medium ${
                  groupedMode ? 'studio-accent-btn font-semibold' : 'opacity-75 hover:opacity-100'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Grouped
              </button>
              <button
                type="button"
                onClick={() => setGroupedMode(false)}
                className={`px-2.5 py-1.5 rounded-md flex items-center gap-1 font-medium ${
                  !groupedMode ? 'studio-accent-btn font-semibold' : 'opacity-75 hover:opacity-100'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Detailed
              </button>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[38px] px-3 py-1.5 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-amber-500" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg studio-accent-btn hover:opacity-90 text-xs font-semibold flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export Excel (.xlsx)
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] studio-surface overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            {groupedMode ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] studio-elevated opacity-80 font-medium whitespace-nowrap">
                    <th className="py-2.5 px-3">Qty</th>
                    <th className="py-2.5 px-3">Designators</th>
                    <th className="py-2.5 px-3">Part Name</th>
                    <th className="py-2.5 px-3">Value</th>
                    <th className="py-2.5 px-3">Tolerance / Rating</th>
                    <th className="py-2.5 px-3">Package</th>
                    <th className="py-2.5 px-3 text-right">Locate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] font-mono-tech tabular-nums">
                  {groupedRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center opacity-60 font-sans">
                        No components on board yet. Drag parts from the library onto the 3D workbench.
                      </td>
                    </tr>
                  ) : (
                    groupedRows.map((g) => (
                      <tr key={g.key} className="hover:bg-slate-500/10 transition-colors">
                        <td className="py-2.5 px-3 font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">{g.qty}×</td>
                        <td className="py-2.5 px-3 font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">{g.refs.join(', ')}</td>
                        <td className="py-2.5 px-3 font-sans font-medium whitespace-nowrap">{g.partName}</td>
                        <td className="py-2.5 px-3 opacity-90 whitespace-nowrap">{g.value}</td>
                        <td className="py-2.5 px-3 opacity-70 whitespace-nowrap">{g.rating}</td>
                        <td className="py-2.5 px-3 text-[var(--accent-primary)] whitespace-nowrap">{g.pkg}</td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectAndView3D(g.firstCompId)}
                            className="inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 rounded-lg studio-elevated hover:opacity-90 font-sans text-[11px]"
                          >
                            <MousePointer2 className="w-3 h-3" /> 3D
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] studio-elevated opacity-80 font-medium whitespace-nowrap">
                    <th className="py-2.5 px-3">Ref</th>
                    <th className="py-2.5 px-3">Component</th>
                    <th className="py-2.5 px-3">Value</th>
                    <th className="py-2.5 px-3">Rating / Tol</th>
                    <th className="py-2.5 px-3">Package</th>
                    <th className="py-2.5 px-3">Anchor</th>
                    <th className="py-2.5 px-3">Live Telemetry</th>
                    <th className="py-2.5 px-3 text-right">Locate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] font-mono-tech tabular-nums">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center opacity-60 font-sans">
                        No components on board yet. Drag parts from the library onto the 3D workbench.
                      </td>
                    </tr>
                  ) : (
                    rows.map((r) => (
                      <tr
                        key={r.comp.id}
                        className={`hover:bg-slate-500/10 transition-colors ${
                          selectedId === r.comp.id ? 'bg-amber-500/10' : ''
                        }`}
                      >
                        <td className="py-2.5 px-3 font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">{r.ref}</td>
                        <td className="py-2.5 px-3 font-sans font-medium whitespace-nowrap">{r.cat.name}</td>
                        <td className="py-2.5 px-3 opacity-90 whitespace-nowrap">{r.spec}</td>
                        <td className="py-2.5 px-3 opacity-70 whitespace-nowrap">{r.rating}</td>
                        <td className="py-2.5 px-3 text-[var(--accent-primary)] whitespace-nowrap">{r.pkg}</td>
                        <td className="py-2.5 px-3 opacity-70 whitespace-nowrap">{r.comp.anchorHole}</td>
                        <td className={`py-2.5 px-3 whitespace-nowrap ${r.statusTone}`}>{r.status}</td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectAndView3D(r.comp.id)}
                            className="inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 rounded-lg studio-elevated hover:opacity-90 font-sans text-[11px]"
                          >
                            <MousePointer2 className="w-3 h-3" /> 3D
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
