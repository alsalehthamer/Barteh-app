const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const RoomManager = require('./roomManager');

const app = express();
app.use(express.static(path.join(__dirname, '../public')));
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' }, maxHttpBufferSize: 1e6 });
const rooms = new RoomManager(io);

io.on('connection', (socket) => {
  socket.on('create_room', (d) => rooms.createRoom(socket, d));
  socket.on('join_room', (d) => rooms.joinRoom(socket, d));
  socket.on('switch_seat', (d) => rooms.switchSeat(socket, d));
  socket.on('toggle_show_eaten', (d) => rooms.toggleShowEatenCards(socket, d));
  socket.on('toggle_doubling_vote', (d) => rooms.toggleDoublingVote(socket, d));
  socket.on('set_bot_difficulty', (d) => rooms.setBotDifficulty(socket, d));
  socket.on('set_game_speed', (d) => rooms.setGameSpeed(socket, d));
  socket.on('reclaim_seat', (d) => rooms.reclaimSeat(socket, d));
  socket.on('start_with_bots', (d) => rooms.startWithBots(socket, d));
  socket.on('rematch_room', (d) => rooms.rematchRoom(socket, d));
  socket.on('leave_room', (d) => rooms.leaveRoom(socket, d));
  socket.on('game_action', (d) => rooms.handleGameAction(socket, d));
  socket.on('send_chat', (d) => rooms.handleChat(socket, d));
  socket.on('voice_note', (d) => rooms.handleVoiceNote(socket, d));
  socket.on('disconnect', () => rooms.handleDisconnect(socket));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Barteh v13.0 Pro running on port ${PORT}`));
