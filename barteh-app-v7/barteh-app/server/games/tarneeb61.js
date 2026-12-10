const BotBrain = require('./botBrain');
const SUITS = ['♠', '♥', '♣', '♦'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

class Tarneeb61Engine {
  constructor(onUpdate) {
    this.onUpdate = onUpdate;
    this.scores = { teamA: 0, teamB: 0 }; // teamA: 0 & 2 | teamB: 1 & 3
    this.dealer = 1;
    this.round = 1;
    this.winner = null;
    this.resolving = false;
    this.memory = new BotBrain.RoundMemory();
    this.learning = new BotBrain.SessionLearning();
    this.resetRound();
  }

  resetRound() {
    this.phase = 'DEAL_CHOICE'; // DEAL_CHOICE | BIDDING | TRUMP | PLAYING | ROUND_END | GAME_OVER
    this.hands = [[], [], [], []];
    this.requester = (this.dealer + 1) % 4;
    this.turn = this.requester;
    this.highestBid = 0;
    this.highestBidder = -1;
    this.passed = [false, false, false, false];
    this.partnerSignals = {};
    this.trump = null;
    this.trick = [];
    this.lastTrick = null; // { cards: [...], winnerSeat }
    this.leadSuit = null;
    this.tricksWon = { teamA: 0, teamB: 0 };
    this.daqqaUsed = [false, false, false, false];
    this.activeDaqqa = null;
    this.lastRoundSummary = '';
    this.roundBreakdown = null;
    this.lastEvent = null;
    this.resolving = false;
    if (this.memory) this.memory.reset();
  }

  createDeck() {
    const deck = [];
    for (const s of SUITS) {
      for (let i = 0; i < RANKS.length; i++) {
        deck.push({ s, r: RANKS[i], v: i, id: `${RANKS[i]}${s}` });
      }
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  sortHand(hand) {
    const suitOrder = { '♠': 0, '♥': 1, '♣': 2, '♦': 3 };
    return hand.sort((a, b) => suitOrder[a.s] - suitOrder[b.s] || b.v - a.v);
  }

  getActiveSeat() {
    if (this.resolving || this.phase === 'ROUND_END' || this.phase === 'GAME_OVER') return -1;
    return this.phase === 'DEAL_CHOICE' ? this.requester : this.turn;
  }

  handleAction(seat, action) {
    if (this.phase === 'GAME_OVER' || this.resolving) return;

    if (action.type === 'DEAL_CHOICE' && this.phase === 'DEAL_CHOICE' && seat === this.requester) {
      this.deal(action.style || 'top');
      this.lastEvent = { type: 'deal', seat, detail: action.style || 'top' };
      this.onUpdate();
      return;
    }

    if (action.type === 'BID' && this.phase === 'BIDDING' && seat === this.turn) {
      const val = Number(action.value);
      if (val === 61 && this.highestBid === 0) {
        this.highestBid = 61;
        this.highestBidder = seat;
        this.partnerSignals[seat] = 'طلب 61!';
        this.phase = 'TRUMP';
        this.turn = seat;
        this.lastEvent = { type: 'bid', seat, detail: '61' };
        this.onUpdate();
        return;
      }
      if (val >= 7 && val <= 13 && val > this.highestBid) {
        this.highestBid = val;
        this.highestBidder = seat;
        this.partnerSignals[seat] = `طلب ${val}`;
        this.lastEvent = { type: 'bid', seat, detail: String(val) };
        if (val === 13) {
          this.phase = 'TRUMP';
          this.turn = seat;
        } else {
          this.advanceBidding();
        }
        this.onUpdate();
      }
      return;
    }

    if (action.type === 'PASS_BID' && this.phase === 'BIDDING' && seat === this.turn) {
      this.passed[seat] = true;
      this.partnerSignals[seat] = action.signal ? `باس (${action.signal})` : 'باس';
      this.lastEvent = { type: 'pass', seat, detail: action.signal || '' };
      this.advanceBidding();
      this.onUpdate();
      return;
    }

    if (action.type === 'CHOOSE_TRUMP' && this.phase === 'TRUMP' && seat === this.highestBidder) {
      if (SUITS.includes(action.suit)) {
        this.trump = action.suit;
        this.phase = 'PLAYING';
        this.turn = this.highestBidder;
        this.partnerSignals = {};
        this.lastEvent = { type: 'trump', seat, detail: action.suit };
        this.onUpdate();
      }
      return;
    }

    if (action.type === 'PLAY_CARD' && this.phase === 'PLAYING' && seat === this.turn) {
      const hand = this.hands[seat];
      const idx = hand.findIndex(c => c.id === action.cardId);
      if (idx === -1) return;
      const card = hand[idx];
      if (!this.isCardLegal(seat, card)) return;

      let isDaqqa = false;
      if (action.daqqa && !this.daqqaUsed[seat]) {
        this.daqqaUsed[seat] = true;
        this.activeDaqqa = { seat, suit: card.s };
        isDaqqa = true;
      }

      hand.splice(idx, 1);
      if (this.trick.length === 0) this.leadSuit = card.s;
      this.trick.push({ seat, card, daqqa: isDaqqa });
      this.lastEvent = { type: isDaqqa ? 'daqqa' : 'card', seat, detail: card.id };

      if (this.trick.length === 4) {
        this.resolveTrick();
      } else {
        this.turn = (this.turn + 1) % 4;
      }
      this.onUpdate();
      return;
    }

    if (action.type === 'NEXT_ROUND' && this.phase === 'ROUND_END') {
      this.dealer = (this.dealer + 1) % 4;
      this.round++;
      this.resetRound();
      this.onUpdate();
    }
  }

  deal(style) {
    const d = this.createDeck();
    const order = [(this.dealer + 1) % 4, (this.dealer + 3) % 4, (this.dealer + 2) % 4, this.dealer];
    let chunks = [d.slice(0, 13), d.slice(13, 26), d.slice(26, 39), d.slice(39, 52)];

    if (style === 'bottom') chunks.reverse();
    else if (style === 'qoloub') chunks = [chunks[1], chunks[2], chunks[0], chunks[3]];
    else if (style === 'fatta') {
      const fOrder = [(this.dealer + 1) % 4, (this.dealer + 2) % 4, (this.dealer + 3) % 4, this.dealer];
      fOrder.forEach((p, i) => (this.hands[p] = this.sortHand(chunks[i])));
      this.phase = 'BIDDING';
      this.turn = this.requester;
      return;
    } else if (style === 'alt') {
      chunks = [[], [], [], []];
      let l = 0, r = 51, t = 0;
      while (l <= r) {
        chunks[t % 4].push(t % 2 === 0 ? d[l++] : d[r--]);
        t++;
      }
    }
    order.forEach((p, i) => (this.hands[p] = this.sortHand(chunks[i])));
    this.phase = 'BIDDING';
    this.turn = this.requester;
  }

  advanceBidding() {
    const active = [0, 1, 2, 3].filter(i => !this.passed[i]);
    if (active.length === 1 && this.highestBidder !== -1) {
      this.phase = 'TRUMP';
      this.turn = this.highestBidder;
      return;
    }
    if (active.length === 0) {
      this.dealer = (this.dealer + 1) % 4;
      this.resetRound();
      return;
    }
    let next = (this.turn + 1) % 4;
    while (this.passed[next]) next = (next + 1) % 4;
    this.turn = next;
  }

  isCardLegal(seat, card) {
    if (!this.leadSuit) return true;
    const hasLead = this.hands[seat].some(c => c.s === this.leadSuit);
    return !hasLead || card.s === this.leadSuit;
  }

  resolveTrick() {
    this.resolving = true;
    let best = this.trick[0];
    for (let i = 1; i < 4; i++) {
      const cur = this.trick[i];
      const curIsTrump = cur.card.s === this.trump;
      const bestIsTrump = best.card.s === this.trump;
      if (curIsTrump && !bestIsTrump) best = cur;
      else if (curIsTrump && bestIsTrump && cur.card.v > best.card.v) best = cur;
      else if (!curIsTrump && !bestIsTrump && cur.card.s === this.leadSuit && cur.card.v > best.card.v) best = cur;
    }
    const winTeam = (best.seat % 2 === 0) ? 'teamA' : 'teamB';
    this.tricksWon[winTeam]++;
    this.lastTrick = { cards: [...this.trick], winnerSeat: best.seat };
    this.turn = best.seat;

    setTimeout(() => {
      this.trick = [];
      this.leadSuit = null;
      this.resolving = false;
      this.lastEvent = { type: 'trick_win', seat: best.seat, detail: '' };
      if (this.hands[0].length === 0) {
        this.finishRound();
      }
      this.onUpdate();
    }, 1150);
  }

  finishRound() {
    const buyerTeam = (this.highestBidder % 2 === 0) ? 'teamA' : 'teamB';
    const oppTeam = buyerTeam === 'teamA' ? 'teamB' : 'teamA';
    const bTricks = this.tricksWon[buyerTeam];
    const oTricks = this.tricksWon[oppTeam];

    let deltaA = 0, deltaB = 0;
    const setDelta = (team, val) => { if (team === 'teamA') deltaA = val; else deltaB = val; };

    if (this.highestBid === 61) {
      const d = bTricks === 13 ? 61 : -61;
      this.scores[buyerTeam] += d;
      setDelta(buyerTeam, d);
      this.lastRoundSummary = bTricks === 13 ? '🔥 نجح طلب 61 (+61 نقطة)!' : '💥 انكسر طلب 61 (-61 نقطة)!';
    } else if (bTricks === 13) {
      this.scores[buyerTeam] += 20;
      setDelta(buyerTeam, 20);
      this.lastRoundSummary = '👑 كبوت كامل! (+20 نقطة للفريق المشتري)';
    } else if (bTricks >= this.highestBid) {
      this.scores[buyerTeam] += bTricks;
      setDelta(buyerTeam, bTricks);
      this.lastRoundSummary = `✅ نجح الشراء (+${bTricks} نقطة للفريق المشتري)`;
    } else {
      this.scores[buyerTeam] -= this.highestBid;
      this.scores[oppTeam] += oTricks;
      setDelta(buyerTeam, -this.highestBid);
      setDelta(oppTeam, oTricks);
      this.lastRoundSummary = `❌ انكسر الشراء (-${this.highestBid} للمشتري و +${oTricks} للخصم)`;
    }

    if (this.learning && this.highestBidder !== -1) {
      this.learning.recordBidOutcome(this.highestBidder, this.highestBid, bTricks, bTricks >= this.highestBid);
    }

    this.roundBreakdown = [
      {
        type: 'team',
        seats: [0, 2],
        target: buyerTeam === 'teamA' ? this.highestBid : null,
        won: this.tricksWon.teamA,
        delta: deltaA,
        total: this.scores.teamA
      },
      {
        type: 'team',
        seats: [1, 3],
        target: buyerTeam === 'teamB' ? this.highestBid : null,
        won: this.tricksWon.teamB,
        delta: deltaB,
        total: this.scores.teamB
      }
    ].sort((a, b) => b.total - a.total);

    if (this.scores.teamA >= 61 || this.scores.teamB >= 61) {
      this.phase = 'GAME_OVER';
      this.winner = this.scores.teamA >= 61 ? 'الفريق الأول (مقعد 1 و 3)' : 'الفريق الثاني (مقعد 2 و 4)';
    } else {
      this.phase = 'ROUND_END';
    }
  }

  playBotTurn(seat, personality = null) {
    if (this.resolving) return;
    const p = personality || BotBrain.getPersonality(seat);

    if (this.phase === 'DEAL_CHOICE' && seat === this.requester) {
      const styles = ['top', 'bottom', 'qoloub', 'fatta', 'alt'];
      this.handleAction(seat, { type: 'DEAL_CHOICE', style: styles[Math.floor(Math.random() * styles.length)] });
      return;
    }
    if (this.phase === 'BIDDING' && seat === this.turn) {
      const hand = this.hands[seat];
      // تقدير أفضل نوع طرنيب ممكن من يد البوت
      let bestEst = 0;
      for (const s of SUITS) {
        const est = BotBrain.evaluateHandTricks(hand, s, p, this.learning, seat);
        if (est > bestEst) bestEst = est;
      }
      // إضافة تقدير منطقي لمساعدة الشريك (~2.5 لطش)
      const teamEst = bestEst + 2.4;
      const minBid = Math.max(7, this.highestBid + 1);
      if (this.highestBid === 0 && teamEst >= 7.0) {
        this.handleAction(seat, { type: 'BID', value: Math.min(10, Math.max(7, Math.round(teamEst))) });
      } else if (minBid <= 11 && teamEst >= minBid + 0.35) {
        this.handleAction(seat, { type: 'BID', value: minBid });
      } else {
        const sig = bestEst >= 4.2 ? 'جيد جداً' : (bestEst >= 2.8 ? 'جيد' : 'سيئ');
        this.handleAction(seat, { type: 'PASS_BID', signal: sig });
      }
      return;
    }
    if (this.phase === 'TRUMP' && seat === this.highestBidder) {
      const hand = this.hands[seat];
      let bestSuit = '♠', bestScore = -1;
      for (const s of SUITS) {
        const sc = BotBrain.evaluateHandTricks(hand, s, p, this.learning, seat);
        if (sc > bestScore) { bestScore = sc; bestSuit = s; }
      }
      this.handleAction(seat, { type: 'CHOOSE_TRUMP', suit: bestSuit });
      return;
    }
    if (this.phase === 'PLAYING' && seat === this.turn && this.trick.length < 4) {
      const legal = this.hands[seat].filter(c => this.isCardLegal(seat, c));
      const partner = (seat + 2) % 4;
      const partnerDaqqaSuit = (this.activeDaqqa && this.activeDaqqa.seat === partner) ? this.activeDaqqa.suit : null;
      const chosen = BotBrain.chooseTrickCard({
        seat,
        hand: this.hands[seat],
        legal,
        trick: this.trick,
        leadSuit: this.leadSuit,
        trump: this.trump,
        isTeamMode: true,
        memory: this.memory,
        personality: p,
        learning: this.learning,
        partnerDaqqaSuit
      });
      if (chosen) this.handleAction(seat, { type: 'PLAY_CARD', cardId: chosen.id });
    }
  }

  getPublicState(seat) {
    const myHand = this.hands[seat] || [];
    const legalCardIds = (this.phase === 'PLAYING' && this.turn === seat && !this.resolving)
      ? myHand.filter(c => this.isCardLegal(seat, c)).map(c => c.id)
      : [];

    return {
      game: 'tarneeb61',
      phase: this.phase,
      round: this.round,
      dealer: this.dealer,
      requester: this.requester,
      turn: this.turn,
      activeSeat: this.getActiveSeat(),
      scores: this.scores,
      highestBid: this.highestBid,
      highestBidder: this.highestBidder,
      partnerSignals: this.partnerSignals,
      trump: this.trump,
      trick: this.trick,
      lastTrick: this.lastTrick,
      tricksWon: this.tricksWon,
      daqqaAvailable: !this.daqqaUsed[seat],
      activeDaqqa: this.activeDaqqa,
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

module.exports = Tarneeb61Engine;
