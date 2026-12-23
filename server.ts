import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini clients (server-side only; zero paid-only models used)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|API key not valid/i.test(raw)) {
    return { status: 400, message: 'Check GEMINI_API_KEY in Settings > Secrets.' };
  }
  if (/PERMISSION_DENIED|403/i.test(raw)) {
    return { status: 403, message: 'Permission denied by Gemini API. Check Settings > Secrets.' };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return { status: 429, message: 'Rate limit reached. Please wait a moment and try again.' };
  }
  if (!process.env.GEMINI_API_KEY) {
    return { status: 503, message: 'GEMINI_API_KEY is not configured in the server environment.' };
  }
  return { status: 500, message: raw.slice(0, 300) || 'Gemini request failed.' };
}

function readLocalAssetAsBase64(assetPath: string): { data: string; mimeType: string } | null {
  if (!assetPath.startsWith('/src/assets/images/')) return null;
  const resolved = path.resolve(__dirname, `.${assetPath}`);
  const allowedRoot = path.resolve(__dirname, './src/assets/images');
  if (!resolved.startsWith(allowedRoot) || !fs.existsSync(resolved)) return null;
  const ext = path.extname(resolved).toLowerCase();
  const mimeType =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const data = fs.readFileSync(resolved).toString('base64');
  return { data, mimeType };
}

const app = express();
app.use(express.json({ limit: '25mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// 1. Low-latency mood categorization (gemini-3.5-flash-lite)
const categorizeSchema = z.object({
  title: z.string().max(200).optional().default(''),
  mediaType: z.enum(['image', 'video', 'audio']),
  whySaved: z.string().min(1).max(600),
  feeling: z.string().min(1).max(200),
  sourceLabel: z.string().max(100).optional().default(''),
  categories: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        name: z.string().min(1).max(80),
        description: z.string().max(260),
      })
    )
    .min(1)
    .max(30),
});

