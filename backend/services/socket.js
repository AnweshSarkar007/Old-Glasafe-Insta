const { Server } = require("socket.io");
const cookie = require("cookie");
const jwt = require("jsonwebtoken");
const {
  AUTH_COOKIE_NAME,
  getJwtSecret,
  loadEmployeeById,
  safeUser
} = require("./authCore");

// GlaTask uses authenticated user rooms for live task-change notifications.
// Chat messaging and presence were removed; Socket.IO remains for GlaTask.
let ioRef = null;

function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!process.env.FRONTEND_URL) {
          return callback(null, origin || "*");
        }
        const allowedOrigins = [
          "http://localhost:3000",
          "http://localhost:5000",
          "https://glasafe-ops-2.onrender.com",
          process.env.FRONTEND_URL
        ];
        if (allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error("CORS blocked"));
        }
      },
      credentials: true
    }
  });

  io.use(async (socket, next) => {
    try {
      const cookies = cookie.parse(socket.handshake.headers.cookie || "");
      const token = cookies[AUTH_COOKIE_NAME];
      if (!token) return next(new Error("No authentication token"));

      const decoded = jwt.verify(token, getJwtSecret());
      const employee = await loadEmployeeById(decoded.id);
      if (!employee) return next(new Error("User not found or inactive"));

      socket.data.user = safeUser(employee);
      next();
    } catch (err) {
      next(new Error(`Authentication failed: ${err.message}`));
    }
  });

  io.on("connection", (socket) => {
    socket.join(`user:${socket.data.user.id}`);
  });

  ioRef = io;
  return io;
}

function emitToUser(userId, event, payload) {
  if (!ioRef || !userId) return;
  ioRef.to(`user:${userId}`).emit(event, payload);
}

module.exports = { initSocket, emitToUser };
