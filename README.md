# 🎙️ Local AI Voice Calling Agent Simulator

An interactive, local AI Voice Calling Agent designed to simulate real estate lead qualification and automated customer service. Instead of relying on expensive phone line integrations (like Twilio or Plivo) during development, this system simulates incoming calls using uploaded audio files. 

The system automatically transcribes client speech, extracts crucial lead data (name, budget, timeline, location), classifies lead warmth (`HOT`, `WARM`, `COLD`), and dynamically generates voice responses matching the AI assistant's conversation context.

---

## 🏗️ Architecture Overview

The project is structured as a monorepo with distinct frontend and backend services:

```mermaid
graph TD
    User([User in Browser]) -->|WebSocket / HTTP| Frontend[React Vite Frontend]
    Frontend -->|POST /call/audio| Gateway[NestJS Gateway & Call Controller]
    Gateway -->|1. Transcribe| STT[STT Service: Whisper API / Fallback]
    Gateway -->|2. Analyze & Respond| LLM[AI Agent Service: OpenRouter LLM Rotation]
    Gateway -->|3. Synthesize Voice| TTS[TTS Service: Google TTS / ElevenLabs]
    Gateway -->|Cache State & History| Redis[(Redis Database)]
    TTS -->|Return Audio URL| Frontend
    Gateway -->|Real-time Events| Frontend
```

### 💻 Frontend (React + Vite)
- **State-based SPA Navigation:** Custom routing for a fast and lightweight admin panel.
- **Real-time Synchronization:** Driven by `socket.io-client` to stream call transcripts, lead data updates, and audio player states instantly.
- **Modern UI Design:** Designed with a dark glassmorphic theme, responsive dashboard charts, and animated custom audio waveforms.

### ⚙️ Backend (NestJS)
- **Redis Integration:** Manages state caching, lead data persistence, and chat history.
- **Speech-to-Text (STT):** Uses the OpenAI Whisper API (`whisper-1`) with smart file-name-based mock fallbacks.
- **AI Agent Orchestration:** Directs conversations using OpenRouter's API, rotating through free LLMs (such as `gemma-4-31b`, `llama-3.3-70b`) to avoid rate limit constraints (HTTP `429`).
- **Text-to-Speech (TTS):** Generates high-quality speech matching the LLM output using ElevenLabs, with a free Google Translate TTS fallback (`google-tts-api`).

---

## ✨ Key Features

1. **Live Call Simulator:**
   - Upload audio files representing the caller's message.
   - Real-time updates show incoming speech transcription, intent analysis, and agent response creation.
   - Automatic playback of the generated AI voice response.
   
2. **AI Lead Analysis:**
   - **Intent Classification:** Classifies client intents into `BUY_INTENT`, `SELL_INTENT`, `SUPPORT`, `SPAM`, or `UNKNOWN`.
   - **Lead Warmth Categorization:** Automatically scores leads and assigns status:
     - `HOT`: Urgent timeline (1-3 months), clear budget, ready to take action.
     - `WARM`: Interested but researching, rough budget, longer timeline (3-12 months).
     - `COLD`: Informational browsing, tentative budget/timeline.
   - **Structured Data Extraction:** Pulls fields like Name, Budget, Location, and Timeline directly from speech transcripts.

3. **Analytics Dashboard:**
   - Total Calls, Active Call Session stats, and Lead Warmth breakdown.
   - Graphical visualizations of lead warmths and customer intents.
   
4. **CRM Lead Board:**
   - Visual Kanban-style view organized by `HOT`, `WARM`, and `COLD` lists.
   - Easy drill-down to see extracted contact details and historical transcripts.

---

## 🛠️ Tech Stack

### Frontend
- **Framework:** React 19 (Vite)
- **Styling:** Vanilla CSS (Modern custom theme, variables, CSS Grid/Flexbox)
- **Icons:** `lucide-react`
- **Real-time updates:** `socket.io-client`
- **HTTP Client:** `axios`

### Backend
- **Framework:** NestJS (v11)
- **State Management & Caching:** Redis via `ioredis`
- **Real-time server:** `@nestjs/websockets` & `socket.io`
- **Integrations:**
  - `openai` (Whisper API / OpenRouter compatible client)
  - `google-tts-api` (Free TTS client fallback)
  - Multer (Multipart audio file processing)

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** (v18.x or above)
- **Redis** server running locally (`localhost:6379`) or a hosted connection string.
- **OpenAPI / OpenRouter API Key** (optional, fallback mocks available if not provided).

---

### 📦 Installation

#### 1. Clone the project and open the workspace:
```bash
# Workspace root
cd Voice-Agent
```

#### 2. Set Up the Backend:
```bash
# Navigate to backend
cd backend

# Install dependencies
npm install

# Copy environment variables template
cp .env.example .env
```

Edit your `backend/.env` file to add your API keys:
```env
PORT=3001
FRONTEND_URL=http://localhost:5173

# Redis configuration
REDIS_HOST=localhost
REDIS_PORT=6379

# OpenAI / OpenRouter LLM Setup
OPENAI_API_KEY=your_actual_key_here
OPENAI_BASE_URL=https://openrouter.ai/api/v1 # Leave default for OpenRouter, remove for OpenAI

# ElevenLabs voice (Optional)
# ELEVENLABS_API_KEY=your_elevenlabs_key
```

#### 3. Run the Backend:
```bash
# Start backend in watch/development mode
npm run start:dev
```
The server will boot up at **`http://localhost:3001`**.

---

#### 4. Set Up the Frontend:
```bash
# Open a new terminal and navigate to frontend
cd frontend

# Install dependencies
npm install
```

#### 5. Run the Frontend:
```bash
# Start frontend in development mode
npm run dev
```
The client app will open at **`http://localhost:5173`**.

---

## 📞 Simulating Calls

Since this simulator uses audio files instead of live telephone hooks:
1. Go to the **Simulator** page.
2. Select one of the preloaded mock audio options or click **Upload Audio** to upload a new client audio file.
3. The system processes the audio through:
   - **STT (Speech-to-Text)** $\rightarrow$ **LLM (Information extraction)** $\rightarrow$ **TTS (Agent response audio generation)**.
4. If no `OPENAI_API_KEY` is provided, the backend falls back to name-based mock detection:
   - File containing `buy` or `purchase` $\rightarrow$ Simulates a buyer query.
   - File containing `sell` $\rightarrow$ Simulates a seller query.
   - File containing `support` $\rightarrow$ Simulates a support query.

---

## 📡 API Reference & WebSocket Events

### REST Endpoints
* **`POST /call/start`**  
  Initialize a new call session.
* **`POST /call/audio?callId=<id>`**  
  Upload a client's audio message to be transcribed and evaluated.
* **`POST /call/respond`**  
  Triggers a manual assistant text-to-speech response.
* **`GET /call/leads`**  
  Fetch categorized lists of leads (HOT, WARM, COLD).
* **`GET /call/:id`**  
  Retrieve the status of a specific call.
* **`GET /health`**  
  Server health-check.

### WebSocket Interface (`ws://localhost:3001/call/live`)
* **Client emits:**
  - `joinCall`: `{ callId }` to hook into a call stream.
* **Server emits:**
  - `transcriptUpdated`: Live updates of user or assistant transcript lines.
  - `analysisUpdated`: Extracted structured data and lead warmth metrics.
  - `agentAudioResponse`: Dynamic audio files generated for assistant playback.