app.post('/api/ai/categorize', async (req, res) => {
  const parsed = categorizeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid categorization request.' });
  }
  const { title, mediaType, whySaved, feeling, sourceLabel, categories } = parsed.data;
  const listText = categories
    .map((c) => `- id: "${c.id}", name: "${c.name}", description: "${c.description}"`)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction:
        'You are a calm museum curator categorizing a mood board item strictly into the single best matching category ID from the provided list. Keep the summary concise and evocative (one short sentence).',
      input: `Item title: ${title || 'Untitled'}\nMedia type: ${mediaType}\nSource: ${sourceLabel || 'Unknown'}\nWhy saved: ${whySaved}\nFeeling described: ${feeling}\n\nAvailable categories:\n${listText}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            categoryId: { type: 'string' },
            suggestedTitle: { type: 'string' },
            reason: { type: 'string' },
          },
          required: ['categoryId', 'reason'],
        },
      },
    });
    const raw = interaction.output_text?.trim() || '{}';
    const json = JSON.parse(raw) as { categoryId?: string; suggestedTitle?: string; reason?: string };
    const matched = categories.find((c) => c.id === json.categoryId) ?? categories[0];
    return res.json({
      categoryId: matched.id,
      suggestedTitle: json.suggestedTitle?.slice(0, 120) || '',
      reason: json.reason?.slice(0, 240) || `Matched to ${matched.name}.`,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Multi-turn Curator Chat (gemini-3.5-flash-lite fast / gemini-helium balanced or high thinking)
const chatSchema = z.object({
  mode: z.enum(['fast', 'general', 'thinking']).default('general'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().min(1).max(6000),
      })
    )
    .max(40),
  message: z.string().min(1).max(4000),
  boardContext: z.string().max(4000).optional().default(''),
});

app.post('/api/ai/chat', async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid chat message.' });
  }
  const { mode, history, message, boardContext } = parsed.data;
  const model = mode === 'fast' ? 'gemini-3.5-flash-lite' : 'gemini-helium';
  const modelLabel =
    mode === 'fast'
      ? 'Fast Curator (Flash Lite)'
      : mode === 'thinking'
      ? 'Deep Thinking Curator (Helium High)'
      : 'Curator (Helium)';

  const transcript = history
    .map((m) => `${m.role === 'user' ? 'Collector' : 'Curator'}: ${m.text}`)
    .join('\n\n');

  const input = [
    boardContext ? `Current Mood Board Summary:\n${boardContext}` : '',
    transcript ? `Conversation so far:\n${transcript}` : '',
    `Collector: ${message}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const interaction = await ai.interactions.create({
      model,
      system_instruction:
        'You are the Stillhouse Curator — a thoughtful, concise creative director helping the user reflect on their saved images, videos, audio clips, and emotional themes. Avoid clichés and keep advice practical, visual, and grounded.',
      input,
      generation_config:
        mode === 'thinking'
          ? { thinking_level: 'high' }
          : mode === 'general'
          ? { thinking_level: 'medium' }
          : { thinking_level: 'minimal' },
      store: false,
    });
    return res.json({
      text: interaction.output_text?.trim() || 'No response returned.',
      modelLabel,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Google Search Grounding (gemini-helium + google_search)
const searchSchema = z.object({
  query: z.string().min(2).max(400),
});

app.post('/api/ai/search', async (req, res) => {
  const parsed = searchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Enter a valid search query.' });
  }
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Research visual references, film directors, designers, music scenes, or aesthetic movements relevant to the query. Summarize concisely in 3-5 clean bullet points.',
      input: parsed.data.query,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const sources: Array<{ url: string; title?: string }> = [];
    const seen = new Set<string>();
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
                seen.add(ann.url);
                sources.push({ url: ann.url, title: ann.title });
              }
            }
          }
        }
      }
    }

    return res.json({
      text: interaction.output_text?.trim() || 'No results found.',
      sources: sources.slice(0, 8),
    });
  } catch (err) {
    const formatted = formatApiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. Analyze Image / Video Content (gemini-helium multimodal)
const analyzeSchema = z.object({
  mediaType: z.enum(['image', 'video']),
  title: z.string().max(200).optional().default(''),
  whySaved: z.string().max(600).optional().default(''),
  feeling: z.string().max(200).optional().default(''),
  mediaUrl: z.string().max(2000).optional().default(''),
  posterUrl: z.string().max(2000).optional().default(''),
  base64Data: z.string().max(15_000_000).optional(),
  mimeType: z.string().max(80).optional(),
});

app.post('/api/ai/analyze', async (req, res) => {
  const parsed = analyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid analysis request.' });
  }
  const { mediaType, title, whySaved, feeling, mediaUrl, posterUrl, base64Data, mimeType } =
    parsed.data;

  try {
    const contentBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; data: string; mime_type: string }
      | { type: 'video'; data: string; mime_type: string }
    > = [];

    if (base64Data && mimeType) {
      contentBlocks.push({
        type: mediaType === 'video' && mimeType.startsWith('video/') ? 'video' : 'image',
        data: base64Data,
        mime_type: mimeType,
      });
    } else {
      const localImg =
        readLocalAssetAsBase64(mediaUrl) || readLocalAssetAsBase64(posterUrl);
      if (localImg) {
        contentBlocks.push({
          type: 'image',
          data: localImg.data,
          mime_type: localImg.mimeType,
        });
      }
    }

    const promptText = [
      `Analyze this saved ${mediaType} for a personal mood board.`,
      title ? `Title: ${title}` : '',
      whySaved ? `Why the user saved it: ${whySaved}` : '',
      feeling ? `Feeling described: ${feeling}` : '',
      !contentBlocks.length && mediaUrl ? `Source URL: ${mediaUrl}` : '',
      'In 3 concise sentences, describe its visual/rhythmic qualities, color & lighting mood, and suggest how to pair it with other references.',
    ]
      .filter(Boolean)
      .join('\n');

    contentBlocks.push({ type: 'text', text: promptText });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: contentBlocks,
      store: false,
    });

    return res.json({
      analysis: interaction.output_text?.trim() || 'Could not generate an analysis.',
    });
  } catch (err) {
    const formatted = formatApiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Text-to-Speech (gemini-3.8-flash-lite-tts single / gemini-3.8-flash-tts expressive dialogue)
const ttsSchema = z.object({
  text: z.string().min(1).max(2000),
  mode: z.enum(['single', 'dialogue']).default('single'),
  voice: z.enum(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']).default('Kore'),
  style: z.string().max(160).optional().default('Calm, warm gallery narrator'),
});

app.post('/api/ai/tts', async (req, res) => {
  const parsed = ttsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid text-to-speech input.' });
  }
  const { text, mode, voice, style } = parsed.data;

  try {
    if (mode === 'dialogue') {
      const lines = text
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      const first = lines[0] || text;
      const second = lines[1] || 'That stillness really holds the whole room together.';

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-tts',
        input: [
          {
            type: 'text',
            text: `Maya: ${first}`,
            annotations: [
              {
                type: 'speech_metadata',
                speaker: 'Maya',
                style: 'Thoughtful, warm art director',
              },
            ],
          },
          {
            type: 'text',
            text: `Theo: |mhm| ${second}`,
            annotations: [
              {
                type: 'speech_metadata',
                speaker: 'Theo',
                style: 'Curious, calm creative partner',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: {
            speakers: [
              { speaker: 'Maya', voice: 'Kore' },
              { speaker: 'Theo', voice: 'Puck' },
            ],
          },
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        return res.status(502).json({ error: 'No audio returned from TTS model.' });
      }
      return res.json({ audioBase64: audio.data, mimeType: 'audio/wav' });
    }

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [{ type: 'speech_metadata', style }],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ language: 'en-US', voice }],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      return res.status(502).json({ error: 'No audio returned from TTS model.' });
    }
    return res.json({ audioBase64: audio.data, mimeType: 'audio/wav' });
  } catch (err) {
    const formatted = formatApiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 6. Pre-recorded Audio Transcription (gemini-3.5-transcribe)
const transcribeSchema = z.object({
  audioBase64: z.string().min(10).max(20_000_000),
  mimeType: z.string().min(3).max(80).default('audio/mp3'),
});

app.post('/api/ai/transcribe', async (req, res) => {
  const parsed = transcribeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide a valid audio file to transcribe.' });
  }
  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: parsed.data.audioBase64,
          mime_type: parsed.data.mimeType,
        },
        {
          type: 'text',
          text: 'Transcribe this audio clearly and accurately.',
        },
      ],
      store: false,
    });

    return res.json({
      transcript: interaction.output_text?.trim() || '',
    });
  } catch (err) {
    const formatted = formatApiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// Create HTTP server + WebSocket upgrades for Live Voice & Live Transcription
const server = http.createServer(app);
const wssLive = new WebSocketServer({ noServer: true });
const wssTranscribe = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  if (reqUrl.pathname === '/live') {
    wssLive.handleUpgrade(request, socket, head, (ws) => {
      wssLive.emit('connection', ws, request);
    });
  } else if (reqUrl.pathname === '/transcribe-live') {
    wssTranscribe.handleUpgrade(request, socket, head, (ws) => {
      wssTranscribe.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

// Live Voice Conversation (gemini-4-live)
wssLive.on('connection', async (clientWs: WebSocket) => {
  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  try {
    session = await liveAi.live.connect({
      model: 'gemini-4-live',
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
        },
        systemInstruction:
          'You are the Stillhouse mood board curator. Have a calm, natural spoken conversation helping the user explore visual, film, and sound feelings and decide how to categorize inspiration.',
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          if (clientWs.readyState !== WebSocket.OPEN) return;
          const content = message.serverContent;
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
            }
          }
          if (content?.inputTranscription?.text) {
            clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
          }
          if (content?.outputTranscription?.text) {
            clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
          }
          if (content?.interrupted) {
            clientWs.send(JSON.stringify({ interrupted: true }));
          }
        },
        onerror: () => {
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ error: 'Live voice session encountered an error.' }));
          }
        },
        onclose: () => {
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.close();
          }
        },
      },
    });
    clientWs.send(JSON.stringify({ ready: true }));
  } catch (err) {
    const formatted = formatApiError(err);
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({ error: formatted.message }));
      clientWs.close();
    }
    return;
  }

  clientWs.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
      if (msg.audio && session) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (msg.text && session) {
        session.sendRealtimeInput({ text: msg.text });
      }
    } catch {
      // ignore malformed frame
    }
  });

  clientWs.on('close', () => {
    try {
      session?.close();
    } catch {
      // ignore
    }
  });
});

