const GAMES = require('./games/registry');
const QUICK_CHATS = ['كفو 👏', 'دقّة صح 👊', 'لا تطوّل ⏳', 'راح الكبوت 🔥', 'حظ أوفر 😅', 'ممتاز 🎯'];
const BOT_NAMES = ['أبو شاكر 🤖', 'جيميني 🤖', 'أبو العبد 🤖', 'أبو سمرة 🤖'];

class RoomManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map();
  }

  createRoom(socket, { gameId, playerName, isPrivate }) {
    if (!GAMES[gameId]) return socket.emit('error_msg', 'اللعبة غير موجودة');
    const code = Math.random().toString(36).substring(2, 7).toUpperCase();
    const room = {
      code,
      gameId,
      isPrivate: !!isPrivate,
      started: false,
      engine: null,
      seats: [
        { socketId: socket.id, name: (playerName || 'لاعب').slice(0, 16), isBot: false, connected: true },
        null, null, null
      ]
    };
    this.rooms.set(code, room);
    socket.join(code);
    this.broadcastState(room);
  }

  joinRoom(socket, { code, playerName }) {
    const room = this.rooms.get(String(code || '').trim().toUpperCase());
    if (!room) return socket.emit('error_msg', 'رمز الغرفة غير صحيح أو انتهت الجلسة');
    const idx = room.seats.findIndex(s => s === null || s.isBot);
    if (idx === -1) return socket.emit('error_msg', 'الغرفة ممتلئة');

    room.seats[idx] = { socketId: socket.id, name: (playerName || 'لاعب').slice(0, 16), isBot: false, connected: true };
    socket.join(room.code);
    this.io.to(room.code).emit('chat_msg', { sender: 'النظام', text: `انضم ${room.seats[idx].name} إلى الطاولة.` });
    this.broadcastState(room);
  }

  startWithBots(socket, { code }) {
    const room = this.rooms.get(code);
    if (!room || room.started) return;
    for (let i = 0; i < 4; i++) {
      if (!room.seats[i]) {
        room.seats[i] = { socketId: null, name: BOT_NAMES[i], isBot: true, connected: true };
      }
    }
    room.started = true;
    room.engine = GAMES[room.gameId].create(() => {
      this.broadcastState(room);
      this.scheduleBotIfNeeded(room);
    });
    this.broadcastState(room);
    this.scheduleBotIfNeeded(room);
  }

  handleGameAction(socket, { code, action }) {
    const room = this.rooms.get(code);
    if (!room || !room.started || !room.engine) return;
    const seat = room.seats.findIndex(s => s && s.socketId === socket.id);
    if (seat === -1) return;
    room.engine.handleAction(seat, action);
  }

  scheduleBotIfNeeded(room) {
    if (!room.started || !room.engine) return;
    const st = room.engine.getPublicState(0);
    if (st.phase === 'ROUND_END' || st.phase === 'GAME_OVER') return;
    const activeSeat = st.phase === 'DEAL_CHOICE' ? st.requester : st.turn;
    const occupant = room.seats[activeSeat];
    if (occupant && occupant.isBot) {
      setTimeout(() => {
        if (room.engine && room.seats[activeSeat] && room.seats[activeSeat].isBot) {
          room.engine.playBotTurn(activeSeat);
        }
      }, 900);
    }
  }

  handleChat(socket, { code, text, quickIndex }) {
    const room = this.rooms.get(code);
    if (!room) return;
    const seat = room.seats.find(s => s && s.socketId === socket.id);
    if (!seat) return;
    const msg = quickIndex !== undefined
      ? QUICK_CHATS[quickIndex]
      : (room.isPrivate ? String(text || '').trim().slice(0, 120) : null);
    if (msg) this.io.to(code).emit('chat_msg', { sender: seat.name, text: msg });
  }

  // ميزة اضغط وتحدث (رسائل صوتية قصيرة)
  handleVoiceNote(socket, { code, audioBase64, mimeType }) {
    const room = this.rooms.get(code);
    if (!room || !audioBase64) return;
    if (audioBase64.length > 450000) return; // حماية للحجم الأقصى (~6 ثوانٍ)
    const idx = room.seats.findIndex(s => s && s.socketId === socket.id);
    if (idx === -1) return;
    this.io.to(code).emit('voice_note', {
      sender: room.seats[idx].name,
      seatIndex: idx,
      audioBase64,
      mimeType: mimeType || 'audio/webm'
    });
  }

  handleDisconnect(socket) {
    for (const room of this.rooms.values()) {
      const idx = room.seats.findIndex(s => s && s.socketId === socket.id);
      if (idx !== -1) {
        room.seats[idx].connected = false;
        this.io.to(room.code).emit('chat_msg', {
          sender: 'النظام',
          text: `انقطع اتصال ${room.seats[idx].name}، سيستلم البوت خلال 30 ثانية.`
        });
        setTimeout(() => {
          if (room.seats[idx] && !room.seats[idx].connected) {
            room.seats[idx].isBot = true;
            this.broadcastState(room);
            this.scheduleBotIfNeeded(room);
          }
        }, 30000);
      }
    }
  }

  broadcastState(room) {
    room.seats.forEach((seat, i) => {
      if (seat && seat.connected && !seat.isBot && seat.socketId) {
        this.io.to(seat.socketId).emit('room_state', {
          code: room.code,
          gameId: room.gameId,
          gameName: GAMES[room.gameId].name,
          isPrivate: room.isPrivate,
          started: room.started,
          seats: room.seats.map(s => s ? { name: s.name, isBot: s.isBot } : null),
          mySeat: i,
          quickChats: QUICK_CHATS,
          gameState: room.engine ? room.engine.getPublicState(i) : null
        });
      }
    });
  }
}

module.exports = RoomManager;
