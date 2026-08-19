require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");

const db = require("./db");
const { requireAuth } = require("./middleware/auth");
const authRoutes = require("./routes/auth");
const projectRoutes = require("./routes/projects");
const chatRoutes = require("./routes/chat");

if (!process.env.JWT_SECRET) {
  console.error("Missing JWT_SECRET in your environment. Copy .env.example to .env and fill it in.");
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

// simple in-memory rate limit per IP for chat, so one user can't burn the shared API key
const chatHits = new Map();
app.use("/api/chat", (req, res, next) => {
  const ip = req.ip;
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxHits = 20;
  const hits = (chatHits.get(ip) || []).filter((t) => now - t < windowMs);
  if (hits.length >= maxHits) {
    return res.status(429).json({ error: "You're sending messages too fast. Wait a moment and try again." });
  }
  hits.push(now);
  chatHits.set(ip, hits);
  next();
});

app.use("/api/auth", authRoutes);
app.use("/api/projects", requireAuth, projectRoutes);
app.use("/api/chat", requireAuth, chatRoutes);

app.get("/api/health", (req, res) => res.json({ ok: true }));

// serve the frontend
app.use(express.static(path.join(__dirname, "public")));
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const PORT = process.env.PORT || 3000;

db.init()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`FORGE server running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to set up the database:", err);
    process.exit(1);
  });
