const BotBrain = require('./botBrain');
const SUITS = ['♠', '♥', '♣', '♦'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

class Tarneeb61Engine {
  constructor(onUpdate, mode = 'team', opts = {}) {
    this.onUpdate = onUpdate;
    this.mode = mode;
    this.isTraining = !!opts.isTraining;
    this.botDifficulty = opts.botDifficulty || 'pro';
    this.scores = [0, 0, 0, 0];
    this.dealer = 1;
    this.round = 1;
    this.winner = null;
    this.winnerSeats = [];
    this.resolving = false;
    this.roundHistory = [];
    this.memory = new BotBrain.RoundMemory();
    this.learning = new BotBrain.SessionLearning();
    this.resetRound();
  }

  resetRound() {
    this.phase = 'DEAL_CHOICE';
    this.hands = [[], [], [], []];
    this.requester = (this.dealer + 1) % 4;
    this.turn = this.requester;
    this.highestBid = 0;
    this.highestBidder = -1;
    this.passed = [false, false, false, false];
    this.partnerSignals = {};
    this.trump = null;
    this.trick = [];
    this.trickWinnerSeat = -1;
    this.lastTrick = null;
    this.leadSuit = null;
    this.tricksWon = [0, 0, 0, 0];
    this.roundDeltas = [0, 0, 0, 0];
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
    for (const s of SUITS) for (let i = 0; i < RANKS.length; i++) deck.push({ s, r: RANKS[i], v: i, id: `${RANKS[i]}${s}` });
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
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
      const minStart = this.mode === 'solo' ? 5 : 7;
      if (val === 61 && this.highestBid === 0) {
        this.highestBid = 61; this.highestBidder = seat;
        this.partnerSignals[seat] = 'طلب 61!';
        this.phase = 'TRUMP'; this.turn = seat;
        this.lastEvent = { type: 'bid', seat, detail: '61' };
        this.onUpdate(); return;
      }
      if (val >= minStart && val <= 13 && val > this.highestBid) {
        this.highestBid = val; this.highestBidder = seat;
        this.partnerSignals[seat] = `شراء ${val}`;
        this.lastEvent = { type: 'bid', seat, detail: String(val) };
        if (val === 13) { this.phase = 'TRUMP'; this.turn = seat; }
        else this.advanceBidding();
        this.onUpdate();
      }
      return;
    }

    if (action.type === 'PASS_BID' && this.phase === 'BIDDING' && seat === this.turn) {
      this.passed[seat] = true;
      this.partnerSignals[seat] = action.signal ? `باس (${action.signal})` : 'باس';
      this.lastEvent = { type: 'pass', seat, detail: action.signal || '' };
      this.advanceBidding();
      this.onUpdate(); return;
    }

    if (action.type === 'CHOOSE_TRUMP' && this.phase === 'TRUMP' && seat === this.highestBidder) {
      if (SUITS.includes(action.suit)) {
        this.trump = action.suit; this.phase = 'PLAYING';
        this.turn = this.highestBidder; this.partnerSignals = {};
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
      if (this.mode === 'team' && action.daqqa && !this.daqqaUsed[seat]) {
        this.daqqaUsed[seat] = true;
        this.activeDaqqa = { seat, suit: card.s };
        isDaqqa = true;
      }

      hand.splice(idx, 1);
      const isLead = this.trick.length === 0;
      if (isLead) this.leadSuit = card.s;
      const effectiveLead = isLead ? card.s : this.trick[0].card.s;
      this.trick.push({ seat, card, daqqa: isDaqqa });
      if (this.memory) this.memory.recordCard(seat, card, effectiveLead, isLead, this.trump);
      this.lastEvent = { type: isDaqqa ? 'daqqa' : 'card', seat, detail: card.id };

      if (this.trick.length === 4) this.resolveTrick();
      else this.turn = (this.turn + 1) % 4;
      this.onUpdate(); return;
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
      this.phase = 'BIDDING'; this.turn = this.requester; return;
    } else if (style === 'alt') {
      chunks = [[], [], [], []];
      let l = 0, r = 51, t = 0;
      while (l <= r) { chunks[t % 4].push(t % 2 === 0 ? d[l++] : d[r--]); t++; }
    }
    order.forEach((p, i) => (this.hands[p] = this.sortHand(chunks[i])));
    this.phase = 'BIDDING'; this.turn = this.requester;
  }

  advanceBidding() {
    const active = [0, 1, 2, 3].filter(i => !this.passed[i]);
    if (active.length === 1 && this.highestBidder !== -1) { this.phase = 'TRUMP'; this.turn = this.highestBidder; return; }
    if (active.length === 0) { this.dealer = (this.dealer + 1) % 4; this.resetRound(); return; }
    let next = (this.turn + 1) % 4;
    while (this.passed[next]) next = (next + 1) % 4;
    this.turn = next;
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
    this.tricksWon[best.seat]++;
    this.trickWinnerSeat = best.seat;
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
    const buyer = this.highestBidder;
    const partner = (buyer + 2) % 4;
    const deltas = [0, 0, 0, 0];
    const buyerTricks = this.mode === 'team' ? this.tricksWon[buyer] + this.tricksWon[partner] : this.tricksWon[buyer];

    if (this.highestBid === 61) {
      if (buyerTricks === 13) {
        deltas[buyer] = 61;
        this.lastRoundSummary = '🔥 نجح طلب 61 (+61 نقطة للمشتري)!';
        this.lastEvent = { type: 'kaboot', seat: buyer, detail: '61' };
      } else {
        deltas[buyer] = -61;
        for (let i = 0; i < 4; i++) if (i !== buyer && !(this.mode === 'team' && i === partner)) deltas[i] = this.tricksWon[i];
        this.lastRoundSummary = '💥 انكسر طلب 61 (-61 للمشتري فقط)!';
      }
    } else if (buyerTricks === 13) {
      deltas[buyer] = 20;
      this.lastRoundSummary = '👑 كبوت كامل! (+20 نقطة للمشتري)';
      this.lastEvent = { type: 'kaboot', seat: buyer, detail: '13' };
    } else if (buyerTricks >= this.highestBid) {
      if (this.mode === 'team') {
        deltas[buyer] = this.tricksWon[buyer];
        deltas[partner] = this.tricksWon[partner];
        this.lastRoundSummary = `✅ نجح الشراء (المشتري +${deltas[buyer]} • الشريك +${deltas[partner]} • المجموع ${buyerTricks})`;
      } else {
        deltas[buyer] = this.tricksWon[buyer];
        this.lastRoundSummary = `✅ نجح الشراء (+${deltas[buyer]} نقطة للمشتري)`;
      }
    } else {
      deltas[buyer] = -this.highestBid;
      for (let i = 0; i < 4; i++) if (i !== buyer && !(this.mode === 'team' && i === partner)) deltas[i] = this.tricksWon[i];
      this.lastRoundSummary = `❌ انكسر الشراء (-${this.highestBid} للمشتري، رصيد الشريك محمي)`;
    }

    if (this.learning && buyer !== -1) this.learning.recordBidOutcome(buyer, this.highestBid, buyerTricks, buyerTricks >= this.highestBid);

    const rows = [];
    for (let i = 0; i < 4; i++) {
      this.scores[i] += deltas[i];
      this.roundDeltas[i] = deltas[i];
      rows.push({ type: 'player', seat: i, target: i === buyer ? this.highestBid : null, won: this.tricksWon[i], delta: deltas[i], total: this.scores[i] });
    }
    this.roundHistory.push({ round: this.round, label: `جولة ${this.round} (طرنيب ${this.trump} • شراء ${this.highestBid})`, rows: rows.map(r => ({ ...r })) });
    this.roundBreakdown = [...rows].sort((a, b) => b.total - a.total);

    if (this.mode === 'team') {
      const sumA = this.scores[0] + this.scores[2], sumB = this.scores[1] + this.scores[3];
      const posA = this.scores[0] > 0 && this.scores[2] > 0, posB = this.scores[1] > 0 && this.scores[3] > 0;
      const winA = sumA >= 61 && posA, winB = sumB >= 61 && posB;
      if (winA || winB) {
        if (winA && winB && sumA === sumB) { this.lastRoundSummary = `تعادل الفريقين عند ${sumA} نقطة — جولة فاصلة!`; this.phase = 'ROUND_END'; }
        else {
          const isTeamA = winA && (!winB || sumA > sumB);
          this.phase = 'GAME_OVER';
          this.winnerSeats = isTeamA ? [0, 2] : [1, 3];
          this.winner = isTeamA ? `الفريق الأول (مجموع ${sumA} نقطة)` : `الفريق الثاني (مجموع ${sumB} نقطة)`;
        }
      } else {
        if ((sumA >= 61 && !posA) || (sumB >= 61 && !posB) || this.scores.some(s => s >= 61)) {
          this.lastRoundSummary = '⚠️ بلغ المجموع 61+ لكن أحد الشريكين ما زال بالسالب — يستمر اللعب حتى يصبح إيجابياً!';
        }
        this.phase = 'ROUND_END';
      }
    } else {
      const maxScore = Math.max(...this.scores);
      if (maxScore >= 61) {
        const winIdx = this.scores.indexOf(maxScore);
        this.phase = 'GAME_OVER'; this.winnerSeats = [winIdx]; this.winner = `مقعد ${winIdx + 1} (${maxScore} نقطة)`;
      } else this.phase = 'ROUND_END';
    }
  }

  playBotTurn(seat, personality = null) {
    if (this.resolving) return;
    const p = personality || BotBrain.getPersonality(seat, this.botDifficulty);

    if (this.phase === 'DEAL_CHOICE' && seat === this.requester) {
      const styles = ['top', 'bottom', 'qoloub', 'fatta', 'alt'];
      this.handleAction(seat, { type: 'DEAL_CHOICE', style: styles[Math.floor(Math.random() * styles.length)] });
      return;
    }
    if (this.phase === 'BIDDING' && seat === this.turn) {
      const hand = this.hands[seat];
      let bestEst = 0;
      for (const s of SUITS) { const est = BotBrain.evaluateHandTricks(hand, s, p, this.learning, seat); if (est > bestEst) bestEst = est; }
      const minStart = this.mode === 'solo' ? 5 : 7;
      const partner = (seat + 2) % 4;
      const partnerBonus = this.mode === 'team' ? BotBrain.parsePartnerSignalBonus(this.partnerSignals[partner]) : 0;
      let totalEst = bestEst + partnerBonus;
      if (this.mode === 'team' && (this.scores[seat] + this.scores[partner]) >= 52 && this.scores[seat] > 0 && this.scores[partner] > 0) totalEst -= 0.4;
      const minBid = Math.max(minStart, this.highestBid + 1);
      if (this.highestBid === 0 && totalEst >= minStart) this.handleAction(seat, { type: 'BID', value: Math.min(10, Math.max(minStart, Math.round(totalEst))) });
      else if (minBid <= 11 && totalEst >= minBid + 0.3) this.handleAction(seat, { type: 'BID', value: minBid });
      else this.handleAction(seat, { type: 'PASS_BID', signal: BotBrain.computePartnerSignal(hand) });
      return;
    }
    if (this.phase === 'TRUMP' && seat === this.highestBidder) {
      const hand = this.hands[seat];
      let bestSuit = '♠', bestScore = -1;
      for (const s of SUITS) { const sc = BotBrain.evaluateHandTricks(hand, s, p, this.learning, seat); if (sc > bestScore) { bestScore = sc; bestSuit = s; } }
      this.handleAction(seat, { type: 'CHOOSE_TRUMP', suit: bestSuit });
      return;
    }
    if (this.phase === 'PLAYING' && seat === this.turn && this.trick.length < 4) {
      const legal = this.hands[seat].filter(c => this.isCardLegal(seat, c));
      if (!legal.length) return;
      const partner = (seat + 2) % 4;
      const partnerDaqqaSuit = (this.mode === 'team' && this.activeDaqqa && this.activeDaqqa.seat === partner) ? this.activeDaqqa.suit : null;
      const bidsArr = [null, null, null, null];
      if (this.highestBidder !== -1) bidsArr[this.highestBidder] = this.highestBid;
      let chosen = BotBrain.chooseTrickCard({
        seat, hand: this.hands[seat], legal, trick: this.trick,
        leadSuit: this.trick.length > 0 ? this.trick[0].card.s : null,
        trump: this.trump, isTeamMode: this.mode === 'team',
        memory: this.memory, personality: p, learning: this.learning,
        partnerDaqqaSuit, scores: this.scores, bids: bidsArr, tricksWon: this.tricksWon
      });
      if (!chosen || !this.isCardLegal(seat, chosen)) chosen = legal[0];
      const doDaqqa = BotBrain.shouldBotDaqqa({ seat, chosenCard: chosen, hand: this.hands[seat], trick: this.trick, trump: this.trump, daqqaAvailable: !this.daqqaUsed[seat], isTeamMode: this.mode === 'team' });
      this.handleAction(seat, { type: 'PLAY_CARD', cardId: chosen.id, daqqa: doDaqqa });
    }
  }

  getCoachTip(seat) {
    if (!this.isTraining || this.resolving) return null;
    if (this.phase === 'DEAL_CHOICE' && seat === this.requester) return { cardId: null, text: '🎓 اختر أي طريقة توزيع تحبها (فوق / تحت / فتّة / قلوب) لبدء المزايدة.' };
    if (this.phase === 'BIDDING' && seat === this.turn) return { cardId: null, text: `🎓 تقييم يدك الآن: (${BotBrain.computePartnerSignal(this.hands[seat])}). زايد إذا كان مجموعك مع شريكك يغطي الطلب، أو مرّر بإشارة واضحة لشريكك.` };
    if (this.phase === 'TRUMP' && seat === this.highestBidder) return { cardId: null, text: '🎓 سمِّ الطرنيب من النوع الأطول والأقوى صوراً في يدك.' };
    if (this.phase === 'PLAYING' && seat === this.turn) {
      const legal = this.hands[seat].filter(c => this.isCardLegal(seat, c));
      const partner = (seat + 2) % 4;
      const partnerDaqqaSuit = (this.mode === 'team' && this.activeDaqqa && this.activeDaqqa.seat === partner) ? this.activeDaqqa.suit : null;
      const dec = BotBrain.chooseTrickDecision({
        seat, hand: this.hands[seat], legal, trick: this.trick,
        leadSuit: this.trick.length > 0 ? this.trick[0].card.s : null,
        trump: this.trump, isTeamMode: this.mode === 'team',
        memory: this.memory, personality: BotBrain.getPersonality(0, 'pro'),
        learning: this.learning, partnerDaqqaSuit, scores: this.scores, tricksWon: this.tricksWon
      });
      if (dec.card) return { cardId: dec.card.id, text: `🎓 اقتراح المدرّب (${dec.card.r}${dec.card.s}): ${dec.reason}` };
    }
    return null;
  }

  getPublicState(seat) {
    const myHand = this.hands[seat] || [];
    const legalCardIds = (this.phase === 'PLAYING' && this.turn === seat && !this.resolving) ? myHand.filter(c => this.isCardLegal(seat, c)).map(c => c.id) : [];
    const playerDetails = [];
    for (let i = 0; i < 4; i++) {
      const isBuyer = i === this.highestBidder && this.highestBid > 0;
      playerDetails.push({
        seat: i, bidLabel: isBuyer ? `شراء ${this.highestBid}` : (this.passed[i] ? 'باس' : '—'),
        wonLabel: `لطوش ${this.tricksWon[i]}`,
        roundPts: this.phase === 'ROUND_END' || this.phase === 'GAME_OVER' ? this.roundDeltas[i] : null,
        total: this.scores[i]
      });
    }
    return {
      game: 'tarneeb61', mode: this.mode, isTraining: this.isTraining, coachTip: this.getCoachTip(seat),
      phase: this.phase, round: this.round, dealer: this.dealer, requester: this.requester, turn: this.turn,
      activeSeat: this.getActiveSeat(), scores: this.scores,
      teamTotals: { teamA: this.scores[0] + this.scores[2], teamB: this.scores[1] + this.scores[3] },
      playerDetails, highestBid: this.highestBid, highestBidder: this.highestBidder, partnerSignals: this.partnerSignals,
      trump: this.trump, trick: this.trick, trickWinnerSeat: this.trickWinnerSeat, lastTrick: this.lastTrick,
      tricksWon: this.tricksWon, daqqaAvailable: this.mode === 'team' && !this.daqqaUsed[seat], activeDaqqa: this.activeDaqqa,
      lastRoundSummary: this.lastRoundSummary, roundBreakdown: this.roundBreakdown, roundHistory: this.roundHistory,
      winner: this.winner, winnerSeats: this.winnerSeats, lastEvent: this.lastEvent,
      handCounts: this.hands.map(h => h.length), myHand, legalCardIds
    };
  }
}
module.exports = Tarneeb61Engine;
