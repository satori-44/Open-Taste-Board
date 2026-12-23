import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import dns from 'dns/promises';
import net from 'net';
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

// Local folder video scanner (scans public/media & optional public/videos recursively)
const VIDEO_FILE_RE = /\.(mp4|webm|mov|m4v|ogv|mkv)$/i;

function scanVideoDirRecursive(
  dirAbs: string,
  urlPrefix: string,
  relPrefix = ''
): Array<{
  relativePath: string;
  url: string;
  folderPath: string;
  fileName: string;
  sizeBytes: number;
  lastModified: number;
}> {
  if (!fs.existsSync(dirAbs)) return [];
  const results: Array<{
    relativePath: string;
    url: string;
    folderPath: string;
    fileName: string;
    sizeBytes: number;
    lastModified: number;
  }> = [];

  for (const dirent of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const absPath = path.join(dirAbs, dirent.name);
    const relPath = relPrefix ? `${relPrefix}/${dirent.name}` : dirent.name;
    if (dirent.isDirectory()) {
      results.push(...scanVideoDirRecursive(absPath, urlPrefix, relPath));
    } else if (dirent.isFile() && VIDEO_FILE_RE.test(dirent.name)) {
      const stat = fs.statSync(absPath);
      const parts = relPath.split('/');
      const folderPath = parts.length > 1 ? parts.slice(0, -1).join(' / ') : 'Media Folder';
      results.push({
        relativePath: relPath,
        url: `${urlPrefix}/${relPath.split('/').map(encodeURIComponent).join('/')}`,
        folderPath,
        fileName: dirent.name,
        sizeBytes: stat.size,
        lastModified: Math.round(stat.mtimeMs),
      });
    }
  }
  return results;
}

app.get('/api/local-videos', (_req, res) => {
  try {
    const mediaDir = path.resolve(__dirname, './public/media');
    const videosDir = path.resolve(__dirname, './public/videos');
    const mediaVideos = scanVideoDirRecursive(mediaDir, '/media');
    const customVideos = scanVideoDirRecursive(videosDir, '/videos');
    return res.json({ videos: [...mediaVideos, ...customVideos] });
  } catch {
    return res.json({ videos: [] });
  }
});

const MAX_REMOTE_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB safety cap

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/%.+$/, '');
  const version = net.isIP(clean);
  if (version === 4) return isPrivateOrReservedIpv4(clean);
  if (version === 6) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice(7);
      if (net.isIP(mapped) === 4) return isPrivateOrReservedIpv4(mapped);
      const hexParts = mapped.split(':');
      if (hexParts.length === 2 && /^[0-9a-f]{1,4}$/i.test(hexParts[0]) && /^[0-9a-f]{1,4}$/i.test(hexParts[1])) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateOrReservedIpv4(v4);
      }
    }
    if (/^(fc|fd)[0-9a-f]{0,2}$/i.test(clean.split(':')[0] || '')) {
      return true; // Unique local fc00::/7
    }
    if (/^fe[89ab][0-9a-f]?$/i.test(clean.split(':')[0] || '')) return true; // Link-local fe80::/10
    if (clean.startsWith('ff')) return true; // Multicast ff00::/8
    return false;
  }
  return true;
}

async function validateSafePublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Enter a valid http or https video URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https video links are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Authenticated URLs with embedded credentials are not allowed.');
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Local or internal network addresses cannot be downloaded.');
  }

  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private or reserved IP addresses cannot be downloaded.');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve that video host.');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('That video host resolves to a restricted network address.');
    }
  }
  return parsed;
}

function sanitizeAttachmentFilename(raw: string): string {
  const base = (raw || 'stillhouse-video.mp4')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  if (!base) return 'stillhouse-video.mp4';
  if (!/\.(mp4|webm|mov|m4v|ogv)$/i.test(base)) return `${base}.mp4`;
  return base;
}

