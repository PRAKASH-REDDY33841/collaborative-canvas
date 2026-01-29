# ARCHITECTURE - Real-Time Collaborative Drawing Canvas

This document explains how the collaborative drawing application is designed, how real-time synchronization works, and how global undo/redo and conflict resolution are handled.

---

## ✅ 1) System Overview

The system has two major parts:

### Frontend (Client)
- Built using **HTML + CSS + JavaScript**
- Uses **Canvas API** for drawing
- Uses **Socket.io client** for real-time communication
- Shows:
  - Brush/Eraser tools
  - Color + Stroke width controls
  - Online users list
  - Cursor indicators for other users

### Backend (Server)
- Built using **Node.js + Express**
- Uses **Socket.io server** for WebSocket events
- Maintains:
  - Online users state (name + color)
  - Global stroke history
  - Redo stack
- Saves canvas to file `server/history.json` (persistence)

---

## ✅ 2) Data Model (Stroke Structure)

The canvas is represented as a list of **strokes** (operations).  
Each stroke contains:

```json
{
  "id": "stroke-id",
  "tool": "brush",
  "color": "#000000",
  "size": 5,
  "points": [
    { "x": 10, "y": 20 },
    { "x": 15, "y": 25 }
  ]
}
