import React, { useRef, useState } from 'react';
import { Bot, Box, Cpu, ExternalLink, Globe, HelpCircle, Mic, MicOff, Send, Sparkles, User, Wand2 } from 'lucide-react';
import { startVoiceRecording, transcribeAudioBlobBase64, VoiceRecorderSession } from '../engine/audioInput';
import { CircuitProject, ProtoBoardConfig } from '../types/circuit';
import {
  AgentQuestionOption,
  TutorChatMessage,
  UniversalAiConfig,
} from '../types/aiAdapter';
import { StudioLang } from '../types/studio';
import { AiGeneratedCircuitPayload } from './AiCircuitBar';

interface ChatTutorTabProps {
  lang: StudioLang;
  project: CircuitProject;
  protoConfig: ProtoBoardConfig;
  aiConfig: UniversalAiConfig;
  onApplyCircuit: (payload: AiGeneratedCircuitPayload, replaceExisting: boolean) => void;
  onOpenMcadWithPrompt: (prompt: string) => void;
  onSwitchToStudio: () => void;
}

const QUICK_PROMPTS_EN = [
  'Build a 555 blinking LED circuit with 330 ohm resistor',
  'Explain how the 74LS02 NOR SR Latch stores 1 bit',
  'Design a 4WD obstacle avoiding Arduino rover + MCAD shell',
  'Check why my 7-segment display needs a 74LS48 decoder',
];

const QUICK_PROMPTS_AR = [
  'صمم دارة مؤقت NE555 لوميض LED مع مقاومة حماية',
  'اشرح كيف يعمل قلاب 74LS02 SR لحفظ البت',
  'ابني روبوت يتجنب العقبات مع هيكل MCAD للطباعة',
  'ما فائدة مفكك 74LS48 مع شاشة السبع قطع؟',
];

