const fs = require("fs");
const path = require("path");

const SAVE_FILE = path.join(__dirname, "history.json");

let history = [];
let redoStack = [];

// ✅ Load saved history from file when server starts
function loadFromFile() {
  try {
    if (!fs.existsSync(SAVE_FILE)) {
      fs.writeFileSync(SAVE_FILE, JSON.stringify({ history: [], redoStack: [] }, null, 2));
    }

    const raw = fs.readFileSync(SAVE_FILE, "utf-8");
    const data = JSON.parse(raw);

    history = Array.isArray(data.history) ? data.history : [];
    redoStack = Array.isArray(data.redoStack) ? data.redoStack : [];

    console.log("✅ Loaded canvas history from file");
  } catch (err) {
    console.log("❌ Failed to load history.json:", err.message);
    history = [];
    redoStack = [];
  }
}

// ✅ Save current history to file
function saveToFile() {
  try {
    fs.writeFileSync(
      SAVE_FILE,
      JSON.stringify({ history, redoStack }, null, 2),
      "utf-8"
    );
  } catch (err) {
    console.log("❌ Failed to save history.json:", err.message);
  }
}

// Run load once when module imports
loadFromFile();

function addStroke(stroke) {
  history.push(stroke);
  redoStack = [];
  saveToFile();
}

function addPointToStroke(strokeId, point) {
  const stroke = history.find((s) => s.id === strokeId);
  if (!stroke) return;

  stroke.points.push(point);
  saveToFile();
}

function undo() {
  if (history.length === 0) return;
  redoStack.push(history.pop());
  saveToFile();
}

function redo() {
  if (redoStack.length === 0) return;
  history.push(redoStack.pop());
  saveToFile();
}

function clear() {
  history = [];
  redoStack = [];
  saveToFile();
}

function getState() {
  return {
    history,
    redoStackCount: redoStack.length
  };
}

module.exports = {
  addStroke,
  addPointToStroke,
  undo,
  redo,
  clear,
  getState
};
