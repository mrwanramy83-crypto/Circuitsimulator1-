import React, { useEffect, useState } from 'react';
import {
  GitCompare,
  History,
  MessageSquare,
  Pin,
  Radio,
  RotateCcw,
  Save,
  Send,
  Users,
} from 'lucide-react';
import { loadVersionSnapshots, saveVersionSnapshot } from '../engine/projectStore';
import { CircuitProject } from '../types/circuit';
import {
  CollabAnnotation,
  CollabChatMessage,
  CollabParticipantView,
  VersionSnapshot,
} from '../types/studio';

interface CollabHistoryTabProps {
  projectId: string;
  project: CircuitProject;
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

export const CollabHistoryTab: React.FC<CollabHistoryTabProps> = ({
  projectId,
  project,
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
  const [roomInput, setRoomInput] = useState(collabRoomId || 'protolab-bench-1');
  const [nameInput, setNameInput] = useState(collabUserName || 'Engineer');
  const [chatText, setChatText] = useState('');
  const [annHole, setAnnHole] = useState('0:E10');
  const [annText, setAnnText] = useState('');
  const [snapLabel, setSnapLabel] = useState('');
  const [snapshots, setSnapshots] = useState<VersionSnapshot[]>(() => loadVersionSnapshots(projectId));

  useEffect(() => {
    setSnapshots(loadVersionSnapshots(projectId));
  }, [projectId]);

  const handleSaveCheckpoint = () => {
    const next = saveVersionSnapshot(projectId, snapLabel || `Checkpoint v${snapshots.length + 1}`, project);
    setSnapshots(next);
    setSnapLabel('');
  };

  return (
    <div className="p-3 space-y-3 text-xs overflow-y-auto h-full">
      {/* Live Collaboration Room */}
      <section className="rounded-xl studio-inset p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold">
            <Users className="w-3.5 h-3.5 text-cyan-400" />
            <span>Live Co-Design Room</span>
          </div>
          {collabConnected && (
            <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              {collabTransport === 'ws' ? 'WebSocket Live' : 'Multi-Tab Sync'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="text"
            value={roomInput}
            onChange={(e) => setRoomInput(e.target.value)}
            placeholder="Room ID"
            disabled={collabConnected}
            className="rounded-lg studio-elevated px-2 py-1.5 font-mono-tech text-[11px] focus:outline-none"
          />
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Your Name"
            disabled={collabConnected}
            className="rounded-lg studio-elevated px-2 py-1.5 text-[11px] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {!collabConnected ? (
            <button
              type="button"
              onClick={() => onJoinRoom(roomInput, nameInput)}
              className="flex-1 py-1.5 rounded-lg studio-accent-btn font-semibold flex items-center justify-center gap-1.5"
            >
              <Radio className="w-3.5 h-3.5" /> Join Room
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onBroadcastProject}
                className="flex-1 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-500/40 text-cyan-700 dark:text-cyan-200 font-semibold"
              >
                Push Board State
              </button>
              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-2.5 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-700 dark:text-red-300 font-semibold"
              >
                Leave
              </button>
            </>
          )}
        </div>

        {collabPeers.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {collabPeers.map((p) => (
              <span
                key={p.clientId}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium studio-elevated"
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                {p.name}
                {p.cursor?.holeId ? ` (${p.cursor.holeId})` : ''}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Live Chat & 3D Pin Annotations */}
      {collabConnected && (
        <section className="rounded-xl studio-inset p-3 space-y-2">
          <div className="flex items-center gap-1.5 font-semibold">
            <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
            <span>Room Chat &amp; Pin Notes</span>
          </div>

          <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
            {chatMessages.length === 0 ? (
              <div className="text-[11px] opacity-60">No messages yet. Say hello or drop a hole note.</div>
            ) : (
              chatMessages.map((m) => (
                <div key={m.id} className="text-[11px] leading-snug">
                  <span className="font-semibold" style={{ color: m.color }}>
                    {m.sender}:{' '}
                  </span>
                  <span className="opacity-90">{m.text}</span>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center gap-1">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && chatText.trim()) {
                  onSendChat(chatText.trim());
                  setChatText('');
                }
              }}
              placeholder="Message teammates..."
              className="flex-1 rounded-lg studio-elevated px-2 py-1.5 text-[11px] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!chatText.trim()) return;
                onSendChat(chatText.trim());
                setChatText('');
              }}
              className="p-1.5 rounded-lg studio-accent-btn"
              aria-label="Send chat message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="pt-1 border-t border-[var(--border-subtle)] space-y-1.5">
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={annHole}
                onChange={(e) => setAnnHole(e.target.value)}
                placeholder="0:E10"
                className="w-20 rounded-lg studio-elevated px-2 py-1 font-mono-tech text-[10.5px]"
              />
              <input
                type="text"
                value={annText}
                onChange={(e) => setAnnText(e.target.value)}
                placeholder="Pin annotation..."
                className="flex-1 rounded-lg studio-elevated px-2 py-1 text-[11px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!annText.trim()) return;
                  onAddAnnotation(annHole.trim() || '0:E10', annText.trim());
                  setAnnText('');
                }}
                className="p-1.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40"
                title="Drop pin note"
              >
                <Pin className="w-3 h-3" />
              </button>
            </div>
            {annotations.map((a) => (
              <div key={a.id} className="text-[10.5px] font-mono-tech px-2 py-1 rounded studio-elevated flex justify-between gap-2">
                <span className="truncate">
                  <strong style={{ color: a.color }}>{a.holeId}</strong> · {a.text}
                </span>
                <span className="opacity-60 shrink-0">{a.author}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Circuit Version History & 3D Visual Diff */}
      <section className="rounded-xl studio-inset p-3 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold">
            <History className="w-3.5 h-3.5 text-emerald-400" />
            <span>Version Checkpoints &amp; 3D Diff</span>
          </div>
          <span className="font-mono-tech text-[10px] opacity-65">{snapshots.length}</span>
        </div>

        <div className="flex items-center gap-1">
          <input
            type="text"
            value={snapLabel}
            onChange={(e) => setSnapLabel(e.target.value)}
            placeholder="Checkpoint label (e.g. Before L298N)"
            className="flex-1 rounded-lg studio-elevated px-2 py-1.5 text-[11px] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSaveCheckpoint}
            className="px-2.5 py-1.5 rounded-lg studio-accent-btn font-semibold flex items-center gap-1"
          >
            <Save className="w-3 h-3" /> Save
          </button>
        </div>

        {snapshots.length === 0 ? (
          <div className="text-[11px] opacity-65 py-2 text-center">
            Save checkpoints to compare 3D hardware diffs or roll back anytime.
          </div>
        ) : (
          <div className="space-y-1.5">
            {snapshots.map((snap) => {
              const diffActive = activeDiffSnapId === snap.id;
              return (
                <div key={snap.id} className="rounded-lg studio-elevated p-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{snap.label}</span>
                    <span className="font-mono-tech text-[10px] opacity-65 shrink-0">
                      {new Date(snap.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="text-[10.5px] opacity-70">
                    {snap.project.components.length} parts · {snap.project.wires.length} wires
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleDiffSnapshot(diffActive ? null : snap)}
                      className={`flex-1 py-1 rounded-md text-[10.5px] font-semibold flex items-center justify-center gap-1 border ${
                        diffActive
                          ? 'bg-cyan-500/20 border-cyan-500 text-cyan-700 dark:text-cyan-300'
                          : 'border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                      }`}
                    >
                      <GitCompare className="w-3 h-3" />
                      {diffActive ? 'Hide 3D Diff' : 'Compare 3D Diff'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRestoreSnapshot(snap.project)}
                      className="px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[10.5px] font-semibold flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" /> Restore
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
