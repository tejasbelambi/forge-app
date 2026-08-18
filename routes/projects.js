const express = require("express");
const db = require("../db");

const router = express.Router();

function serializeProject(row) {
  return {
    id: row.id,
    name: row.name,
    hardware: JSON.parse(row.hardware || "[]"),
    software: JSON.parse(row.software || "[]"),
    notes: row.notes,
    updatedAt: row.updated_at
  };
}

// List all of the signed-in user's projects (sidebar project switcher)
router.get("/", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC")
    .all(req.userId);
  res.json({ projects: rows.map(serializeProject) });
});

// Create a new project for the signed-in user
router.post("/", (req, res) => {
  const name = (req.body && req.body.name ? String(req.body.name) : "Untitled project").slice(0, 120);
  const info = db
    .prepare("INSERT INTO projects (user_id, name, hardware, software, notes) VALUES (?, ?, '[]', '[]', '')")
    .run(req.userId, name);
  const row = db.prepare("SELECT * FROM projects WHERE id = ?").get(info.lastInsertRowid);
  res.status(201).json({ project: serializeProject(row) });
});

function loadOwnedProject(req, res, next) {
  const row = db
    .prepare("SELECT * FROM projects WHERE id = ? AND user_id = ?")
    .get(req.params.id, req.userId);
  if (!row) return res.status(404).json({ error: "Project not found." });
  req.project = row;
  next();
}

router.get("/:id", loadOwnedProject, (req, res) => {
  res.json({ project: serializeProject(req.project) });
});

router.patch("/:id", loadOwnedProject, (req, res) => {
  const body = req.body || {};
  const name = body.name !== undefined ? String(body.name).slice(0, 120) : req.project.name;
  const hardware = body.hardware !== undefined ? JSON.stringify(body.hardware.slice(0, 100)) : req.project.hardware;
  const software = body.software !== undefined ? JSON.stringify(body.software.slice(0, 100)) : req.project.software;
  const notes = body.notes !== undefined ? String(body.notes).slice(0, 4000) : req.project.notes;

  db.prepare(
    "UPDATE projects SET name = ?, hardware = ?, software = ?, notes = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(name, hardware, software, notes, req.project.id);

  const row = db.prepare("SELECT * FROM projects WHERE id = ?").get(req.project.id);
  res.json({ project: serializeProject(row) });
});

router.delete("/:id", loadOwnedProject, (req, res) => {
  db.prepare("DELETE FROM projects WHERE id = ?").run(req.project.id);
  res.json({ ok: true });
});

// ---- messages for a project ----
router.get("/:id/messages", loadOwnedProject, (req, res) => {
  const rows = db
    .prepare("SELECT id, role, content, created_at FROM messages WHERE project_id = ? ORDER BY id ASC")
    .all(req.project.id);
  res.json({ messages: rows });
});

router.delete("/:id/messages", loadOwnedProject, (req, res) => {
  db.prepare("DELETE FROM messages WHERE project_id = ?").run(req.project.id);
  res.json({ ok: true });
});

module.exports = router;
