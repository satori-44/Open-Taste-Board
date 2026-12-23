import { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Globe,
  Loader2,
  Mic,
  MicOff,
  Send,
  X,
} from 'lucide-react';
import type { ChatMessage, ChatSource, MoodCategory, MoodItem } from '../types/mood';

interface CuratorDrawerProps {
  open: boolean;
  onClose: () => void;
  items: MoodItem[];
  categories: MoodCategory[];
  messages: ChatMessage[];
  onAppendMessage: (msg: { role: 'user' | 'assistant'; text: string; modelLabel: string; sources?: ChatSource[] }) => void;
}

export function CuratorDrawer({
  open,
  onClose,
  items,
  categories,
  messages,
  onAppendMessage,
}: CuratorDrawerProps) {
  const [tab, setTab] = useState<'chat' | 'search' | 'voice'>('chat');
  const [mode, setMode] = useState<'fast' | 'general' | 'thinking'>('general');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');

  // Search grounding state
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<{ text: string; sources: ChatSource[] } | null>(null);
  const [searchError, setSearchError] = useState('');

  // Live voice conversation state (gemini-4-live)
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('Idle');
  const [voiceTranscript, setVoiceTranscript] = useState<Array<{ who: string; text: string }>>([]);
  const [voiceError, setVoiceError] = useState('');
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inCtxRef = useRef<AudioContext | null>(null);
  const outCtxRef = useRef<AudioContext | null>(null);
  const nextStartRef = useRef<number>(0);

  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages.length, open]);

  useEffect(() => {
    return () => {
      stopVoice();
    };
  }, []);

  if (!open) return null;

  const boardContext = items
    .slice(0, 12)
    .map((i) => {
      const cat = categories.find((c) => c.id === i.categoryId)?.name || 'General';
      return `- [${i.mediaType}] "${i.title}" (${cat}): feeling "${i.feeling}", why: "${i.whySaved}"`;
    })
    .join('\n');

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    setChatError('');
    setInput('');
    onAppendMessage({ role: 'user', text, modelLabel: '' });
    setSending(true);

    try {
      const history = messages.slice(-14).map((m) => ({ role: m.role, text: m.text }));
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, history, message: text, boardContext }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not reach Curator.');
      onAppendMessage({
        role: 'assistant',
        text: data.text,
        modelLabel: data.modelLabel || 'Curator',
      });
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to reply right now.');
    } finally {
      setSending(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q || searching) return;
    setSearchError('');
    setSearching(true);
    setSearchResult(null);
    try {
      const res = await fetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Search failed.');
      setSearchResult({ text: data.text, sources: data.sources || [] });
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  function stopVoice() {
    wsRef.current?.close();
    wsRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    inCtxRef.current?.close().catch(() => {});
    inCtxRef.current = null;
    outCtxRef.current?.close().catch(() => {});
    outCtxRef.current = null;
    nextStartRef.current = 0;
    setVoiceActive(false);
    setVoiceStatus('Idle');
  }

  const playPcm24k = (base64: string) => {
    const outCtx = outCtxRef.current;
    if (!outCtx) return;
    const raw = atob(base64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const pcm16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) float32[i] = pcm16[i] / 32768;

    const buffer = outCtx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);
    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(outCtx.destination);
    const startAt = Math.max(outCtx.currentTime, nextStartRef.current);
    src.start(startAt);
    nextStartRef.current = startAt + buffer.duration;
  };

  const startVoice = async () => {
    setVoiceError('');
    setVoiceStatus('Connecting...');
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/live`);
      wsRef.current = ws;

      const mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = mediaStream;
      const inCtx = new AudioContext({ sampleRate: 16000 });
      const outCtx = new AudioContext({ sampleRate: 24000 });
      inCtxRef.current = inCtx;
      outCtxRef.current = outCtx;
      nextStartRef.current = outCtx.currentTime;

      const source = inCtx.createMediaStreamSource(mediaStream);
      const processor = inCtx.createScriptProcessor(4096, 1, 1);
      source.connect(processor);
      processor.connect(inCtx.destination);

      processor.onaudioprocess = (ev) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        const inputData = ev.inputBuffer.getChannelData(0);
        const pcm16 = new Int16Array(inputData.length);
        for (let i = 0; i < inputData.length; i++) {
          const s = Math.max(-1, Math.min(1, inputData[i]));
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }
        const bytes = new Uint8Array(pcm16.buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        ws.send(JSON.stringify({ audio: btoa(binary) }));
      };

      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data) as {
          ready?: boolean;
          audio?: string;
          inputTranscript?: string;
          outputTranscript?: string;
          interrupted?: boolean;
          error?: string;
        };
        if (msg.error) {
          setVoiceError(msg.error);
          stopVoice();
          return;
        }
        if (msg.ready) setVoiceStatus('Listening');
        if (msg.audio) playPcm24k(msg.audio);
        if (msg.inputTranscript) {
          setVoiceTranscript((prev) => [...prev.slice(-16), { who: 'You', text: msg.inputTranscript! }]);
        }
        if (msg.outputTranscript) {
          setVoiceTranscript((prev) => [...prev.slice(-16), { who: 'Curator', text: msg.outputTranscript! }]);
        }
        if (msg.interrupted && outCtxRef.current) {
          nextStartRef.current = outCtxRef.current.currentTime;
        }
      };

      ws.onerror = () => {
        setVoiceError('Live voice connection failed.');
        stopVoice();
      };
      setVoiceActive(true);
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Microphone access denied.');
      stopVoice();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Mood Board Curator"
      className="fixed right-4 top-20 bottom-4 z-40 w-[min(420px,calc(100vw-32px))] flex flex-col rounded-2xl border border-[#E5E3DD] dark:border-[#27272A] bg-white dark:bg-[#141416] shadow-2xl overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-[#E5E3DD] dark:border-[#27272A] flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl text-[#141413] dark:text-[#F4F4F5]">
            Curator
          </h2>
          <p className="text-xs text-[#78716C] dark:text-[#A1A1AA]">
            Reflect, search live references, or talk through your board
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            stopVoice();
            onClose();
          }}
          aria-label="Close curator"
          className="p-1.5 rounded-lg text-[#57534E] dark:text-[#A1A1AA] hover:bg-[#F6F5F2] dark:hover:bg-[#1E1E22]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="px-5 pt-3">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F6F5F2] dark:bg-[#0B0B0C]">
          {([
            { id: 'chat', label: 'Chat' },
            { id: 'search', label: 'Web Search' },
            { id: 'voice', label: 'Live Voice' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                tab === t.id
                  ? 'bg-white dark:bg-[#27272A] text-[#141413] dark:text-[#F4F4F5] shadow-sm'
                  : 'text-[#57534E] dark:text-[#A1A1AA]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'chat' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-5 pt-3 flex items-center justify-between text-xs">
            <span className="text-[#78716C]">Response style</span>
            <div className="flex items-center gap-1">
              {([
                { id: 'fast', label: 'Fast' },
                { id: 'general', label: 'Balanced' },
                { id: 'thinking', label: 'Deep Think' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                    mode === m.id
                      ? 'bg-[#2563EB]/10 text-[#1D4ED8] dark:text-[#60A5FA]'
                      : 'text-[#78716C] hover:text-[#141413] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div ref={threadRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {messages.length === 0 ? (
              <div className="text-xs text-[#78716C] dark:text-[#A1A1AA] space-y-2 py-6">
                <p>Ask Curator to spot patterns across the feelings you saved, suggest a new category, or help turn these references into a project direction.</p>
                <div className="flex flex-col gap-1.5 pt-2">
                  {[
                    'What common mood connects my saved items?',
                    'Suggest a short film palette based on my board.',
                  ].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setInput(q)}
                      className="text-left p-2.5 rounded-lg border border-[#E5E3DD] dark:border-[#27272A] text-[#141413] dark:text-[#F4F4F5] hover:border-[#2563EB]/50 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`space-y-1 ${m.role === 'user' ? 'text-right' : 'text-left'}`}
                >
                  <div
                    className={`inline-block max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed text-left whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413]'
                        : 'bg-[#F6F5F2] text-[#141413] dark:bg-[#0B0B0C] dark:text-[#F4F4F5] border border-[#E5E3DD] dark:border-[#27272A]'
                    }`}
                  >
                    {m.text}
                  </div>
                  {m.modelLabel && (
                    <p className="text-[10px] text-[#78716C] px-1">{m.modelLabel}</p>
                  )}
                </div>
              ))
            )}
            {sending && (
              <div className="inline-flex items-center gap-2 text-xs text-[#78716C]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Thinking...</span>
              </div>
            )}
            {chatError && <p className="text-xs text-red-600 dark:text-red-400">{chatError}</p>}
          </div>

          <form
            onSubmit={handleSendChat}
            className="p-4 border-t border-[#E5E3DD] dark:border-[#27272A] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your mood board..."
              aria-label="Message curator"
              className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="p-2 rounded-lg bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {tab === 'search' && (
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
            Search the live web with Google Search grounding for visual movements, photographers, filmmakers, and sound designers.
          </p>
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="e.g., quiet architectural cinema lighting"
              aria-label="Search visual references online"
              className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
            />
            <button
              type="submit"
              disabled={searching || !searchQuery.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] text-xs font-medium disabled:opacity-40"
            >
              {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
              <span>Search</span>
            </button>
          </form>
          {searchError && <p className="text-xs text-red-600 dark:text-red-400">{searchError}</p>}
          {searchResult && (
            <div className="space-y-3 pt-2">
              <div className="text-xs text-[#141413] dark:text-[#F4F4F5] whitespace-pre-wrap leading-relaxed">
                {searchResult.text}
              </div>
              {searchResult.sources.length > 0 && (
                <div className="border-t border-[#E5E3DD] dark:border-[#27272A] pt-3 space-y-1.5">
                  <p className="text-[11px] font-medium text-[#78716C]">Sources</p>
                  {searchResult.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs text-[#2563EB] dark:text-[#60A5FA] hover:underline truncate"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{src.title || src.url}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'voice' && (
        <div className="flex-1 flex flex-col p-5 space-y-4">
          <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
            Have a real-time spoken conversation about what you're collecting and how you want your mood board to feel.
          </p>
          <div className="flex items-center justify-between py-2 border-y border-[#E5E3DD] dark:border-[#27272A]">
            <span className="text-xs text-[#78716C]">Session: {voiceStatus}</span>
            <button
              type="button"
              onClick={voiceActive ? stopVoice : startVoice}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
                voiceActive
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413]'
              }`}
            >
              {voiceActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{voiceActive ? 'End conversation' : 'Start talking'}</span>
            </button>
          </div>
          {voiceError && <p className="text-xs text-red-600 dark:text-red-400">{voiceError}</p>}
          <div className="flex-1 overflow-y-auto space-y-2.5 text-xs">
            {voiceTranscript.map((entry, idx) => (
              <div key={idx} className="leading-relaxed">
                <span className="font-semibold text-[#141413] dark:text-[#F4F4F5] mr-1.5">
                  {entry.who}:
                </span>
                <span className="text-[#57534E] dark:text-[#A1A1AA]">{entry.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
