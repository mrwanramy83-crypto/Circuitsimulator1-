import { FlashBoardTarget } from '../types/blueprint';
import { CircuitProject, ComponentType } from '../types/circuit';
import { createZipArchive } from './fabExport';

// ---- Pure-TypeScript RFC 1321 MD5 (matches esptool.py / ESP ROM SPI_FLASH_MD5) ----
const MD5_SHIFTS = new Uint8Array([
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
]);

const MD5_K = (() => {
  const k = new Uint32Array(64);
  for (let i = 0; i < 64; i++) {
    k[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  }
  return k;
})();

function toLittleEndianHex(word: number): string {
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += ((word >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
  }
  return out;
}

export function computeMd5Hex(bytes: Uint8Array): string {
  const origLen = bytes.length;
  const rem = origLen % 64;
  const padLen = rem < 56 ? 56 - rem : 120 - rem;
  const padded = new Uint8Array(origLen + padLen + 8);
  padded.set(bytes, 0);
  padded[origLen] = 0x80;

  const view = new DataView(padded.buffer);
  const bitLenLow = (origLen * 8) >>> 0;
  const bitLenHigh = Math.floor((origLen * 8) / 0x100000000) >>> 0;
  view.setUint32(padded.length - 8, bitLenLow, true);
  view.setUint32(padded.length - 4, bitLenHigh, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const m = new Uint32Array(16);

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let j = 0; j < 16; j++) {
      m[j] = view.getUint32(offset + j * 4, true);
    }
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;

    for (let i = 0; i < 64; i++) {
      let f = 0;
      let g = 0;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      f = (f + a + MD5_K[i] + m[g]) >>> 0;
      a = d;
      d = c;
      c = b;
      const s = MD5_SHIFTS[i];
      b = (b + ((f << s) | (f >>> (32 - s)))) >>> 0;
    }

    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  return toLittleEndianHex(a0) + toLittleEndianHex(b0) + toLittleEndianHex(c0) + toLittleEndianHex(d0);
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return 'unavailable';
  }
  const digest = await crypto.subtle.digest('SHA-256', bytes.slice().buffer);
  const arr = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < arr.length; i++) {
    out += arr[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export function isEspFlashTarget(target: FlashBoardTarget): boolean {
  return target === 'esp32' || target === 'esp32c3' || target === 'esp32s3' || target === 'esp8266';
}

export function isMicroPythonTarget(target: FlashBoardTarget): boolean {
  return target === 'esp32' || target === 'esp32c3' || target === 'esp32s3' || target === 'esp8266' || target === 'rpi_pico';
}

export function componentTypeToFlashTarget(type?: ComponentType): FlashBoardTarget {
  if (type === 'ESP32') return 'esp32';
  if (type === 'ESP8266') return 'esp8266';
  if (type === 'ARDUINO_NANO') return 'arduino_nano';
  if (type === 'RPI_PICO') return 'rpi_pico';
  return 'arduino_uno';
}

export function defaultFlashOffsetForTarget(target: FlashBoardTarget): string {
  if (target === 'esp32') return '0x10000';
  if (target === 'esp32c3' || target === 'esp32s3') return '0x0';
  if (target === 'esp8266') return '0x0';
  return '0x0';
}

export function sanitizeProjectSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'circuitforge_firmware'
  );
}

export const FLASH_TARGET_META: Record<
  FlashBoardTarget,
  {
    label: string;
    chip: string;
    fqbn: string;
    pioPlatform: string;
    pioBoard: string;
    esptoolChip?: string;
    defaultBaud: number;
    supportsEspWebSerial: boolean;
    supportsMicroPython: boolean;
  }
> = {
  esp32: {
    label: 'ESP32 DevKitC',
    chip: 'ESP32-WROOM-32',
    fqbn: 'esp32:esp32:esp32',
    pioPlatform: 'espressif32',
    pioBoard: 'esp32dev',
    esptoolChip: 'esp32',
    defaultBaud: 460800,
    supportsEspWebSerial: true,
    supportsMicroPython: true,
  },
  esp32c3: {
    label: 'ESP32-C3',
    chip: 'ESP32-C3 (RISC-V)',
    fqbn: 'esp32:esp32:esp32c3',
    pioPlatform: 'espressif32',
    pioBoard: 'esp32-c3-devkitm-1',
    esptoolChip: 'esp32c3',
    defaultBaud: 460800,
    supportsEspWebSerial: true,
    supportsMicroPython: true,
  },
  esp32s3: {
    label: 'ESP32-S3',
    chip: 'ESP32-S3 (USB-OTG)',
    fqbn: 'esp32:esp32:esp32s3',
    pioPlatform: 'espressif32',
    pioBoard: 'esp32-s3-devkitc-1',
    esptoolChip: 'esp32s3',
    defaultBaud: 460800,
    supportsEspWebSerial: true,
    supportsMicroPython: true,
  },
  esp8266: {
    label: 'ESP8266 / NodeMCU',
    chip: 'ESP-12E / ESP-12F',
    fqbn: 'esp8266:esp8266:nodemcuv2',
    pioPlatform: 'espressif8266',
    pioBoard: 'nodemcuv2',
    esptoolChip: 'esp8266',
    defaultBaud: 460800,
    supportsEspWebSerial: true,
    supportsMicroPython: true,
  },
  arduino_uno: {
    label: 'Arduino Uno R3',
    chip: 'ATmega328P',
    fqbn: 'arduino:avr:uno',
    pioPlatform: 'atmelavr',
    pioBoard: 'uno',
    defaultBaud: 115200,
    supportsEspWebSerial: false,
    supportsMicroPython: false,
  },
  arduino_nano: {
    label: 'Arduino Nano V3',
    chip: 'ATmega328P',
    fqbn: 'arduino:avr:nano',
    pioPlatform: 'atmelavr',
    pioBoard: 'nanoatmega328',
    defaultBaud: 115200,
    supportsEspWebSerial: false,
    supportsMicroPython: false,
  },
  rpi_pico: {
    label: 'Raspberry Pi Pico',
    chip: 'RP2040',
    fqbn: 'rp2040:rp2040:rpipico',
    pioPlatform: 'raspberrypi',
    pioBoard: 'pico',
    defaultBaud: 115200,
    supportsEspWebSerial: false,
    supportsMicroPython: true,
  },
};

export function buildPlatformIoIni(target: FlashBoardTarget, projectName: string): string {
  const meta = FLASH_TARGET_META[target];
  const envName = sanitizeProjectSlug(target);
  return [
    `; PlatformIO Project Configuration File — ${projectName}`,
    `; Generated by CircuitForge 3D Studio`,
    '',
    `[env:${envName}]`,
    `platform = ${meta.pioPlatform}`,
    `board = ${meta.pioBoard}`,
    `framework = arduino`,
    `monitor_speed = 115200`,
    ...(meta.supportsEspWebSerial ? [`upload_speed = ${meta.defaultBaud}`] : []),
    '',
  ].join('\n');
}

export function buildFlashCommands(
  target: FlashBoardTarget,
  binFilename: string,
  offsetHex: string
): { arduinoCli: string; esptool: string; platformio: string } {
  const meta = FLASH_TARGET_META[target];
  const safeBin = binFilename.replace(/[^a-zA-Z0-9._-]/g, '_') || 'firmware.bin';
  const safeOffset = /^0x[0-9a-fA-F]+$/.test(offsetHex.trim()) ? offsetHex.trim() : defaultFlashOffsetForTarget(target);

  const arduinoCli = meta.supportsEspWebSerial
    ? `arduino-cli compile --fqbn ${meta.fqbn} --export-binaries .\n# Upload the exported build/*.bin directly using the WebSerial flasher or:\narduino-cli upload -p /dev/ttyUSB0 --fqbn ${meta.fqbn} .`
    : `arduino-cli compile --fqbn ${meta.fqbn} .\narduino-cli upload -p /dev/ttyUSB0 --fqbn ${meta.fqbn} .`;

  const esptool = meta.esptoolChip
    ? `esptool.py --chip ${meta.esptoolChip} --baud ${meta.defaultBaud} write_flash -z ${safeOffset} ${safeBin}`
    : `avrdude -v -p atmega328p -c arduino -P /dev/ttyUSB0 -b 115200 -D -U flash:w:firmware.hex:i`;

  const platformio = `pio run -e ${target} --target upload && pio device monitor -b 115200`;

  return { arduinoCli, esptool, platformio };
}

export function buildFirmwareBundleZip(params: {
  name: string;
  code: string;
  language: 'cpp' | 'micropython';
  target: FlashBoardTarget;
  project?: CircuitProject | null;
}): Blob {
  const slug = sanitizeProjectSlug(params.name);
  const meta = FLASH_TARGET_META[params.target];
  const cmds = buildFlashCommands(params.target, `${slug}.bin`, defaultFlashOffsetForTarget(params.target));

  const files: Array<{ name: string; content: string | Uint8Array }> = [
    {
      name: params.language === 'micropython' ? `${slug}/main.py` : `${slug}/${slug}.ino`,
      content: params.code,
    },
    {
      name: `${slug}/platformio.ini`,
      content: buildPlatformIoIni(params.target, params.name),
    },
    {
      name: `${slug}/README.md`,
      content: [
        `# ${params.name}`,
        '',
        `- Target board: ${meta.label} (${meta.chip})`,
        `- Language: ${params.language === 'micropython' ? 'MicroPython' : 'Arduino C++'}`,
        `- FQBN: \`${meta.fqbn}\``,
        '',
        '## Build & Flash',
        '',
        '```bash',
        cmds.arduinoCli,
        '```',
        '',
        '## PlatformIO',
        '',
        '```bash',
        cmds.platformio,
        '```',
        '',
      ].join('\n'),
    },
  ];

  if (params.language === 'cpp') {
    files.push({
      name: `${slug}/src/main.cpp`,
      content: `#include <Arduino.h>\n\n${params.code}`,
    });
  }

  if (params.project) {
    files.push({
      name: `${slug}/${slug}.circuitforge.json`,
      content: JSON.stringify(params.project, null, 2),
    });
  }

  const zipBytes = createZipArchive(files);
  return new Blob([zipBytes.slice().buffer], { type: 'application/zip' });
}

export interface EspFlashResult {
  chip: string;
  mac?: string;
  flashSize?: string;
  bytesWritten: number;
  expectedMd5: string;
  chipMd5: string;
  md5Verified: boolean;
}

export function parseHexOffset(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^0x[0-9a-fA-F]+$/i.test(trimmed)) return null;
  const val = Number.parseInt(trimmed, 16);
  if (!Number.isFinite(val) || val < 0 || val > 0x08000000) return null;
  return val;
}

