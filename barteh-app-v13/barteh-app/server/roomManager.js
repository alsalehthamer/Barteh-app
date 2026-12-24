const BotBrain = require('./games/botBrain');
const GAMES = require('./games/registry');
const QUICK_CHATS = ['كفو 👏', 'دقّة صح 👊', 'لا تطوّل ⏳', 'راح الكبوت 🔥', 'حظ أوفر 😅', 'ممتاز 🎯', 'يا ساتر 😱'];
const TURN_SECONDS = 25;

class RoomManager {
  constructor(io) { this.io = io; this.rooms = new Map(); }

  createRoom(socket, { gameId, playerName, isPrivate, playerId, botDifficulty = 'pro', isTraining = false }) {
    if (!GAMES[gameId]) return socket.emit('error_msg', 'اللعبة غير موجودة');
    const code = Math.random().toString(36).substring(2, 7).toUpperCase();
    const pid = playerId || socket.id;
    const room = {
      code, gameId, isPrivate: !!isPrivate, isTraining: !!isTraining,
      botDifficulty: botDifficulty === 'medium' ? 'medium' : 'pro', speedMode: 'normal',
      showEatenCards: true,
      doublingVotes: new Set(), started: false, engine: null, turnTimer: null, turnDeadline: null,
      seats: [
        { socketId: socket.id, playerId: pid, name: (playerName || 'لاعب').slice(0, 16), isBot: false, connected: true, afkBot: false, consecutiveTimeouts: 0 },
        null, null, null
      ]
    };
    this.rooms.set(code, room);
    socket.join(code);
    if (room.isTraining) this.startWithBots(socket, { code });
    else this.broadcastState(room);
  }

