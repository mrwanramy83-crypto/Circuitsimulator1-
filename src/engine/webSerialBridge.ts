export interface WebSerialBridgeCallbacks {
  onLine: (line: string) => void;
  onStatus: (connected: boolean, portInfo: string) => void;
  onPinTelemetry?: (pin: string, voltage: number) => void;
}

interface SerialPortLike {
  open: (opts: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable?: ReadableStream<Uint8Array> | null;
  writable?: WritableStream<Uint8Array> | null;
}

export class WebSerialBridge {
  private port: SerialPortLike | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private keepReading = false;
  private callbacks: WebSerialBridgeCallbacks;

  constructor(callbacks: WebSerialBridgeCallbacks) {
    this.callbacks = callbacks;
  }

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  async connect(baudRate = 115200): Promise<boolean> {
    if (!WebSerialBridge.isSupported()) {
      this.callbacks.onLine('WebSerial API unavailable in this browser (use Chrome/Edge desktop).');
      return false;
    }
    try {
      const navSerial = (navigator as unknown as { serial: { requestPort: () => Promise<SerialPortLike> } }).serial;
      const port = await navSerial.requestPort();
      await port.open({ baudRate });
      this.port = port;
      this.keepReading = true;
      this.callbacks.onStatus(true, `Connected @ ${baudRate} baud`);
      void this.readLoop();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection canceled';
      this.callbacks.onStatus(false, msg);
      return false;
    }
  }

  private async readLoop() {
    if (!this.port?.readable) return;
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      this.reader = this.port.readable.getReader();
      while (this.keepReading && this.reader) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            this.callbacks.onLine(trimmed);
            const pinMatch = /^(D\d+|A\d+)\s*[:=]\s*([0-9.]+)/i.exec(trimmed);
            if (pinMatch && this.callbacks.onPinTelemetry) {
              this.callbacks.onPinTelemetry(pinMatch[1].toUpperCase(), parseFloat(pinMatch[2]));
            }
          }
        }
      }
    } catch {
      // port unplugged
    }
  }

  async sendCommand(cmd: string): Promise<void> {
    if (!this.port?.writable) return;
    const writer = this.port.writable.getWriter();
    try {
      await writer.write(new TextEncoder().encode(cmd.endsWith('\n') ? cmd : `${cmd}\n`));
    } finally {
      writer.releaseLock();
    }
  }

  async disconnect(): Promise<void> {
    this.keepReading = false;
    try {
      await this.reader?.cancel();
    } catch { /* ignore */ }
    this.reader = null;
    try {
      await this.port?.close();
    } catch { /* ignore */ }
    this.port = null;
    this.callbacks.onStatus(false, 'Disconnected');
  }
}
