import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Code2,
  Cpu,
  History,
  Info,
  Send,
  SlidersHorizontal,
  Terminal,
  Usb,
} from 'lucide-react';
import { WebSerialBridge } from '../engine/webSerialBridge';
import {
  BreadboardComponent,
  CircuitProject,
  NetLabel,
  ProtoBoardConfig,
  RealWorldPhysicsConfig,
  SerialLogEntry,
  SimulationSnapshot,
  Wire,
} from '../types/circuit';
import {
  CollabAnnotation,
  CollabChatMessage,
  CollabParticipantView,
  StudioLang,
  VersionSnapshot,
} from '../types/studio';
import { CollabHistoryTab } from './CollabHistoryTab';
import { ComponentInspector } from './ComponentInspector';
import { DatasheetPinoutTab } from './DatasheetPinoutTab';
import { DiagnosticsMathTab } from './DiagnosticsMathTab';

export type RightStudioTab = 'properties' | 'pinout' | 'code' | 'math' | 'collab';

interface RightStudioDrawerProps {
  activeTab: RightStudioTab;
  onChangeTab: (tab: RightStudioTab) => void;
  projectId: string;
  project: CircuitProject;
  selectedComp: BreadboardComponent | null;
  selectedWire: Wire | null;
  netLabels: NetLabel[];
  snapshot: SimulationSnapshot;
  protoConfig: ProtoBoardConfig;
  lang: StudioLang;
  serialLogs: SerialLogEntry[];
  thermalHeatmap: boolean;
  onToggleThermalHeatmap: () => void;
  onChangeProtoConfig: (cfg: ProtoBoardConfig) => void;
  onOpenSaveModule: () => void;
  onUpdateCompProps: (id: string, patch: Partial<BreadboardComponent['props']>) => void;
  onRotateComponent: (id: string) => void;
  onUpdateWire: (
    id: string,
    patch: Partial<
      Pick<Wire, 'color' | 'label' | 'waypoints' | 'layer' | 'wireStyle' | 'routingStyle' | 'wireGaugeMm'>
    >
  ) => void;
  onAddWireBend: (id: string) => void;
  onSetNetLabel: (holeId: string, name: string) => void;
  onRemoveNetLabel: (holeId: string) => void;
  onOpenMcuEditor: (compId: string) => void;
  onDeleteSelected: () => void;
  onDeselect: () => void;
  onProbeHole: (holeId: string) => void;
  probedHole?: string | null;
  onSelectComponent?: (id: string) => void;
  onUpdateRealWorldPhysics?: (cfg: RealWorldPhysicsConfig) => void;
  onApplyProjectFault: (faulted: CircuitProject) => void;
  onClearSerialLogs: () => void;
  // Collaboration props
  collabConnected: boolean;
  collabTransport: 'ws' | 'local';
  collabRoomId: string;
  collabUserName: string;
  collabPeers: CollabParticipantView[];
  chatMessages: CollabChatMessage[];
  annotations: CollabAnnotation[];
  activeDiffSnapId: string | null;
  onJoinRoom: (roomId: string, userName: string) => void;
  onLeaveRoom: () => void;
  onBroadcastProject: () => void;
  onSendChat: (text: string) => void;
  onAddAnnotation: (holeId: string, text: string) => void;
  onRestoreSnapshot: (proj: CircuitProject) => void;
  onToggleDiffSnapshot: (snap: VersionSnapshot | null) => void;
}

