// -------------------------------------------------------
//  SOCKET.JS  (Client-side)
// -------------------------------------------------------

const chatResponses  = document.querySelector('.chatResponse');
const form  = document.querySelector('.sendMessage');
const response = document.querySelector('#response');
const leaveBtn = document.querySelector('#Leave');
const homeLink = document.querySelector('#homeLink');

const currentRoom = window.roomDetails;
const formData = window.formData;  // username & roomId

// ---------------------------------------------
//  CONNECT TO SERVER WITH QUERY PARAMETERS
// ---------------------------------------------
const socket = io("http://localhost:5000", {
    query: {
        username: formData.username,
        roomId: formData.roomId
    },
    reconnection: false
});

// ---------------------------------------------
//  ON CONNECT
// ---------------------------------------------
socket.on("connect", () => {
    console.log("Connected:", socket.id);

    socket.emit("joinRoom", {
        roomId: formData.roomId,
        username: formData.username
    });
});

// ---------------------------------------------
//  SEND CHAT MESSAGE
// ---------------------------------------------
form.addEventListener('submit', (e) => {
    e.preventDefault();
    const message = response.value.trim();
    if (!message) return;

    socket.emit('messageFromClient', { msg: message });
    response.value = "";
});

// ---------------------------------------------
//  PLAYER JOIN MESSAGE
// ---------------------------------------------
socket.on('playerJoin', (data) => {
    const li = document.createElement('li');
    li.textContent = `${data.msg} has joined the room`;
    chatResponses.appendChild(li);
});

// ---------------------------------------------
//  RECEIVING ROOM CHAT MESSAGE
// ---------------------------------------------
socket.on('messageFromRoom', (data) => {
    const li = document.createElement('li');
    li.textContent = `${data.user} : ${data.msg}`;
    chatResponses.appendChild(li);
});

// ---------------------------------------------
//  MANUAL LEAVE (BUTTON)
// ---------------------------------------------
leaveBtn.addEventListener("click", () => {
    socket.emit("manualDisconnect", formData.roomId);
    socket.disconnect(); // triggers forced redirect
});

if (homeLink) {
    homeLink.addEventListener("click", (e) => {
        e.preventDefault();
        socket.disconnect();
        setTimeout(() => {
            window.location.href = "/";
        }, 100);
    });
}

// ---------------------------------------------
//  FORCED REDIRECT ON DISCONNECT
// ---------------------------------------------
socket.on("disconnect", () => {
    window.location.href = "/";
});

socket.on("redirectToResults", (data) => {
    const encoded = encodeURIComponent(JSON.stringify(data));
    window.location.href = `/results?data=${encoded}`;
});

// ---------------------------------------------
//  FOR GAME.JS — forward game events
// ---------------------------------------------
["updateRoom", "startRound", "timerTick", "turnComplete", "roundOver", "gameOver", "guessResult", "drawStroke", "clearCanvas"].forEach(eventName => {
    socket.on(eventName, (data) => {
        window.dispatchEvent(new CustomEvent(`${eventName}Event`, { detail: data }));
    });
});
