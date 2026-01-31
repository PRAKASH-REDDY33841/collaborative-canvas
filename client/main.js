const socket = io();

socket.on("connect", () => {
  console.log("✅ Connected to socket server:", socket.id);
});

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");

// Toolbar elements
const brushBtn = document.getElementById("brushBtn");
const eraserBtn = document.getElementById("eraserBtn");
const colorPicker = document.getElementById("colorPicker");
const sizePicker = document.getElementById("sizePicker");
const sizeValue = document.getElementById("sizeValue");

const undoBtn = document.getElementById("undoBtn");
const redoBtn = document.getElementById("redoBtn");
const clearBtn = document.getElementById("clearBtn");

const usersList = document.getElementById("usersList");

// ✅ Cursor overlay elements
const cursorLayer = document.getElementById("cursorLayer");
const cursorElements = {};
let lastCursorSentTime = 0;

// Drawing state
let isDrawing = false;
let tool = "brush";
let brushColor = colorPicker.value;
let brushSize = parseInt(sizePicker.value);

let currentStroke = null;
let strokes = [];

// Remote strokes being streamed
const remoteStrokes = {};

// Default active button
brushBtn.classList.add("active");

// ---------------- UI EVENTS ----------------
brushBtn.addEventListener("click", () => {
  tool = "brush";
  brushBtn.classList.add("active");
  eraserBtn.classList.remove("active");
});

eraserBtn.addEventListener("click", () => {
  tool = "eraser";
  eraserBtn.classList.add("active");
  brushBtn.classList.remove("active");
});

colorPicker.addEventListener("input", (e) => {
  brushColor = e.target.value;
});

sizePicker.addEventListener("input", (e) => {
  brushSize = parseInt(e.target.value);
  sizeValue.textContent = brushSize;
});

undoBtn.addEventListener("click", () => {
  socket.emit("canvas:undo");
});

redoBtn.addEventListener("click", () => {
  socket.emit("canvas:redo");
});

clearBtn.addEventListener("click", () => {
  socket.emit("canvas:clear");
});

// ---------------- USERS LIST ----------------
socket.on("users:update", (users) => {
  usersList.innerHTML = "";
  users.forEach((u) => {
    const li = document.createElement("li");
    li.innerHTML = `<span style="color:${u.color}; font-weight:bold;">●</span> ${u.name}`;
    usersList.appendChild(li);
  });
});

// ---------------- CANVAS HELPERS ----------------
function getCanvasPos(e) {
  const rect = canvas.getBoundingClientRect();

  let clientX, clientY;

  // Touch support
  if (e.touches && e.touches.length > 0) {
    clientX = e.touches[0].clientX;
    clientY = e.touches[0].clientY;
  }
  // Pointer / Mouse support
  else {
    clientX = e.clientX;
    clientY = e.clientY;
  }

  return {
    x: clientX - rect.left,
    y: clientY - rect.top
  };
}

function drawLineSegment(p1, p2, color, size, toolType) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = size;

  // ✅ Eraser draws white (canvas bg color)
  ctx.strokeStyle = toolType === "eraser" ? "#ffffff" : color;

  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.stroke();
}

function drawStroke(stroke) {
  if (!stroke.points || stroke.points.length < 2) return;

  for (let i = 1; i < stroke.points.length; i++) {
    drawLineSegment(
      stroke.points[i - 1],
      stroke.points[i],
      stroke.color,
      stroke.size,
      stroke.tool
    );
  }
}

function rebuildCanvas() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  strokes.forEach(drawStroke);
}

// ---------------- POINTER EVENTS (MOBILE + DESKTOP SUPPORT) ----------------
canvas.addEventListener("pointerdown", (e) => {
  isDrawing = true;

  // ✅ very important for touch + dragging outside canvas
  canvas.setPointerCapture(e.pointerId);

  const pos = getCanvasPos(e);

  currentStroke = {
    id: Date.now() + "-" + Math.random().toString(16).slice(2),
    tool,
    color: brushColor,
    size: brushSize,
    points: [{ x: pos.x, y: pos.y }]
  };

  // ✅ Send start event
  socket.emit("stroke:start", currentStroke);
});

canvas.addEventListener("pointermove", (e) => {
  const pos = getCanvasPos(e);

  // ✅ cursor send even when not drawing (throttle)
  const now = Date.now();
  if (now - lastCursorSentTime > 50) {
    socket.emit("cursor:move", { x: pos.x, y: pos.y });
    lastCursorSentTime = now;
  }

  if (!isDrawing || !currentStroke) return;

  const lastPoint = currentStroke.points[currentStroke.points.length - 1];
  const newPoint = { x: pos.x, y: pos.y };

  // Local draw
  drawLineSegment(
    lastPoint,
    newPoint,
    currentStroke.color,
    currentStroke.size,
    currentStroke.tool
  );

  // Save point locally
  currentStroke.points.push(newPoint);

  // ✅ Send point live to server
  socket.emit("stroke:point", {
    strokeId: currentStroke.id,
    point: newPoint
  });
});

canvas.addEventListener("pointerup", () => {
  if (!currentStroke) return;

  isDrawing = false;

  // Add stroke to local history
  strokes.push(currentStroke);

  // ✅ Send end event
  socket.emit("stroke:end", { strokeId: currentStroke.id });

  currentStroke = null;
});

canvas.addEventListener("pointercancel", () => {
  isDrawing = false;
  currentStroke = null;
});

// ---------------- SOCKET EVENTS (REMOTE USERS) ----------------

// Init history for new join
socket.on("canvas:init", (state) => {
  strokes = state.history || [];
  rebuildCanvas();
});

// Remote user started stroke
socket.on("stroke:start", (stroke) => {
  remoteStrokes[stroke.id] = stroke;
});

// Remote user sent a point
socket.on("stroke:point", ({ strokeId, point }) => {
  const stroke = remoteStrokes[strokeId];
  if (!stroke) return;

  const lastPoint = stroke.points[stroke.points.length - 1];
  stroke.points.push(point);

  // Draw only the last segment
  drawLineSegment(lastPoint, point, stroke.color, stroke.size, stroke.tool);
});

// Remote user ended stroke
socket.on("stroke:end", ({ strokeId }) => {
  const stroke = remoteStrokes[strokeId];
  if (!stroke) return;

  strokes.push(stroke);
  delete remoteStrokes[strokeId];
});

// Global undo/redo/clear updates
socket.on("canvas:updateState", (state) => {
  strokes = state.history || [];
  rebuildCanvas();
});

// ---------------- CURSOR RECEIVE (OTHER USERS) ----------------
socket.on("cursor:update", (data) => {
  if (!cursorLayer) return;

  // Create cursor tag if not exists
  if (!cursorElements[data.id]) {
    const tag = document.createElement("div");
    tag.className = "cursorTag";

    const dot = document.createElement("div");
    dot.className = "cursorDot";
    dot.style.background = data.color;

    const name = document.createElement("span");
    name.textContent = data.name;

    tag.appendChild(dot);
    tag.appendChild(name);

    cursorLayer.appendChild(tag);
    cursorElements[data.id] = tag;
  }

  // Update cursor position
  const el = cursorElements[data.id];
  el.style.left = data.x + "px";
  el.style.top = data.y + "px";
});

// Remove cursor when user disconnects
socket.on("cursor:remove", ({ id }) => {
  const el = cursorElements[id];
  if (el) {
    el.remove();
    delete cursorElements[id];
  }
});