export async function flashEspBinaryWebSerial(params: {
  bytes: Uint8Array;
  offsetHex: string;
  baudRate: number;
  eraseAll?: boolean;
  onLog: (line: string) => void;
  onProgress: (pct: number, written: number, total: number) => void;
}): Promise<EspFlashResult> {
  if (!isWebSerialSupported()) {
    throw new Error('WebSerial API is not supported in this browser. Use desktop Chrome or Edge.');
  }
  const offset = parseHexOffset(params.offsetHex);
  if (offset === null) {
    throw new Error(`Invalid flash offset "${params.offsetHex}". Use hex format such as 0x0 or 0x10000.`);
  }
  if (params.bytes.length === 0) {
    throw new Error('Firmware binary is empty.');
  }

  const { ESPLoader, Transport } = await import('esptool-js');
  type EspSerialPort = ConstructorParameters<typeof Transport>[0];
  const navSerial = (navigator as unknown as { serial: { requestPort: () => Promise<EspSerialPort> } }).serial;

  params.onLog('Requesting USB serial port from browser...');
  const port = await navSerial.requestPort();
  const transport = new Transport(port, false);

  let lineBuf = '';
  const terminal = {
    clean: () => {
      lineBuf = '';
    },
    writeLine: (data: string) => {
      const clean = data.replace(/\r/g, '').trim();
      if (clean) params.onLog(clean);
    },
    write: (data: string) => {
      lineBuf += data.replace(/\r/g, '');
      const parts = lineBuf.split('\n');
      lineBuf = parts.pop() ?? '';
      for (const p of parts) {
        if (p.trim()) params.onLog(p.trim());
      }
    },
  };

  try {
    const loader = new ESPLoader({
      transport,
      baudrate: params.baudRate,
      romBaudrate: 115200,
      terminal,
    });

    params.onLog(`Syncing with ESP bootloader @ ${params.baudRate} baud...`);
    const chip = await loader.main();
    params.onLog(`Detected chip: ${chip}`);

    let mac: string | undefined;
    try {
      mac = await loader.chip.readMac(loader);
      if (mac) params.onLog(`MAC address: ${mac}`);
    } catch {
      // Optional on restricted ROM modes
    }

    let flashSize: string | undefined;
    try {
      flashSize = await loader.detectFlashSize();
      if (flashSize) params.onLog(`SPI flash size: ${flashSize}`);
    } catch {
      // Optional if flash ID cannot be mapped
    }

    const payload = new Uint8Array(params.bytes);
    const expectedMd5 = computeMd5Hex(payload);
    params.onLog(`Local MD5: ${expectedMd5}`);
    params.onLog(`Writing ${payload.length.toLocaleString()} bytes at ${params.offsetHex}...`);

    await loader.writeFlash({
      fileArray: [{ data: payload, address: offset }],
      flashMode: 'keep',
      flashFreq: 'keep',
      flashSize: 'keep',
      eraseAll: Boolean(params.eraseAll),
      compress: true,
      reportProgress: (_fileIndex, written, total) => {
        const pct = total > 0 ? Math.min(100, Math.round((written / total) * 100)) : 0;
        params.onProgress(pct, written, total);
      },
      calculateMD5Hash: (image) => computeMd5Hex(image),
    });

    params.onLog('Reading hardware SPI flash MD5 digest for verification...');
    const chipMd5 = (await loader.flashMd5sum(offset, payload.length)).trim().toLowerCase();
    const md5Verified = chipMd5 === expectedMd5;
    params.onLog(`Chip MD5:  ${chipMd5} (${md5Verified ? 'MATCH VERIFIED' : 'MISMATCH'})`);

    if (!md5Verified) {
      throw new Error(`MD5 verification failed! Expected ${expectedMd5}, chip reported ${chipMd5}.`);
    }

    params.onLog('Resetting board into flashed firmware...');
    await loader.after('hard_reset');
    params.onProgress(100, payload.length, payload.length);
    params.onLog('Flash complete and verified.');

    return {
      chip,
      mac,
      flashSize,
      bytesWritten: payload.length,
      expectedMd5,
      chipMd5,
      md5Verified,
    };
  } finally {
    try {
      await transport.disconnect();
    } catch {
      try {
        await port.close();
      } catch {
        // Ignore already-closed port
      }
    }
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

interface RawSerialPortLike {
  open: (opts: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable?: ReadableStream<Uint8Array> | null;
  writable?: WritableStream<Uint8Array> | null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Uploads main.py directly over WebSerial using MicroPython Raw REPL (ESP32 / ESP8266 / RP2040 Pico). */
export async function uploadMicroPythonMainWebSerial(params: {
  code: string;
  baudRate?: number;
  onLog: (line: string) => void;
  onProgress?: (pct: number) => void;
}): Promise<{ bytesWritten: number; md5: string }> {
  if (!isWebSerialSupported()) {
    throw new Error('WebSerial API is not supported in this browser. Use desktop Chrome or Edge.');
  }
  const baudRate = params.baudRate ?? 115200;
  const navSerial = (navigator as unknown as { serial: { requestPort: () => Promise<RawSerialPortLike> } }).serial;
  params.onLog('Requesting USB serial port for MicroPython Raw REPL...');
  const port = await navSerial.requestPort();
  await port.open({ baudRate });

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const codeBytes = encoder.encode(params.code);
  const md5 = computeMd5Hex(codeBytes);
  const b64 = uint8ToBase64(codeBytes);

  const writer = port.writable?.getWriter();
  const reader = port.readable?.getReader();
  if (!writer || !reader) {
    await port.close();
    throw new Error('Serial port streams are unavailable.');
  }

  let rxBuf = '';
  const readFor = async (ms: number, stopToken?: string): Promise<string> => {
    const deadline = Date.now() + ms;
    while (Date.now() < deadline) {
      const remaining = Math.max(20, deadline - Date.now());
      const res = await Promise.race([
        reader.read(),
        sleep(remaining).then(() => ({ timeout: true as const })),
      ]);
      if ('timeout' in res) break;
      if (res.done) break;
      if (res.value) {
        rxBuf += decoder.decode(res.value, { stream: true });
        if (stopToken && rxBuf.includes(stopToken)) break;
      }
    }
    return rxBuf;
  };

  try {
    params.onLog('Interrupting running script (Ctrl-C) and entering Raw REPL (Ctrl-A)...');
    await writer.write(new Uint8Array([0x03, 0x03]));
    await sleep(180);
    rxBuf = '';
    await writer.write(new Uint8Array([0x01]));
    const banner = await readFor(1200, 'raw REPL');
    if (!banner.includes('raw REPL') && !banner.includes('>')) {
      throw new Error('MicroPython Raw REPL did not respond. Ensure MicroPython firmware is installed on the board.');
    }

    const lines: string[] = [
      'import ubinascii',
      '_f = open("main.py", "wb")',
    ];
    for (let i = 0; i < b64.length; i += 192) {
      lines.push(`_f.write(ubinascii.a2b_base64("${b64.slice(i, i + 192)}"))`);
    }
    lines.push('_f.close()');
    lines.push('print("CF_UPLOAD_OK")');

    const payload = `${lines.join('\n')}\n`;
    params.onLog(`Uploading main.py (${codeBytes.length.toLocaleString()} bytes, MD5 ${md5})...`);

    const step = 128;
    for (let i = 0; i < payload.length; i += step) {
      await writer.write(encoder.encode(payload.slice(i, i + step)));
      params.onProgress?.(Math.min(90, Math.round(((i + step) / payload.length) * 90)));
      await sleep(12);
    }

    rxBuf = '';
    await writer.write(new Uint8Array([0x04]));
    const reply = await readFor(3000, 'CF_UPLOAD_OK');
    if (!reply.includes('CF_UPLOAD_OK')) {
      const snippet = reply.replace(/[\x00-\x08\x0b-\x1f]/g, ' ').trim().slice(-200);
      throw new Error(`MicroPython board did not confirm write: ${snippet || 'no response'}`);
    }

    params.onLog('Exiting Raw REPL and issuing soft reboot...');
    await writer.write(new Uint8Array([0x02]));
    await sleep(80);
    await writer.write(new Uint8Array([0x04]));
    params.onProgress?.(100);
    params.onLog('main.py uploaded and board rebooted.');
    return { bytesWritten: codeBytes.length, md5 };
  } finally {
    try {
      writer.releaseLock();
    } catch { /* ignore */ }
    try {
      await reader.cancel();
      reader.releaseLock();
    } catch { /* ignore */ }
    try {
      await port.close();
    } catch { /* ignore */ }
  }
}
