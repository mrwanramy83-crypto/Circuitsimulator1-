import { CircuitProject } from '../types/circuit';
import { CollabAnnotation, CollabChatMessage, CollabParticipantView } from '../types/studio';

export interface CollabCallbacks {
  onPeersChange: (peers: CollabParticipantView[]) => void;
  onRemoteProject: (project: CircuitProject, senderName: string) => void;
  onChat: (msg: CollabChatMessage) => void;
  onAnnotation: (ann: CollabAnnotation) => void;
  onConnectedChange: (connected: boolean, transport: 'ws' | 'local') => void;
}

const PEER_COLORS = ['#06B6D4', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#3B82F6'];

export class CollabClient {
  private ws: WebSocket | null = null;
  private bc: BroadcastChannel | null = null;
  private clientId = `cli_${Math.random().toString(36).slice(2, 9)}`;
  private roomId = '';
  private userName = 'Engineer';
  private userColor = PEER_COLORS[Math.floor(Math.random() * PEER_COLORS.length)];
  private peers = new Map<string, CollabParticipantView>();
  private callbacks: CollabCallbacks;

  constructor(callbacks: CollabCallbacks) {
    this.callbacks = callbacks;
  }

  get myClientId() {
    return this.clientId;
  }

  connect(roomId: string, userName: string) {
    this.disconnect();
    this.roomId = roomId.trim() || 'protolab-room-1';
    this.userName = userName.trim() || 'Engineer';

    // Always open same-origin BroadcastChannel as instant tab fallback
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`protolab_collab_${this.roomId}`);
      this.bc.onmessage = (ev) => {
        if (ev.data) this.handleInbound(ev.data);
      };
    }

    if (typeof window === 'undefined') return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/collab?room=${encodeURIComponent(this.roomId)}`;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => {
        this.callbacks.onConnectedChange(true, 'ws');
        this.sendRaw({
          type: 'join',
          roomId: this.roomId,
          clientId: this.clientId,
          name: this.userName,
          color: this.userColor,
        });
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          this.handleInbound(msg);
        } catch {
          // ignore malformed packet
        }
      };
      ws.onerror = () => {
        this.callbacks.onConnectedChange(true, 'local');
      };
      ws.onclose = () => {
        this.callbacks.onConnectedChange(Boolean(this.bc), 'local');
      };
    } catch {
      this.callbacks.onConnectedChange(Boolean(this.bc), 'local');
    }
  }

  disconnect() {
    if (this.ws) {
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }
    this.peers.clear();
    this.callbacks.onPeersChange([]);
    this.callbacks.onConnectedChange(false, 'local');
  }

  private sendRaw(payload: Record<string, unknown>) {
    const full = { ...payload, roomId: this.roomId, clientId: this.clientId, name: this.userName, color: this.userColor };
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(full));
    }
    if (this.bc) {
      try { this.bc.postMessage(full); } catch { /* ignore */ }
    }
  }

  broadcastCursor(x: number, y: number, z: number, holeId?: string | null) {
    this.sendRaw({ type: 'cursor', cursor: { x, y, z, holeId } });
  }

  broadcastProject(project: CircuitProject) {
    this.sendRaw({ type: 'project_sync', project });
  }

  sendChat(text: string) {
    const msg: CollabChatMessage = {
      id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: this.userName,
      color: this.userColor,
      text,
      ts: Date.now(),
    };
    this.callbacks.onChat(msg);
    this.sendRaw({ type: 'chat', chat: msg });
  }

  sendAnnotation(holeId: string, text: string) {
    const ann: CollabAnnotation = {
      id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      holeId,
      author: this.userName,
      text,
      color: this.userColor,
    };
    this.callbacks.onAnnotation(ann);
    this.sendRaw({ type: 'annotation', annotation: ann });
  }

  private handleInbound(msg: Record<string, unknown>) {
    const cid = String(msg.clientId ?? '');
    if (!cid || cid === this.clientId) return;

    if (msg.type === 'leave') {
      this.peers.delete(cid);
      this.callbacks.onPeersChange(Array.from(this.peers.values()));
      return;
    }

    const existing = this.peers.get(cid) ?? {
      clientId: cid,
      name: String(msg.name ?? 'Peer'),
      color: String(msg.color ?? '#06B6D4'),
    };
    if (msg.cursor && typeof msg.cursor === 'object') {
      existing.cursor = msg.cursor as CollabParticipantView['cursor'];
    }
    this.peers.set(cid, existing);
    this.callbacks.onPeersChange(Array.from(this.peers.values()));

    if (msg.type === 'project_sync' && msg.project) {
      this.callbacks.onRemoteProject(msg.project as CircuitProject, existing.name);
    } else if (msg.type === 'chat' && msg.chat) {
      this.callbacks.onChat(msg.chat as CollabChatMessage);
    } else if (msg.type === 'annotation' && msg.annotation) {
      this.callbacks.onAnnotation(msg.annotation as CollabAnnotation);
    }
  }
}
