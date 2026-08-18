const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../db");

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "30d" });
}

router.post("/signup", async (req, res) => {
  try {
    const { email, password, displayName } = req.body || {};

    if (!email || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ error: "Password needs at least 8 characters." });
    }
    const name = (displayName || email.split("@")[0]).trim().slice(0, 60);

    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email.toLowerCase());
    if (existing) {
      return res.status(409).json({ error: "An account with that email already exists. Try signing in instead." });
    }

    const hash = await bcrypt.hash(password, 10);
    const info = db
      .prepare("INSERT INTO users (email, password_hash, display_name) VALUES (?, ?, ?)")
      .run(email.toLowerCase(), hash, name);

    // Give every new user a first project so the app isn't empty on arrival
    db.prepare(
      "INSERT INTO projects (user_id, name, hardware, software, notes) VALUES (?, ?, '[]', '[]', '')"
    ).run(info.lastInsertRowid, "My first project");

    const token = signToken(info.lastInsertRowid);
    res.json({ token, user: { id: info.lastInsertRowid, email: email.toLowerCase(), displayName: name } });
  } catch (err) {
    console.error("Signup error:", err);
    res.status(500).json({ error: "Couldn't create your account. Please try again." });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: "Enter your email and password." });
    }

    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email.toLowerCase());
    if (!user) {
      return res.status(401).json({ error: "No account found with that email." });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: "Incorrect password." });
    }

    const token = signToken(user.id);
    res.json({ token, user: { id: user.id, email: user.email, displayName: user.display_name } });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Couldn't sign you in. Please try again." });
  }
});

module.exports = router;