export const RightStudioDrawer: React.FC<RightStudioDrawerProps> = ({
  activeTab,
  onChangeTab,
  projectId,
  project,
  selectedComp,
  selectedWire,
  netLabels,
  snapshot,
  protoConfig,
  lang,
  serialLogs,
  thermalHeatmap,
  onToggleThermalHeatmap,
  onChangeProtoConfig,
  onOpenSaveModule,
  onUpdateCompProps,
  onRotateComponent,
  onUpdateWire,
  onAddWireBend,
  onSetNetLabel,
  onRemoveNetLabel,
  onOpenMcuEditor,
  onDeleteSelected,
  onDeselect,
  onProbeHole,
  probedHole = null,
  onSelectComponent,
  onUpdateRealWorldPhysics,
  onApplyProjectFault,
  onClearSerialLogs,
  collabConnected,
  collabTransport,
  collabRoomId,
  collabUserName,
  collabPeers,
  chatMessages,
  annotations,
  activeDiffSnapId,
  onJoinRoom,
  onLeaveRoom,
  onBroadcastProject,
  onSendChat,
  onAddAnnotation,
  onRestoreSnapshot,
  onToggleDiffSnapshot,
}) => {
  const [hwSerialLines, setHwSerialLines] = useState<string[]>([]);
  const [hwConnected, setHwConnected] = useState(false);
  const [hwStatus, setHwStatus] = useState('Disconnected');
  const [hwCmd, setHwCmd] = useState('');
  const [baudRate, setBaudRate] = useState(115200);
  const bridgeRef = useRef<WebSerialBridge | null>(null);

  useEffect(() => {
    return () => {
      void bridgeRef.current?.disconnect();
    };
  }, []);

  const mcuList = project.components.filter(
    (c) =>
      c.type.startsWith('ARDUINO_') ||
      c.type === 'ESP32' ||
      c.type === 'ESP8266' ||
      c.type === 'RPI_PICO'
  );

  const toggleHardwareSerial = async () => {
    if (hwConnected && bridgeRef.current) {
      await bridgeRef.current.disconnect();
      setHwConnected(false);
      return;
    }
    const bridge = new WebSerialBridge({
      onLine: (line) => setHwSerialLines((prev) => [...prev.slice(-60), line]),
      onStatus: (conn, info) => {
        setHwConnected(conn);
        setHwStatus(info);
      },
    });
    bridgeRef.current = bridge;
    await bridge.connect(baudRate);
  };

  return (
    <aside className="w-80 xl:w-[340px] shrink-0 studio-surface border-l border-[var(--border-subtle)] flex flex-col h-full overflow-hidden">
      {/* Compact Icon + Label Tab Rail */}
      <div className="px-2 py-1.5 border-b border-[var(--border-subtle)] grid grid-cols-5 gap-1 shrink-0 studio-inset">
        {(
          [
            ['properties', 'Props', SlidersHorizontal],
            ['pinout', 'Pinout', Info],
            ['code', 'Code/USB', Code2],
            ['math', 'Health', Activity],
            ['collab', 'Sync', History],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => onChangeTab(id)}
            className={`py-1.5 px-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              activeTab === id ? 'studio-accent-btn font-semibold' : 'opacity-80 hover:opacity-100 hover:bg-slate-500/15'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-hidden">
        {activeTab === 'properties' && (
          <div className="h-full overflow-y-auto">
            <ComponentInspector
              embedded
              selectedComp={selectedComp}
              selectedWire={selectedWire}
              components={project.components}
              netLabels={netLabels}
              snapshot={snapshot}
              protoConfig={protoConfig}
              lang={lang}
              onChangeProtoConfig={onChangeProtoConfig}
              onOpenSaveModule={onOpenSaveModule}
              onUpdateCompProps={onUpdateCompProps}
              onRotateComponent={onRotateComponent}
              onUpdateWire={onUpdateWire}
              onAddWireBend={onAddWireBend}
              onSetNetLabel={onSetNetLabel}
              onRemoveNetLabel={onRemoveNetLabel}
              onOpenMcuEditor={onOpenMcuEditor}
              onDeleteSelected={onDeleteSelected}
              onDeselect={onDeselect}
            />
          </div>
        )}

        {activeTab === 'pinout' && (
          <DatasheetPinoutTab
            selectedComp={selectedComp}
            snapshot={snapshot}
            onProbeHole={onProbeHole}
          />
        )}

        {activeTab === 'code' && (
          <div className="p-3 space-y-3 text-xs overflow-y-auto h-full">
            {/* Simulated Microcontrollers */}
            <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[var(--accent-primary)]" /> Firmware &amp; Blocks
                </span>
                <span className="font-mono-tech text-[10px] opacity-70">{mcuList.length} MCU</span>
              </div>
              {mcuList.length === 0 ? (
                <div className="text-[11px] opacity-70">
                  Add an Arduino Uno/Mega/Nano, ESP32, or Pico to edit C++/MicroPython/Blocks firmware.
                </div>
              ) : (
                mcuList.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenMcuEditor(m.id)}
                    className="w-full flex items-center justify-between p-2 rounded-lg studio-elevated hover:border-[var(--accent-primary)] border border-[var(--border-subtle)]"
                  >
                    <span className="font-semibold truncate">{m.props.label || m.type}</span>
                    <span className="px-2 py-0.5 rounded studio-accent-btn text-[10px] font-semibold">
                      Open IDE
                    </span>
                  </button>
                ))
              )}
            </section>

            {/* Simulated Serial Output */}
            <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-emerald-500" /> Virtual Serial Monitor
                </span>
                <button
                  type="button"
                  onClick={onClearSerialLogs}
                  className="text-[10.5px] opacity-70 hover:opacity-100"
                >
                  Clear
                </button>
              </div>
              <div className="h-32 overflow-y-auto rounded-lg studio-surface border border-[var(--border-subtle)] p-2 font-mono-tech text-[10.5px] text-emerald-600 dark:text-emerald-300 space-y-0.5">
                {serialLogs.length === 0 ? (
                  <div className="text-slate-500">Serial.println(...) output will appear here during simulation.</div>
                ) : (
                  serialLogs.map((entry, idx) => (
                    <div key={idx} className="truncate">
                      <span className="text-slate-500">[{entry.t}ms]</span> {entry.message}
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Real USB WebSerial Hardware-in-the-Loop Bridge */}
            <section className="rounded-xl studio-inset p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  <Usb className="w-3.5 h-3.5 text-amber-400" /> USB Hardware Bridge
                </span>
                <span className="font-mono-tech text-[10px] opacity-70">{hwStatus}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  value={baudRate}
                  onChange={(e) => setBaudRate(Number(e.target.value))}
                  disabled={hwConnected}
                  className="rounded-lg studio-elevated px-2 py-1.5 font-mono-tech text-[11px]"
                >
                  <option value={9600}>9600</option>
                  <option value={57600}>57600</option>
                  <option value={115200}>115200</option>
                </select>
                <button
                  type="button"
                  disabled={!WebSerialBridge.isSupported()}
                  onClick={() => void toggleHardwareSerial()}
                  className={`flex-1 py-1.5 rounded-lg font-semibold text-[11px] disabled:opacity-40 ${
                    hwConnected ? 'bg-red-500/20 text-red-300 border border-red-500/40' : 'studio-accent-btn'
                  }`}
                >
                  {WebSerialBridge.isSupported()
                    ? hwConnected
                      ? 'Disconnect USB'
                      : 'Connect Physical Arduino'
                    : 'WebSerial Requires Chrome/Edge'}
                </button>
              </div>
              {hwConnected && (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={hwCmd}
                    onChange={(e) => setHwCmd(e.target.value)}
                    placeholder="Send serial command..."
                    className="flex-1 rounded-lg studio-elevated px-2 py-1 font-mono-tech text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!hwCmd.trim()) return;
                      void bridgeRef.current?.sendCommand(hwCmd.trim());
                      setHwCmd('');
                    }}
                    className="p-1.5 rounded-lg studio-accent-btn"
                  >
                    <Send className="w-3 h-3" />
                  </button>
                </div>
              )}
              {hwSerialLines.length > 0 && (
                <div className="max-h-20 overflow-y-auto rounded bg-[#070B12] p-1.5 font-mono-tech text-[10px] text-amber-200">
                  {hwSerialLines.map((l, i) => (
                    <div key={i} className="truncate">{l}</div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'math' && (
          <DiagnosticsMathTab
            project={project}
            snapshot={snapshot}
            probedHole={probedHole}
            thermalHeatmap={thermalHeatmap}
            onToggleThermalHeatmap={onToggleThermalHeatmap}
            onSelectComponent={onSelectComponent}
            onProbeHole={onProbeHole}
            onApplyFaultProject={onApplyProjectFault}
            onUpdatePhysics={(cfg) => onUpdateRealWorldPhysics?.(cfg)}
          />
        )}

        {activeTab === 'collab' && (
          <CollabHistoryTab
            projectId={projectId}
            project={project}
            collabConnected={collabConnected}
            collabTransport={collabTransport}
            collabRoomId={collabRoomId}
            collabUserName={collabUserName}
            collabPeers={collabPeers}
            chatMessages={chatMessages}
            annotations={annotations}
            activeDiffSnapId={activeDiffSnapId}
            onJoinRoom={onJoinRoom}
            onLeaveRoom={onLeaveRoom}
            onBroadcastProject={onBroadcastProject}
            onSendChat={onSendChat}
            onAddAnnotation={onAddAnnotation}
            onRestoreSnapshot={onRestoreSnapshot}
            onToggleDiffSnapshot={onToggleDiffSnapshot}
          />
        )}
      </div>
    </aside>
  );
};
