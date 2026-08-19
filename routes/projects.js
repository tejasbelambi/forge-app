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
router.get("/", async (req, res) => {
  try {
    const rows = await db.all("SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC", [req.userId]);
    res.json({ projects: rows.map(serializeProject) });
  } catch (err) {
    console.error("List projects error:", err);
    res.status(500).json({ error: "Couldn't load your projects." });
  }
});

// Create a new project for the signed-in user
router.post("/", async (req, res) => {
  try {
    const name = (req.body && req.body.name ? String(req.body.name) : "Untitled project").slice(0, 120);
    const info = await db.run(
      "INSERT INTO projects (user_id, name, hardware, software, notes) VALUES (?, ?, '[]', '[]', '')",
      [req.userId, name]
    );
    const row = await db.get("SELECT * FROM projects WHERE id = ?", [info.lastInsertRowid]);
    res.status(201).json({ project: serializeProject(row) });
  } catch (err) {
    console.error("Create project error:", err);
    res.status(500).json({ error: "Couldn't create the project." });
  }
});

async function loadOwnedProject(req, res, next) {
  try {
    const row = await db.get("SELECT * FROM projects WHERE id = ? AND user_id = ?", [req.params.id, req.userId]);
    if (!row) return res.status(404).json({ error: "Project not found." });
    req.project = row;
    next();
  } catch (err) {
    console.error("Load project error:", err);
    res.status(500).json({ error: "Something went wrong loading that project." });
  }
}

router.get("/:id", loadOwnedProject, (req, res) => {
  res.json({ project: serializeProject(req.project) });
});

router.patch("/:id", loadOwnedProject, async (req, res) => {
  try {
    const body = req.body || {};
    const name = body.name !== undefined ? String(body.name).slice(0, 120) : req.project.name;
    const hardware = body.hardware !== undefined ? JSON.stringify(body.hardware.slice(0, 100)) : req.project.hardware;
    const software = body.software !== undefined ? JSON.stringify(body.software.slice(0, 100)) : req.project.software;
    const notes = body.notes !== undefined ? String(body.notes).slice(0, 4000) : req.project.notes;

    await db.run(
      "UPDATE projects SET name = ?, hardware = ?, software = ?, notes = ?, updated_at = datetime('now') WHERE id = ?",
      [name, hardware, software, notes, req.project.id]
    );

    const row = await db.get("SELECT * FROM projects WHERE id = ?", [req.project.id]);
    res.json({ project: serializeProject(row) });
  } catch (err) {
    console.error("Update project error:", err);
    res.status(500).json({ error: "Couldn't save your changes." });
  }
});

router.delete("/:id", loadOwnedProject, async (req, res) => {
  try {
    await db.run("DELETE FROM projects WHERE id = ?", [req.project.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error("Delete project error:", err);
    res.status(500).json({ error: "Couldn't delete the project." });
  }
});

// ---- messages for a project ----
router.get("/:id/messages", loadOwnedProject, async (req, res) => {
  try {
    const rows = await db.all(
      "SELECT id, role, content, created_at FROM messages WHERE project_id = ? ORDER BY id ASC",
      [req.project.id]
    );
    res.json({ messages: rows });
  } catch (err) {
    console.error("List messages error:", err);
    res.status(500).json({ error: "Couldn't load the conversation." });
  }
});

router.delete("/:id/messages", loadOwnedProject, async (req, res) => {
  try {
    await db.run("DELETE FROM messages WHERE project_id = ?", [req.project.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error("Clear messages error:", err);
    res.status(500).json({ error: "Couldn't clear the conversation." });
  }
});

module.exports = router;
