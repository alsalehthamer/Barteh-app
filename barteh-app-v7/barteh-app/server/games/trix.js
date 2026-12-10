const BotBrain = require('./botBrain');
const SUITS = ['♠', '♥', '♣', '♦'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

class TrixEngine {
  constructor(onUpdate) {
    this.onUpdate = onUpdate;
    this.scores = [0, 0, 0, 0];
    this.kingdomOwner = 0;
    this.usedContracts = [[], [], [], []];
    this.winner = null;
    this.resolving = false;
    this.startNewContractRound();
  }

  startNewContractRound() {
    this.phase = 'CHOOSE_CONTRACT';
    this.currentContract = null;
    this.hands = [[], [], [], []];
    this.trick = [];
    this.lastTrick = null;
    this.leadSuit = null;
    this.trixTable = { '♠': [], '♥': [], '♣': [], '♦': [] };
    this.trixFinishOrder = [];
    this.lastRoundSummary = '';
    this.roundBreakdown = null;
    this.roundStartScores = [...this.scores];
    this.lastEvent = null;
    this.resolving = false;
    this.dealCards();
    this.turn = this.kingdomOwner;
  }

  dealCards() {
    const deck = [];
    for (const s of SUITS) {
      for (let i = 0; i < RANKS.length; i++) deck.push({ s, r: RANKS[i], v: i, id: `${RANKS[i]}${s}` });
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const suitOrder = { '♠': 0, '♥': 1, '♣': 2, '♦': 3 };
    for (let p = 0; p < 4; p++) {
      this.hands[p] = deck.slice(p * 13, (p + 1) * 13).sort((a, b) => suitOrder[a.s] - suitOrder[b.s] || b.v - a.v);
    }
  }

  getActiveSeat() {
    if (this.resolving || this.phase === 'ROUND_END' || this.phase === 'GAME_OVER') return -1;
    return this.phase === 'CHOOSE_CONTRACT' ? this.kingdomOwner : this.turn;
  }

  handleAction(seat, action) {
    if (this.phase === 'GAME_OVER' || this.resolving) return;

    if (action.type === 'CHOOSE_CONTRACT' && this.phase === 'CHOOSE_CONTRACT' && seat === this.kingdomOwner) {
      const valid = ['king', 'queens', 'diamonds', 'collections', 'trix'];
      if (!valid.includes(action.contract) || this.usedContracts[seat].includes(action.contract)) return;
      this.currentContract = action.contract;
      this.usedContracts[seat].push(action.contract);
      this.phase = 'PLAYING';
      this.turn = this.kingdomOwner;
      this.lastEvent = { type: 'contract', seat, detail: action.contract };
      this.onUpdate();
      return;
    }

    if (action.type === 'PASS_TRIX' && this.phase === 'PLAYING' && this.currentContract === 'trix' && seat === this.turn) {
      const hasLegal = this.hands[seat].some(c => this.isTrixLegal(c));
      if (!hasLegal) {
        this.lastEvent = { type: 'pass', seat, detail: '' };
        this.advanceTrixTurn();
        this.onUpdate();
      }
      return;
    }

    if (action.type === 'PLAY_CARD' && this.phase === 'PLAYING' && seat === this.turn) {
      const hand = this.hands[seat];
      const idx = hand.findIndex(c => c.id === action.cardId);
      if (idx === -1) return;
      const card = hand[idx];

      if (this.currentContract === 'trix') {
        if (!this.isTrixLegal(card)) return;
        hand.splice(idx, 1);
        this.trixTable[card.s].push(card.v);
        this.trixTable[card.s].sort((a, b) => a - b);
        this.lastEvent = { type: 'card', seat, detail: card.id };
        if (hand.length === 0 && !this.trixFinishOrder.includes(seat)) {
          this.trixFinishOrder.push(seat);
          const bonus = [200, 150, 100, 50][this.trixFinishOrder.length - 1];
          this.scores[seat] += bonus;
        }
        if (this.trixFinishOrder.length === 4) {
          this.finishContract('🏆 انتهى طلب التريكس وتم توزيع النقاط (+200/+150/+100/+50)!');
        } else {
          this.advanceTrixTurn();
        }
        this.onUpdate();
        return;
      }

      if (!this.isTrickLegal(seat, card)) return;
      hand.splice(idx, 1);
      if (this.trick.length === 0) this.leadSuit = card.s;
      this.trick.push({ seat, card });
      this.lastEvent = { type: 'card', seat, detail: card.id };

      if (this.trick.length === 4) {
        this.resolveTrick();
      } else {
        this.turn = (this.turn + 1) % 4;
      }
      this.onUpdate();
      return;
    }

    if (action.type === 'NEXT_ROUND' && this.phase === 'ROUND_END') {
      if (this.usedContracts[this.kingdomOwner].length >= 5) {
        this.kingdomOwner++;
      }
      if (this.kingdomOwner >= 4) {
        this.phase = 'GAME_OVER';
        const maxScore = Math.max(...this.scores);
        this.winner = `مقعد ${this.scores.indexOf(maxScore) + 1} (${maxScore} نقطة)`;
      } else {
        this.startNewContractRound();
      }
      this.onUpdate();
    }
  }

  isTrixLegal(card) {
    const arr = this.trixTable[card.s];
    if (card.v === 9) return true; // الجاك (J)
    if (arr.length === 0) return false;
    return card.v === arr[0] - 1 || card.v === arr[arr.length - 1] + 1;
  }

  advanceTrixTurn() {
    let next = (this.turn + 1) % 4;
    let tries = 0;
    while (this.hands[next].length === 0 && tries < 4) {
      next = (next + 1) % 4;
      tries++;
    }
    this.turn = next;
  }

  isTrickLegal(seat, card) {
    if (!this.leadSuit) return true;
    const hasLead = this.hands[seat].some(c => c.s === this.leadSuit);
    return !hasLead || card.s === this.leadSuit;
  }

  resolveTrick() {
    this.resolving = true;
    let best = this.trick[0];
    for (let i = 1; i < 4; i++) {
      if (this.trick[i].card.s === this.leadSuit && this.trick[i].card.v > best.card.v) {
        best = this.trick[i];
      }
    }
    const winnerSeat = best.seat;
    const cards = this.trick.map(t => t.card);
    if (this.currentContract === 'collections') this.scores[winnerSeat] -= 15;
    if (this.currentContract === 'diamonds') this.scores[winnerSeat] -= cards.filter(c => c.s === '♦').length * 10;
    if (this.currentContract === 'queens') this.scores[winnerSeat] -= cards.filter(c => c.r === 'Q').length * 25;
    if (this.currentContract === 'king' && cards.some(c => c.r === 'K' && c.s === '♥')) {
      this.scores[winnerSeat] -= 75;
    }

    this.lastTrick = { cards: [...this.trick], winnerSeat };
    this.turn = winnerSeat;
    setTimeout(() => {
      this.trick = [];
      this.leadSuit = null;
      this.resolving = false;
      this.lastEvent = { type: 'trick_win', seat: winnerSeat, detail: '' };
      if (this.hands[0].length === 0) {
        this.finishContract('✅ انتهى الطلب وتم تحديث جدول النقاط!');
      }
      this.onUpdate();
    }, 1050);
  }

  finishContract(msg) {
    this.lastRoundSummary = msg;
    const rows = [];
    for (let i = 0; i < 4; i++) {
      const start = this.roundStartScores ? this.roundStartScores[i] : 0;
      rows.push({
        type: 'player',
        seat: i,
        target: null,
        won: null,
        delta: this.scores[i] - start,
        total: this.scores[i]
      });
    }
    this.roundBreakdown = rows.sort((a, b) => b.total - a.total);
    this.phase = 'ROUND_END';
  }

  playBotTurn(seat, personality = null) {
    if (this.resolving) return;
    const p = personality || BotBrain.getPersonality(seat);

    if (this.phase === 'CHOOSE_CONTRACT' && seat === this.kingdomOwner) {
      const all = ['trix', 'king', 'queens', 'diamonds', 'collections'];
      const avail = all.filter(c => !this.usedContracts[seat].includes(c));
      if (avail.length) {
        const bestContract = BotBrain.chooseTrixContract(this.hands[seat], avail);
        this.handleAction(seat, { type: 'CHOOSE_CONTRACT', contract: bestContract });
      }
      return;
    }
    if (this.phase === 'PLAYING' && seat === this.turn) {
      if (this.currentContract === 'trix') {
        const legal = this.hands[seat].filter(c => this.isTrixLegal(c));
        if (legal.length) {
          const chosen = BotBrain.chooseTrixCard({
            contract: 'trix', hand: this.hands[seat], legal, trick: [], leadSuit: null, trixTable: this.trixTable, personality: p
          });
          this.handleAction(seat, { type: 'PLAY_CARD', cardId: chosen.id });
        } else {
          this.handleAction(seat, { type: 'PASS_TRIX' });
        }
      } else if (this.trick.length < 4) {
        const legal = this.hands[seat].filter(c => this.isTrickLegal(seat, c));
        if (legal.length) {
          const chosen = BotBrain.chooseTrixCard({
            contract: this.currentContract, hand: this.hands[seat], legal, trick: this.trick, leadSuit: this.leadSuit, trixTable: this.trixTable, personality: p
          });
          this.handleAction(seat, { type: 'PLAY_CARD', cardId: chosen.id });
        }
      }
    }
  }

  getPublicState(seat) {
    const myHand = this.hands[seat] || [];
    let legalCardIds = [];
    if (this.phase === 'PLAYING' && this.turn === seat && !this.resolving) {
      legalCardIds = this.currentContract === 'trix'
        ? myHand.filter(c => this.isTrixLegal(c)).map(c => c.id)
        : myHand.filter(c => this.isTrickLegal(seat, c)).map(c => c.id);
    }

    return {
      game: 'trix',
      phase: this.phase,
      scores: this.scores,
      kingdomOwner: this.kingdomOwner,
      currentContract: this.currentContract,
      usedContracts: this.usedContracts[this.kingdomOwner] || [],
      turn: this.turn,
      activeSeat: this.getActiveSeat(),
      trick: this.trick,
      lastTrick: this.lastTrick,
      trixTable: this.trixTable,
      lastRoundSummary: this.lastRoundSummary,
      roundBreakdown: this.roundBreakdown,
      winner: this.winner,
      lastEvent: this.lastEvent,
      handCounts: this.hands.map(h => h.length),
      myHand,
      legalCardIds
    };
  }
}

module.exports = TrixEngine;
