class RoomStructure {

    constructor(data) {

        this.roomId = data.roomId || null;

        this.hostId = data.username; 
        this.roomName = `${data.username}'s room`;

        
        this.roomPassword = data.createPassword || data.roomPassword || null;

        this.playerLimit = Number(data.playerLimit) || 8;

        
        this.players = [];      

       
        this.totalRounds = Number(data.totalRounds) || 3;
        this.currentRound = 1;

      
        this.currentDrawer = null;
        this.word = null;
        this.wordHint = null;

        this.roundActive = false;
        this.timeLeft = 60;

       
        this.scores = {}; 

        // rotation index
        this.drawerIndex = 0;
        this.turnIndex = 0;

        // track who has guessed
        this.guessedPlayers = [];
    }


    
    addPlayer(username) {

        
        if (this.players.some(p => p.username === username)) return;

        this.players.push({
            username,
            score: 0,
            isDrawing: false,
        });

        this.scores[username] = 0;
    }


   
    removePlayer(username) {
        this.players = this.players.filter(p => p.username !== username);
        delete this.scores[username];
    }


   
    nextDrawer() {

        if (this.players.length === 0) return null;

        this.players.forEach(p => p.isDrawing = false);

        const drawer = this.players[this.drawerIndex];
        drawer.isDrawing = true;

        this.currentDrawer = drawer.username;

        // move to next drawer
        this.drawerIndex = (this.drawerIndex + 1) % this.players.length;

        return drawer.username;
    }


    /* -------------------------------------
       START NEW ROUND
    -------------------------------------- */
    startRound(word) {
        this.word = word;
        this.wordHint = "_ ".repeat(word.length);
        this.roundActive = true;
        this.timeLeft = 60;
        this.guessedPlayers = [];
    }

}

module.exports = RoomStructure;
