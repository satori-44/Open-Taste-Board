import { useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Upload, Volume2 } from 'lucide-react';

interface AudioStudioSectionProps {
  onCreateAudioNote: (draft: { title: string; transcript: string; audioUrl: string; duration: string }) => void;
}

export function AudioStudioSection({ onCreateAudioNote }: AudioStudioSectionProps) {
  // File transcription state (gemini-3.5-transcribe)
  const [transcribing, setTranscribing] = useState(false);
  const [fileTranscript, setFileTranscript] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Live transcription state (gemini-3.5-transcribe-live)
  const [isRecording, setIsRecording] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [liveError, setLiveError] = useState('');
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // TTS studio state (gemini-3.8-flash-lite-tts / gemini-3.8-flash-tts)
  const [ttsText, setTtsText] = useState('');
  const [ttsMode, setTtsMode] = useState<'single' | 'dialogue'>('single');
  const [ttsVoice, setTtsVoice] = useState<'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr'>('Kore');
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsUrl, setTtsUrl] = useState<string | null>(null);
  const [ttsError, setTtsError] = useState('');

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError('');
    setFileName(file.name);
    setTranscribing(true);

    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64 = btoa(binary);
      const mimeType = file.type || 'audio/mp3';

      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64: base64, mimeType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Transcription failed.');
      setFileTranscript(data.transcript || 'No spoken text detected.');
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Unable to transcribe audio file.');
    } finally {
      setTranscribing(false);
      e.target.value = '';
    }
  };

  const stopLiveTranscription = () => {
    wsRef.current?.close();
    wsRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setIsRecording(false);
    setInterimText('');
  };

  const startLiveTranscription = async () => {
    setLiveError('');
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/transcribe-live`);
      wsRef.current = ws;

      const mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = mediaStream;
      const audioCtx = new AudioContext({ sampleRate: 16000 });
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(mediaStream);
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);

      source.connect(processor);
      processor.connect(audioCtx.destination);

      processor.onaudioprocess = (ev) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        const input = ev.inputBuffer.getChannelData(0);
        const pcm16 = new Int16Array(input.length);
        for (let i = 0; i < input.length; i++) {
          const s = Math.max(-1, Math.min(1, input[i]));
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }
        const bytes = new Uint8Array(pcm16.buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        ws.send(JSON.stringify({ audio: btoa(binary) }));
      };

      ws.onmessage = (msgEvent) => {
        const data = JSON.parse(msgEvent.data) as {
          interimTranscript?: string;
          transcript?: string;
          error?: string;
        };
        if (data.error) {
          setLiveError(data.error);
          stopLiveTranscription();
          return;
        }
        if (data.interimTranscript) setInterimText(data.interimTranscript);
        if (data.transcript) {
          setLiveTranscript((prev) => `${prev} ${data.transcript}`.trim());
          setInterimText('');
        }
      };

      ws.onerror = () => {
        setLiveError('Live microphone stream could not connect.');
        stopLiveTranscription();
      };

      setIsRecording(true);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Microphone access denied.');
      stopLiveTranscription();
    }
  };

  const handleGenerateTts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ttsText.trim()) return;
    setTtsLoading(true);
    setTtsError('');
    setTtsUrl(null);
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: ttsText.trim(),
          mode: ttsMode,
          voice: ttsVoice,
          style: 'Warm, intimate voice memo',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate speech.');
      setTtsUrl(`data:audio/wav;base64,${data.audioBase64}`);
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : 'Speech synthesis failed.');
    } finally {
      setTtsLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-6 border-t border-[#E5E3DD] dark:border-[#27272A]">
      {/* Left: Transcribe Audio (File + Live Mic) */}
      <div className="p-6 rounded-2xl border border-[#E5E3DD] dark:border-[#27272A] bg-white dark:bg-[#141416] space-y-4">
        <div>
          <h2 className="font-display text-xl text-[#141413] dark:text-[#F4F4F5] mb-1">
            Transcribe Voice Notes
          </h2>
          <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
            Turn a recorded clip or live microphone reflection into text you can attach to your mood board.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={handleAudioFileUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={transcribing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E5E3DD] dark:border-[#27272A] hover:border-[#2563EB]/60 text-[#141413] dark:text-[#F4F4F5] transition-colors"
          >
            {transcribing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>{transcribing ? 'Transcribing...' : 'Upload audio file'}</span>
          </button>

          <button
            type="button"
            onClick={isRecording ? stopLiveTranscription : startLiveTranscription}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors ${
              isRecording
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] hover:opacity-90'
            }`}
          >
            {isRecording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{isRecording ? 'Stop live mic' : 'Live mic transcribe'}</span>
          </button>
        </div>

        {fileError && <p className="text-xs text-red-600 dark:text-red-400">{fileError}</p>}
        {liveError && <p className="text-xs text-red-600 dark:text-red-400">{liveError}</p>}

        {(fileTranscript || liveTranscript || interimText) && (
          <div className="p-3.5 rounded-xl bg-[#F6F5F2] dark:bg-[#0B0B0C] border border-[#E5E3DD] dark:border-[#27272A] space-y-2">
            {fileName && fileTranscript && (
              <p className="text-[11px] font-mono text-[#78716C]">{fileName}</p>
            )}
            <p className="text-xs text-[#141413] dark:text-[#F4F4F5] leading-relaxed">
              {fileTranscript || liveTranscript}
              {interimText && <span className="text-[#78716C] italic"> {interimText}</span>}
            </p>
            <button
              type="button"
              onClick={() => {
                const text = (fileTranscript || liveTranscript).trim();
                if (!text) return;
                onCreateAudioNote({
                  title: fileName ? fileName.replace(/\.[^.]+$/, '') : 'Voice Reflection Note',
                  transcript: text,
                  audioUrl: 'synth:warm-tape-drone',
                  duration: '00:30',
                });
              }}
              className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline"
            >
              Save transcript to Audio section
            </button>
          </div>
        )}
      </div>

      {/* Right: Expressive Text-to-Speech Narration */}
      <form
        onSubmit={handleGenerateTts}
        className="p-6 rounded-2xl border border-[#E5E3DD] dark:border-[#27272A] bg-white dark:bg-[#141416] space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-xl text-[#141413] dark:text-[#F4F4F5] mb-1">
              Spoken Mood Note
            </h2>
            <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
              Turn written reflections into solo narration or a two-voice creative dialogue.
            </p>
          </div>
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#F6F5F2] dark:bg-[#0B0B0C] shrink-0">
            <button
              type="button"
              onClick={() => setTtsMode('single')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                ttsMode === 'single'
                  ? 'bg-white dark:bg-[#27272A] text-[#141413] dark:text-[#F4F4F5]'
                  : 'text-[#78716C]'
              }`}
            >
              Solo
            </button>
            <button
              type="button"
              onClick={() => setTtsMode('dialogue')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                ttsMode === 'dialogue'
                  ? 'bg-white dark:bg-[#27272A] text-[#141413] dark:text-[#F4F4F5]'
                  : 'text-[#78716C]'
              }`}
            >
              Dialogue
            </button>
          </div>
        </div>

        <textarea
          rows={3}
          value={ttsText}
          onChange={(e) => setTtsText(e.target.value)}
          placeholder={
            ttsMode === 'dialogue'
              ? 'Line 1 (Maya): What caught your eye?\nLine 2 (Theo): The quiet warmth across concrete.'
              : 'Write a reflection or poetic caption to hear spoken aloud...'
          }
          className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          {ttsMode === 'single' ? (
            <select
              value={ttsVoice}
              onChange={(e) => setTtsVoice(e.target.value as typeof ttsVoice)}
              aria-label="Select narrator voice"
              className="px-3 py-1.5 text-xs rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
            >
              <option value="Kore">Voice: Kore</option>
              <option value="Puck">Voice: Puck</option>
              <option value="Charon">Voice: Charon</option>
              <option value="Fenrir">Voice: Fenrir</option>
              <option value="Zephyr">Voice: Zephyr</option>
            </select>
          ) : (
            <span className="text-xs text-[#78716C]">Maya (Kore) & Theo (Puck)</span>
          )}

          <button
            type="submit"
            disabled={ttsLoading || !ttsText.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] hover:opacity-90 disabled:opacity-45"
          >
            {ttsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>Generate speech</span>
          </button>
        </div>

        {ttsError && <p className="text-xs text-red-600 dark:text-red-400">{ttsError}</p>}
        {ttsUrl && <audio controls src={ttsUrl} className="w-full h-9" />}
      </form>
    </div>
  );
}