// Live Audio Transcription (gemini-3.5-transcribe-live)
wssTranscribe.on('connection', async (clientWs: WebSocket) => {
  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  try {
    session = await liveAi.live.connect({
      model: 'gemini-3.5-transcribe-live',
      config: {
        responseModalities: [Modality.TEXT],
        inputAudioTranscription: {
          languageCodes: [],
        },
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          if (clientWs.readyState !== WebSocket.OPEN) return;
          const content = message.serverContent;
          if (content?.interimInputTranscription?.text) {
            clientWs.send(
              JSON.stringify({ interimTranscript: content.interimInputTranscription.text })
            );
          }
          if (content?.inputTranscription?.text) {
            clientWs.send(
              JSON.stringify({ transcript: content.inputTranscription.text })
            );
          }
        },
        onerror: () => {
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ error: 'Live transcription error.' }));
          }
        },
      },
    });
    clientWs.send(JSON.stringify({ ready: true }));
  } catch (err) {
    const formatted = formatApiError(err);
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({ error: formatted.message }));
      clientWs.close();
    }
    return;
  }

  clientWs.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as { audio?: string };
      if (msg.audio && session) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      }
    } catch {
      // ignore malformed frame
    }
  });

  clientWs.on('close', () => {
    try {
      session?.close();
    } catch {
      // ignore
    }
  });
});

async function start() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Stillhouse server running on http://0.0.0.0:${PORT}`);
  });
}

start();
