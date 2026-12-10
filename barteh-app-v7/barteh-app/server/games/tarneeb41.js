const BotBrain = require('./botBrain');
const SUITS = ['♠', '♥', '♣', '♦'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const PICTURE_RANKS = new Set(['J', 'Q', 'K']);

class Tarneeb41Engine {
  constructor(onUpdate, mode = 'team') {
    this.onUpdate = onUpdate;
    this.mode = mode; // 'team' (شراكة) | 'solo' (فردي)
    this.scores = mode === 'team' ? { teamA: 0, teamB: 0 } : [0, 0, 0, 0];
    this.dealer = 0; // الموزّع
    this.round = 1;
    this.winner = null;
    this.resolving = false;
    this.revealTimeout = null;
    this.memory = new BotBrain.RoundMemory();
    this.learning = new BotBrain.SessionLearning();
    this.resetRound();
  }

  resetRound(notice = '') {
    if (this.revealTimeout) {
      clearTimeout(this.revealTimeout);
      this.revealTimeout = null;
    }
    // CUT_DECK | REDEAL_NOTICE | REVEAL_4 | BIDDING | RAISE_CHECK | PLAYING | ROUND_END | GAME_OVER
    this.phase = 'CUT_DECK';
    this.cutter = (this.dealer + 3) % 4; // أحد لاعبي الفريق الخصم يقطع الورق
    this.hands = [[], [], [], []];
    this.trump = null;
    this.trumpCard = null;
    this.revealedCards = [];
    this.bids = [null, null, null, null];
    this.raisePassed = [false, false, false, false];
    this.totalBids = 0;
    this.turn = (this.dealer + 1) % 4;
    this.trick = [];
    this.lastTrick = null;
    this.leadSuit = null;
    this.tricksWon = [0, 0, 0, 0];
    this.lastRoundSummary = '';
    this.roundBreakdown = null;
    this.roundNotice = notice;
    this.lastEvent = null;
    this.resolving = false;
    if (this.memory) this.memory.reset();
  }

  // قاعدة المضاعفة: أي طلب من 5 فأكثر يُضرب ×2 عند النجاح أو الكسر
  calcBidPoints(bid) {
    const b = Number(bid) || 0;
    return b >= 5 ? b * 2 : b;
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

  // شروط الإعادة التلقائية بعد الفتّ:
  // 1) أكثر من 9 ورقات من الطرنيب المفتوح أو من أي نوع واحد
  // 2) لاعب لا يحمل أي صور (J / Q / K)
  checkAutoRedeal() {
    for (let p = 0; p < 4; p++) {
      const hand = this.hands[p];
      const hasPicture = hand.some(c => PICTURE_RANKS.has(c.r));
      if (!hasPicture) {
        return 'أحد اللاعبين لم يحصل على أي صور (J / Q / K) أثناء الفتّ!';
      }
      const counts = { '♠': 0, '♥': 0, '♣': 0, '♦': 0 };
      for (const c of hand) counts[c.s]++;
      for (const s of SUITS) {
        if (counts[s] > 9) {
          if (s === this.trump) {
            return `أحد اللاعبين يملك أكثر من 9 ورقات من الطرنيب المفتوح (${this.trump})!`;
          }
          return `أحد اللاعبين يملك أكثر من 9 ورقات من نوع واحد (${s})!`;
        }
      }
    }
    return null;
  }

  getActiveSeat() {
    if (
      this.resolving ||
      this.phase === 'REDEAL_NOTICE' ||
      this.phase === 'REVEAL_4' ||
      this.phase === 'ROUND_END' ||
      this.phase === 'GAME_OVER'
    ) return -1;
    if (this.phase === 'CUT_DECK') return this.cutter;
    return this.turn;
  }

  handleAction(seat, action) {
    if (this.phase === 'GAME_OVER' || this.resolving) return;

    // 1. قطع الورق من الخصم
    if (action.type === 'CUT_DECK' && this.phase === 'CUT_DECK' && seat === this.cutter) {
      const cutPct = Math.min(85, Math.max(15, Number(action.cutPct) || 50));
      this.performCutAndDeal(cutPct);
      this.onUpdate();
      return;
    }

    // تسريع إخفاء الأوراق الأربع المكشوفة
    if (action.type === 'CONFIRM_REVEAL' && this.phase === 'REVEAL_4') {
      this.finishRevealPhase();
      return;
    }

    // 2. المزايدة الأولية (من 2 إلى 13)
    if (action.type === 'BID_41' && this.phase === 'BIDDING' && seat === this.turn) {
      const val = Number(action.value);
      if (isNaN(val) || val < 2 || val > 13) return;
      this.bids[seat] = val;
      this.totalBids = this.bids.reduce((acc, b) => acc + (b || 0), 0);
      this.lastEvent = { type: 'bid', seat, detail: String(val) };

      const allBid = this.bids.every(b => b !== null);
      if (allBid) {
        if (this.totalBids < 11) {
          // الانتقال إلى مرحلة "هل من مزيد؟" قبل إعادة الفتّ
          this.phase = 'RAISE_CHECK';
          this.raisePassed = [false, false, false, false];
          this.turn = (this.dealer + 1) % 4;
          this.roundNotice = `مجموع الطلبات (${this.totalBids}) أقل من 11 — هل من مزيد؟`;
        } else {
          this.phase = 'PLAYING';
          this.turn = (this.dealer + 1) % 4;
          this.roundNotice = '';
        }
      } else {
        this.turn = (this.turn + 1) % 4;
      }
      this.onUpdate();
      return;
    }

    // 2.5 مرحلة "هل من مزيد؟" عند كون المجموع < 11
    if (this.phase === 'RAISE_CHECK' && seat === this.turn) {
      if (action.type === 'RAISE_BID_41') {
        const val = Number(action.value);
        const cur = this.bids[seat] || 2;
        if (isNaN(val) || val <= cur || val > 13) return;
        this.bids[seat] = val;
        this.totalBids = this.bids.reduce((acc, b) => acc + (b || 0), 0);
        this.raisePassed = [false, false, false, false];
        this.lastEvent = { type: 'bid', seat, detail: `+${val}` };

        if (this.totalBids >= 11) {
          this.phase = 'PLAYING';
          this.turn = (this.dealer + 1) % 4;
          this.roundNotice = '';
        } else {
          this.roundNotice = `تم رفع الطلب إلى مجموع ${this.totalBids}/11 — هل من مزيد؟`;
          this.turn = (this.turn + 1) % 4;
        }
        this.onUpdate();
        return;
      }

      if (action.type === 'PASS_RAISE_41') {
        this.raisePassed[seat] = true;
        this.lastEvent = { type: 'pass', seat, detail: 'لا مزيد' };

        if (this.raisePassed.every(Boolean)) {
          // لم يزد أحد والمجموع ما زال أقل من 11 -> إعادة الفتّة من جديد
          this.resolving = true;
          this.roundNotice = `لم يزد أحد والمجموع (${this.totalBids}) أقل من 11 — إعادة الفتّة من جديد!`;
          this.onUpdate();
          setTimeout(() => {
            this.resetRound('تمت إعادة الفتّة لأن مجموع الطلبات بقي أقل من 11 بعد سؤال "هل من مزيد؟".');
            this.onUpdate();
          }, 2200);
          return;
        }

        let next = (this.turn + 1) % 4;
        while (this.raisePassed[next]) next = (next + 1) % 4;
        this.turn = next;
        this.onUpdate();
        return;
      }
    }

    // 3. اللعب
    if (action.type === 'PLAY_CARD' && this.phase === 'PLAYING' && seat === this.turn) {
      const hand = this.hands[seat];
      const idx = hand.findIndex(c => c.id === action.cardId);
      if (idx === -1) return;
      const card = hand[idx];
      if (!this.isCardLegal(seat, card)) return;

      hand.splice(idx, 1);
      if (this.trick.length === 0) this.leadSuit = card.s;
      this.trick.push({ seat, card });
      if (this.memory) this.memory.recordCard(seat, card, this.leadSuit);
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
      this.dealer = (this.dealer + 1) % 4;
      this.round++;
      this.resetRound();
      this.onUpdate();
    }
  }

  performCutAndDeal(cutPct) {
    const deck = this.createDeck();
    const cutIdx = Math.max(5, Math.min(46, Math.floor((cutPct / 100) * 52)));
    const topPortion = deck.slice(0, cutIdx);
    const bottomPortion = deck.slice(cutIdx);

    const trumpCard = topPortion.pop();
    this.trumpCard = trumpCard;
    this.trump = trumpCard.s;

    const remaining = [...bottomPortion, ...topPortion];

    // توزيع 3 ورقات لكل لاعب على 4 لفات (12 ورقة لكل لاعب)
    const dealOrder = [(this.dealer + 1) % 4, (this.dealer + 2) % 4, (this.dealer + 3) % 4, this.dealer];
    for (let lap = 0; lap < 4; lap++) {
      for (const p of dealOrder) {
        this.hands[p].push(remaining.shift(), remaining.shift(), remaining.shift());
      }
    }

    // 4 ورقات مكشوفة لمرة واحدة (3 متبقية + ورقة الطرنيب للموزّع)
    this.revealedCards = [
      { seat: (this.dealer + 1) % 4, card: remaining[0], isTrumpCard: false },
      { seat: (this.dealer + 2) % 4, card: remaining[1], isTrumpCard: false },
      { seat: (this.dealer + 3) % 4, card: remaining[2], isTrumpCard: false },
      { seat: this.dealer, card: trumpCard, isTrumpCard: true }
    ];

    for (const item of this.revealedCards) {
      this.hands[item.seat].push(item.card);
    }
    for (let p = 0; p < 4; p++) {
      this.hands[p] = this.sortHand(this.hands[p]);
    }

    // فحص شروط الإعادة التلقائية (بدون صور أو > 9 ورقات من نفس النوع/الطرنيب)
    const redealReason = this.checkAutoRedeal();
    if (redealReason) {
      this.resolving = true;
      this.phase = 'REDEAL_NOTICE';
      this.revealedCards = [];
      this.roundNotice = `🔄 إعادة الفتّة تلقائياً: ${redealReason}`;
      setTimeout(() => {
        this.resetRound(`تمت إعادة الفتّة تلقائياً: ${redealReason}`);
        this.onUpdate();
      }, 2800);
      return;
    }

    this.phase = 'REVEAL_4';
    this.lastEvent = { type: 'deal', seat: this.dealer, detail: this.trump };

    this.revealTimeout = setTimeout(() => {
      this.finishRevealPhase();
    }, 4500);
  }

  finishRevealPhase() {
    if (this.phase !== 'REVEAL_4') return;
    if (this.revealTimeout) {
      clearTimeout(this.revealTimeout);
      this.revealTimeout = null;
    }
    this.revealedCards = [];
    this.phase = 'BIDDING';
    this.turn = (this.dealer + 1) % 4;
    this.onUpdate();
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
    this.tricksWon[best.seat]++;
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
    }, 1100);
  }

  finishRound() {
    if (this.mode === 'team') {
      const b0 = this.bids[0] || 0;
      const b1 = this.bids[1] || 0;
      const b2 = this.bids[2] || 0;
      const b3 = this.bids[3] || 0;

      const targetA = b0 + b2;
      const targetB = b1 + b3;
      const ptsA = this.calcBidPoints(b0) + this.calcBidPoints(b2);
      const ptsB = this.calcBidPoints(b1) + this.calcBidPoints(b3);

      const wonA = this.tricksWon[0] + this.tricksWon[2];
      const wonB = this.tricksWon[1] + this.tricksWon[3];

      const deltaA = wonA >= targetA ? ptsA : -ptsA;
      const deltaB = wonB >= targetB ? ptsB : -ptsB;
      if (this.learning) {
        this.learning.recordBidOutcome(0, b0, this.tricksWon[0], wonA >= targetA);
        this.learning.recordBidOutcome(2, b2, this.tricksWon[2], wonA >= targetA);
        this.learning.recordBidOutcome(1, b1, this.tricksWon[1], wonB >= targetB);
        this.learning.recordBidOutcome(3, b3, this.tricksWon[3], wonB >= targetB);
      }
      this.scores.teamA += deltaA;
      this.scores.teamB += deltaB;

      this.roundBreakdown = [
        { type: 'team', seats: [0, 2], target: targetA, won: wonA, delta: deltaA, total: this.scores.teamA },
        { type: 'team', seats: [1, 3], target: targetB, won: wonB, delta: deltaB, total: this.scores.teamB }
      ].sort((a, b) => b.total - a.total);
      this.lastRoundSummary = `انتهت الجولة ${this.round}`;

      if (this.scores.teamA >= 41 || this.scores.teamB >= 41) {
        if (this.scores.teamA === this.scores.teamB) {
          this.winner = 'تعادل! جولة فاصلة';
          this.phase = 'ROUND_END';
        } else {
          this.phase = 'GAME_OVER';
          this.winner = this.scores.teamA > this.scores.teamB ? 'الفريق الأول (مقعد 1 و 3)' : 'الفريق الثاني (مقعد 2 و 4)';
        }
      } else {
        this.phase = 'ROUND_END';
      }
    } else {
      const rows = [];
      for (let i = 0; i < 4; i++) {
        const target = this.bids[i] || 2;
        const pts = this.calcBidPoints(target);
        const won = this.tricksWon[i];
        const delta = won >= target ? pts : -pts;
        this.scores[i] += delta;
        if (this.learning) this.learning.recordBidOutcome(i, target, won, won >= target);
        rows.push({ type: 'player', seat: i, target, won, delta, total: this.scores[i] });
      }
      this.roundBreakdown = rows.sort((a, b) => b.total - a.total);
      this.lastRoundSummary = `انتهت الجولة ${this.round}`;

      const maxScore = Math.max(...this.scores);
      if (maxScore >= 41) {
        this.phase = 'GAME_OVER';
        this.winner = `مقعد ${this.scores.indexOf(maxScore) + 1} (${maxScore} نقطة)`;
      } else {
        this.phase = 'ROUND_END';
      }
    }
  }

  playBotTurn(seat, personality = null) {
    if (this.resolving) return;
    const p = personality || BotBrain.getPersonality(seat);

    if (this.phase === 'CUT_DECK' && seat === this.cutter) {
      const randCut = 22 + Math.floor(Math.random() * 56);
      this.handleAction(seat, { type: 'CUT_DECK', cutPct: randCut });
      return;
    }
    if (this.phase === 'BIDDING' && seat === this.turn) {
      const hand = this.hands[seat];
      const raw = BotBrain.evaluateHandTricks(hand, this.trump, p, this.learning, seat);
      let bid = Math.min(11, Math.max(2, Math.round(raw)));
      // الوعي بقاعدة المضاعفة ×2 عند الطلب من 5 فأكثر
      if (bid === 5 && p.aggression < 0.25 && raw < 5.35) bid = 4;
      if (bid === 4 && p.aggression > 0.5 && raw >= 4.45) bid = 5;
      this.handleAction(seat, { type: 'BID_41', value: bid });
      return;
    }
    if (this.phase === 'RAISE_CHECK' && seat === this.turn) {
      const hand = this.hands[seat];
      const raw = BotBrain.evaluateHandTricks(hand, this.trump, p, this.learning, seat);
      const needed = 11 - this.totalBids;
      const cur = this.bids[seat] || 2;
      const roomToGrow = raw - cur;
      if (needed <= 2 && (roomToGrow >= 0.45 || (p.aggression > 0.4 && roomToGrow >= -0.2)) && cur + 1 <= 13) {
        this.handleAction(seat, { type: 'RAISE_BID_41', value: cur + 1 });
      } else {
        this.handleAction(seat, { type: 'PASS_RAISE_41' });
      }
      return;
    }
    if (this.phase === 'PLAYING' && seat === this.turn && this.trick.length < 4) {
      const legal = this.hands[seat].filter(c => this.isCardLegal(seat, c));
      const chosen = BotBrain.chooseTrickCard({
        seat,
        hand: this.hands[seat],
        legal,
        trick: this.trick,
        leadSuit: this.leadSuit,
        trump: this.trump,
        isTeamMode: this.mode === 'team',
        memory: this.memory,
        personality: p,
        learning: this.learning
      });
      if (chosen) this.handleAction(seat, { type: 'PLAY_CARD', cardId: chosen.id });
    }
  }

  getPublicState(seat) {
    const myHand = this.hands[seat] || [];
    const legalCardIds = (this.phase === 'PLAYING' && this.turn === seat && !this.resolving)
      ? myHand.filter(c => this.isCardLegal(seat, c)).map(c => c.id)
      : [];

    const partnerSignals = {};
    for (let i = 0; i < 4; i++) {
      if (this.bids[i] !== null) {
        const dbl = this.bids[i] >= 5 ? ' (×2)' : '';
        partnerSignals[i] = this.phase === 'RAISE_CHECK' && this.raisePassed[i]
          ? `طلب ${this.bids[i]}${dbl} • لا مزيد`
          : `طلب ${this.bids[i]}${dbl}`;
      }
    }

    return {
      game: 'tarneeb41',
      mode: this.mode,
      phase: this.phase,
      round: this.round,
      dealer: this.dealer,
      cutter: this.cutter,
      turn: this.turn,
      activeSeat: this.getActiveSeat(),
      scores: this.scores,
      trump: this.trump,
      revealedCards: this.revealedCards,
      bids: this.bids,
      totalBids: this.totalBids,
      partnerSignals,
      trick: this.trick,
      lastTrick: this.lastTrick,
      tricksWon: this.tricksWon,
      lastRoundSummary: this.lastRoundSummary,
      roundBreakdown: this.roundBreakdown,
      roundNotice: this.roundNotice,
      winner: this.winner,
      lastEvent: this.lastEvent,
      handCounts: this.hands.map(h => h.length),
      myHand,
      legalCardIds
    };
  }
}

module.exports = Tarneeb41Engine;