export const ChatTutorTab: React.FC<ChatTutorTabProps> = ({
  lang,
  project,
  protoConfig,
  aiConfig,
  onApplyCircuit,
  onOpenMcadWithPrompt,
  onSwitchToStudio,
}) => {
  const isAr = lang === 'ar';
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recorderRef = useRef<VoiceRecorderSession | null>(null);
  const [messages, setMessages] = useState<TutorChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      timestamp: Date.now(),
      providerUsed: aiConfig.provider,
      text: isAr
        ? 'مرحباً بك في المعلم الهندسي الذكي لـ CircuitForge 3D! اسألني عن أي دائرة إلكترونية، تحليل أخطاء التوصيل، أو اطلب مني بناء دارة وتصميم هيكل MCAD ثلاثي الأبعاد.'
        : 'Welcome to CircuitForge 3D AI Tutor! Ask circuit theory questions, debug wiring or logic gates, or request an automated circuit & printable MCAD chassis build.',
    },
  ]);

  const handleToggleVoice = async () => {
    if (recording && recorderRef.current) {
      setRecording(false);
      setTranscribing(true);
      try {
        const { base64, mimeType } = await recorderRef.current.stop();
        recorderRef.current = null;
        if (base64) {
          const transcript = await transcribeAudioBlobBase64(base64, mimeType, lang);
          if (transcript) {
            setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
          }
        }
      } catch {
        // ignore transcription error cleanly
      } finally {
        setTranscribing(false);
      }
      return;
    }

    try {
      const session = await startVoiceRecording();
      recorderRef.current = session;
      setRecording(true);
    } catch {
      setRecording(false);
    }
  };

  const handleDatasheetLookup = async () => {
    const clean = input.trim();
    if (!clean || busy) return;
    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: 'user', text: `🔍 ${clean}`, timestamp: Date.now() },
    ]);
    setInput('');
    setBusy(true);
    try {
      const res = await fetch('/api/ai-search-parts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: clean, lang }),
      });
      const data = (await res.json()) as {
        answer?: string;
        sources?: Array<{ title: string; uri: string }>;
      };
      setMessages((prev) => [
        ...prev,
        {
          id: `ds_${Date.now()}`,
          role: 'assistant',
          text: data.answer || (isAr ? 'لم يتم العثور على نتيجة.' : 'No datasheet summary found.'),
          timestamp: Date.now(),
          providerUsed: 'gemini',
          sources: Array.isArray(data.sources) ? data.sources : [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `dse_${Date.now()}`,
          role: 'assistant',
          text: isAr ? 'تعذر البحث في أوراق البيانات.' : 'Datasheet lookup unavailable.',
          timestamp: Date.now(),
          providerUsed: 'offline',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const sendMessage = async (textToSend: string, clarificationChosen = false) => {
    const clean = textToSend.trim();
    if (!clean || busy) return;

    const userMsg: TutorChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    try {
      const circuitSummary = `${project.name} (${project.components.length} components, ${project.wires.length} wires)`;
      const res = await fetch('/api/ai-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          lang,
          provider: aiConfig.provider,
          modelName: aiConfig.modelName,
          customEndpoint: aiConfig.customEndpoint,
          externalToken: aiConfig.externalToken,
          circuitSummary,
          clarificationChosen,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        providerUsed?: TutorChatMessage['providerUsed'];
        agentQuestion?: TutorChatMessage['agentQuestion'];
        suggestedMcadPrompt?: string;
      };

      let generatedCircuit: TutorChatMessage['suggestedCircuit'] | undefined;
      if (clarificationChosen) {
        try {
          const genRes = await fetch('/api/ai-circuit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: clean,
              protoConfig: { variant: protoConfig.variant, cols: protoConfig.cols, rows: protoConfig.rows },
              existingHoles: [],
            }),
          });
          if (genRes.ok) {
            const genData = (await genRes.json()) as AiGeneratedCircuitPayload;
            if (Array.isArray(genData.components) && genData.components.length > 0) {
              generatedCircuit = genData as unknown as TutorChatMessage['suggestedCircuit'];
            }
          }
        } catch {
          // ignore secondary circuit generation error
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text:
            data.reply ||
            (isAr ? 'تم تحليل طلبك بنجاح.' : 'Processed your engineering request.'),
          timestamp: Date.now(),
          providerUsed: data.providerUsed ?? aiConfig.provider,
          agentQuestion: data.agentQuestion,
          suggestedCircuit: generatedCircuit,
          suggestedMcadPrompt: data.suggestedMcadPrompt,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          text: isAr
            ? 'تعذر الاتصال بالخادم — تأكد من حالة الاتصال أو اختر وضع Offline Fallback من تبويب الملفات.'
            : 'Unable to reach AI Tutor endpoint — you can switch to Offline Fallback in the Files tab.',
          timestamp: Date.now(),
          providerUsed: 'offline',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleChooseOption = (basePrompt: string, opt: AgentQuestionOption) => {
    void sendMessage(`${basePrompt} — ${opt.promptSuffix}`, true);
  };

  const quickPrompts = isAr ? QUICK_PROMPTS_AR : QUICK_PROMPTS_EN;

  return (
    <div className="flex-1 flex flex-col studio-inset overflow-hidden">
      {/* Header Bar */}
      <div className="shrink-0 studio-surface border-b border-[var(--border-subtle)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg studio-elevated border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent-primary)]">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold">
              {isAr ? 'المعلم الهندسي الذكي ووكيل البناء 3D' : 'CircuitForge 3D AI Tutor & Agent'}
            </h2>
            <p className="text-[11px] opacity-70">
              {isAr
                ? `المزود النشط: ${aiConfig.provider} · الدارة الحالية: ${project.name}`
                : `Active Adapter: ${aiConfig.provider} · Circuit: ${project.name}`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSwitchToStudio}
          className="px-3 py-1.5 rounded-lg studio-accent-btn text-xs font-semibold flex items-center gap-1.5"
        >
          <Cpu className="w-3.5 h-3.5" />
          <span>{isAr ? 'عرض في الاستوديو' : 'View in Studio'}</span>
        </button>
      </div>

      {/* Quick Prompts */}
      <div className="shrink-0 studio-inset border-b border-[var(--border-subtle)] px-4 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
        {quickPrompts.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => void sendMessage(p)}
            className="px-2.5 py-1 rounded-lg studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[11px] opacity-85 hover:opacity-100 whitespace-nowrap"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
        {messages.map((msg, idx) => {
          const prevUserText =
            idx > 0 && messages[idx - 1].role === 'user' ? messages[idx - 1].text : 'Build circuit';
          return (
            <div
              key={msg.id}
              className={`flex gap-2.5 max-w-3xl ${
                msg.role === 'user' ? 'self-end flex-row-reverse' : 'self-start'
              }`}
            >
              <div
                className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center ${
                  msg.role === 'user'
                    ? 'studio-accent-btn'
                    : 'studio-surface border border-[var(--border-subtle)] text-[var(--accent-primary)]'
                }`}
              >
                {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              <div className="flex flex-col gap-2 min-w-0">
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                    msg.role === 'user'
                      ? 'studio-elevated border-[var(--accent-primary)] font-medium'
                      : 'studio-surface border-[var(--border-subtle)]'
                  }`}
                >
                  {msg.text}
                </div>

                {/* Agentic Workflow Clarifying Question Card */}
                {msg.agentQuestion && (
                  <div className="rounded-xl studio-surface border border-amber-500/50 p-3 flex flex-col gap-2 shadow-lg">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-500">
                      <HelpCircle className="w-4 h-4 shrink-0" />
                      <span>{isAr ? msg.agentQuestion.titleAr : msg.agentQuestion.titleEn}</span>
                    </div>
                    <p className="text-xs opacity-90">
                      {isAr ? msg.agentQuestion.questionAr : msg.agentQuestion.questionEn}
                    </p>
                    <div className="flex flex-col gap-1.5 mt-1">
                      {msg.agentQuestion.options.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleChooseOption(prevUserText, opt)}
                          className={`text-start px-3 py-2 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 ${
                            opt.recommended
                              ? 'studio-elevated border-[var(--accent-primary)] font-semibold'
                              : 'studio-inset border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                          }`}
                        >
                          <span>{isAr ? opt.labelAr : opt.labelEn}</span>
                          <Wand2 className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Actionable Circuit Synthesis Card */}
                {msg.suggestedCircuit && (
                  <div className="rounded-xl studio-surface border border-emerald-500/50 p-3 flex items-center justify-between gap-3">
                    <div className="text-xs min-w-0">
                      <div className="font-semibold text-emerald-600 dark:text-emerald-300">{msg.suggestedCircuit.summary}</div>
                      <div className="text-[11px] opacity-75">
                        {msg.suggestedCircuit.components.length} parts · {msg.suggestedCircuit.wires.length} wires
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyCircuit(
                          msg.suggestedCircuit as unknown as AiGeneratedCircuitPayload,
                          true
                        );
                        onSwitchToStudio();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0"
                    >
                      {isAr ? 'تطبيق بالاستوديو 3D' : 'Apply in 3D Studio'}
                    </button>
                  </div>
                )}

                {msg.suggestedMcadPrompt && (
                  <div>
                    <button
                      type="button"
                      onClick={() => onOpenMcadWithPrompt(msg.suggestedMcadPrompt!)}
                      className="px-3 py-1.5 rounded-lg studio-elevated border border-[var(--accent-primary)] text-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>{isAr ? 'فتح استوديو MCAD 3D' : 'Open in MCAD 3D Studio'}</span>
                    </button>
                  </div>
                )}

                {msg.sources && msg.sources.length > 0 && (
                  <div className="rounded-xl studio-surface border border-[var(--border-subtle)] p-2.5 flex flex-col gap-1">
                    <span className="text-[10px] font-semibold text-emerald-500">
                      {isAr ? 'مصادر Datasheet الموثقة (Google Search):' : 'Verified Datasheet Sources:'}
                    </span>
                    {msg.sources.map((src) => (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-[var(--accent-primary)] hover:underline flex items-center gap-1 truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {busy && (
          <div className="self-start rounded-xl studio-surface border border-[var(--border-subtle)] px-3.5 py-2 text-xs text-[var(--accent-primary)]">
            {isAr ? 'جاري التحليل الهندسي...' : 'Synthesizing engineering response...'}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 studio-surface border-t border-[var(--border-subtle)] p-3">
        <div className="max-w-4xl mx-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleVoice()}
            disabled={transcribing}
            title={isAr ? 'تسجيل صوتي (Gemini Transcribe)' : 'Voice input (Gemini Transcribe)'}
            className={`p-2 rounded-xl border text-xs font-semibold shrink-0 ${
              recording
                ? 'bg-red-500/20 border-red-500 text-red-500'
                : 'studio-inset border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
            }`}
          >
            {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void sendMessage(input);
            }}
            placeholder={
              transcribing
                ? isAr
                  ? 'جاري تحويل الصوت إلى نص...'
                  : 'Transcribing voice...'
                : isAr
                ? 'اسأل المعلم الذكي أو اكتب رقم قطعة للبحث عن Datasheet...'
                : 'Ask CircuitForge Tutor or enter part number for Datasheet lookup...'
            }
            className="flex-1 rounded-xl studio-inset border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] px-3.5 py-2 text-xs focus:outline-none min-w-0"
          />
          <button
            type="button"
            disabled={busy || !input.trim()}
            onClick={() => void handleDatasheetLookup()}
            title={isAr ? 'بحث Datasheet بـ Google' : 'Datasheet Google Search'}
            className="px-3 py-2 rounded-xl studio-inset border border-emerald-500/40 text-emerald-600 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1 disabled:opacity-40 shrink-0"
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Datasheet</span>
          </button>
          <button
            type="button"
            disabled={busy || !input.trim()}
            onClick={() => void sendMessage(input)}
            className="px-4 py-2 rounded-xl studio-accent-btn text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isAr ? 'إرسال' : 'Send'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
