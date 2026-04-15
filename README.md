# ProofChain 

 **Tamper-Proof Skill & Academic Verification System**  
*Cryptographic behavioral proof that you actually built what you say you built.*

##  Table of Contents

- [What is ProofChain?](#what-is-proofchain)
- [The Problem](#the-problem)
- [The Solution](#the-solution)
- [How It Works](#how-it-works)
- [Scoring System](#scoring-system)
- [Tech Stack](#tech-stack)
- [Folder Structure](#folder-structure)
- [Getting Started](#getting-started)
- [User Workflow](#user-workflow)
- [API Reference](#api-reference)
- [Use Cases](#use-cases)
- [Patent Claim Basis](#patent-claim-basis)
- [Roadmap](#roadmap)
- [Author](#author)

---

## What is ProofChain?

ProofChain is a full-stack skill verification system that generates **cryptographic, behavior-based proof** of a developer's actual coding work — not just certificates or resumes.

It records real coding activity, computes a **Skill Signature** from 4 behavioral signals, stores everything in a **tamper-proof hash chain**, and lets anyone verify authenticity instantly with a single block hash.

```
Developer codes → Extension tracks behavior → Hash chain seals proof → Recruiter verifies in seconds
```

---

## The Problem

The hiring world runs on **"trust me"**:

| Claim | Reality |
|---|---|
| "I know React" | No proof |
| "I built this project" | Could be copied |
| "I have this certificate" | Could be faked |
| "Here's my GitHub" | Someone else could have written it |

- ❌ Certificates can be bought online in minutes
- ❌ GitHub profiles can be filled with copied projects  
- ❌ Resumes are just words — unverifiable words
- ❌ Recruiters waste months interviewing unqualified candidates
- ❌ Genuine developers get overlooked because they can't prove themselves

**The root problem: there is no way to verify the actual PROCESS of building — only the output. And outputs can be faked.**

---

## The Solution

ProofChain records **how** you work, not just **what** you produce.

> Think of it like a security camera that watches HOW you code — and stores the footage in a tamper-proof locker that anyone can verify but nobody can edit.

✅ Proves the work was done **by you**, in real time  
✅ Makes the proof **tamper-proof** via cryptographic chaining  
✅ Lets **anyone verify** it instantly — no account needed  
✅ Zero privacy concern — raw code is **never stored**, only behavioral signals  

---

## How It Works

### 4 Components Working Together

```
┌─────────────────────────────────────────────────────────────────┐
│                                                                 │
│   1. Activity Tracking Engine  (VS Code Extension)             │
│      Records: keystrokes · pastes · errors · saves · fixes     │
│                        │                                        │
│                        ▼                                        │
│   2. Skill Signature Engine  (Backend)                         │
│      Computes: consistency · originality · effort · progress   │
│                        │                                        │
│                        ▼                                        │
│   3. Tamper-Proof Hash Chain  (SQLite / Postgres)              │
│      Each block hash links to previous — any edit breaks chain │
│                        │                                        │
│                        ▼                                        │
│   4. Public Verification Portal  (React Dashboard)            │
│      Anyone pastes a block hash → sees full proof report       │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### What Gets Tracked

The extension records **behavioral signals only** — your actual code is never stored:

| Event | What is recorded |
|---|---|
| Keystroke | Timestamp + character count only |
| Paste | Timestamp + character count (flags large pastes) |
| Delete / Backspace | Timestamp + chars removed |
| Correction | Delete + retype pattern detected |
| Save | File fingerprint (SHA-256 hash) + line count |
| Compiler error | Error count only — never the message |

---

## Scoring System

Every session produces a **Skill Signature** with 4 scores:

### 1.  Consistency Score (25% weight)
Measures whether your typing rhythm feels **naturally human**.

```
CV = standard deviation of keystroke intervals / mean interval

Human typing  →  CV ≈ 0.5  →  HIGH score
Bot typing    →  CV ≈ 0.0  →  LOW score (too perfect)
Random typing →  CV >> 1   →  LOW score (too chaotic)
```

### 2.  Originality Score (30% weight)
Measures **how much you actually typed vs copy-pasted**.

```
paste ratio = pasted characters / total characters

0%  paste  →  score = 100
50% paste  →  score = 50
60%+ paste →  score drops sharply + flag raised
```

### 3.  Effort Score (30% weight)
Measures **genuine problem solving** — real coding always has mistakes and fixes.

```
effort ratio = (corrections + errors) / total keystrokes

ratio < 0.01   →  score = 30   (suspiciously perfect)
ratio 0.05–0.25 →  score HIGH  (natural human coding)
ratio > 0.25   →  score drops  (too many errors)
```

> 💡 Zero mistakes is suspicious. Real developers make typos, fix bugs, and rewrite lines.

### 4.  Progression Rate (15% weight)
Measures whether your **files actually grew** over time.

```
progression = saves where line count increased / total saves
```

### Final Authenticity Score

```
Authenticity = (Consistency × 0.25)
             + (Originality × 0.30)
             + (Effort      × 0.30)
             + (Progression × 0.15)
```

### Anomaly Flags

| Flag | Triggered when |
|---|---|
| `high-paste-ratio` | More than 60% of chars came from paste |
| `anomalous-gap` | Idle period longer than 30 minutes mid-session |
| `superhuman-typing-rate` | Average keystroke rate exceeds 20 per second |

---

## Tech Stack

| Layer | Technology |
|---|---|
| VS Code Extension | TypeScript · VS Code API |
| Backend API | Node.js · Express · TypeScript |
| Database | SQLite (dev) · PostgreSQL (prod) |
| Authentication | JWT · bcryptjs |
| Frontend Dashboard | React · TypeScript · Vite |
| ML Scorer | Python · scikit-learn · FastAPI |
| Cryptography | SHA-256 hash chaining |
| GitHub Integration | Python · GitHub REST API |

---

## Folder Structure

```
proofchain/
├── extension/                  # VS Code Extension (Phase 1)
│   ├── package.json            # Extension manifest & VS Code config points
│   ├── tsconfig.json           # TypeScript config
│   └── src/
│       └── extension.ts        # Main tracker — 314 lines
│
├── backend/                    # Node.js API Server (Phases 2 & 3)
│   ├── package.json            # Dependencies
│   ├── tsconfig.json           # TypeScript config
│   ├── .env.example            # Environment variables template
│   └── src/
│       └── server.ts           # Express API + SQLite + Skill Engine — 412 lines
│
├── dashboard/                  # React Frontend (Phase 4)
│   ├── package.json            # Vite + React
│   ├── vite.config.ts          # Vite config
│   ├── index.html              # HTML entry point
│   └── src/
│       ├── main.tsx            # React entry
│       └── App.tsx             # Full dashboard — 630 lines
│
└── ml/                         # Python ML Module (Phase 3)
    ├── requirements.txt        # Python dependencies
    ├── scorer.py               # Isolation Forest scorer — 266 lines
    └── github_integration.py  # GitHub commit fingerprinting — 257 lines
```

---

## Getting Started

### Prerequisites

| Tool | Version |
|---|---|
| Node.js | v18 or higher |
| npm | comes with Node.js |
| Python | v3.10 or higher |
| VS Code | any recent version |

---

### Step 1 — Clone the Repository

```bash
git clone https://github.com/your-username/proofchain.git
cd proofchain
```

---

### Step 2 — Start the Backend

```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

✅ Expected output:
```
ProofChain backend running on http://localhost:4000
```

>  Keep this terminal open. Do not close it.

---

### Step 3 — Start the Dashboard

Open a **new terminal**:

```bash
cd dashboard
npm install
npm run dev
```

✅ Expected output:
```
Local:   http://localhost:5173
```

Open your browser and go to **http://localhost:5173**

>  Keep this terminal open too.

---

### Step 4 — Create Your Account

1. Browser opens the ProofChain dashboard
2. Click **Register**
3. Enter your name, email, password
4. Click **Create account**
5. You are now logged in 

---

### Step 5 — Install the VS Code Extension

Open a **new terminal**:

```bash
cd extension
npm install
npm run compile
```

Then in VS Code:
1. Open the `proofchain/extension` folder in VS Code
2. Press **F5**
3. A new VS Code window opens — this is the **Extension Host** ✅

>  All your coding work goes in this second window. ProofChain is active here.

---

### Step 6 — Connect Extension to Backend

In the new VS Code Extension Host window:

1. Press **Ctrl + ,** to open Settings
2. Search for `proofchain`
3. Set **Server Url** → `http://localhost:4000`
4. Set **Api Token** → paste your JWT token

**How to get your JWT token:**
1. Open browser → `http://localhost:5173`
2. Press **F12** → **Application** tab → **Local Storage** → `http://localhost:5173`
3. Copy the value of `pc_token`
4. Paste it into the VS Code setting

---

### Step 7 — Start ML Scorer *(Optional but Recommended)*

Open a **new terminal**:

```bash
cd ml
pip install -r requirements.txt
python scorer.py --train
python scorer.py --serve
```

✅ Expected output:
```
ProofChain ML server running on http://localhost:5000
```

---

### What Runs Where

| Terminal | Command | URL |
|---|---|---|
| Terminal 1 | Backend | http://localhost:4000 |
| Terminal 2 | Dashboard | http://localhost:5173 |
| Terminal 3 | Extension | Inside VS Code |
| Terminal 4 | ML (optional) | http://localhost:5000 |

---

## User Workflow

### Developer Workflow

```
1. Register on dashboard (http://localhost:5173)
         │
         ▼
2. Install VS Code extension + paste API token
         │
         ▼
3. Open any project in VS Code Extension Host
         │
         ▼
4. Ctrl+Shift+P → ProofChain: Start Session
         │
         ▼
5. Code normally — extension tracks silently
   [keystrokes · pastes · errors · saves recorded]
         │
         ▼
6. Ctrl+Shift+P → ProofChain: End Session
   [block hash built · session saved locally]
         │
         ▼
7. Ctrl+Shift+P → ProofChain: Sync Sessions to Server
   [skill signature computed · appended to chain]
         │
         ▼
8. Open dashboard → Sessions tab → click session
   [view score rings · copy block hash]
         │
         ▼
9. Share block hash with recruiter
   [64-character string — put it on resume / email]
```

---

### Recruiter Workflow

```
1. Receive block hash from candidate
         │
         ▼
2. Go to http://localhost:5173 → Verify tab
   (no login required)
         │
         ▼
3. Paste block hash → click Verify
         │
         ▼
4. See full proof report:
   ✅ Developer name
   ✅ Session date & duration
   ✅ Event count
   ✅ Authenticity score rings
   ✅ Anomaly flags (if any)
```

---

### VS Code Commands

| Command | Shortcut | Action |
|---|---|---|
| `ProofChain: Start Session` | Ctrl+Shift+P | Begin recording activity |
| `ProofChain: End Session` | Ctrl+Shift+P | Seal + save session locally |
| `ProofChain: Toggle Session` | Click status bar | Start if idle / end if recording |
| `ProofChain: Sync Sessions to Server` | Ctrl+Shift+P | Upload all local sessions |

---

### VS Code Settings

| Setting | Default | Description |
|---|---|---|
| `proofchain.serverUrl` | `http://localhost:4000` | Backend API URL |
| `proofchain.apiToken` | `""` | Your JWT token from dashboard |
| `proofchain.autoStart` | `false` | Auto-start session on VS Code open |

---

## API Reference

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | None | Create account |
| `POST` | `/api/auth/login` | None | Get JWT token |
| `POST` | `/api/sessions` | Bearer JWT | Upload a session |
| `GET` | `/api/sessions` | Bearer JWT | List last 50 sessions |
| `GET` | `/api/sessions/:id` | Bearer JWT | Session detail |
| `GET` | `/api/chain/verify` | Bearer JWT | Verify chain integrity |
| `GET` | `/api/verify/:hash` | **None (public)** | Recruiter verification |
| `GET` | `/api/stats` | Bearer JWT | Dashboard stats |

---

## Use Cases

| Who | Pain Point | What ProofChain Gives |
|---|---|---|
| Fresh graduates | Cannot prove real skill | Verified proof of actual work |
| Freelancers | Losing clients to fakers | Credibility advantage |
| Remote job seekers | No trust across borders | Instant verifiable record |
| Universities | Cannot stop copying | Session-level assignment proof |
| Companies | Broken hiring process | Reliable skill signal |

---

## GitHub Integration

Analyze your commit history as an additional proof layer:

```bash
cd ml
python github_integration.py \
  --repo your-username/your-repo \
  --gh-token ghp_yourGitHubToken \
  --pc-token yourProofChainJWTToken \
  --author your-github-username \
  --limit 30
```

This analyzes:
- Commit burst ratio (are commits suspiciously clustered?)
- Hour-of-day spread (do you commit at human hours?)
- Message quality (are commit messages meaningful?)
- Patch complexity (is the work genuinely complex?)

---

## Patent Claim Basis

> *"A system and method for generating verifiable skill authenticity proof using behavioral interaction telemetry, cryptographic hash chaining of activity blocks, and multi-signal behavioral fingerprinting, wherein each block contains a behavioral signature derived from typing consistency, originality, effort indicators, and progression metrics, and wherein each block is cryptographically linked to its predecessor such that any modification invalidates the chain."*

**Key novelty claims:**
- Combination of behavioral telemetry + cryptographic chaining applied to skill verification
- Process-based validation — the journey matters, not just the output
- Multi-signal Skill Signature with anomaly flagging as a trust layer
- Public verification API allowing proof check without accessing raw data

---

## Roadmap

| Phase | Status | Description |
|---|---|---|
| Phase 1 — Activity Tracking | ✅ Complete | VS Code extension with full behavioral tracking |
| Phase 2 — Proof Engine | ✅ Complete | Backend API with Skill Signature Engine |
| Phase 3 — ML Authenticity | ✅ Complete | Isolation Forest scorer + FastAPI server |
| Phase 4 — Verification Portal | ✅ Complete | React dashboard + recruiter verify panel |
| Phase 5 — Production |  Roadmap | PostgreSQL · HTTPS · VS Code Marketplace |
| Phase 6 — Platform |  Roadmap | Multi-IDE support · Mobile app · API for companies |

---

## Production Deployment

```bash
# Backend — set strong secrets
JWT_SECRET=your-very-long-random-secret-key
DB_PATH=./data/proofchain.db

# Switch SQLite to PostgreSQL for production
# Deploy backend to Railway / Render / Fly.io
# Deploy dashboard to Vercel / Netlify
# Update API constant in dashboard/src/App.tsx
```

---

## Author

**Rashi Jain**  
ProofChain v1.0

---

## License

MIT License — see [LICENSE](./LICENSE) for details.

---

<div align="center">

**ProofChain — Tamper-proof proof that you actually built what you say you built.**

</div>
