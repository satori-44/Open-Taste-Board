<p align="center">
  <img src="https://raw.githubusercontent.com/satori-44/Open-Taste-Board/main/.github/banner.jpg" alt="Open-Taste-Board banner" width="100%" />
</p>

<div align="center">

# Open Taste Board — Stillhouse

**An intentional mood board and taste archive for images, video, and audio — built around emotional reflection, a zoomable spatial canvas, and Gemini-powered curation.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-open--taste--board.vercel.app-2563EB?style=for-the-badge)](https://open-taste-board.vercel.app)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Auth_%2B_Firestore-DD2C00?logo=firebase&logoColor=white)](https://firebase.google.com/)
[![Gemini API](https://img.shields.io/badge/Google_Gemini-AI_Curation-8E75B2?logo=googlegemini&logoColor=white)](https://ai.google.dev/)

[Live App](https://open-taste-board.vercel.app) · [Features](#features) · [Getting Started](#getting-started) · [API Reference](#api-reference) · [Project Structure](#project-structure)

</div>

---

![Stillhouse zoomable mood board canvas with connected media cards](r8-connector-fixed.png)

## What is Stillhouse?

**Stillhouse** is the application inside **Open Taste Board**. Most mood boards treat saved media as decoration; Stillhouse treats it as a record of *why something resonated*.

Every saved item — image, video, or audio — carries its own reflection fields (`whySaved`, `feeling`), mood category, and aspect ratio. Items can be arranged and inspected on a zoomable canvas, connected through **Visual echo** links, grouped onto multiple boards, searched through a command palette, filtered by mood and media type, organized into a personal ontology graph, or presented as a full-screen slideshow.

You can use it immediately as a **guest** (library saved locally in your browser) or sign in with **Google** to sync your archive to **Cloud Firestore**.

## Features

### 🎨 Spatial Board & Visual Connections
- **Zoomable, pannable canvas** with step controls, fit-to-view, and zoom percentage readout.
- **Visual echo connectors** between cards to express relationships, with clickable lines that can be styled and labeled.
- **Multiple mood boards** — create named boards (e.g. *Quiet Coastal & Dusk*) and pull items in from your wider archive with the **Archive Picker Drawer**.
- **Export to PNG**, copy/share boards, and tactile UI sound effects (`pop`, `snap`, `success`, ambient audio).

### 🎞️ Multi-Modal Archive (Image, Video, Audio)
- Save **images, videos, and audio** with 8 aspect-ratio presets (`1:1` through `21:9`), poster frames, source labels, transcripts, and AI analysis notes.
- **Hover previews & metadata popovers**, **media lightbox**, and **hover video playback**.
- **Local folder scanning** of `public/media` (and `public/videos`) plus local video uploads.
- **Media download & social URL fallback** endpoints to fetch or resolve remote/social media URLs.

### 🧠 Emotional Reflection & Categories
- Every capture prompts intentional reflection: why you saved it, what it feels like, and which mood category it belongs to.
- **Mood categories** with descriptions, feeling keywords, and custom accent colors.
- **Categories view** and **multi-filter toolbar** to slice the archive by mood, feeling, and media type.

### ✨ Gemini AI Curation & Live Voice
- **AI auto-categorization** and category suggestions from your reflection notes.
- **Curator chat drawer** with cited sources for exploring and connecting your taste.
- **Semantic AI search**, **media analysis**, **text-to-speech (TTS)**, and **audio transcription**.
- **Live voice & live transcription** over dedicated WebSocket endpoints (`/live` and `/transcribe-live`) using the Gemini Live API.

### 🕸️ Personal Taste Ontology
- Compile your archive into a **semantic ontology** (nodes and relationships describing your aesthetic themes).
- Interactive **ontology graph canvas**, **glossary view**, and natural-language **ontology query** panel.

### ⌨️ Command Palette, Presentation Mode & Capture
- **Command Palette (`⌘K` / `Ctrl+K`)** for fast keyboard-driven navigation and actions.
- **Presentation & Slideshow mode** with large typography captions, feeling tags, and keyboard navigation (`←` / `→` / `Space` / `Esc`).
- **Floating Android quick-capture** workflow and installable **PWA** with a native **share target** (`share_target` in `public/manifest.json`).

### 🔐 Guest Mode + Cloud Sync with Strict Security Rules
- Local-first guest library when signed out; **Google Sign-In** via Firebase Auth when you want cloud sync.
- Per-user Firestore isolation (`/users/{userId}/...`) enforced by strict, audited security rules (`firestore.rules` — schema allowlists, immutable `ownerId`/`createdAt`, server timestamps, string size limits, and default-deny catch-all). See [`security_spec.md`](security_spec.md).

## Screenshots

| Command Palette | Multi-Filter |
| --- | --- |
| ![Command Palette](r8-command-palette.png) | ![Multi-Filter](r8-multifilter.png) |

| Archive Picker & Boards | Presentation Mode |
| --- | --- |
| ![Archive Picker](r8-archive-picker-fixed.png) | ![Presentation Mode](r8-presentation.png) |

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React |
| **Backend** | Node.js + Express 4 (`server.ts`), `tsx` runtime, `ws` WebSocket servers |
| **AI** | Google Gemini API via `@google/genai` (categorization, chat, search, analysis, TTS, transcription, Live API) |
| **Database & Auth** | Cloud Firestore, Firebase Authentication (Google provider) |
| **Validation** | Zod |
| **Testing** | Node.js built-in test runner (`node:test`) via `tsx` |

## Getting Started

### Prerequisites
- **Node.js 20+** (or [Bun](https://bun.sh), a `bun.lock` is included)
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/app/apikey) (for AI curation, chat, search, and voice features)
- A **Firebase project** with **Firestore** and **Google Sign-In** enabled (for cloud sync; guest mode works without signing in)

### 1. Install dependencies

```bash
npm install
# or, with Bun:
bun install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | For AI features | Server-side Gemini API key. Used for `/api/ai/*` routes and Live Voice WebSockets. |
| `APP_URL` | Recommended | Public base URL where the app is hosted (used for self-referential links, OAuth callbacks, and API endpoints). |
| `PORT` | Optional | Port for the Express + WebSocket server. Defaults to `3000`. |

> **Security note:** `GEMINI_API_KEY` is only read on the server in `server.ts` and is never bundled into client code. Never prefix it with `VITE_`.

### 3. Configure Firebase (cloud sync)

The app reads client Firebase settings from `firebase-applet-config.json` (project ID, app ID, `firestoreDatabaseId`, etc.).

If connecting your own Firebase project:
1. Enable **Authentication → Google** sign-in provider.
2. Create a **Cloud Firestore** database (note its database ID in `firebase-applet-config.json`).
3. Publish the security rules from `firestore.rules` to your Firestore database.

You can start using the board in **guest mode** even before configuring sign-in.

### 4. Run locally

Start the full-stack dev server (Express API + WebSockets + Vite dev middleware):

```bash
npm run dev
```

Open **http://localhost:3000** (or your configured `PORT`).

### 5. Build & run in production

```bash
npm run build     # Vite production build -> dist/
npm start         # Serves dist/ and API/WS routes with tsx server.ts (NODE_ENV=production)
```

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts `tsx server.ts` with Vite middleware and HMR enabled |
| `npm run build` | Builds the client bundle into `dist/` |
| `npm start` | Starts the Express + WebSocket server (serves `dist/` in production) |
| `npm run preview` | Runs `vite preview` for a quick static build preview (no API routes) |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Removes `dist/` and `server.js` |

### Running Unit Tests

Core logic tests live in `src/utils/*.test.ts` and use Node's built-in test runner:

```bash
npx tsx --test src/utils/*.test.ts
```

## API Reference

The Express server (`server.ts`) exposes the following endpoints (all AI keys stay server-side):

### Health & Media

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health check (`{ ok: true }`) |
| `GET` | `/api/local-videos` | Recursively scans `public/media` (and `public/videos`) for local video files |
| `GET` | `/api/media/download` | Downloads media or resolves social-page URLs with fallback handling |

### Gemini AI

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/ai/categorize` | Suggest mood categories from item details and reflection |
| `POST` | `/api/ai/chat` | Curator chat with sources |
| `POST` | `/api/ai/search` | Semantic search across saved items |
| `POST` | `/api/ai/analyze` | AI analysis of media content |
| `POST` | `/api/ai/tts` | Text-to-speech synthesis |
| `POST` | `/api/ai/transcribe` | Speech-to-text transcription |
| `POST` | `/api/ai/ontology-compile` | Compile archive items into a taste ontology |
| `POST` | `/api/ai/ontology-query` | Query the compiled ontology in natural language |

### WebSockets

| Path | Purpose |
| --- | --- |
| `/live` | Bidirectional Gemini Live voice conversation |
| `/transcribe-live` | Streaming live transcription |

## Deployment Notes

- `npm run build` outputs static assets to `dist/`. When deployed as a static site (for example on Vercel), client-side browsing and guest mode work from static hosting.
- For **all AI endpoints, live voice WebSockets, and local-video/download APIs** to work, requests to `/api/*`, `/live`, and `/transcribe-live` must reach the Node server (`server.ts`) — either by running the full app on a Node host (e.g. Cloud Run, Railway, Render) via `npm run build && npm start`, or by routing those paths from your frontend host to the backend.

## Project Structure

```text
Open-Taste-Board/
├── server.ts                    # Express API, Gemini routes, Live WS servers, Vite/static hosting
├── index.html                   # App entry, fonts, PWA manifest, theme color
├── public/
│   ├── manifest.json            # PWA metadata & share_target for quick capture
│   ├── media/                   # Local video loops & studies
│   └── sfx/                     # Tactile UI sound effects
├── src/
│   ├── App.tsx                  # Main state, auth, Firestore sync, and board orchestration
│   ├── components/
│   │   ├── StitchCanvas.tsx     # Spatial canvas, cards, and Visual echo connectors
│   │   ├── ZoomToolbar.tsx      # Canvas zoom controls
│   │   ├── MoodCard.tsx         # Media card with feeling & reflection metadata
│   │   ├── CuratorDrawer.tsx    # Gemini curator chat drawer
│   │   ├── CommandPalette.tsx   # ⌘K command palette
│   │   ├── ArchivePickerDrawer.tsx # Pull saved archive items onto boards
│   │   ├── PresentationModal.tsx # Slideshow / presentation mode
│   │   ├── MediaLightbox.tsx    # Full-size media inspection
│   │   ├── VideoFeedView.tsx    # Video feed view
│   │   ├── AudioStudioSection.tsx # Audio studio tools
│   │   ├── AndroidFloatingCapture.tsx # Floating quick-capture workflow
│   │   └── ontology/            # Ontology graph canvas, glossary, query panel
│   ├── lib/firebase.ts          # Firebase app, Auth (Google), Firestore helpers
│   ├── types/                   # TypeScript models (mood, ontology)
│   ├── utils/                   # Pure logic modules + *.test.ts unit tests
│   └── data/seedItems.ts        # Starter mood items
├── firestore.rules              # Per-user Firestore security rules
├── firebase-blueprint.json      # Firestore schema blueprint
├── security_spec.md             # Security invariants & red-team test matrix
└── vite.config.ts               # Vite config + asset copy plugin
```

## Contributing

Issues and pull requests are welcome — especially around board interactions, reflection workflows, and curation quality. Before opening a PR, please run:

```bash
npm run lint
npx tsx --test src/utils/*.test.ts
```

---

<div align="center">
Built with intention by <a href="https://github.com/satori-44">satori</a>.
</div>
