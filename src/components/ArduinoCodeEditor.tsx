import React, {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Check, Copy, Search, Sparkles, WrapText, X } from 'lucide-react';
import { formatArduinoCode, SketchDiagnostic } from '../engine/mcuEngine';
import { StudioLang } from '../types/studio';

export interface ArduinoCodeEditorHandle {
  focusLine: (line: number) => void;
  insertSnippet: (snippet: string) => void;
}

interface ArduinoCodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  diagnostics?: SketchDiagnostic[];
  isPython?: boolean;
  lang?: StudioLang;
  minHeightClass?: string;
  onVerify?: () => void;
}

type TokenKind =
  | 'plain'
  | 'comment'
  | 'string'
  | 'preproc'
  | 'keyword'
  | 'builtin'
  | 'constant'
  | 'number';

const CPP_KEYWORDS = new Set([
  'void', 'int', 'long', 'float', 'double', 'bool', 'boolean', 'char', 'byte',
  'uint8_t', 'uint16_t', 'uint32_t', 'unsigned', 'const', 'static', 'String',
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break',
  'continue', 'return', 'true', 'false', 'struct', 'enum', 'class',
]);

const PY_KEYWORDS = new Set([
  'from', 'import', 'as', 'def', 'while', 'for', 'in', 'if', 'elif', 'else',
  'return', 'True', 'False', 'None', 'and', 'or', 'not', 'pass', 'break',
]);

const ARDUINO_BUILTINS = new Set([
  'setup', 'loop', 'pinMode', 'digitalWrite', 'digitalRead', 'analogWrite',
  'analogRead', 'delay', 'delayMicroseconds', 'millis', 'micros', 'Serial',
  'begin', 'print', 'println', 'available', 'read', 'tone', 'noTone', 'map',
  'constrain', 'min', 'max', 'abs', 'Pin', 'PWM', 'ADC', 'sleep', 'sleep_ms',
  'value', 'on', 'off',
]);

const ARDUINO_CONSTANTS = new Set([
  'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'LED_BUILTIN',
  'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'IN', 'OUT',
]);

const TOKEN_COLORS: Record<TokenKind, string> = {
  plain: 'text-[var(--text-primary)]',
  comment: 'text-slate-500 dark:text-slate-400 italic',
  string: 'text-amber-700 dark:text-amber-300',
  preproc: 'text-fuchsia-700 dark:text-fuchsia-300 font-semibold',
  keyword: 'text-blue-700 dark:text-sky-300 font-semibold',
  builtin: 'text-teal-700 dark:text-cyan-300',
  constant: 'text-emerald-700 dark:text-emerald-300 font-semibold',
  number: 'text-violet-700 dark:text-violet-300',
};

