// ===============================================
//  Profesionálny Socket.IO server pre šach
//  Autor: Tinko (2025)
// ===============================================

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

// -----------------------------------------------
//  Server setup
// -----------------------------------------------
const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  pingInterval: 25000,   // heartbeat ping
  pingTimeout: 60000     // timeout pre neaktívnych klientov
});

// -----------------------------------------------
//  Aktívne miestnosti (room → hráči)
// -----------------------------------------------
const rooms = {}; // { roomId: [socketId1, socketId2] }

// -----------------------------------------------
//  Pomocné funkcie
// -----------------------------------------------
function addPlayerToRoom(room, socketId) {
  if (!rooms[room]) rooms[room] = [];
  if (!rooms[room].includes(socketId)) rooms[room].push(socketId);
}

function removePlayerFromRoom(room, socketId) {
  if (!rooms[room]) return;
  rooms[room] = rooms[room].filter(id => id !== socketId);
  if (rooms[room].length === 0) delete rooms[room];
}

function getOpponent(room, socketId) {
  if (!rooms[room]) return null;
  return rooms[room].find(id => id !== socketId) || null;
}

// -----------------------------------------------
//  Socket.IO logika
// -----------------------------------------------
io.on("connection", socket => {
  console.log(`🔌 Player connected: ${socket.id}`);

  // ---------------------------------------------
  //  Pripojenie do miestnosti
  // ---------------------------------------------
  socket.on("joinRoom", room => {
    if (typeof room !== "string") return;

    // Limit 2 hráči na miestnosť
    if (rooms[room] && rooms[room].length >= 2) {
      socket.emit("roomFull");
      return;
    }

    socket.join(room);
    addPlayerToRoom(room, socket.id);

    console.log(`👤 ${socket.id} joined room ${room}`);
    socket.emit("joinedRoom", room);

    // Ak je v miestnosti 2 hráči → hra môže začať
    if (rooms[room].length === 2) {
      io.to(room).emit("gameStart", {
        white: rooms[room][0],
        black: rooms[room][1]
      });
    }
  });

  // ---------------------------------------------
  //  Prijatie ťahu
  // ---------------------------------------------
  socket.on("move", data => {
    if (!data || !data.room || !data.move) return;

    const opponent = getOpponent(data.room, socket.id);
    if (opponent) {
      io.to(opponent).emit("opponentMove", data.move);
    }
  });

  // ---------------------------------------------
  //  Chat (pripravené do budúcna)
  // ---------------------------------------------
  socket.on("chatMessage", data => {
    if (!data || !data.room || !data.message) return;
    io.to(data.room).emit("chatMessage", {
      from: socket.id,
      message: data.message
    });
  });

  // ---------------------------------------------
  //  Odpojenie hráča
  // ---------------------------------------------
  socket.on("disconnect", () => {
    console.log(`❌ Player disconnected: ${socket.id}`);

    for (const room of Object.keys(rooms)) {
      if (rooms[room].includes(socket.id)) {
        removePlayerFromRoom(room, socket.id);
        io.to(room).emit("playerLeft", socket.id);
      }
    }
  });
});

// -----------------------------------------------
//  Spustenie servera
// -----------------------------------------------
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
