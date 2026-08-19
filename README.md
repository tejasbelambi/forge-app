# FORGE — AI Engineering Copilot

A real, deployable web app: per-user accounts, a real database, and persistent
project memory (hardware, software stack, notes) that gets fed into every chat
so you never re-explain your setup. Chat is powered by Google's Gemini API and
the database runs on Turso — both have genuinely free tiers, no credit card.

---

## 1. Run it locally (5 minutes)

You'll need [Node.js](https://nodejs.org) 18 or newer installed.

```bash
cd forge-server
npm install
cp .env.example .env
```

Open `.env` and fill in these:

1. `JWT_SECRET` — any long random string. Generate one with:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
2. `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` — free, no card:
   - Go to https://turso.tech and sign up
   - In the dashboard, click **Create Database**, give it any name
   - On the database's page, copy the **URL** (starts with `libsql://`)
   - Find the option to create a token (sometimes labeled "Create Token" or
     under a connection/credentials tab) and copy that too
   - Paste both into `.env`
3. `GEMINI_API_KEY` — free, no card:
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

The easiest free option is **Render**.

### Step-by-step (Render)

1. Push this folder to a GitHub repo.
2. Go to https://render.com and sign up (free, no card needed for this tier).
3. Click **New +** → **Web Service** → connect your GitHub repo.
4. Fill in:
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Instance type:** Free
5. Under **Environment**, add these variables:
   - `JWT_SECRET` — the random string you generated above
   - `TURSO_DATABASE_URL` — from your Turso dashboard
   - `TURSO_AUTH_TOKEN` — from your Turso dashboard
   - `GEMINI_API_KEY` — your free Gemini key
   - `GEMINI_MODEL` — `gemini-3.6-flash` (check Google's docs if this model
     name is ever retired — they do this periodically)
6. Click **Create Web Service**. Render builds and deploys it — you'll get a
   URL like `https://forge-xyz.onrender.com`.
7. Send that URL to your friend. They sign up with their own email/password
   and get their own private project — separate from yours.

**Why Turso instead of a Render disk:** Render's free web services don't
support persistent disks at all — any plain file written to disk (including
a SQLite file) gets wiped every time the service restarts, which happens
automatically after 15 minutes of inactivity. That would silently delete
every account and project between visits. Turso is a real hosted database
that survives restarts, redeploys, and everything else, and its free tier
(5GB storage, no card, no expiry) is more than enough for this.

**Free tier note:** Render's free instances still sleep after 15 minutes of
no traffic and take ~30–60 seconds to wake back up on the next request —
that part is unavoidable on the free tier, but your data now survives it.

### Alternatives to Render
- **Railway** (railway.app) — similar flow, usage-based free credit.
- **Fly.io** — more control, slightly more setup.

---

## 3. What's actually in here

```
forge-server/
├── server.js           # Express app, wires up routes + serves the frontend
├── db.js                # Turso/libSQL connection + schema + query helpers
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
the tab and come back — or the server restarts — your whole conversation and
project context are still there, tied to your account.

**Security basics covered:** passwords are hashed with bcrypt (never stored in
plain text), sessions use signed JWTs, every project/message route checks that
the resource actually belongs to the requesting user, and there's a basic
rate limit on `/api/chat` so one person can't burn through your whole free
quota by spamming requests.

**What's intentionally left out** (fine for sharing with a friend, not for a
public launch): no password reset flow, no email verification, no per-user
API keys (everyone's chat uses the one key you configure), no HTTPS handled
by the app itself (Render/Railway provide this automatically).

---

## 4. Costs

- Hosting: free (Render/Railway free tier).
- Database: free (Turso free tier — 5GB storage, no card, no expiry as of
  writing).
- Chat: free — Gemini's free tier allows enough daily requests for casual
  use between a couple of people. Free tiers do change over time, so if you
  ever hit a wall, check https://ai.google.dev/gemini-api/docs/rate-limits
  for current numbers.
- If a Gemini model name ever gets retired (Google does this periodically),
  update `GEMINI_MODEL` in your `.env` (or Render's environment variables)
  to whatever current free-tier model name Google's docs list.