function tokenizeLine(line: string, isPython: boolean): Array<{ text: string; kind: TokenKind }> {
  const out: Array<{ text: string; kind: TokenKind }> = [];
  const keywords = isPython ? PY_KEYWORDS : CPP_KEYWORDS;
  let i = 0;

  while (i < line.length) {
    // Line comments
    if (!isPython && line[i] === '/' && line[i + 1] === '/') {
      out.push({ text: line.slice(i), kind: 'comment' });
      break;
    }
    if (isPython && line[i] === '#') {
      out.push({ text: line.slice(i), kind: 'comment' });
      break;
    }
    // Block comment inline segment
    if (!isPython && line[i] === '/' && line[i + 1] === '*') {
      const end = line.indexOf('*/', i + 2);
      const stop = end >= 0 ? end + 2 : line.length;
      out.push({ text: line.slice(i, stop), kind: 'comment' });
      i = stop;
      continue;
    }
    // Preprocessor directive at line start
    if (!isPython && i === 0 && /^\s*#/.test(line)) {
      const m = /^\s*#[A-Za-z_]\w*/.exec(line);
      if (m) {
        out.push({ text: m[0], kind: 'preproc' });
        i += m[0].length;
        continue;
      }
    }
    // Strings / chars
    if (line[i] === '"' || line[i] === "'") {
      const quote = line[i];
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      out.push({ text: line.slice(i, j), kind: 'string' });
      i = j;
      continue;
    }
    // Numbers (hex / float / int)
    if (/[0-9]/.test(line[i]) && (i === 0 || !/[A-Za-z0-9_]/.test(line[i - 1]))) {
      const m = /^(?:0x[0-9A-Fa-f]+|0b[01]+|\d+(?:\.\d+)?)/.exec(line.slice(i));
      if (m) {
        out.push({ text: m[0], kind: 'number' });
        i += m[0].length;
        continue;
      }
    }
    // Identifiers
    if (/[A-Za-z_]/.test(line[i])) {
      const m = /^[A-Za-z_]\w*/.exec(line.slice(i));
      if (m) {
        const word = m[0];
        let kind: TokenKind = 'plain';
        if (keywords.has(word)) kind = 'keyword';
        else if (ARDUINO_CONSTANTS.has(word)) kind = 'constant';
        else if (ARDUINO_BUILTINS.has(word)) kind = 'builtin';
        out.push({ text: word, kind });
        i += word.length;
        continue;
      }
    }
    // Plain character run
    let j = i + 1;
    while (
      j < line.length &&
      !/[A-Za-z0-9_"'/]/.test(line[j]) &&
      !(isPython && line[j] === '#')
    ) {
      j++;
    }
    out.push({ text: line.slice(i, j), kind: 'plain' });
    i = j;
  }

  return out.length > 0 ? out : [{ text: ' ', kind: 'plain' }];
}

export const ArduinoCodeEditor = forwardRef<ArduinoCodeEditorHandle, ArduinoCodeEditorProps>(
  (
    {
      value,
      onChange,
      diagnostics = [],
      isPython = false,
      lang = 'en',
      minHeightClass = 'h-64',
      onVerify,
    },
    ref
  ) => {
    const isAr = lang === 'ar';
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const gutterRef = useRef<HTMLDivElement | null>(null);
    const highlightRef = useRef<HTMLPreElement | null>(null);

    const [cursor, setCursor] = useState<{ line: number; col: number }>({ line: 1, col: 1 });
    const [findOpen, setFindOpen] = useState(false);
    const [findText, setFindText] = useState('');
    const [replaceText, setReplaceText] = useState('');
    const [copied, setCopied] = useState(false);

    const lines = useMemo(() => value.split('\n'), [value]);

    const diagByLine = useMemo(() => {
      const map = new Map<number, SketchDiagnostic>();
      for (const d of diagnostics) {
        const existing = map.get(d.line);
        if (!existing || d.severity === 'error') {
          map.set(d.line, d);
        }
      }
      return map;
    }, [diagnostics]);

    const syncScroll = useCallback(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
      if (highlightRef.current) {
        highlightRef.current.scrollTop = ta.scrollTop;
        highlightRef.current.scrollLeft = ta.scrollLeft;
      }
    }, []);

    const updateCursorFromTa = useCallback((ta: HTMLTextAreaElement) => {
      const pos = ta.selectionStart ?? 0;
      const before = ta.value.slice(0, pos);
      const split = before.split('\n');
      setCursor({ line: split.length, col: (split[split.length - 1]?.length ?? 0) + 1 });
    }, []);

    const setCaretAsync = useCallback((start: number, end = start) => {
      window.requestAnimationFrame(() => {
        const ta = textareaRef.current;
        if (!ta) return;
        ta.focus();
        ta.setSelectionRange(start, end);
        updateCursorFromTa(ta);
        syncScroll();
      });
    }, [syncScroll, updateCursorFromTa]);

    useImperativeHandle(
      ref,
      () => ({
        focusLine: (targetLine: number) => {
          const ta = textareaRef.current;
          if (!ta) return;
          const allLines = value.split('\n');
          const clamped = Math.max(1, Math.min(allLines.length, targetLine));
          let offset = 0;
          for (let i = 0; i < clamped - 1; i++) offset += allLines[i].length + 1;
          ta.focus();
          ta.setSelectionRange(offset, offset + (allLines[clamped - 1]?.length ?? 0));
          ta.scrollTop = Math.max(0, (clamped - 4) * 20);
          updateCursorFromTa(ta);
          syncScroll();
        },
        insertSnippet: (snippet: string) => {
          const ta = textareaRef.current;
          if (!ta) {
            onChange(`${value}\n${snippet}`);
            return;
          }
          const start = ta.selectionStart ?? value.length;
          const end = ta.selectionEnd ?? value.length;
          const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
          const indent = /^\s*/.exec(value.slice(lineStart, start))?.[0] ?? '';
          const insertion = `${snippet}\n${indent}`;
          const next = `${value.slice(0, start)}${insertion}${value.slice(end)}`;
          onChange(next);
          setCaretAsync(start + insertion.length);
        },
      }),
      [onChange, setCaretAsync, syncScroll, updateCursorFromTa, value]
    );

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      const ta = e.currentTarget;
      const start = ta.selectionStart ?? 0;
      const end = ta.selectionEnd ?? 0;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen((v) => !v);
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        if (start === end && !e.shiftKey) {
          const next = `${value.slice(0, start)}  ${value.slice(end)}`;
          onChange(next);
          setCaretAsync(start + 2);
          return;
        }
        const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
        const block = value.slice(lineStart, end);
        const blockLines = block.split('\n');
        const transformed = blockLines
          .map((ln) => (e.shiftKey ? ln.replace(/^ {1,2}/, '') : `  ${ln}`))
          .join('\n');
        const next = `${value.slice(0, lineStart)}${transformed}${value.slice(end)}`;
        onChange(next);
        const delta = transformed.length - block.length;
        setCaretAsync(lineStart, end + delta);
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
        const curLineBefore = value.slice(lineStart, start);
        const baseIndent = /^\s*/.exec(curLineBefore)?.[0] ?? '';
        const extraIndent = curLineBefore.trimEnd().endsWith('{') || curLineBefore.trimEnd().endsWith(':') ? '  ' : '';
        const nextChar = value[end] ?? '';

        if (curLineBefore.trimEnd().endsWith('{') && nextChar === '}') {
          const insert = `\n${baseIndent}${extraIndent}\n${baseIndent}`;
          onChange(`${value.slice(0, start)}${insert}${value.slice(end)}`);
          setCaretAsync(start + 1 + baseIndent.length + extraIndent.length);
        } else {
          const insert = `\n${baseIndent}${extraIndent}`;
          onChange(`${value.slice(0, start)}${insert}${value.slice(end)}`);
          setCaretAsync(start + insert.length);
        }
        return;
      }

      // Smart bracket/quote auto-closing
      const pairs: Record<string, string> = { '(': ')', '{': '}', '[': ']', '"': '"', "'": "'" };
      if (!e.ctrlKey && !e.metaKey && !e.altKey && pairs[e.key]) {
        const closeChar = pairs[e.key];
        if (start !== end) {
          e.preventDefault();
          const sel = value.slice(start, end);
          const next = `${value.slice(0, start)}${e.key}${sel}${closeChar}${value.slice(end)}`;
          onChange(next);
          setCaretAsync(start + 1, end + 1);
          return;
        }
        if ((e.key === '"' || e.key === "'") && value[start] === e.key) {
          e.preventDefault();
          setCaretAsync(start + 1);
          return;
        }
        if (e.key !== '"' && e.key !== "'" && (!value[start] || /[\s);,\]}]/.test(value[start]))) {
          e.preventDefault();
          const next = `${value.slice(0, start)}${e.key}${closeChar}${value.slice(end)}`;
          onChange(next);
          setCaretAsync(start + 1);
          return;
        }
      }
    };

    const findCount = useMemo(() => {
      const q = findText;
      if (!q) return 0;
      let count = 0;
      let pos = 0;
      const lowVal = value.toLowerCase();
      const lowQ = q.toLowerCase();
      while (true) {
        const idx = lowVal.indexOf(lowQ, pos);
        if (idx < 0) break;
        count++;
        pos = idx + lowQ.length;
      }
      return count;
    }, [findText, value]);

    const jumpNextMatch = () => {
      if (!findText || !textareaRef.current) return;
      const ta = textareaRef.current;
      const lowVal = value.toLowerCase();
      const lowQ = findText.toLowerCase();
      const from = ta.selectionEnd ?? 0;
      let idx = lowVal.indexOf(lowQ, from);
      if (idx < 0) idx = lowVal.indexOf(lowQ, 0);
      if (idx >= 0) {
        setCaretAsync(idx, idx + findText.length);
      }
    };

    const replaceAllMatches = () => {
      if (!findText) return;
      const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const next = value.replace(new RegExp(escaped, 'gi'), replaceText);
      onChange(next);
    };

    const handleFormat = () => {
      onChange(formatArduinoCode(value));
    };

    const handleCopy = async () => {
      try {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      } catch {
        // Ignore clipboard errors in restricted frames
      }
    };

    return (
      <div className="rounded-xl studio-inset border border-[var(--border-subtle)] overflow-hidden flex flex-col">
        {/* IDE Utility Toolbar */}
        <div className="px-2.5 py-1.5 studio-surface border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            {onVerify && (
              <button
                type="button"
                onClick={onVerify}
                className="px-2.5 py-1 rounded-md studio-accent-btn hover:opacity-90 text-[11px] font-semibold flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3" />
                <span>{isAr ? 'فحص الكود' : 'Verify Sketch'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleFormat}
              title={isAr ? 'تنسيق المسافات والأقواس' : 'Auto-format indentation'}
              className="px-2 py-1 rounded-md studio-elevated hover:border-[var(--accent-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[11px] flex items-center gap-1"
            >
              <WrapText className="w-3 h-3 text-[var(--accent-primary)]" />
              <span>{isAr ? 'تنسيق' : 'Format'}</span>
            </button>
            <button
              type="button"
              onClick={() => setFindOpen((v) => !v)}
              title="Ctrl+F"
              className={`px-2 py-1 rounded-md border text-[11px] flex items-center gap-1 ${
                findOpen
                  ? 'studio-accent-btn border-transparent font-semibold'
                  : 'studio-elevated border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
              }`}
            >
              <Search className="w-3 h-3" />
              <span>{isAr ? 'بحث' : 'Find'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="px-2 py-1 rounded-md studio-elevated hover:border-[var(--accent-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[11px] flex items-center gap-1"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? (isAr ? 'نُسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
            </button>
          </div>

          <div className="text-[10.5px] font-mono-tech text-[var(--text-secondary)] tabular-nums">
            Ln {cursor.line}, Col {cursor.col} · {lines.length}L
          </div>
        </div>

        {/* Inline Find & Replace Strip */}
        {findOpen && (
          <div className="px-2.5 py-1.5 studio-elevated border-b border-[var(--border-subtle)] flex flex-wrap items-center gap-1.5 text-[11px]">
            <input
              type="text"
              dir="ltr"
              value={findText}
              onChange={(e) => setFindText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') jumpNextMatch();
              }}
              placeholder={isAr ? 'بحث...' : 'Find...'}
              className="w-36 rounded studio-inset border border-[var(--border-subtle)] px-2 py-1 font-mono-tech text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
            <input
              type="text"
              dir="ltr"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              placeholder={isAr ? 'استبدال...' : 'Replace...'}
              className="w-36 rounded studio-inset border border-[var(--border-subtle)] px-2 py-1 font-mono-tech text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
            <span className="font-mono-tech text-[10px] text-[var(--text-secondary)] tabular-nums px-1">
              {findCount} {isAr ? 'تطابق' : 'hits'}
            </span>
            <button
              type="button"
              onClick={jumpNextMatch}
              disabled={findCount === 0}
              className="px-2 py-1 rounded studio-surface border border-[var(--border-subtle)] text-[var(--accent-primary)] font-semibold disabled:opacity-40"
            >
              {isAr ? 'التالي' : 'Next'}
            </button>
            <button
              type="button"
              onClick={replaceAllMatches}
              disabled={findCount === 0}
              className="px-2 py-1 rounded studio-surface border border-[var(--border-subtle)] text-amber-600 dark:text-amber-300 font-semibold disabled:opacity-40"
            >
              {isAr ? 'استبدال الكل' : 'Replace All'}
            </button>
            <button
              type="button"
              onClick={() => setFindOpen(false)}
              className="ml-auto p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Synchronized Gutter + Syntax Highlight Overlay + Editable Textarea */}
        <div className={`relative flex ${minHeightClass} overflow-hidden`} dir="ltr">
          {/* Line Numbers Gutter */}
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="w-11 shrink-0 studio-surface border-r border-[var(--border-subtle)] py-3 select-none overflow-hidden font-mono-tech text-[11px] leading-[20px] tabular-nums text-right"
          >
            {lines.map((_, idx) => {
              const ln = idx + 1;
              const diag = diagByLine.get(ln);
              const isCur = cursor.line === ln;
              return (
                <div
                  key={ln}
                  title={diag ? (isAr ? diag.messageAr : diag.message) : undefined}
                  className={`px-2 h-[20px] flex items-center justify-end gap-1 ${
                    diag?.severity === 'error'
                      ? 'bg-red-500/15 text-red-600 dark:text-red-400 font-bold'
                      : diag?.severity === 'warning'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold'
                      : isCur
                      ? 'bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] font-semibold'
                      : 'text-[var(--text-secondary)] opacity-60'
                  }`}
                >
                  {diag && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        diag.severity === 'error'
                          ? 'bg-red-500'
                          : diag.severity === 'warning'
                          ? 'bg-amber-400'
                          : 'bg-[var(--accent-primary)]'
                      }`}
                    />
                  )}
                  <span>{ln}</span>
                </div>
              );
            })}
          </div>

          {/* Code Stage */}
          <div className="relative flex-1 min-w-0 overflow-hidden studio-inset">
            <pre
              ref={highlightRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 m-0 p-3 font-mono-tech text-[12px] leading-[20px] whitespace-pre overflow-hidden tab-2"
            >
              {lines.map((line, idx) => {
                const ln = idx + 1;
                const diag = diagByLine.get(ln);
                const tokens = tokenizeLine(line, isPython);
                return (
                  <div
                    key={ln}
                    className={`h-[20px] ${
                      diag?.severity === 'error'
                        ? 'bg-red-500/10'
                        : diag?.severity === 'warning'
                        ? 'bg-amber-500/10'
                        : cursor.line === ln
                        ? 'bg-[var(--accent-primary)]/10'
                        : ''
                    }`}
                  >
                    {tokens.map((tok, tIdx) => (
                      <span key={tIdx} className={TOKEN_COLORS[tok.kind]}>
                        {tok.text}
                      </span>
                    ))}
                  </div>
                );
              })}
            </pre>

            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => {
                onChange(e.target.value);
                updateCursorFromTa(e.currentTarget);
              }}
              onKeyDown={handleKeyDown}
              onKeyUp={(e) => updateCursorFromTa(e.currentTarget)}
              onClick={(e) => updateCursorFromTa(e.currentTarget)}
              onScroll={syncScroll}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              wrap="off"
              dir="ltr"
              className="relative z-10 w-full h-full m-0 p-3 font-mono-tech text-[12px] leading-[20px] bg-transparent text-transparent caret-[var(--accent-primary)] selection:bg-[var(--accent-primary)]/25 resize-none focus:outline-none overflow-auto tab-2 whitespace-pre"
            />
          </div>
        </div>
      </div>
    );
  }
);

ArduinoCodeEditor.displayName = 'ArduinoCodeEditor';