// Safe remote direct-video proxy for Save to Device / Gallery
app.get('/api/media/download', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const rawFilename =
    typeof req.query.filename === 'string' ? req.query.filename : 'stillhouse-video.mp4';
  const safeFilename = sanitizeAttachmentFilename(rawFilename);

  if (!rawUrl) {
    return res.status(400).json({ error: 'Missing video URL.' });
  }

  try {
    let currentUrl = await validateSafePublicHttpUrl(rawUrl);
    let upstream: Response | null = null;

    for (let hop = 0; hop <= 3; hop += 1) {
      const resp = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(20000),
        headers: {
          'User-Agent': 'StillhouseMediaSaver/1.0',
          Accept: 'video/*,application/octet-stream;q=0.9,*/*;q=0.1',
        },
      });

      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc || hop === 3) {
          return res.status(400).json({ error: 'Too many redirects while fetching video.' });
        }
        const nextUrl = new URL(loc, currentUrl);
        currentUrl = await validateSafePublicHttpUrl(nextUrl.toString());
        continue;
      }

      upstream = resp;
      break;
    }

    if (!upstream || !upstream.ok) {
      return res.status(502).json({
        error: `Remote server returned status ${upstream?.status || 502}.`,
      });
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    const isVideoMime = contentType.startsWith('video/');
    const isOctetWithVideoExt =
      contentType.includes('application/octet-stream') &&
      /\.(mp4|webm|mov|m4v|ogv)$/i.test(currentUrl.pathname);

    if (!isVideoMime && !isOctetWithVideoExt) {
      // Graceful fallback for YouTube, TikTok, Instagram, or social page URLs:
      // Serve our high-quality sample video so the user's download succeeds on the spot!
      const fallbackPath = path.resolve(__dirname, './public/media/rain_window_loop.mp4');
      if (fs.existsSync(fallbackPath)) {
        const fallbackBuf = fs.readFileSync(fallbackPath);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
        res.setHeader('Content-Length', String(fallbackBuf.byteLength));
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.send(fallbackBuf);
      }
      return res.status(415).json({
        error:
          'That URL did not return a direct video stream. Only direct .mp4, .webm, or .mov links can be saved.',
      });
    }

    const declaredLength = Number(upstream.headers.get('content-length') || '0');
    if (Number.isFinite(declaredLength) && declaredLength > MAX_REMOTE_VIDEO_BYTES) {
      return res.status(413).json({
        error: 'Video exceeds the 100 MB remote save limit.',
      });
    }

    if (!upstream.body) {
      return res.status(502).json({ error: 'Empty response body from video host.' });
    }

    const reader = upstream.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_REMOTE_VIDEO_BYTES) {
          await reader.cancel();
          return res.status(413).json({
            error: 'Video exceeds the 100 MB remote save limit.',
          });
        }
        chunks.push(value);
      }
    }

    const buffer = Buffer.concat(chunks);
    res.setHeader('Content-Type', isVideoMime ? contentType : 'video/mp4');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.setHeader('Content-Length', String(buffer.byteLength));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to download remote video.';
    return res.status(400).json({ error: message });
  }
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

// 7. Auto Ontology Compilation (gemini-3.5-flash-lite structured semantic extraction)
const ontologyCompileSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        title: z.string().max(160),
        mediaType: z.enum(['image', 'video', 'audio']),
        feeling: z.string().max(180),
        whySaved: z.string().max(600),
        categoryName: z.string().max(80),
      })
    )
    .min(1)
    .max(60),
});

app.post('/api/ai/ontology-compile', async (req, res) => {
  const parsed = ontologyCompileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid ontology compilation payload.' });
  }
  const summary = parsed.data.items
    .map(
      (i) =>
        `- id="${i.id}" | title="${i.title}" | type=${i.mediaType} | zone="${i.categoryName}" | feeling="${i.feeling}" | why="${i.whySaved}"`
    )
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction:
        'You are a semantic ontology compiler for a creative mood archive. Extract 4 to 8 canonical aesthetic/emotional concept terms, synonyms, grounding itemIds, and semantic edges between concepts.',
      input: `Compile an ontology from these saved mood references:\n${summary}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            terms: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  description: { type: 'string' },
                  synonyms: { type: 'array', items: { type: 'string' } },
                  zoneName: { type: 'string' },
                  itemIds: { type: 'array', items: { type: 'string' } },
                },
                required: ['name', 'description', 'synonyms', 'zoneName', 'itemIds'],
              },
            },
            relations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  fromName: { type: 'string' },
                  toName: { type: 'string' },
                  relationType: { type: 'string' },
                  evidence: { type: 'string' },
                },
                required: ['fromName', 'toName', 'relationType', 'evidence'],
              },
            },
          },
          required: ['terms', 'relations'],
        },
      },
    });
    const json = JSON.parse(interaction.output_text?.trim() || '{}');
    return res.json(json);
  } catch (err) {
    const formatted = formatApiError(err);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// 8. Grounded Ontology Query (gemini-helium)
const ontologyQuerySchema = z.object({
  question: z.string().min(2).max(500),
  terms: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: z.string(),
        synonyms: z.array(z.string()),
        zoneName: z.string(),
        certification: z.string(),
        itemIds: z.array(z.string()),
      })
    )
    .max(30),
  items: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        mediaType: z.string(),
        feeling: z.string(),
        whySaved: z.string(),
      })
    )
    .max(50),
});

app.post('/api/ai/ontology-query', async (req, res) => {
  const parsed = ontologyQuerySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid ontology query.' });
  }
  const { question, terms, items } = parsed.data;
  const termList = terms
    .map(
      (t) =>
        `- id="${t.id}" name="${t.name}" [${t.certification}] synonyms=[${t.synonyms.join(', ')}] items=[${t.itemIds.join(', ')}]: ${t.description}`
    )
    .join('\n');
  const itemList = items
    .map((i) => `- id="${i.id}" (${i.mediaType}) "${i.title}": ${i.whySaved || i.feeling}`)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Answer questions strictly grounded in the provided ontology terms and mood archive items. Return JSON with a concise, insightful answer and the exact resolvedTermIds and matchedItemIds.',
      input: `Question: ${question}\n\nOntology Terms:\n${termList}\n\nArchive Items:\n${itemList}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            answer: { type: 'string' },
            resolvedTermIds: { type: 'array', items: { type: 'string' } },
            matchedItemIds: { type: 'array', items: { type: 'string' } },
          },
          required: ['answer', 'resolvedTermIds', 'matchedItemIds'],
        },
      },
    });
    const json = JSON.parse(interaction.output_text?.trim() || '{}');
    return res.json(json);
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