  joinRoom(socket, { code, playerName, playerId }) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const room = this.rooms.get(cleanCode);
    if (!room) return socket.emit('error_msg', 'رمز الغرفة غير صحيح أو انتهت الجلسة');
    if (playerId) {
      const existingIdx = room.seats.findIndex(s => s && s.playerId === playerId);
      if (existingIdx !== -1) {
        room.seats[existingIdx].socketId = socket.id;
        room.seats[existingIdx].connected = true;
        room.seats[existingIdx].isBot = false;
        room.seats[existingIdx].afkBot = false;
        room.seats[existingIdx].consecutiveTimeouts = 0;
        socket.join(room.code);
        this.io.to(room.code).emit('chat_msg', { sender: 'النظام', text: `عاد ${room.seats[existingIdx].name} إلى مقعده.`, seatIndex: -1 });
        this.broadcastState(room); return;
      }
    }
    const idx = room.seats.findIndex(s => s === null || s.isBot);
    if (idx === -1) return socket.emit('error_msg', 'الغرفة ممتلئة');
    room.seats[idx] = {
      socketId: socket.id, playerId: playerId || socket.id, name: (playerName || 'لاعب').slice(0, 16),
      isBot: false, connected: true, afkBot: false, consecutiveTimeouts: 0
    };
    socket.join(room.code);
    this.io.to(room.code).emit('chat_msg', { sender: 'النظام', text: `انضم ${room.seats[idx].name} إلى الطاولة.`, seatIndex: -1 });
    this.broadcastState(room);
  }

  switchSeat(socket, { code, targetSeat }) {
    const room = this.rooms.get(code);
    if (!room || room.started) return;
    const t = Number(targetSeat);
    if (isNaN(t) || t < 0 || t > 3 || room.seats[t] !== null) return;
    const curIdx = room.seats.findIndex(s => s && s.socketId === socket.id);
    if (curIdx === -1 || curIdx === t) return;
    room.seats[t] = room.seats[curIdx];
    room.seats[curIdx] = null;
    this.broadcastState(room);
  }

  toggleShowEatenCards(socket, { code }) {
    const room = this.rooms.get(code);
    if (!room || room.started) return;
    room.showEatenCards = !room.showEatenCards;
    this.broadcastState(room);
  }

  toggleDoublingVote(socket, { code }) {
    const room = this.rooms.get(code);
    if (!room || room.started) return;
    const seat = room.seats.find(s => s && s.socketId === socket.id);
    if (!seat) return;
    if (room.doublingVotes.has(seat.playerId)) room.doublingVotes.delete(seat.playerId);
    else room.doublingVotes.add(seat.playerId);
    this.broadcastState(room);
  }

  setBotDifficulty(socket, { code, difficulty }) {
    const room = this.rooms.get(code);
    if (!room || room.started) return;
    room.botDifficulty = difficulty === 'medium' ? 'medium' : 'pro';
    this.broadcastState(room);
  }

  setGameSpeed(socket, { code, speed }) {
    const room = this.rooms.get(code);
    if (!room) return;
    room.speedMode = speed === 'fast' ? 'fast' : 'normal';
    this.broadcastState(room);
  }

  reclaimSeat(socket, { code }) {
    const room = this.rooms.get(code);
    if (!room || !room.started) return;
    const idx = room.seats.findIndex(s => s && s.socketId === socket.id);
    if (idx === -1) return;
    room.seats[idx].afkBot = false;
    room.seats[idx].consecutiveTimeouts = 0;
    this.io.to(room.code).emit('chat_msg', { sender: 'النظام', text: `🙋 عاد ${room.seats[idx].name} للتحكم بمقعده!`, seatIndex: idx });
    this.resetTurnTimer(room);
    this.broadcastState(room);
  }

  getDoublingStatus(room) {
    const humans = room.seats.filter(s => s && !s.isBot);
    const totalHumans = humans.length;
    const agreedCount = humans.filter(h => room.doublingVotes.has(h.playerId)).length;
    return { totalHumans, agreedCount, enabled: totalHumans > 0 && agreedCount === totalHumans };
  }

  startWithBots(socket, { code }) {
    const room = this.rooms.get(code);
    if (!room || room.started) return;
    for (let i = 0; i < 4; i++) {
      if (!room.seats[i]) {
        const p = BotBrain.getPersonality(i, room.botDifficulty);
        room.seats[i] = { socketId: null, playerId: null, name: `${p.name} ${p.badge}`, botTitle: p.title, personality: p, isBot: true, connected: true, afkBot: false, consecutiveTimeouts: 0 };
      }
    }
    this.launchEngine(room);
  }

  rematchRoom(socket, { code }) {
    const room = this.rooms.get(code);
    if (!room || !room.started) return;
    if (room.turnTimer) { clearTimeout(room.turnTimer); room.turnTimer = null; }
    room.seats.forEach(s => { if (s && !s.isBot) { s.afkBot = false; s.consecutiveTimeouts = 0; } });
    this.io.to(room.code).emit('chat_msg', { sender: 'النظام', text: '🔄 بدأت برتيه جديدة مع نفس المجموعة!', seatIndex: -1 });
    this.launchEngine(room);
  }

  launchEngine(room) {
    room.started = true; room._lastReactedEventSig = null;
    const dbl = this.getDoublingStatus(room);
    room.engine = GAMES[room.gameId].create(() => {
      this.resetTurnTimer(room); this.broadcastState(room); this.scheduleBotIfNeeded(room);
    }, {
      doublingEnabled: dbl.enabled,
      showEatenCards: room.showEatenCards,
      botDifficulty: room.botDifficulty,
      speedMode: room.speedMode,
      isTraining: room.isTraining
    });
    this.resetTurnTimer(room); this.broadcastState(room); this.scheduleBotIfNeeded(room);
  }

  handleGameAction(socket, { code, action }) {
    const room = this.rooms.get(code);
    if (!room || !room.started || !room.engine) return;
    const seat = room.seats.findIndex(s => s && s.socketId === socket.id);
    if (seat === -1) return;
    room.seats[seat].consecutiveTimeouts = 0;
    room.seats[seat].afkBot = false;
    room.engine.handleAction(seat, action);
  }

  resetTurnTimer(room) {
    if (room.turnTimer) { clearTimeout(room.turnTimer); room.turnTimer = null; }
    room.turnDeadline = null;
    if (!room.started || !room.engine || room.isTraining) return;
    const activeSeat = room.engine.getActiveSeat();
    if (activeSeat === -1) return;
    const occupant = room.seats[activeSeat];
    if (occupant && !occupant.isBot && !occupant.afkBot) {
      room.turnDeadline = Date.now() + TURN_SECONDS * 1000;
      room.turnTimer = setTimeout(() => {
        if (room.engine && room.engine.getActiveSeat() === activeSeat) {
          occupant.consecutiveTimeouts = (occupant.consecutiveTimeouts || 0) + 1;
          if (occupant.consecutiveTimeouts >= 2) {
            occupant.afkBot = true;
            this.io.to(room.code).emit('chat_msg', {
              sender: 'النظام',
              text: `🤖 تكرر خمول ${occupant.name} — استلم البوت مؤقتاً حتى يضغط "عدت للعب".`,
              seatIndex: activeSeat
            });
          } else {
            this.io.to(room.code).emit('chat_msg', {
              sender: 'النظام',
              text: `انتهى وقت ${occupant.name} — تم اللعب تلقائياً ⏱️`,
              seatIndex: activeSeat
            });
          }
          room.engine.playBotTurn(activeSeat);
        }
      }, TURN_SECONDS * 1000);
    }
  }

  emitBotReaction(room, seatIdx, eventKey, probability = 0.7) {
    const occ = room.seats[seatIdx];
    if (!occ || !occ.isBot) return;
    const p = occ.personality || BotBrain.getPersonality(seatIdx, room.botDifficulty);
    const phrase = BotBrain.maybePickReaction(p, eventKey, probability);
    if (!phrase) return;
    const sig = `${seatIdx}:${eventKey}:${phrase}`;
    const now = Date.now();
    if (room._lastBotChatSig === sig && (now - (room._lastBotChatTs || 0)) < 15000) return;
    room._lastBotChatSig = sig;
    room._lastBotChatTs = now;
    setTimeout(() => { this.io.to(room.code).emit('chat_msg', { sender: occ.name, text: phrase, seatIndex: seatIdx }); }, 450);
  }

  leaveRoom(socket, { code }) {
    const room = this.rooms.get(code);
    if (!room) return;
    const idx = room.seats.findIndex(s => s && s.socketId === socket.id);
    if (idx === -1) return;
    const oldName = room.seats[idx].name;
    socket.leave(room.code);
    if (!room.started) {
      room.seats[idx] = null;
      this.io.to(room.code).emit('chat_msg', { sender: 'النظام', text: `غادر ${oldName} غرفة الانتظار.`, seatIndex: -1 });
    } else {
      const p = BotBrain.getPersonality(idx, room.botDifficulty);
      room.seats[idx] = {
        socketId: null, playerId: null, name: `${p.name} ${p.badge}`,
        botTitle: p.title, personality: p, isBot: true, connected: true, afkBot: false, consecutiveTimeouts: 0
      };
      this.io.to(room.code).emit('chat_msg', { sender: 'النظام', text: `غادر ${oldName} لطارئ — استلم ${p.name} ${p.badge} مكانه فوراً.`, seatIndex: idx });
    }
    this.broadcastState(room);
    if (room.started) this.scheduleBotIfNeeded(room);
  }

  scheduleBotIfNeeded(room) {
    if (!room.started || !room.engine) return;
    const ev = room.engine.lastEvent;
    const evSig = ev ? `${ev.type}_${ev.seat}_${ev.detail}_${room.engine.round || 0}_${room.engine.trick ? room.engine.trick.length : 0}` : null;
    if (ev && room._lastReactedEventSig !== evSig) {
      room._lastReactedEventSig = evSig;
      if (ev.type === 'daqqa') this.emitBotReaction(room, (ev.seat + 2) % 4, 'daqqaAck', 0.85);
      else if (ev.type === 'king_eaten') { const ob = [0,1,2,3].find(i => i !== ev.seat && room.seats[i] && room.seats[i].isBot); if (ob !== undefined) this.emitBotReaction(room, ob, 'kingEaten', 0.85); }
      else if (ev.type === 'trix_double') this.emitBotReaction(room, ev.seat, 'trixDouble', 0.85);
      else if (ev.type === 'double_broken') { const ob = [(ev.seat+1)%4,(ev.seat+3)%4].find(i => room.seats[i] && room.seats[i].isBot); if (ob !== undefined) this.emitBotReaction(room, ob, 'doubleBroken', 0.80); }
      else if (ev.type === 'kaboot') { const ab = [0,1,2,3].find(i => room.seats[i] && room.seats[i].isBot); if (ab !== undefined) this.emitBotReaction(room, ab, 'kaboot', 0.90); }
      else if (ev.type === 'trick_win' && room.engine.mode === 'team') this.emitBotReaction(room, (ev.seat + 2) % 4, 'partnerWin', 0.16);
    }
    const activeSeat = room.engine.getActiveSeat();
    if (activeSeat === -1) return;
    const occupant = room.seats[activeSeat];
    if (occupant && (occupant.isBot || occupant.afkBot)) {
      const p = occupant.personality || BotBrain.getPersonality(activeSeat, room.botDifficulty);
      let decisionLevel = 'normal';
      const pub = room.engine.getPublicState(activeSeat);
      if (pub.phase === 'PLAYING' && pub.legalCardIds && pub.legalCardIds.length === 1) decisionLevel = 'forced';
      else if (pub.phase === 'BIDDING' || pub.phase === 'RAISE_CHECK' || pub.phase === 'TRUMP' || pub.phase === 'DOUBLING') decisionLevel = 'critical';
      setTimeout(() => {
        if (room.engine && room.engine.getActiveSeat() === activeSeat && room.seats[activeSeat] && (room.seats[activeSeat].isBot || room.seats[activeSeat].afkBot)) {
          room.engine.playBotTurn(activeSeat, p);
        }
      }, BotBrain.getThinkDelay(p, decisionLevel, room.speedMode));
    }
  }

  handleChat(socket, { code, text, quickIndex }) {
    const room = this.rooms.get(code); if (!room) return;
    const idx = room.seats.findIndex(s => s && s.socketId === socket.id); if (idx === -1) return;
    const msg = quickIndex !== undefined ? QUICK_CHATS[quickIndex] : (room.isPrivate ? String(text || '').trim().slice(0, 120) : null);
    if (msg) this.io.to(code).emit('chat_msg', { sender: room.seats[idx].name, text: msg, seatIndex: idx });
  }

  handleVoiceNote(socket, { code, audioBase64, mimeType }) {
    const room = this.rooms.get(code); if (!room || !audioBase64 || audioBase64.length > 450000) return;
    const idx = room.seats.findIndex(s => s && s.socketId === socket.id); if (idx === -1) return;
    this.io.to(code).emit('voice_note', { sender: room.seats[idx].name, seatIndex: idx, audioBase64, mimeType: mimeType || 'audio/webm' });
  }

  handleDisconnect(socket) {
    for (const room of this.rooms.values()) {
      const idx = room.seats.findIndex(s => s && s.socketId === socket.id);
      if (idx !== -1) {
        room.seats[idx].connected = false;
        this.io.to(room.code).emit('chat_msg', { sender: 'النظام', text: `انقطع اتصال ${room.seats[idx].name}، سيستلم البوت خلال 30 ثانية.`, seatIndex: -1 });
        setTimeout(() => {
          if (room.seats[idx] && !room.seats[idx].connected) { room.seats[idx].isBot = true; this.broadcastState(room); this.scheduleBotIfNeeded(room); }
        }, 30000);
      }
    }
  }

  broadcastState(room) {
    const dbl = this.getDoublingStatus(room);
    room.seats.forEach((seat, i) => {
      if (seat && seat.connected && !seat.isBot && seat.socketId) {
        this.io.to(seat.socketId).emit('room_state', {
          code: room.code, gameId: room.gameId, gameName: GAMES[room.gameId].name,
          isPrivate: room.isPrivate, isTraining: room.isTraining, botDifficulty: room.botDifficulty,
          speedMode: room.speedMode, showEatenCards: room.showEatenCards, myAfkBot: !!seat.afkBot,
          doublingStatus: { ...dbl, myVote: room.doublingVotes.has(seat.playerId) },
          started: room.started, turnDeadline: room.turnDeadline, turnSeconds: TURN_SECONDS,
          seats: room.seats.map(s => s ? { name: s.name, isBot: s.isBot, afkBot: !!s.afkBot, botTitle: s.botTitle || '', connected: s.connected } : null),
          mySeat: i, quickChats: QUICK_CHATS, gameState: room.engine ? room.engine.getPublicState(i) : null
        });
      }
    });
  }
}
module.exports = RoomManager;
