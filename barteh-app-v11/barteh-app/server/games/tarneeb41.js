const BotBrain = require('./botBrain');
const SUITS = ['♠', '♥', '♣', '♦'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const PICTURE_RANKS = new Set(['J', 'Q', 'K']);
const REVEAL_MS = 8500;

class Tarneeb41Engine {
  constructor(onUpdate, mode = 'team', opts = {}) {
    this.onUpdate = onUpdate;
    this.mode = mode;
    this.isTraining = !!opts.isTraining;
    this.botDifficulty = opts.botDifficulty || 'pro';
    this.scores = [0, 0, 0, 0];
    this.dealer = 0;
    this.round = 1;
    this.winner = null;
    this.winnerSeats = [];
    this.resolving = false;
    this.revealTimeout = null;
    this.revealDeadline = null;
    this.roundHistory = [];
    this.memory = new BotBrain.RoundMemory();
    this.learning = new BotBrain.SessionLearning();
    this.resetRound();
  }

  resetRound(notice = '') {
    if (this.revealTimeout) { clearTimeout(this.revealTimeout); this.revealTimeout = null; }
    this.revealDeadline = null;
    this.phase = 'CUT_DECK';
    this.cutter = (this.dealer + 3) % 4;
    this.hands = [[], [], [], []];
    this.trump = null;
    this.trumpCard = null;
    this.revealedCards = [];
    this.bids = [null, null, null, null];
    this.raisePassed = [false, false, false, false];
    this.totalBids = 0;
    this.turn = (this.dealer + 1) % 4;
    this.trick = [];
    this.trickWinnerSeat = -1;
    this.lastTrick = null;
    this.leadSuit = null;
    this.tricksWon = [0, 0, 0, 0];
    this.roundDeltas = [0, 0, 0, 0];
    this.lastRoundSummary = '';
    this.roundBreakdown = null;
    this.roundNotice = notice;
    this.lastEvent = null;
    this.resolving = false;
    if (this.memory) this.memory.reset();
  }

  getMinBid(seat) { return (this.scores[seat] || 0) >= 30 ? 3 : 2; }
  calcBidPoints(bid) { const b = Number(bid) || 0; return b >= 5 ? b * 2 : b; }

  createDeck() {
    const deck = [];
    for (const s of SUITS) for (let i = 0; i < RANKS.length; i++) deck.push({ s, r: RANKS[i], v: i, id: `${RANKS[i]}${s}` });
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    return deck;
  }

  sortHand(hand) {
    const suitOrder = { '♠': 0, '♥': 1, '♣': 2, '♦': 3 };
    return hand.sort((a, b) => suitOrder[a.s] - suitOrder[b.s] || b.v - a.v);
  }

  checkAutoRedeal() {
    for (let p = 0; p < 4; p++) {
      const hand = this.hands[p];
      if (!hand.some(c => PICTURE_RANKS.has(c.r))) return 'أحد اللاعبين لم يحصل على أي صور (J / Q / K) أثناء الفتّ!';
      const counts = { '♠': 0, '♥': 0, '♣': 0, '♦': 0 };
      for (const c of hand) counts[c.s]++;
      for (const s of SUITS) {
        if (counts[s] > 9) return s === this.trump ? `أحد اللاعبين يملك أكثر من 9 ورقات من الطرنيب المفتوح (${this.trump})!` : `أحد اللاعبين يملك أكثر من 9 ورقات من نوع واحد (${s})!`;
      }
    }
    return null;
  }

  getActiveSeat() {
    if (this.resolving || this.phase === 'REDEAL_NOTICE' || this.phase === 'REVEAL_4' || this.phase === 'ROUND_END' || this.phase === 'GAME_OVER') return -1;
    if (this.phase === 'CUT_DECK') return this.cutter;
    return this.turn;
  }

  handleAction(seat, action) {
    if (this.phase === 'GAME_OVER' || this.resolving) return;
    if (action.type === 'CUT_DECK' && this.phase === 'CUT_DECK' && seat === this.cutter) {
      this.performCutAndDeal(Math.min(85, Math.max(15, Number(action.cutPct) || 50)));
      this.onUpdate(); return;
    }
    if (action.type === 'CONFIRM_REVEAL' && this.phase === 'REVEAL_4') { this.finishRevealPhase(); return; }
    if (action.type === 'BID_41' && this.phase === 'BIDDING' && seat === this.turn) {
      const val = Number(action.value);
      const minBid = this.getMinBid(seat);
      if (isNaN(val) || val < minBid || val > 13) return;
      this.bids[seat] = val;
      this.totalBids = this.bids.reduce((acc, b) => acc + (b || 0), 0);
      this.lastEvent = { type: 'bid', seat, detail: String(val) };
      if (this.bids.every(b => b !== null)) {
        if (this.totalBids < 11) {
          this.phase = 'RAISE_CHECK'; this.raisePassed = [false, false, false, false];
          this.turn = (this.dealer + 1) % 4;
          this.roundNotice = `مجموع الطلبات (${this.totalBids}) أقل من 11 — هل من مزيد؟`;
        } else {
          this.phase = 'PLAYING'; this.turn = (this.dealer + 1) % 4; this.roundNotice = '';
        }
      } else this.turn = (this.turn + 1) % 4;
      this.onUpdate(); return;
    }
    if (this.phase === 'RAISE_CHECK' && seat === this.turn) {
      if (action.type === 'RAISE_BID_41') {
        const val = Number(action.value);
        const cur = this.bids[seat] || this.getMinBid(seat);
        if (isNaN(val) || val <= cur || val > 13) return;
        this.bids[seat] = val;
        this.totalBids = this.bids.reduce((acc, b) => acc + (b || 0), 0);
        this.raisePassed = [false, false, false, false];
        this.lastEvent = { type: 'bid', seat, detail: `+${val}` };
        if (this.totalBids >= 11) { this.phase = 'PLAYING'; this.turn = (this.dealer + 1) % 4; this.roundNotice = ''; }
        else { this.roundNotice = `تم رفع الطلب إلى مجموع ${this.totalBids}/11 — هل من مزيد؟`; this.turn = (this.turn + 1) % 4; }
        this.onUpdate(); return;
      }
      if (action.type === 'PASS_RAISE_41') {
        this.raisePassed[seat] = true;
        this.lastEvent = { type: 'pass', seat, detail: 'لا مزيد' };
        if (this.raisePassed.every(Boolean)) {
          this.resolving = true;
          this.roundNotice = `لم يزد أحد والمجموع (${this.totalBids}) أقل من 11 — إعادة الفتّة من جديد!`;
          this.onUpdate();
          setTimeout(() => { this.resetRound('تمت إعادة الفتّة لأن مجموع الطلبات بقي أقل من 11 بعد سؤال "هل من مزيد؟".'); this.onUpdate(); }, 2200);
          return;
        }
        let next = (this.turn + 1) % 4;
        while (this.raisePassed[next]) next = (next + 1) % 4;
        this.turn = next; this.onUpdate(); return;
      }
    }
    if (action.type === 'PLAY_CARD' && this.phase === 'PLAYING' && seat === this.turn) {
      const hand = this.hands[seat];
      const idx = hand.findIndex(c => c.id === action.cardId);
      if (idx === -1) return;
      const card = hand[idx];
      if (!this.isCardLegal(seat, card)) return;
      hand.splice(idx, 1);
      const isLead = this.trick.length === 0;
      if (isLead) this.leadSuit = card.s;
      const effectiveLead = isLead ? card.s : this.trick[0].card.s;
      this.trick.push({ seat, card });
      if (this.memory) this.memory.recordCard(seat, card, effectiveLead, isLead, this.trump);
      this.lastEvent = { type: 'card', seat, detail: card.id };
      if (this.trick.length === 4) this.resolveTrick();
      else this.turn = (this.turn + 1) % 4;
      this.onUpdate(); return;
    }
    if (action.type === 'NEXT_ROUND' && this.phase === 'ROUND_END') {
      this.dealer = (this.dealer + 1) % 4; this.round++; this.resetRound(); this.onUpdate();
    }
  }

  performCutAndDeal(cutPct) {
    const deck = this.createDeck();
    const cutIdx = Math.max(5, Math.min(46, Math.floor((cutPct / 100) * 52)));
    const topPortion = deck.slice(0, cutIdx), bottomPortion = deck.slice(cutIdx);
    const trumpCard = topPortion.pop();
    this.trumpCard = trumpCard; this.trump = trumpCard.s;
    const remaining = [...bottomPortion, ...topPortion];
    const dealOrder = [(this.dealer + 1) % 4, (this.dealer + 2) % 4, (this.dealer + 3) % 4, this.dealer];
    for (let lap = 0; lap < 4; lap++) for (const p of dealOrder) this.hands[p].push(remaining.shift(), remaining.shift(), remaining.shift());
    this.revealedCards = [
      { seat: (this.dealer + 1) % 4, card: remaining[0], isTrumpCard: false },
      { seat: (this.dealer + 2) % 4, card: remaining[1], isTrumpCard: false },
      { seat: (this.dealer + 3) % 4, card: remaining[2], isTrumpCard: false },
      { seat: this.dealer, card: trumpCard, isTrumpCard: true }
    ];
    for (const item of this.revealedCards) this.hands[item.seat].push(item.card);
    for (let p = 0; p < 4; p++) this.hands[p] = this.sortHand(this.hands[p]);
    const redealReason = this.checkAutoRedeal();
    if (redealReason) {
      this.resolving = true; this.phase = 'REDEAL_NOTICE'; this.revealedCards = [];
      this.roundNotice = `🔄 إعادة الفتّة تلقائياً: ${redealReason}`;
      setTimeout(() => { this.resetRound(`تمت إعادة الفتّة تلقائياً: ${redealReason}`); this.onUpdate(); }, 2800);
      return;
    }
    if (this.memory) this.memory.recordRevealedCards(this.revealedCards);
    this.phase = 'REVEAL_4'; this.revealDeadline = Date.now() + REVEAL_MS;
    this.lastEvent = { type: 'deal', seat: this.dealer, detail: this.trump };
    this.revealTimeout = setTimeout(() => { this.finishRevealPhase(); }, REVEAL_MS);
  }

  finishRevealPhase() {
    if (this.phase !== 'REVEAL_4') return;
    if (this.revealTimeout) { clearTimeout(this.revealTimeout); this.revealTimeout = null; }
    this.revealDeadline = null; this.revealedCards = [];
    this.phase = 'BIDDING'; this.turn = (this.dealer + 1) % 4;
    this.onUpdate();
  }

  isCardLegal(seat, card) {
    const effectiveLead = this.trick.length > 0 ? this.trick[0].card.s : null;
    if (!effectiveLead) return true;
    const hasLead = this.hands[seat].some(c => c.s === effectiveLead);
    return !hasLead || card.s === effectiveLead;
  }

  resolveTrick() {
    this.resolving = true;
    const effectiveLead = this.trick[0].card.s;
    let best = this.trick[0];
    for (let i = 1; i < 4; i++) {
      const cur = this.trick[i];
      const curIsTrump = cur.card.s === this.trump, bestIsTrump = best.card.s === this.trump;
      if (curIsTrump && !bestIsTrump) best = cur;
      else if (curIsTrump && bestIsTrump && cur.card.v > best.card.v) best = cur;
      else if (!curIsTrump && !bestIsTrump && cur.card.s === effectiveLead && cur.card.v > best.card.v) best = cur;
    }
    this.tricksWon[best.seat]++; this.trickWinnerSeat = best.seat;
    this.lastTrick = { cards: [...this.trick], winnerSeat: best.seat };
    this.turn = best.seat;
    setTimeout(() => {
      this.trick = []; this.trickWinnerSeat = -1; this.leadSuit = null; this.resolving = false;
      if (this.memory) this.memory.recordTrickEnd();
      this.lastEvent = { type: 'trick_win', seat: best.seat, detail: '' };
      if (this.hands[0].length === 0) this.finishRound();
      this.onUpdate();
    }, 1150);
  }

  finishRound() {
    const rows = [];
    let brokenDoubleSeat = -1;
    for (let i = 0; i < 4; i++) {
      const target = this.bids[i] || this.getMinBid(i);
      const pts = this.calcBidPoints(target);
      const won = this.tricksWon[i];
      const delta = won >= target ? pts : -pts;
      if (won < target && target >= 5) brokenDoubleSeat = i;
      this.scores[i] += delta; this.roundDeltas[i] = delta;
      if (this.learning) this.learning.recordBidOutcome(i, target, won, won >= target);
      rows.push({ type: 'player', seat: i, target, won, delta, total: this.scores[i] });
    }
    if (brokenDoubleSeat !== -1) this.lastEvent = { type: 'double_broken', seat: brokenDoubleSeat, detail: String(this.bids[brokenDoubleSeat]) };
    this.roundHistory.push({ round: this.round, label: `جولة ${this.round} (طرنيب ${this.trump})`, rows: rows.map(r => ({ ...r })) });
    this.roundBreakdown = [...rows].sort((a, b) => b.total - a.total);
    this.lastRoundSummary = `انتهت الجولة ${this.round}`;

    if (this.mode === 'team') {
      const sumA = this.scores[0] + this.scores[2], sumB = this.scores[1] + this.scores[3];
      const posA = this.scores[0] > 0 && this.scores[2] > 0, posB = this.scores[1] > 0 && this.scores[3] > 0;
      const winA = sumA >= 41 && posA, winB = sumB >= 41 && posB;
      if (winA || winB) {
        if (winA && winB && sumA === sumB) { this.lastRoundSummary = `تعادل الفريقين عند ${sumA} نقطة — جولة فاصلة!`; this.phase = 'ROUND_END'; }
        else {
          const isTeamA = winA && (!winB || sumA > sumB);
          this.phase = 'GAME_OVER'; this.winnerSeats = isTeamA ? [0, 2] : [1, 3];
          this.winner = isTeamA ? `الفريق الأول (مجموع ${sumA} نقطة)` : `الفريق الثاني (مجموع ${sumB} نقطة)`;
        }
      } else {
        if ((sumA >= 41 && !posA) || (sumB >= 41 && !posB) || this.scores.some(s => s >= 41)) {
          this.lastRoundSummary = '⚠️ بلغ المجموع 41+ لكن أحد الشريكين ما زال بالسالب — يستمر اللعب حتى يصبح إيجابياً!';
        }
        this.phase = 'ROUND_END';
      }
    } else {
      const maxScore = Math.max(...this.scores);
      if (maxScore >= 41) {
        const winIdx = this.scores.indexOf(maxScore);
        this.phase = 'GAME_OVER'; this.winnerSeats = [winIdx]; this.winner = `مقعد ${winIdx + 1} (${maxScore} نقطة)`;
      } else this.phase = 'ROUND_END';
    }
  }

  playBotTurn(seat, personality = null) {
    if (this.resolving) return;
    const p = personality || BotBrain.getPersonality(seat, this.botDifficulty);
    if (this.phase === 'CUT_DECK' && seat === this.cutter) { this.handleAction(seat, { type: 'CUT_DECK', cutPct: 22 + Math.floor(Math.random() * 56) }); return; }
    if (this.phase === 'BIDDING' && seat === this.turn) {
      const hand = this.hands[seat], minBid = this.getMinBid(seat);
      let raw = BotBrain.evaluateHandTricks(hand, this.trump, p, this.learning, seat, this.memory);
      if (seat === this.dealer) { if (this.totalBids >= 10) raw -= 0.6; else if (this.totalBids <= 7) raw += 0.35; }
      if (this.mode === 'team') {
        const partner = (seat + 2) % 4;
        if ((this.scores[seat] + this.scores[partner]) >= 36 && this.scores[seat] > 0 && this.scores[partner] > 0) raw = Math.min(raw, 4.1);
      } else if (this.scores[seat] >= 37) raw = Math.min(raw, 4.1);
      let bid = Math.min(11, Math.max(minBid, Math.round(raw)));
      if (bid === 5 && p.aggression < 0.25 && raw < 5.35) bid = 4;
      if (bid === 4 && p.aggression > 0.5 && raw >= 4.45) bid = 5;
      bid = Math.max(minBid, bid);
      this.handleAction(seat, { type: 'BID_41', value: bid }); return;
    }
    if (this.phase === 'RAISE_CHECK' && seat === this.turn) {
      const hand = this.hands[seat], raw = BotBrain.evaluateHandTricks(hand, this.trump, p, this.learning, seat, this.memory);
      const needed = 11 - this.totalBids, cur = this.bids[seat] || this.getMinBid(seat), roomToGrow = raw - cur;
      const oppClose = this.scores[(seat + 1) % 4] >= 32 || this.scores[(seat + 3) % 4] >= 32;
      if (needed <= 2 && !(oppClose && roomToGrow < 0.5) && (roomToGrow >= 0.45 || (p.aggression > 0.4 && roomToGrow >= -0.2)) && cur + 1 <= 13) this.handleAction(seat, { type: 'RAISE_BID_41', value: cur + 1 });
      else this.handleAction(seat, { type: 'PASS_RAISE_41' });
      return;
    }
    if (this.phase === 'PLAYING' && seat === this.turn && this.trick.length < 4) {
      const legal = this.hands[seat].filter(c => this.isCardLegal(seat, c));
      if (!legal.length) return;
      let chosen = BotBrain.chooseTrickCard({
        seat, hand: this.hands[seat], legal, trick: this.trick,
        leadSuit: this.trick.length > 0 ? this.trick[0].card.s : null,
        trump: this.trump, isTeamMode: this.mode === 'team',
        memory: this.memory, personality: p, learning: this.learning,
        scores: this.scores, bids: this.bids, tricksWon: this.tricksWon
      });
      if (!chosen || !this.isCardLegal(seat, chosen)) chosen = legal[0];
      this.handleAction(seat, { type: 'PLAY_CARD', cardId: chosen.id });
    }
  }

  getCoachTip(seat) {
    if (!this.isTraining || this.resolving) return null;
    if (this.phase === 'CUT_DECK' && seat === this.cutter) return { cardId: null, text: '🎓 اقطع الورق من أي مكان لتكشف ورقة الطرنيب (التي تبقى مع الموزّع).' };
    if (this.phase === 'REVEAL_4') return { cardId: null, text: '🎓 احفظ هذه الأوراق الـ 4 المكشوفة جيداً لأنها ستدخل أيدي أصحابها ولن تبقى مكشوفة!' };
    if (this.phase === 'BIDDING' && seat === this.turn) {
      const est = Math.max(this.getMinBid(seat), Math.round(BotBrain.evaluateHandTricks(this.hands[seat], this.trump, BotBrain.getPersonality(0, 'pro'), this.learning, seat, this.memory)));
      return { cardId: null, text: `🎓 تقدير المدرّب ليدك: حوالي ${est} لطوش. تذكّر أن الطلب من 5 فأكثر يُضرب ×2!` };
    }
    if (this.phase === 'PLAYING' && seat === this.turn) {
      const legal = this.hands[seat].filter(c => this.isCardLegal(seat, c));
      const dec = BotBrain.chooseTrickDecision({
        seat, hand: this.hands[seat], legal, trick: this.trick,
        leadSuit: this.trick.length > 0 ? this.trick[0].card.s : null,
        trump: this.trump, isTeamMode: this.mode === 'team',
        memory: this.memory, personality: BotBrain.getPersonality(0, 'pro'),
        learning: this.learning, scores: this.scores, bids: this.bids, tricksWon: this.tricksWon
      });
      if (dec.card) return { cardId: dec.card.id, text: `🎓 اقتراح المدرّب (${dec.card.r}${dec.card.s}): ${dec.reason}` };
    }
    return null;
  }

  getPublicState(seat) {
    const myHand = this.hands[seat] || [];
    const legalCardIds = (this.phase === 'PLAYING' && this.turn === seat && !this.resolving) ? myHand.filter(c => this.isCardLegal(seat, c)).map(c => c.id) : [];
    const partnerSignals = {}, playerDetails = [];
    for (let i = 0; i < 4; i++) {
      const b = this.bids[i], dbl = b !== null && b >= 5 ? '×2' : '';
      if (b !== null) partnerSignals[i] = this.phase === 'RAISE_CHECK' && this.raisePassed[i] ? `طلب ${b}${dbl} • لا مزيد` : `طلب ${b}${dbl}`;
      playerDetails.push({
        seat: i, bidLabel: b !== null ? `شراء ${b}${dbl}` : (this.scores[i] >= 30 ? 'حد أدنى 3' : '—'),
        wonLabel: `لطوش ${this.tricksWon[i]}`,
        roundPts: this.phase === 'ROUND_END' || this.phase === 'GAME_OVER' ? this.roundDeltas[i] : null,
        total: this.scores[i]
      });
    }
    return {
      game: 'tarneeb41', mode: this.mode, isTraining: this.isTraining, coachTip: this.getCoachTip(seat),
      phase: this.phase, round: this.round, dealer: this.dealer, cutter: this.cutter, turn: this.turn,
      activeSeat: this.getActiveSeat(), scores: this.scores,
      teamTotals: { teamA: this.scores[0] + this.scores[2], teamB: this.scores[1] + this.scores[3] },
      myMinBid: this.getMinBid(seat), playerDetails, trump: this.trump, revealedCards: this.revealedCards,
      revealDeadline: this.revealDeadline, bids: this.bids, totalBids: this.totalBids, partnerSignals,
      trick: this.trick, trickWinnerSeat: this.trickWinnerSeat, lastTrick: this.lastTrick, tricksWon: this.tricksWon,
      lastRoundSummary: this.lastRoundSummary, roundBreakdown: this.roundBreakdown, roundHistory: this.roundHistory,
      roundNotice: this.roundNotice, winner: this.winner, winnerSeats: this.winnerSeats, lastEvent: this.lastEvent,
      handCounts: this.hands.map(h => h.length), myHand, legalCardIds
    };
  }
}
module.exports = Tarneeb41Engine;
