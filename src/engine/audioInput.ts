export interface VoiceRecorderSession {
  stop: () => Promise<{ base64: string; mimeType: string }>;
  cancel: () => void;
}

export async function startVoiceRecording(): Promise<VoiceRecorderSession> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone recording is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const preferredMime =
    typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
  const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  recorder.start(200);

  return {
    stop: () =>
      new Promise<{ base64: string; mimeType: string }>((resolve, reject) => {
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const mimeType = (recorder.mimeType || 'audio/webm').split(';')[0];
          const blob = new Blob(chunks, { type: mimeType });
          const reader = new FileReader();
          reader.onloadend = () => {
            const res = typeof reader.result === 'string' ? reader.result : '';
            const base64 = res.includes(',') ? res.split(',')[1] : res;
            resolve({ base64, mimeType });
          };
          reader.onerror = () => reject(new Error('Failed to encode recorded audio.'));
          reader.readAsDataURL(blob);
        };
        if (recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          stream.getTracks().forEach((t) => t.stop());
          resolve({ base64: '', mimeType: 'audio/webm' });
        }
      }),
    cancel: () => {
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}

export async function transcribeAudioBlobBase64(
  audioBase64: string,
  mimeType: string,
  lang: 'en' | 'ar'
): Promise<string> {
  const res = await fetch('/api/transcribe-audio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioBase64, mimeType, lang }),
  });
  const data = (await res.json()) as { text?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Audio transcription failed');
  }
  return (data.text || '').trim();
}
