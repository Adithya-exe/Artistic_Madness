
let room = window.roomDetails;
const myName = window.formData.username;
const canvas = document.querySelector("#drawCanvas");
const ctx = canvas ? canvas.getContext("2d") : null;
const drawerHeading = document.querySelector("#drawerHeading");
const drawerSubtext = document.querySelector("#drawerSubtext");
const wordDisplay = document.querySelector("#wordDisplay");
const guessForm = document.querySelector("#guessForm");
const guessInput = document.querySelector("#guessInput");
const clearCanvasBtn = document.querySelector("#clearCanvasBtn");
let isDrawing = false;
let lastPoint = null;
const brush = {
    color: "#000000",
    lineWidth: 3
};





window.addEventListener("updateRoomEvent", (e) => {
    room = e.detail;
    renderRoomState();
});

window.addEventListener("startRoundEvent", (e) => {
    const data = e.detail;
    room.currentDrawer = data.currentDrawer;
    room.currentWord = data.word;
    room.wordHint = data.wordHint;
    room.currentRound = data.round;
    room.currentTurn = data.turn;
    room.totalTurns = data.totalTurns;
    room.time = data.time;

    updateTimerUI(room.time);
    renderRoomState();
    renderRoundUI();
});

window.addEventListener("timerTickEvent", (e) => {
    updateTimerUI(e.detail);
});

window.addEventListener("turnCompleteEvent", (e) => {
    const data = e.detail;
    room.players = data.updatedScores;
    renderRoomState();
    alert(`${data.drawer}'s turn ended. Word was: ${data.word}`);
});

window.addEventListener("roundOverEvent", (e) => {
    const data = e.detail;
    room.players = data.updatedScores;
    room.currentRound = data.round;
    room.currentTurn = 0;
    renderRoomState();
    alert(`Round ${data.round} complete!`);
});

window.addEventListener("gameOverEvent", (e) => {
    alert(`Game Over! Winner is: ${e.detail.winner.username}`);
    window.location.href = "/";
});

window.addEventListener("guessResultEvent", (e) => {
    if (!e.detail.correct) {
        alert("Not quite! Try again.");
    }
});

window.addEventListener("drawStrokeEvent", (e) => {
    const { start, end, color, lineWidth } = e.detail;
    drawLine(start, end, { color, lineWidth });
});

window.addEventListener("clearCanvasEvent", () => {
    clearCanvasSurface();
});

if (guessForm && guessInput) {
    guessForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const guess = guessInput.value.trim();
        if (!guess) return;
        socket.emit("guessWord", {
            roomId: room.roomId,
            guess
        });
        guessInput.value = "";
    });
}

if (clearCanvasBtn) {
    clearCanvasBtn.addEventListener("click", () => {
        if (room.currentDrawer !== myName) return;
        socket.emit("clearCanvas", { roomId: room.roomId });
        clearCanvasSurface();
    });
}


function renderRoomState() {
    document.querySelector("#roomId").innerText = room.roomId;
    document.querySelector("#roundDisplay").innerText =
        `Round: ${room.currentRound || 1} / ${room.totalRounds || 3}`;

    const playersDiv = document.querySelector("#playersList");
    playersDiv.innerHTML = "";
    room.players.forEach(p => {
        if (!p || !p.username) return;

        const el = document.createElement("div");
        el.classList.add("playerBox");
        if (p.username === room.currentDrawer) el.classList.add("drawer");
        el.innerHTML = `<span>${p.username}</span><span>${p.score} pts</span>`;
        playersDiv.appendChild(el);
    });

    
    const hostControls = document.querySelector("#hostControls");
    hostControls.innerHTML = "";

    if (room.hostId === myName) {
        const btn = document.createElement("button");
        btn.innerText = "Start Game";
        btn.id = "startGameBtn";
        hostControls.appendChild(btn);

        btn.addEventListener("click", () => {
            socket.emit("hostStartGame", room.roomId);
            btn.disabled = true;
        });
    }
}


function renderRoundUI() {
    const isDrawer = room.currentDrawer === myName;
    if (drawerHeading) {
        drawerHeading.innerText = isDrawer
            ? "You are drawing"
            : `${room.currentDrawer || "Waiting"} is drawing`;
    }
    if (drawerSubtext) {
        drawerSubtext.innerText = isDrawer
            ? "Use the canvas to illustrate the word."
            : "Watch the canvas and submit your guess below.";
    }
    document.querySelector("#guessUI").style.display = isDrawer ? "none" : "block";
    setCanvasInteractivity(isDrawer);
    if (clearCanvasBtn) clearCanvasBtn.disabled = !isDrawer;

    if (wordDisplay) {
        wordDisplay.innerText = isDrawer ? room.currentWord : room.wordHint;
    }
}

// ==================================================
//  TIMER DISPLAY
// ==================================================
function updateTimerUI(time) {
    document.querySelector("#timer").innerText = `Time: ${time}`;
}

// ==================================================
//  CANVAS DRAWING LOGIC
// ==================================================
if (canvas) {
    canvas.addEventListener("mousedown", handlePointerDown);
    canvas.addEventListener("mousemove", handlePointerMove);
    canvas.addEventListener("mouseleave", handlePointerUp);
    window.addEventListener("mouseup", handlePointerUp);

    canvas.addEventListener("touchstart", handlePointerDown, { passive: false });
    canvas.addEventListener("touchmove", handlePointerMove, { passive: false });
    window.addEventListener("touchend", handlePointerUp);
    window.addEventListener("touchcancel", handlePointerUp);
}

function handlePointerDown(event) {
    if (!isCurrentDrawer()) return;
    const point = getCanvasPoint(event);
    if (!point) return;
    event.preventDefault();
    isDrawing = true;
    lastPoint = point;
}

function handlePointerMove(event) {
    if (!isDrawing || !isCurrentDrawer()) return;
    const point = getCanvasPoint(event);
    if (!point || !lastPoint) return;
    event.preventDefault();
    drawLine(lastPoint, point, { emit: true });
    lastPoint = point;
}

function handlePointerUp(event) {
    if (!isDrawing) return;
    if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
    }
    isDrawing = false;
    lastPoint = null;
}

function getCanvasPoint(event) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const source = event.touches ? event.touches[0] : event;
    if (!source) return null;
    return {
        x: source.clientX - rect.left,
        y: source.clientY - rect.top
    };
}

function drawLine(start, end, options = {}) {
    if (!ctx) return;
    const color = options.color || brush.color;
    const lineWidth = options.lineWidth || brush.lineWidth;

    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    if (options.emit) {
        socket.emit("drawStroke", {
            roomId: room.roomId,
            start,
            end,
            style: { color, lineWidth }
        });
    }
}

function clearCanvasSurface() {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function setCanvasInteractivity(isDrawer) {
    if (!canvas) return;
    canvas.classList.toggle("disabled", !isDrawer);
    canvas.style.pointerEvents = isDrawer ? "auto" : "none";
}

function isCurrentDrawer() {
    return room.currentDrawer === myName;
}
