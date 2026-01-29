const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const drawingState = require("./drawing-state");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "../client")));

// Online Users
const users = {};
const colors = ["#ff0000", "#00aa00", "#0000ff", "#ff00ff", "#ffaa00", "#00ffff"];

function getRandomColor() {
  return colors[Math.floor(Math.random() * colors.length)];
}

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // Add user
  users[socket.id] = {
    id: socket.id,
    name: "User-" + socket.id.slice(0, 4),
    color: getRandomColor()
  };

  // Send updated users list
  io.emit("users:update", Object.values(users));

  // Send canvas history to the new user
  socket.emit("canvas:init", drawingState.getState());

  // ✅ Cursor position broadcast
  socket.on("cursor:move", ({ x, y }) => {
    const user = users[socket.id];
    if (!user) return;

    socket.broadcast.emit("cursor:update", {
      id: socket.id,
      name: user.name,
      color: user.color,
      x,
      y
    });
  });

  // ✅ Live streaming stroke (start)
  socket.on("stroke:start", (stroke) => {
    drawingState.addStroke(stroke);
    socket.broadcast.emit("stroke:start", stroke);
  });

  // ✅ Live streaming points
  socket.on("stroke:point", ({ strokeId, point }) => {
    drawingState.addPointToStroke(strokeId, point);
    socket.broadcast.emit("stroke:point", { strokeId, point });
  });

  // ✅ Stroke end (finish)
  socket.on("stroke:end", ({ strokeId }) => {
    socket.broadcast.emit("stroke:end", { strokeId });
  });

  // ✅ Undo globally
  socket.on("canvas:undo", () => {
    drawingState.undo();
    io.emit("canvas:updateState", drawingState.getState());
  });

  // ✅ Redo globally
  socket.on("canvas:redo", () => {
    drawingState.redo();
    io.emit("canvas:updateState", drawingState.getState());
  });

  // ✅ Clear globally
  socket.on("canvas:clear", () => {
    drawingState.clear();
    io.emit("canvas:updateState", drawingState.getState());
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);

    delete users[socket.id];

    // Update online users list
    io.emit("users:update", Object.values(users));

    // Remove cursor indicator for disconnected user
    io.emit("cursor:remove", { id: socket.id });
  });
});

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
