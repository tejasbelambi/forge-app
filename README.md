# FORGE — AI Engineering Copilot

A real, deployable web app: per-user accounts, a SQLite database, and persistent
project memory (hardware, software stack, notes) that gets fed into every chat
so you never re-explain your setup. Chat is powered by Google's Gemini API,
which has a genuinely free tier — no credit card required.

---

## 1. Run it locally (5 minutes)

You'll need [Node.js](https://nodejs.org) 18 or newer installed.

```bash
cd forge-server
npm install
cp .env.example .env
```

Open `.env` and fill in two things:

1. `JWT_SECRET` — any long random string. Generate one with:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
2. `GEMINI_API_KEY` — free, no card needed:
   - Go to https://aistudio.google.com/apikey
   - Sign in with any Google account
   - Click **Create API key**
   - Paste it into `.env`

Then start it:

```bash
npm start
```

Open **http://localhost:3000** — create an account, and you're in.

---

## 2. Share it with your friend (deploy it for real)

The easiest free option is **Render**. Takes about 10–15 minutes.

### Step-by-step (Render)

1. Push this folder to a GitHub repo (create one at github.com/new, then follow
   its instructions to push this code — or use GitHub Desktop if you prefer a UI).
2. Go to https://render.com and sign up (free, no card needed for this tier).
3. Click **New +** → **Web Service** → connect your GitHub repo.
4. Fill in:
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Instance type:** Free
5. Add a **persistent disk** (Render dashboard → your service → Disks tab):
   - Mount path: `/data`
   - This keeps your database from being wiped every time the server restarts.
6. Under **Environment**, add these variables:
   - `JWT_SECRET` — the random string you generated above
   - `GEMINI_API_KEY` — your free Gemini key
   - `GEMINI_MODEL` — `gemini-2.5-flash` (or leave unset, that's the default)
   - `DATABASE_PATH` — `/data/forge.db` (matches the disk mount path above)
7. Click **Create Web Service**. Render builds and deploys it — you'll get a
   URL like `https://forge-xyz.onrender.com`.
8. Send that URL to your friend. They sign up with their own email/password
   and get their own private project — separate from yours.

**Free tier note:** Render's free instances sleep after 15 minutes of no
traffic and take ~30–60 seconds to wake back up on the next request. Fine for
sharing with a friend to try out; upgrade to a paid instance ($7/mo) if you
want it always-on.

### Alternatives to Render
- **Railway** (railway.app) — similar flow, usage-based free credit.
- **Fly.io** — more control, slightly more setup.

All three work with this codebase unmodified — it's a standard Node/Express app.

---

## 3. What's actually in here

```
forge-server/
├── server.js           # Express app, wires up routes + serves the frontend
├── db.js                # SQLite schema: users, projects, messages
├── middleware/auth.js    # JWT verification on protected routes
├── routes/
│   ├── auth.js           # signup / login
│   ├── projects.js       # per-user project CRUD + message history
│   └── chat.js           # calls the Gemini API with project context injected
└── public/
    ├── index.html         # the whole UI (auth screen, hero, chat)
    └── app.js              # frontend logic
```

**How the "never re-explain your setup" part works:** every chat message
triggers `routes/chat.js` to load your project's hardware/software/notes from
the database and inject them as Gemini's `system_instruction`. Every reply
and every message you send is saved to the `messages` table, so if you close
the tab and come back, your whole conversation and project context are still
there — tied to your account, not your browser.

**Security basics covered:** passwords are hashed with bcrypt (never stored in
plain text), sessions use signed JWTs, every project/message route checks that
the resource actually belongs to the requesting user, and there's a basic
rate limit on `/api/chat` so one person can't burn through your whole free
quota by spamming requests.

**What's intentionally left out** (fine for sharing with a friend, not for a
public launch): no password reset flow, no email verification, no per-user
API keys (everyone's chat uses the one key you configure), no HTTPS handled
by the app itself (Render/Railway provide this for you automatically).

---

## 4. Costs

- Hosting: free (Render/Railway free tier).
- Chat: free — Gemini's free tier (as of writing) allows roughly 1,500
  requests/day on `gemini-2.5-flash`, no credit card, no expiry. Free tiers
  do change over time and can tighten rate limits without much notice, so
  if you ever hit a wall, check https://ai.google.dev/gemini-api/docs/rate-limits
  for current numbers, or add a billing method in Google AI Studio for
  higher limits.
- If you ever want to switch back to Claude (better quality, no longer
  free), swap the fetch call in `routes/chat.js` back to
  `https://api.anthropic.com/v1/messages` with an `ANTHROPIC_API_KEY` —
  the rest of the app (accounts, database, project memory, UI) doesn't change.
