(function () {
  "use strict";

  var DOMAIN_MAP = [
    { word: "ROS2", keys: ["ros2", "ros ", " ros", "rclpy", "rclcpp"] },
    { word: "NAV2", keys: ["nav2", "navigation stack", "costmap"] },
    { word: "SLAM", keys: ["slam", "localiz", "amcl", "mapping"] },
    { word: "ESP32", keys: ["esp32", "esp-idf", "espidf"] },
    { word: "ARDUINO", keys: ["arduino", "atmega", "uno", "nano board"] },
    { word: "LIDAR", keys: ["lidar", "rplidar", "point cloud"] },
    { word: "ACTUATION", keys: ["servo", "motor", "pwm", "actuator", "stepper", "bldc"] },
    { word: "SIMULATION", keys: ["gazebo", "isaac sim", "webots", "simulate", "simulation"] },
    { word: "VISION", keys: ["opencv", "camera", "vision", "yolo", "detection"] },
    { word: "WIRING", keys: ["wire", "wiring", "circuit", "breadboard", "gpio", "i2c", "spi", "uart"] },
    { word: "POWER", keys: ["battery", "voltage", "current draw", "power supply", "regulator"] },
    { word: "CONTROL", keys: ["pid", "control loop", "feedback loop"] }
  ];

  function detectDomain(text) {
    var t = " " + text.toLowerCase() + " ";
    for (var i = 0; i < DOMAIN_MAP.length; i++) {
      var entry = DOMAIN_MAP[i];
      for (var j = 0; j < entry.keys.length; j++) {
        if (t.indexOf(entry.keys[j]) !== -1) return entry.word;
      }
    }
    return null;
  }

  // ---------- Elements ----------
  var authEl = document.getElementById("auth");
  var authForm = document.getElementById("authForm");
  var authTitle = document.getElementById("authTitle");
  var authError = document.getElementById("authError");
  var authName = document.getElementById("authName");
  var nameField = document.getElementById("nameField");
  var authEmail = document.getElementById("authEmail");
  var authPassword = document.getElementById("authPassword");
  var authSubmit = document.getElementById("authSubmit");
  var authSwitchText = document.getElementById("authSwitchText");
  var authSwitchBtn = document.getElementById("authSwitchBtn");

  var heroEl = document.getElementById("hero");
  var heroWatermark = document.getElementById("heroWatermark");
  var heroForm = document.getElementById("heroForm");
  var heroInput = document.getElementById("hero-input");
  var appEl = document.getElementById("app");
  var chatWatermark = document.getElementById("chatWatermark");
  var threadEl = document.getElementById("thread");
  var threadInner = document.getElementById("threadInner");
  var emptyChat = document.getElementById("emptyChat");
  var chatInput = document.getElementById("chat-input");
  var sendBtn = document.getElementById("sendBtn");
  var newSessionBtn = document.getElementById("newSessionBtn");
  var mobileToggle = document.getElementById("mobileToggle");
  var sidebar = document.getElementById("sidebar");
  var logoutBtn = document.getElementById("logoutBtn");

  var projectNameInput = document.getElementById("projectName");
  var hardwareChips = document.getElementById("hardwareChips");
  var softwareChips = document.getElementById("softwareChips");
  var hardwareInput = document.getElementById("hardwareInput");
  var softwareInput = document.getElementById("softwareInput");
  var hardwareAdd = document.getElementById("hardwareAdd");
  var softwareAdd = document.getElementById("softwareAdd");
  var projectNotes = document.getElementById("projectNotes");
  var statComponents = document.getElementById("statComponents");
  var statMessages = document.getElementById("statMessages");
  var statUser = document.getElementById("statUser");

  // ---------- State ----------
  var authMode = "login"; // or "signup"
  var token = localStorage.getItem("forge_token") || null;
  var currentUser = null;
  var project = { id: null, name: "", hardware: [], software: [], notes: "" };
  var messages = [];
  var saveTimer = null;

  // ---------- API helper ----------
  async function api(path, options) {
    options = options || {};
    var headers = options.headers || {};
    headers["Content-Type"] = "application/json";
    if (token) headers["Authorization"] = "Bearer " + token;

    var res = await fetch("/api" + path, {
      method: options.method || "GET",
      headers: headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });

    var data = {};
    try { data = await res.json(); } catch (e) { /* empty body */ }

    if (!res.ok) {
      var err = new Error(data.error || "Request failed");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // ---------- Auth screen ----------
  function setAuthMode(mode) {
    authMode = mode;
    authError.classList.remove("show");
    if (mode === "signup") {
      authTitle.textContent = "Set up your workshop";
      nameField.style.display = "block";
      authSubmit.textContent = "Create account";
      authSwitchText.textContent = "Already have an account?";
      authSwitchBtn.textContent = "Sign in";
      authPassword.setAttribute("autocomplete", "new-password");
    } else {
      authTitle.textContent = "Sign in to your workshop";
      nameField.style.display = "none";
      authSubmit.textContent = "Sign in";
      authSwitchText.textContent = "New to FORGE?";
      authSwitchBtn.textContent = "Create an account";
      authPassword.setAttribute("autocomplete", "current-password");
    }
  }
  authSwitchBtn.addEventListener("click", function () {
    setAuthMode(authMode === "login" ? "signup" : "login");
  });

  authForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    authError.classList.remove("show");
    authSubmit.disabled = true;
    authSubmit.textContent = authMode === "signup" ? "Creating…" : "Signing in…";

    try {
      var payload = { email: authEmail.value.trim(), password: authPassword.value };
      if (authMode === "signup") payload.displayName = authName.value.trim();

      var data = await api(authMode === "signup" ? "/auth/signup" : "/auth/login", {
        method: "POST",
        body: payload
      });

      token = data.token;
      currentUser = data.user;
      localStorage.setItem("forge_token", token);
      await enterApp();
    } catch (err) {
      authError.textContent = err.message || "Something went wrong.";
      authError.classList.add("show");
    } finally {
      authSubmit.disabled = false;
      setAuthMode(authMode);
    }
  });

  logoutBtn.addEventListener("click", function () {
    localStorage.removeItem("forge_token");
    token = null;
    currentUser = null;
    project = { id: null, name: "", hardware: [], software: [], notes: "" };
    messages = [];
    appEl.classList.remove("active");
    heroEl.style.display = "none";
    authEl.style.display = "flex";
    authEl.classList.remove("leaving");
    authEmail.value = "";
    authPassword.value = "";
  });

  // ---------- Rendering ----------
  function renderProject() {
    projectNameInput.value = project.name || "";
    projectNotes.value = project.notes || "";
    renderChipList(hardwareChips, project.hardware, "hardware");
    renderChipList(softwareChips, project.software, "software");
    statComponents.textContent = String(project.hardware.length + project.software.length);
    statUser.textContent = currentUser ? currentUser.displayName : "—";
  }

  function renderChipList(container, list, kind) {
    container.innerHTML = "";
    if (!list.length) {
      var hint = document.createElement("div");
      hint.className = "empty-hint";
      hint.textContent = kind === "hardware"
        ? "No hardware yet — add parts so FORGE stops asking."
        : "No stack yet — add your OS, framework, or libraries.";
      container.appendChild(hint);
      return;
    }
    list.forEach(function (item, idx) {
      var chip = document.createElement("div");
      chip.className = "chip";
      var span = document.createElement("span");
      span.textContent = item;
      var btn = document.createElement("button");
      btn.textContent = "\u00d7";
      btn.setAttribute("aria-label", "Remove " + item);
      btn.addEventListener("click", function () {
        list.splice(idx, 1);
        persistProject();
        renderProject();
      });
      chip.appendChild(span);
      chip.appendChild(btn);
      container.appendChild(chip);
    });
  }

  function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function formatContent(text) {
    var escaped = escapeHtml(text);
    escaped = escaped.replace(/```([\s\S]*?)```/g, function (m, code) {
      return "<pre><code>" + code.replace(/^\n/, "") + "</code></pre>";
    });
    escaped = escaped.replace(/`([^`]+)`/g, "<code>$1</code>");
    escaped = escaped.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    var parts = escaped.split(/\n{2,}/).map(function (p) {
      if (p.indexOf("<pre>") === 0) return p;
      return "<p>" + p.replace(/\n/g, "<br/>") + "</p>";
    });
    return parts.join("");
  }

  function renderMessages() {
    threadInner.innerHTML = "";
    if (!messages.length) {
      emptyChat.style.display = "flex";
    } else {
      emptyChat.style.display = "none";
      messages.forEach(function (msg) {
        var row = document.createElement("div");
        row.className = "msg " + msg.role;
        var role = document.createElement("div");
        role.className = "msg-role";
        role.textContent = msg.role === "user" ? "You" : "Forge";
        var body = document.createElement("div");
        body.className = "msg-body";
        body.innerHTML = formatContent(msg.content);
        row.appendChild(role);
        row.appendChild(body);
        threadInner.appendChild(row);
      });
    }
    statMessages.textContent = String(messages.length);
    threadEl.scrollTop = threadEl.scrollHeight;
  }

  function showTyping() {
    var row = document.createElement("div");
    row.className = "typing-row";
    row.id = "typingRow";
    var role = document.createElement("div");
    role.className = "msg-role";
    role.style.color = "var(--bronze-soft)";
    role.textContent = "Forge";
    var dots = document.createElement("div");
    dots.className = "typing-dots";
    dots.innerHTML = "<span></span><span></span><span></span>";
    row.appendChild(role);
    row.appendChild(dots);
    threadInner.appendChild(row);
    emptyChat.style.display = "none";
    threadEl.scrollTop = threadEl.scrollHeight;
  }
  function hideTyping() {
    var row = document.getElementById("typingRow");
    if (row) row.remove();
  }

  function updateWatermark(el, text) {
    var word = text ? (detectDomain(text) || null) : null;
    var target = word || (el === heroWatermark ? "FORGE" : "");
    if (el.dataset.word === target) return;
    el.dataset.word = target;
    el.textContent = target;
    el.classList.remove("swap");
    void el.offsetWidth;
    el.classList.add("swap");
  }

  // ---------- Project persistence (debounced PATCH) ----------
  function persistProject() {
    if (!project.id) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async function () {
      try {
        await api("/projects/" + project.id, {
          method: "PATCH",
          body: { name: project.name, hardware: project.hardware, software: project.software, notes: project.notes }
        });
      } catch (err) {
        console.error("Failed to save project:", err);
      }
    }, 450);
  }

  projectNameInput.addEventListener("input", function () {
    project.name = projectNameInput.value;
    persistProject();
  });
  projectNotes.addEventListener("input", function () {
    project.notes = projectNotes.value;
    persistProject();
  });

  function addChip(input, list) {
    var val = input.value.trim();
    if (!val) return;
    list.push(val);
    input.value = "";
    persistProject();
    renderProject();
  }
  hardwareAdd.addEventListener("click", function () { addChip(hardwareInput, project.hardware); });
  softwareAdd.addEventListener("click", function () { addChip(softwareInput, project.software); });
  hardwareInput.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addChip(hardwareInput, project.hardware); } });
  softwareInput.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addChip(softwareInput, project.software); } });

  // ---------- Hero ----------
  heroInput.addEventListener("input", function () { updateWatermark(heroWatermark, heroInput.value); });

  function dismissHero(firstMessage) {
    heroEl.classList.add("leaving");
    setTimeout(function () {
      heroEl.style.display = "none";
      if (firstMessage) sendMessage(firstMessage);
    }, 850);
  }
  heroForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var val = heroInput.value.trim();
    if (!val) return;
    dismissHero(val);
  });
  document.querySelectorAll(".hero-chip").forEach(function (chip) {
    chip.addEventListener("click", function () {
      heroInput.value = chip.getAttribute("data-fill");
      updateWatermark(heroWatermark, heroInput.value);
      heroInput.focus();
    });
  });

  // ---------- Mobile sidebar ----------
  mobileToggle.addEventListener("click", function () { sidebar.classList.toggle("open"); });

  // ---------- New session ----------
  newSessionBtn.addEventListener("click", async function () {
    if (!project.id) return;
    try {
      await api("/projects/" + project.id + "/messages", { method: "DELETE" });
      messages = [];
      renderMessages();
      chatWatermark.textContent = "";
      heroEl.style.display = "flex";
      heroEl.classList.remove("leaving");
      heroInput.value = "";
      updateWatermark(heroWatermark, "");
    } catch (err) {
      console.error("Failed to clear session:", err);
    }
  });

  // ---------- Chat send ----------
  chatInput.addEventListener("input", function () {
    chatInput.style.height = "auto";
    chatInput.style.height = Math.min(chatInput.scrollHeight, 160) + "px";
    updateWatermark(chatWatermark, chatInput.value);
  });
  chatInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      var val = chatInput.value.trim();
      if (val) { sendMessage(val); chatInput.value = ""; chatInput.style.height = "auto"; }
    }
  });
  sendBtn.addEventListener("click", function () {
    var val = chatInput.value.trim();
    if (val) { sendMessage(val); chatInput.value = ""; chatInput.style.height = "auto"; }
  });

  async function sendMessage(text) {
    if (!project.id) return;
    messages.push({ role: "user", content: text });
    renderMessages();
    showTyping();
    updateWatermark(chatWatermark, "");
    sendBtn.disabled = true;

    try {
      var data = await api("/chat/" + project.id, { method: "POST", body: { message: text } });
      hideTyping();
      messages.push({ role: "assistant", content: data.reply });
      renderMessages();
    } catch (err) {
      console.error("Chat error:", err);
      hideTyping();
      messages.push({ role: "assistant", content: err.message || "Something went wrong reaching the model. Try again." });
      renderMessages();
    } finally {
      sendBtn.disabled = false;
    }
  }

  // ---------- App entry ----------
  async function enterApp() {
    authEl.classList.add("leaving");

    var projectsData = await api("/projects");
    var projects = projectsData.projects || [];
    var chosen;
    if (projects.length) {
      chosen = projects[0];
    } else {
      var created = await api("/projects", { method: "POST", body: { name: "My first project" } });
      chosen = created.project;
    }
    project = chosen;

    var msgData = await api("/projects/" + project.id + "/messages");
    messages = (msgData.messages || []).map(function (m) { return { role: m.role, content: m.content }; });

    setTimeout(function () {
      authEl.style.display = "none";
      appEl.classList.add("active");
      renderProject();
      renderMessages();
      if (messages.length === 0) {
        heroEl.style.display = "flex";
      } else {
        heroEl.style.display = "none";
      }
    }, 650);
  }

  // ---------- Init ----------
  (async function init() {
    if (!token) return; // stay on auth screen
    try {
      await enterApp();
    } catch (err) {
      console.error("Session restore failed:", err);
      localStorage.removeItem("forge_token");
      token = null;
    }
  })();
})();
