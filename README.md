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

## How it looks and works

Screenshots of the live app, using an invented café.

### 1. Paste the client's message
The freelancer pastes the message, can add screenshots or PDFs with **+**, and can find the business on
Google Maps.

![Home page with the message box and business details](docs/screenshots/1-home.jpg)

### 2. See what is clear and what is not
The AI reads the message. Code keeps only points whose quoted words are really in it, then lists what is
**Confirmed**, **Unclear** and **Missing**. Vague words are highlighted. From here the brief and questions
can be edited, and **Create link** makes a short link for the client.

![Review with Confirmed, Unclear and Missing points](docs/screenshots/2-review.jpg)

### 3. The client answers on their phone
Each question says whether to pick one or several, with simple drawings. A question can be skipped, and
nothing can be sent until each one is answered or skipped.

<img src="docs/screenshots/3-client-questions.jpg" width="320" alt="Client question page on a phone with drawings to pick from">

### 4. Finished
Opening the link again on the same device shows what was sent, with a button to change it.

<img src="docs/screenshots/4-client-finished.jpg" width="320" alt="Finished screen with the answers that were sent">

### 5. The answers reach the freelancer
**Saved** shows each client's choices as a small stack of cards. No account is needed.

![Saved panel with a client's choices](docs/screenshots/5-saved.jpg)

### 6. View exactly what the client chose
The full view shows the same cards the client saw, with their picks highlighted and a private note box
for the freelancer.

![Full view of the client's choices with a note box](docs/screenshots/6-client-choices.jpg)

## What we built

Each part of the app, the work in the code behind it, and how to try it.

| What we built | How it works | Work in the code | Try it |
|---|---|---|---|
| Message review | Confirmed, Unclear and Missing points, each checked against the client's words | `backend/app/services/pipeline.py`, `quote_check.py`, `checklist.py` | Paste a message and press Review |
| Business-aware questions | The AI matches the business to one of 48 trade profiles and writes questions from it. If none fits, the client is asked what the business does. Freelancers rate each question and useful ones come first next time | `services/prompts.py`, `trades.py`, `ratings.py`, `pipeline.py`, `data/trades.json`, `components/ReviewPanel.jsx` | Review a message for a bakery, then for an unusual trade, and press Useful or Not useful |
| Images, PDFs and Google Maps | Reading chat screenshots and files, finding the business | `services/images.py`, `files.py`, `frontend/src/components/MapsDialog.jsx` | Use the + button, or Google Maps |
| Client link and answer page | One-line links, pick-one or pick-many choices with drawings, Skip, remembered answers | `services/links.py`, `components/AnswerPage.jsx`, `AnswerChoices.jsx`, `Wireframe.jsx` | Create a link and open it on a phone |
| Inbox and Saved | Client choices as cards, your own notes, editable saved reviews, private link | `services/inbox.py`, `saved.py`, `components/AnswerStack.jsx`, `Inbox.jsx`, `Saved.jsx` | Press the bell or bookmark button |
| Staying within limits | Several AI keys in turn, request limits, 30-day deletion | `services/keys.py`, `providers.py`, `limits.py`, `database.py` | See the tests in `backend/tests` |

File names without a full path are under `backend/app/` or `frontend/src/`.
To run it yourself, follow "Run it on your computer" below.

### Mockup from the client's answers

When a client's answers arrive, the designer opens them from the Saved panel or the Inbox. They open as a pop-up over the page. The **Generate mockup** button makes a plain grey layout of the website the client described, built from the answers only.
- **Name and address:** The mockup uses the business name from Google Maps or the message, or one the AI finds in the answers, and shows it with a matching web address such as nexis.com.
- **Loading checks:** While the AI works, a see-through, website-shaped loading window shines next to a list of real checks on the answers, each with a ring that turns into a tick when it finishes. The checks cover how many were answered, the name, the pages, the look, the features and the client's own notes.
- **Layout:** Each page has numbered sections that appear in order. A blue curved arrow then points from each "Client wants" note to its section; grey notes are the AI's ideas.
- **Works like a site:** The menu, logo, footer, buttons and cards move between pages. A button with no page of its own, such as "Book a Table", opens the form. Forms can be typed in.
- **Questions for the client:** Anything skipped, "not sure" or missing becomes a short question the AI writes for the client, ready to copy and send.
- **Saved card:** Once made, the mockup shows on the client's card in Saved and the Inbox. It is kept in this browser.
- **Every answer, checked:** Below the layout, every answer is checked against the mockup. The list shows where each one appears (click to jump to it), whether it went to the to-do list, or that it is still missing or was skipped.
- **Busy AI:** If the AI is busy, a basic layout from the pages the client picked is shown instead.

Nothing is stored on the server. Route: `POST /mockup`.

### Style from the client's examples

Clients often say "make it modern" and paste a website they like. BriefReady opens that link and turns it into questions the client can answer with a tap.
- **Reads the page:** It finds the links in the message (up to two) and reads each page: the pages in its menu, its section headings, buttons, forms (booking, search, newsletter), maps and videos, contact links, colours, light or dark background and fonts. Colours and fonts are also read from the site's stylesheets.
- **Tries again:** If a site is slow or has an error, it tries again, then tries the same address with or without "www". It stops at once if the site refuses visits or the page does not exist.
- **Own site or one they like:** The first question asks whether the link is the client's own website or one they like.
- **Yes or no questions:** The AI turns what it read into up to four questions, such as "That site has shop and coffee beans pages. Do you want both?" Vague words get pinned down: "Is this what you mean by modern and clean: many photos and deep teal colours?"
- **Marked and confirmed:** Each question is marked "From the example you gave" on the client's page. The review shows what was read under "Style from the client's example", and says it is not in the brief yet. When the answers come back, the freelancer sees which traits got a Yes, a No or no answer, and can copy only the confirmed ones into the brief.
- **Cannot read it:** If a page cannot be read (blocked, missing, or drawn only by scripts), the review says why, and the client is asked for a screenshot instead of anything being guessed.
- **Busy AI:** If the AI is busy, plain questions are built straight from what was read.
- **Safe:** Only public web addresses are opened, every redirect is checked, and at most 600 KB of a page is read.
- **Shapes the looks:** The colours, background and fonts read from the site go to the AI that designs the looks (below), so the first look the client sees is drawn like the site they linked.

### Looks designed for each client

Style words like "modern" mean different things to different people. Instead of a fixed set of looks, the AI designs four for each client and the client picks one by tapping a picture.
- **Designed, not picked from a list:** Each look has its own page and text colours, button colour, font (plain, serif, bold, rounded or typewriter), corners and header style (big photo, text beside a photo, centred, or large words). The four are made clearly different from each other.
- **From what the client said:** The looks follow the trade, the reviews, the client's own words and any site they linked. If the client says "don't make it too dark", all four are light. If they linked a site, the first look is "Like" that site, in its real colours.
- **Readable:** Code checks every look. Text that would be hard to read on its background is switched to black or white, and a button colour too close to the background takes the text colour.
- **Always asked:** If the client describes a style ("modern and clean") without choosing one, a question is added: "You said "modern" and "clean". Which of these looks is closest to what you mean?" The looks and style questions are never cut by the 20-question limit.
- **Pinned down like a designer would:** One or two quick taps follow: a this-or-that question ("Should it feel more friendly or more formal?") and what to avoid ("Is there any colour or style you do not want?").
- **Mockup in their look:** The mockup is drawn in the look the client picked. A switch turns it back to the grey layout.

The question instructions follow common discovery practice for web designers: find out what visitors should do first, who they are, what makes the business different, what the client likes and dislikes, and turn vague style words into concrete choices. The mockup instructions put the main action in the header, proof such as photos and reviews near the top for local businesses, and contact or booking on every page.

## Business-aware questions

Round 3 improvement: the questions should fit the client's trade, not just any business.

1. **Trade profiles.** `backend/app/data/trades.json` holds 48 profiles. Each has a one-line summary of what a
   website for that trade needs and three starter questions.
2. **The AI matches a profile.** The first AI step reads the message and the Maps details and returns the id of the
   closest profile, or nothing if none clearly fits. An unknown id counts as nothing. The second AI step writes the
   questions from that profile, adds a few new ones and uses a web search about the trade for ideas.
   If the AI is busy, the questions written in the profile are used.
3. **If nothing fits, ask the client.** The first question on the client page becomes "In a sentence or two, what does
   your business do and what do you sell?", a free-text answer.
4. **Ratings.** Under each question the freelancer can press **Useful** or **Not useful**. Pressing again takes the vote
   back. Only counts are stored, never who voted or any message. Questions with a higher share of "useful" are asked
   earlier next time, within the same priority group. A question with no ratings counts as one half.
5. **Measurement.** `GET /ratings/stats` shows the number of ratings, the share rated useful and the same for each trade.
   `backend/scripts/measure.py` runs test messages from many trades through the real AI and prints which profile was
   chosen, or that the client is asked, for each.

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

You need **Python 3.11 or newer** and **Node.js 20.19 or newer**. We checked these steps on a fresh
clone on 12 Dec 2026 with Python 3.11, 3.13 and 3.14 and Node.js 24.

**Keys are optional.** Without any, the app still runs and gives a basic review from its checklist
and trade profiles. For the full AI review, add one free Groq key (https://console.groq.com/keys).
Without a Google Maps key, only the business search is missing.

**1. Backend** (Windows PowerShell):

```powershell
git clone https://github.com/akashamalan/BriefReady_NEXIS_3.5.git
cd BriefReady_NEXIS_3.5\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
.\.venv\Scripts\python.exe -m uvicorn main:app --port 8000 --reload
```

On Mac or Linux, use `python3 -m venv .venv`, `.venv/bin/python` in place of
`.\.venv\Scripts\python.exe`, and `cp` in place of `copy`.

Put your keys in `backend/.env` on one line, with commas and no spaces:
`AI_KEYS=gsk_...,AQ....,sk-or-...`. Restart the backend after changing it.
Leave `MONGODB_URI` empty: saved reviews and client answers then go to `backend/storage/inbox.db`.

Check it: http://localhost:8000/health should show `{"status":"ok"}`.

**2. Website** (a second terminal, from the project folder):

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open http://localhost:5173. The website passes `/api` to the backend on port 8000, so start the
backend first. For business search, put your Google Maps key in `frontend/.env` as
`VITE_GOOGLE_MAPS_KEY=...` and restart `npm run dev`.

**3. Try it:** press **Try an example**, then **Review**. Press **Create link**, open the link in
another tab, answer and press Send. The answers show up in **Inbox**, where **Generate mockup**
draws the site.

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

207 automated tests. They use stand-ins for the AI services, so they spend no quota.

```powershell
cd frontend
npm run lint
npm run build
```

**Reliability testing (12 Dec 2026).** We tried to break the app on purpose. What we tried and what happens now:

| What we tried | What happens |
|---|---|
| Review with an empty message, only spaces, or a message over 3000 characters | A plain message says what to fix. No AI call is made. |
| Text that is not JSON, a number instead of text, missing or oversized fields (review, mockup, link, answers, ratings and image routes) | A message written for that route, never a stack trace |
| Only emoji, a `<script>` tag, "ignore your instructions" in the message | A normal review. The tag is shown as text, and the AI does not follow the message. |
| A link to a private address (`127.0.0.1`) or to a PDF | Not opened. The client is asked for a screenshot instead. |
| Pressing Review, Create link, Send or Generate mockup 3 to 4 times fast | **Fixed:** sent once. Before, Create link made 3 links and 3 inbox items. |
| Refreshing after a review, with questions and brief lines removed | **Fixed:** the message, the review and the edits come back (this tab only). Before, everything was lost. |
| Refreshing the client page half way through | Answers already given are kept |
| Broken, cut-off, fake and very long client links | "This link does not open", with what to do next |
| No internet, a server error, or "too many requests" | A plain message. **Fixed:** "error 500" and "check the backend" were replaced with plain words. |
| A server that never answers | **Fixed:** gives up after 20 seconds (90 for a review or mockup) and says to try again. Before, the button could spin forever. |
| Every AI service down (fake keys) | **Fixed:** a basic review from the checklist, vague words and trade profiles, with a note saying so. Before, it stopped with "The AI is busy". The mockup already fell back to a basic layout. |
| Damaged data saved in the browser | **Fixed:** a "Something went wrong" screen with Start again, instead of a blank page. Saved reviews and the inbox are kept. |
| Removing a client's answers from the inbox | Fixed earlier the same day: they no longer come back on the next check |

**User testing:** testers and friends tried the app. Their feedback and the changes made:

| What they said | What changed |
|---|---|
| The map is too small on a computer | A larger map beside the results |
| Questions do not cover company contacts or the job itself | Contact and approval questions, then questions written for each trade |
| Reviews are lost and there is only one inbox | Reviews are saved, with a private link for other devices |
| The client link is long and looks like a scam | One-line links |
| Answers can be sent half empty, and it is unclear how many to pick | Pick-one and pick-many labels, a check before sending, and Skip |
| Saved items cannot be edited | Notes on client answers and editable saved reviews |

## Privacy and security

- Screenshots and PDFs are not stored by BriefReady.
- Text and images are sent to the AI service that answers. Free backup services may keep and use them.
- Each review (message, brief, questions) and client answers are stored for 30 days.
- Question ratings are kept as counts only, with no message and no sign of who voted.
- The private inbox link works like a password: anyone who has it can read the inbox.
- Requests are limited per person. Only a hash of the address is kept, for at most a day.
- Files are limited to 3 MB each, and 8 per message.
- AI keys stay on the server. The Maps key is used in the browser and should be restricted to the site's address.
- Nothing is sent to a client automatically.

## Known limitations

- Ratings are shared by everyone and are not checked, so a person could press the same button from several browsers.
- A question the AI writes from scratch only keeps its rating if it has the same words next time. Questions based on a profile keep it.
- The 48 trade profiles cover common small businesses. Other trades get the "what does your business do" question and web-searched ideas.
- The request limit is per network address, so people sharing one Wi-Fi share it.
- Edits to a review survive a refresh, but not closing the tab or running a new review.
- Client answers cannot be locked or versioned.
- The client page shows all questions on one page, not one at a time.
- Google Maps facts do not yet turn open questions into yes or no ones.
- Changing questions does not update a link already sent; a new link is needed.
- Free AI tiers can be slow, busy or out of quota. Then the review is a basic one from the checklist and trade profiles.
- There are no accounts. Clearing browser data loses the inbox unless you saved its private link.
- Saved reviews are edited in the app; the private link page can read and delete them, not edit them.
- Removing a client's answers hides them in this browser. The server copy stays until it expires after 30 days.

## Team and contributions

| Member | Role in the Round 1 plan | Explains in the demo (not a record of who built it) | Code behind that part |
|---|---|---|---|
| Akash Amalan L (leader) | AI pipeline and system design | Message review and trade questions | `pipeline.py`, `research.py`, `trades.py` |
| Jarvis Steven J | Analysis engine and API | Fact checks and request limits | `quote_check.py`, `checklist.py`, `limits.py` |
| Rohithkumar K | Review screens and reply delivery | Client link and answer page | `links.py`, `AnswerPage.jsx` |
| Sudharsan S | Design, research and evaluation | Inbox, Saved and user feedback | `AnswerStack.jsx`, `Saved.jsx` |

The roles are the Round 1 plan. See "Who built what" below for who built which files.

## Who built what

- **Akash Amalan L** (team leader, [@akashamalan](https://github.com/akashamalan)): Round 1 plan role is AI pipeline
  and system design. Explains message review and trade questions in the demo. Built `pipeline.py`, `research.py`
  and `trades.py`.
- **Jarvis Steven J** ([@Jarvis-Steven](https://github.com/Jarvis-Steven)): Round 1 plan role is analysis engine and
  API. Explains fact checks and request limits in the demo. Built `quote_check.py`, `checklist.py` and `limits.py`.
- **Rohithkumar K** ([@rohithkumar2008](https://github.com/rohithkumar2008)): Round 1 plan role is review screens and
  reply delivery. Explains the client link and answer page in the demo. Built `links.py` and `AnswerPage.jsx`.
- **Sudharsan S** ([@Sudharsan07-S](https://github.com/Sudharsan07-S)): Round 1 plan role is design, research and
  evaluation. Explains Inbox, Saved and user feedback in the demo. Built `AnswerStack.jsx` and `Saved.jsx`.

All commits so far were pushed from the team leader's computer, so GitHub shows one contributor. The three teammates
have been added as repository collaborators. More detail and how to add co-author lines are in
[CONTRIBUTING-CREDITS.md](CONTRIBUTING-CREDITS.md).

An AI coding assistant (Claude Code) wrote or changed a significant part of the code and documentation.

## Licence

[MIT](LICENSE)
