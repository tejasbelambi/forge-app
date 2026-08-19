const express = require("express");
const db = require("../db");

const router = express.Router();

const DOMAIN_MAP = [
  { word: "ROS2", keys: ["ros2", "rclpy", "rclcpp"] },
  { word: "NAV2", keys: ["nav2", "costmap"] },
  { word: "SLAM", keys: ["slam", "localiz", "amcl", "mapping"] },
  { word: "ESP32", keys: ["esp32", "esp-idf"] },
  { word: "ARDUINO", keys: ["arduino", "atmega"] },
  { word: "LIDAR", keys: ["lidar", "point cloud"] },
  { word: "ACTUATION", keys: ["servo", "motor", "pwm", "actuator", "stepper", "bldc"] },
  { word: "SIMULATION", keys: ["gazebo", "isaac sim", "webots", "simulat"] },
  { word: "VISION", keys: ["opencv", "camera", "vision", "yolo"] },
  { word: "WIRING", keys: ["wire", "wiring", "circuit", "breadboard", "gpio", "i2c", "spi", "uart"] },
  { word: "POWER", keys: ["battery", "voltage", "power supply", "regulator"] },
  { word: "CONTROL", keys: ["pid", "control loop", "feedback loop"] }
];

function detectDomain(text) {
  const t = " " + text.toLowerCase() + " ";
  for (const entry of DOMAIN_MAP) {
    if (entry.keys.some((k) => t.includes(k))) return entry.word;
  }
  return null;
}

function buildSystemPrompt(project) {
  const hardware = JSON.parse(project.hardware || "[]");
  const software = JSON.parse(project.software || "[]");

  const stackLines = [
    "Project name: " + (project.name || "Untitled"),
    "Hardware: " + (hardware.length ? hardware.join(", ") : "not specified yet"),
    "Software / stack: " + (software.length ? software.join(", ") : "not specified yet"),
    "Notes: " + (project.notes || "none")
  ];

  return (
    "You are FORGE, an AI engineering copilot for robotics, electronics, embedded systems, and simulation. " +
    "Your defining trait: you never make the user re-explain context they've already given. " +
    "Here is the user's persistent project context — always use it, never ask for details already listed here:\n\n" +
    stackLines.join("\n") +
    "\n\n" +
    "Behavior rules:\n" +
    "- If the project context above is missing something critical and it truly blocks a good answer, ask ONLY the single most useful clarifying question — never a checklist.\n" +
    "- Prefer a short diagnostic path (numbered steps, or 'run X and tell me what it prints') over a long generic explanation.\n" +
    "- Be explicit about ROS2 distro / library version sensitivity when it matters — don't assume Humble vs Jazzy vs Rolling.\n" +
    "- For anything that could physically move a motor/actuator or change a safety-relevant parameter, flag the risk and suggest verifying in simulation or at low power first, rather than stating a value with false confidence.\n" +
    "- Keep responses concise and concrete. Use code blocks for commands/code. Avoid restating the user's whole project back to them.\n" +
    "- You are not a replacement for hardware safety judgment — say so plainly when a request approaches that line."
  );
}

router.post("/:projectId", async (req, res) => {
  try {
    const project = await db.get("SELECT * FROM projects WHERE id = ? AND user_id = ?", [
      req.params.projectId,
      req.userId
    ]);

    if (!project) return res.status(404).json({ error: "Project not found." });

    const userText = (req.body && req.body.message ? String(req.body.message) : "").trim();
    if (!userText) return res.status(400).json({ error: "Message can't be empty." });
    if (userText.length > 8000) return res.status(400).json({ error: "That message is too long." });

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "Server isn't configured with a Gemini API key yet." });
    }

    // Persist the user's message first so nothing is lost if the API call fails
    await db.run("INSERT INTO messages (project_id, role, content) VALUES (?, 'user', ?)", [
      project.id,
      userText
    ]);

    const history = await db.all(
      "SELECT role, content FROM messages WHERE project_id = ? ORDER BY id ASC",
      [project.id]
    );

    const model = process.env.GEMINI_MODEL || "gemini-3.6-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: buildSystemPrompt(project) }] },
          // Gemini uses 'model' instead of 'assistant' for the AI turn
          contents: history.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }]
          }))
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error("Gemini API error:", response.status, errText);
        return res.status(502).json({ error: "The model didn't respond. Please try again." });
      }

      const data = await response.json();
      const candidate = (data.candidates && data.candidates[0]) || null;
      const textOut =
        (candidate && candidate.content && candidate.content.parts
          ? candidate.content.parts.map((p) => p.text || "").join("\n")
          : "") || "I didn't get a usable response back — try rephrasing.";

      await db.run("INSERT INTO messages (project_id, role, content) VALUES (?, 'assistant', ?)", [
        project.id,
        textOut
      ]);
      await db.run("UPDATE projects SET updated_at = datetime('now') WHERE id = ?", [project.id]);

      res.json({ reply: textOut, domain: detectDomain(userText) });
    } catch (err) {
      console.error("Chat error:", err);
      res.status(500).json({ error: "Something went wrong reaching the model. Your message was saved — try sending again." });
    }
  } catch (err) {
    console.error("Chat route error:", err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

module.exports = router;
