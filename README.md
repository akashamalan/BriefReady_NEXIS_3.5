# BriefReady

Check a client's message before you build their website.

Made by team NEXIS 3.5 (KG College of Arts and Science) for CodeAstra India 2026.

**Live demo:** https://brief-ready-nexis-3-5.vercel.app

## The problem

"Build a modern website quickly" does not say how many pages, what the site must do, what "modern"
means, when it is due or who writes the text. A freelancer who guesses finds out later that the
client expected something else.

## What it does

1. Paste the client's message, or add chat screenshots, images and PDFs.
2. Optionally find the client's business on Google Maps.
3. Get every point sorted into **Confirmed**, **Unclear** or **Missing**, with the client's own words quoted.
4. Edit the brief and checklist, then copy or download it.
5. Edit the questions and send them as a link. The client taps answers on their phone.
6. Their answers appear in your inbox. No account is needed.
7. Reviews are saved. They are listed in the app, and a private link opens them on another device.

## How it avoids inventing facts

The AI reads. Plain code decides what is true.

- Every Confirmed or Unclear point must carry a quote. `quote_check.py` drops any point whose quote
  is not in the message, and shows how many were dropped.
- "Missing" comes from a fixed list of 10 decisions in code, never from the AI.
- Vague words ("modern", "quickly") are found with a word list.
- The brief starts with confirmed points only. A freelancer's own guesses go under "My assumptions",
  and an edited confirmed line is marked as edited.
- Facts from Google Maps or the business website are labelled as not confirmed.
- The client's message is passed to the AI as data, with instructions to ignore any orders inside it.

**Known limit:** the quote check proves the words are real, not that the AI put them in the right
group. The freelancer reviews every point before sending anything.

## Architecture

```
Browser (React)  ──/api──>  FastAPI  ──>  AI services (Groq, then Google Gemini, then OpenRouter)
   │                          │
   │                          ├──> checks in plain Python: quotes, checklist, vague words, brief
   │                          ├──> the business's public website (read for context)
   │                          └──> MongoDB: reviews and client answers, deleted after 30 days
   └──> Google Maps (search and business details)
```

More detail on the backend: [backend/HOW_IT_WORKS.md](backend/HOW_IT_WORKS.md).

### Main technical decisions

| Decision | Why |
|---|---|
| Facts are checked in code after the AI replies | A language model can state things nobody said |
| Client links are short; their questions are stored under a random code for 30 days | A one-line link looks trustworthy; only someone with the code can open it |
| No accounts. The browser holds a secret, and links carry only its SHA-256 | A client can send answers but cannot read anyone's inbox |
| Several AI keys and services, tried in turn | Free tiers run out. One failure should not stop a review |
| Question lists are JSON files | Wording can change without touching code |

## AI models and services

| Service | Used for | Models |
|---|---|---|
| Groq (first choice) | Reading the message, writing questions, reading images | `openai/gpt-oss-120b`, `qwen/qwen3.8-27b` |
| Google Gemini (backup) | Same, when Groq cannot answer | `gemini-3.5-flash-lite`, `gemini-flash-latest` |
| OpenRouter (second backup) | Same, when both cannot answer | `nvidia/nemotron-3.5-super-vl:free`, `nvidia/nemotron-3.5-lightning:free`, `nvidia/nemotron-3-ultra-550b-a55b:free`, `google/gemma-4-31b-it:free` |
| Google Maps Platform | Maps JavaScript API and Places API: search and business details | |

## Libraries and reused material

- **Backend:** FastAPI, Uvicorn, Pydantic, Groq Python SDK, HTTPX, PyMongo, pypdf, python-dotenv, pytest.
- **Storage and hosting:** MongoDB Atlas (a local SQLite file on your own computer), Vercel.
- **Frontend:** React 19, Vite, Tailwind CSS, three.js with React Three Fiber, Lenis, Inter (Fontsource), Oxlint.
- **Reused components:** _TEAM TO CONFIRM the source and licence of_ the background shader
  (`frontend/src/components/ui/hero-geometric.jsx`), the heading effect
  (`frontend/src/components/motion/VariableProximity.jsx`) and the background image
  (`frontend/src/assets/swirl.jpg`).
- **Logos:** the Google Maps pin and WhatsApp mark belong to their owners.
- **AI coding tools:** an AI coding assistant (Claude Code by Anthropic) wrote and changed a significant
  part of the code and documentation. _TEAM TO ADD any other AI or design tools used._

## Run it on your computer

You need Python 3.14, Node.js 24, at least one AI key and a Google Maps key. These are the versions
we used.

**Backend** (Windows PowerShell):

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
.\.venv\Scripts\python.exe -m uvicorn main:app --port 8000 --reload
```

Put your keys in `backend/.env` before starting. One line, commas, no spaces:
`AI_KEYS=gsk_...,AQ....,sk-or-...`. One Groq key is enough to run.

**Frontend** (a second terminal):

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Put your Google Maps key in `frontend/.env` as `VITE_GOOGLE_MAPS_KEY=...`, then open
http://localhost:5173. The app works without Maps; only the business search needs it.

## Deploy

Both parts run on Vercel as two projects from this repository.

| Project | Root directory | Environment variables |
|---|---|---|
| Backend | `backend` | `AI_KEYS`, `MONGODB_URI` |
| Website | `frontend` | `VITE_API_URL` (the backend's address), `VITE_GOOGLE_MAPS_KEY` |

1. Create a free MongoDB Atlas cluster and a database user. Under Network Access, allow `0.0.0.0/0`,
   because Vercel has no fixed address; use a long random password.
2. Deploy the backend first and check that `<address>/health` answers.
3. Deploy the website with the backend's address.
4. Add the website's address to the allowed websites of the Google Maps key.

## Testing

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest
```

164 automated tests. They use stand-ins for the AI services, so they spend no quota.

```powershell
cd frontend
npm run lint
npm run build
```

**User testing:** _TEAM TO ADD who tried it, what they said and what changed._

## Privacy and security

- Screenshots and PDFs are not stored by BriefReady.
- Text and images are sent to the AI service that answers. Free backup services may keep and use them.
- Each review (message, brief, questions) and client answers are stored for 30 days.
- The private inbox link works like a password: anyone who has it can read the inbox.
- Requests are limited per person. Only a hash of the address is kept, for at most a day.
- Files are limited to 3 MB each, and 8 per message.
- AI keys stay on the server. The Maps key is used in the browser and should be restricted to the site's address.
- Nothing is sent to a client automatically.

## Known limitations

- The request limit is per network address, so people sharing one Wi-Fi share it.
- Edits to a brief are lost when the page reloads or a new review is run.
- Client answers cannot be locked or versioned.
- The client page shows all questions on one page, not one at a time.
- Google Maps facts do not yet turn open questions into yes or no ones.
- Changing questions does not update a link already sent; a new link is needed.
- Free AI tiers can be slow, busy or out of quota.
- There are no accounts. Clearing browser data loses the inbox unless you saved its private link.
- Saved reviews can be read and deleted from the private link, but not edited again.

## Team and contributions

| Member | Role in the Round 1 plan | What they actually did |
|---|---|---|
| Akash Amalan L (leader) | AI pipeline and system design | _TO FILL IN_ |
| Jarvis Steven J | Analysis engine and API | _TO FILL IN_ |
| Rohithkumar K | Review screens and reply delivery | _TO FILL IN_ |
| Sudharsan S | Design, research and evaluation | _TO FILL IN_ |

## Licence

[MIT](LICENSE)
