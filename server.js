const express = require('express');
const socketio = require('socket.io');
const session = require('express-session');
const fetch = require('node-fetch');
const app = express();
const cors = require('cors');
const Structure = require('./public/js/gameLogic/roomStructure');
const path = require('path');

app.use(session({
  secret: 'your_secret_key',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 60000 }
}));

app.use(cors());
app.use(express.static(__dirname + '/public'));
app.set('view engine', 'ejs');
app.use(express.urlencoded({ extended: true }));
app.set('views', path.join(__dirname, '/views'));

const PORT = process.env.PORT || 5000;

const expressServer = app.listen(PORT, () =>
  console.log(`Server running on port ${PORT}`)
);
const io = socketio(expressServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const rooms = [];  

const fallbackWords = [
  "telescope", "kayak", "harp", "lantern", "compass", "glider", "sundial", "accordion", "binoculars", "typewriter",
  "microscope", "parachute", "chandelier", "saxophone", "trampoline", "marionette", "paddleboard", "catapult", "zeppelin", "quiver",
  "anvil", "obelisk", "hourglass", "dagger", "furnace", "trombone", "candelabra", "trebuchet", "harpoon", "yo-yo",
  "astrolabe", "crucible", "lodestone", "carousel", "gondola", "pickaxe", "airship", "periscope", "jukebox", "fresco",
  "gimbal", "poppet", "lodger", "scepter", "whirligig"
];


app.get('/', (req, res) => {

  req.session.formData = null;
 
  res.render('lobby.ejs' , {error: null});
});

app.post('/inRoom', (req, res) => {
  const formData = req.body;
  req.session.formData = formData;

  if (formData.createPassword) {
    // CREATE ROOM
    const room = new Structure(formData);
    const roomId = generateRoomId();

    room.roomId = roomId;
    room.hostId = formData.username;
    room.totalRounds = Number(formData.totalRounds) || 3;

    room.players.push({ username: formData.username, score: 0, isDrawing: false });

    if (formData.customWords) {
      const parsedWords = formData.customWords.split(',')
        .map(w => w.trim())
        .filter(Boolean);
      room.customWords = parsedWords;
    }

    rooms.push({ id: rooms.length + 1, data: room });
    req.session.formData.roomId = roomId;
  } else {
    // JOIN ROOM
    const roomId = formData.roomId;
    const pass = formData.roomPassword;
    const roomWrapper = rooms.find(
      r => r.data.roomId === roomId && r.data.roomPassword === pass
    );

    if (roomWrapper) {
      roomWrapper.data.players.push({
        username: formData.username,
        score: 0,
        isDrawing: false
      });
    } else {
      return res.render('lobby.ejs', {
        error: "Invalid room ID or password"
      });
    }
  }

  return res.redirect('/inRoom');
});

app.get('/inRoom', (req, res) => {
  const formData = req.session.formData;

  
  if (!formData || !formData.username || !formData.roomId) {
    return res.redirect('/');
  }

  const room = findRoom(formData.roomId);

 
  if (!room) {
    req.session.formData = null;
    return res.redirect('/');
  }

 
  const isPlayer = room.players.some(p => p.username === formData.username);

  if (!isPlayer) {
    req.session.formData = null;
    return res.redirect('/');
  }

  
  res.render('inRoom', { data: formData, roomDetails: room });
});

app.get("/results", (req, res) => {
  let resultData = {};

  try {
      resultData = JSON.parse(req.query.data);
  } catch (err) {
      console.error("Error parsing results:", err);
  }

  res.render("results.ejs", { 
      winner: resultData.winner,
      players: resultData.players
  });
});

io.on('connection', (socket) => {
  const username = socket.handshake.query.username;
  const roomId = socket.handshake.query.roomId;

  console.log(username + " connected");

  // Join room
  socket.on('joinRoom', (data) => {
    socket.join(data.roomId);
    socket.data.username = data.username;
    socket.data.roomId = data.roomId;

    const roomObj = findRoom(data.roomId);
    io.to(data.roomId).emit("updateRoom", serializeRoom(roomObj));
    io.to(data.roomId).emit("playerJoin", { msg: `${data.username} ` });
  });

  // Host starts game
socket.on("hostStartGame", (roomId) => {
    const room = findRoom(roomId);
    if (!room) return;
    if (socket.data.username !== room.hostId) return;

    room.currentRound = 1;
    room.turnIndex = 0;
    triggerStartRound(room);
  });

  // Start next round
 socket.on("startNextRound", ({ roomId }) => {
    const room = findRoom(roomId);
    if (!room) return;

    room.turnIndex = 0;
    room.currentRound = (room.currentRound || 0) + 1;

    if (room.currentRound > (room.totalRounds || 3)) {
        const winner = room.players.reduce((a,b) => (a.score > b.score ? a : b));
        io.to(roomId).emit("gameOver", { winner });
        return;
    }

    triggerStartRound(room);
});

socket.on("guessWord", ({ roomId, guess }) => {
  const room = findRoom(roomId || socket.data.roomId);
  const username = socket.data.username;
  if (!room || !username) return;
  if (!room.roundActive) return;

  const cleanGuess = (guess || "").trim().toLowerCase();
  if (!cleanGuess) return;

  const answer = (room.currentWord || "").toLowerCase();
  if (!answer) return;

  if (username === room.currentDrawer) return;

  room.guessedPlayers = room.guessedPlayers || [];
  if (room.guessedPlayers.includes(username)) return;

  //  guess
  if (cleanGuess === answer) {
      const player = room.players.find(p => p.username === username);
      if (player) {
          const timeLeft = room.timeLeft || 0;
          const points = Math.max(10, Math.round((timeLeft / 30) * 100));
          player.score += points;
      }

      room.guessedPlayers.push(username);

      io.to(room.roomId).emit("messageFromRoom", {
          user: "SYSTEM",
          msg: `${username} guessed the word!`
      });

     
      const totalNonDrawers = room.players.length - 1;
      if (room.guessedPlayers.length >= totalNonDrawers) {
          finishTurn(room, { reason: "all_guessed" });
      }

  } else {
      socket.emit("guessResult", { correct: false, guess });
  }
});


  socket.on("drawStroke", ({ roomId, start, end, style }) => {
    const room = findRoom(roomId || socket.data.roomId);
    if (!room) return;
    if (room.currentDrawer !== socket.data.username) return;

    const color = (style && style.color) || "#000000";
    const lineWidth = (style && style.lineWidth) || 3;

    const stroke = {
      start,
      end,
      color,
      lineWidth
    };

    io.to(room.roomId).emit("drawStroke", stroke);
  });

  socket.on("clearCanvas", ({ roomId }) => {
    const room = findRoom(roomId || socket.data.roomId);
    if (!room) return;
    if (room.currentDrawer !== socket.data.username) return;

    io.to(room.roomId).emit("clearCanvas");
  });

  // Chat
  socket.on('messageFromClient', (data) => {
    const roomId = socket.data.roomId;
    io.to(roomId).emit('messageFromRoom', { user: socket.data.username, msg: data.msg });
  });

  // Disconnect
  socket.on("disconnect", () => {
    const username = socket.data.username;
    const roomId = socket.data.roomId;
    if (!roomId) return;

    const room = findRoom(roomId);
    if (room) {
      room.players = room.players.filter(p => p.username !== username);
      io.to(roomId).emit("updateRoom", serializeRoom(room));
      io.to(roomId).emit("messageFromRoom", { user: "SYSTEM", msg: `${username} left the room` });
    }
  });
});

/* -------------------- ROUND LOGIC -------------------- */
async function startRound(room) {
  if (!room || !room.players.length) return;

  if (room.timerInterval) {
    clearInterval(room.timerInterval);
    room.timerInterval = null;
  }

  if (room.turnIndex == null || room.turnIndex >= room.players.length) {
    room.turnIndex = 0;
  }

  const drawer = room.players[room.turnIndex];
  if (!drawer) return;

  room.players.forEach((player, idx) => {
    player.isDrawing = idx === room.turnIndex;
  });

  const word = await getRandomWord(room);

  room.currentDrawer = drawer.username;
  room.currentWord = word;
  room.time = 30;
  room.guessedPlayers = [];
  room.roundActive = true;

  io.to(room.roomId).emit("clearCanvas");

  io.to(room.roomId).emit("startRound", {
    currentDrawer: room.currentDrawer,
    word,
    wordHint: word.split("").map(() => "_").join(" "),
    round: room.currentRound,
    turn: (room.turnIndex || 0) + 1,
    totalTurns: room.players.length,
    time: room.time
  });

  let timeLeft = room.time;
  room.timeLeft = timeLeft;
  room.timerInterval = setInterval(() => {
    timeLeft--;
    room.timeLeft = timeLeft;
    io.to(room.roomId).emit("timerTick", timeLeft);

    if (timeLeft <= 0) {
      finishTurn(room, { reason: "time" });
    }
  }, 1000);
}

function triggerStartRound(room, delay = 0) {
  const execute = () => {
    startRound(room).catch(err => {
      console.error("Unable to start round:", err);
      io.to(room.roomId).emit("messageFromRoom", {
        user: "SYSTEM",
        msg: "Encountered an error starting the next turn. Please wait..."
      });
    });
  };

  if (delay && delay > 0) {
    setTimeout(execute, delay);
  } else {
    execute();
  }
}

function getRandomWord(room) {
  const customWords = room && Array.isArray(room.customWords) && room.customWords.length
    ? room.customWords
    : [];
  const pool = [...fallbackWords, ...customWords];
  return pool[Math.floor(Math.random() * pool.length)];
}

function finishTurn(room, { reason, winner }) {
  if (!room) return;

  if (room.timerInterval) {
    clearInterval(room.timerInterval);
    room.timerInterval = null;
  }

  const turnData = {
    word: room.currentWord,
    drawer: room.currentDrawer,
    reason,
    winner,
    updatedScores: room.players,
    round: room.currentRound,
    turn: (room.turnIndex || 0) + 1
  };

  room.roundActive = false;
  io.to(room.roomId).emit("turnComplete", turnData);

  room.turnIndex = (room.turnIndex || 0) + 1;

  if (room.turnIndex < room.players.length) {
    triggerStartRound(room, 1500);
    return;
  }

  io.to(room.roomId).emit("roundOver", {
    round: room.currentRound,
    totalRounds: room.totalRounds,
    updatedScores: room.players
  });

  if (room.currentRound >= room.totalRounds) {
    const winnerPlayer = room.players.reduce((a, b) => (a.score > b.score ? a : b));
    if (room.currentRound >= room.totalRounds) {
    const highestScore = Math.max(...room.players.map(p => p.score));
    const winners = room.players.filter(p => p.score === highestScore);

   io.to(room.roomId).emit("redirectToResults", {
    winner: winners[0],         
    players: room.players,       
    roomId: room.roomId
});
    return;
    }
  }

  room.currentRound += 1;
  room.turnIndex = 0;
  triggerStartRound(room, 2000);
}


function generateRoomId() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function findRoom(roomId) {
  const idStr = String(roomId);
  const wrapper = rooms.find(r => String(r.data.roomId) === idStr);
  if (!wrapper) return null;
  return wrapper.data;
}

function serializeRoom(room) {
  if (!room) return null;
  return {
    roomId: room.roomId,
    roomName: room.roomName,
    hostId: room.hostId,
    totalRounds: room.totalRounds,
    currentRound: room.currentRound,
    currentDrawer: room.currentDrawer,
    players: room.players,
    turnIndex: room.turnIndex,
    customWords: room.customWords || []
  };
}
