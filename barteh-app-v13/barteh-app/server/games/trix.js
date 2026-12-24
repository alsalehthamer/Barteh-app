const BotBrain = require('./botBrain');
const SUITS = ['♠', '♥', '♣', '♦'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const CONTRACT_NAMES = {
  king: 'شيخ الكبة', queens: 'البنات', diamonds: 'الديناري',
  collections: 'اللطوش', trix: 'تريكس', complex: 'كومبلكس'
};
const EARLY_END_MS = 3000;

class TrixEngine {
  constructor(onUpdate, mode = 'solo', opts = {}) {
    this.onUpdate = onUpdate;
    this.mode = mode;
    this.isComplex = !!opts.complex;
    this.doublingEnabled = !!opts.doublingEnabled;
    this.showEatenCards = opts.showEatenCards !== false;
    this.isTraining = !!opts.isTraining;
    this.botDifficulty = opts.botDifficulty || 'pro';
    this.scores = [0, 0, 0, 0];
    this.kingdomOwner = 0;
    this.round = 1;
    this.usedContracts = [[], [], [], []];
    this.winner = null;
    this.winnerSeats = [];
    this.resolving = false;
    this.roundHistory = [];
    this.memory = new BotBrain.RoundMemory();
    this.startNewContractRound();
  }

  getKingdomContracts() {
    return this.isComplex ? ['complex', 'trix'] : ['king', 'queens', 'diamonds', 'collections', 'trix'];
  }

  startNewContractRound() {
    this.phase = 'CHOOSE_CONTRACT';
    this.currentContract = null;
    this.hands = [[], [], [], []];
    this.trick = [];
    this.trickWinnerSeat = -1;
    this.lastTrick = null;
    this.leadSuit = null;
    this.tricksWon = [0, 0, 0, 0];
    this.eatenPenalties = [[], [], [], []];
    this.queensEaten = 0;
    this.diamondsEaten = 0;
    this.kingEaten = false;
    this.doubledCards = {};
    this.doubleDecided = [true, true, true, true];
    this.earlyEndNotice = '';
    this.earlyEndDeadline = null;
    this.trixTable = { '♠': [], '♥': [], '♣': [], '♦': [] };
    this.lastTrixPlayedId = null;
    this.trixFinishOrder = [];
    this.lastRoundSummary = '';
    this.roundBreakdown = null;
    this.roundStartScores = [...this.scores];
    this.lastEvent = null;
    this.resolving = false;
    if (this.memory) this.memory.reset();
    this.dealCards();
    this.turn = this.kingdomOwner;
  }

  dealCards() {
    const deck = [];
    for (const s of SUITS) for (let i = 0; i < RANKS.length; i++) deck.push({ s, r: RANKS[i], v: i, id: `${RANKS[i]}${s}` });
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const suitOrder = { '♠': 0, '♥': 1, '♣': 2, '♦': 3 };
    for (let p = 0; p < 4; p++) this.hands[p] = deck.slice(p * 13, (p + 1) * 13).sort((a, b) => suitOrder[a.s] - suitOrder[b.s] || b.v - a.v);
  }

  getDoubleableCards(seat) {
    if (!this.doublingEnabled) return [];
    if (this.currentContract === 'king') return this.hands[seat].filter(c => c.r === 'K' && c.s === '♥');
    if (this.currentContract === 'queens') return this.hands[seat].filter(c => c.r === 'Q');
    if (this.currentContract === 'complex') return this.hands[seat].filter(c => (c.r === 'K' && c.s === '♥') || c.r === 'Q');
    return [];
  }

  getActiveSeat() {
    if (this.resolving || this.phase === 'ROUND_END' || this.phase === 'GAME_OVER') return -1;
    if (this.phase === 'CHOOSE_CONTRACT') return this.kingdomOwner;
    if (this.phase === 'DOUBLING') return this.doubleDecided.findIndex(d => !d);
    return this.turn;
  }

  handleAction(seat, action) {
    if (this.phase === 'GAME_OVER' || this.resolving) return;

    if (action.type === 'CHOOSE_CONTRACT' && this.phase === 'CHOOSE_CONTRACT' && seat === this.kingdomOwner) {
      const valid = this.getKingdomContracts();
      if (!valid.includes(action.contract) || this.usedContracts[seat].includes(action.contract)) return;
      this.currentContract = action.contract;
      this.usedContracts[seat].push(action.contract);
      this.lastEvent = { type: 'contract', seat, detail: action.contract };
      if (this.doublingEnabled && (action.contract === 'king' || action.contract === 'queens' || action.contract === 'complex')) {
        this.doubledCards = {};
        this.doubleDecided = [0, 1, 2, 3].map(i => this.getDoubleableCards(i).length === 0);
        if (this.doubleDecided.every(Boolean)) { this.phase = 'PLAYING'; this.turn = this.kingdomOwner; }
        else this.phase = 'DOUBLING';
      } else {
        this.phase = 'PLAYING'; this.turn = this.kingdomOwner;
      }
      this.onUpdate(); return;
    }

    if (action.type === 'TRIX_DOUBLE' && this.phase === 'DOUBLING' && !this.doubleDecided[seat]) {
      const allowedIds = new Set(this.getDoubleableCards(seat).map(c => c.id));
      const reqIds = Array.isArray(action.cardIds) ? action.cardIds : [];
      let doubledAny = false;
      for (const cid of reqIds) { if (allowedIds.has(cid)) { this.doubledCards[cid] = seat; doubledAny = true; } }
      this.doubleDecided[seat] = true;
      if (doubledAny) this.lastEvent = { type: 'trix_double', seat, detail: reqIds.join(',') };
      if (this.doubleDecided.every(Boolean)) { this.phase = 'PLAYING'; this.turn = this.kingdomOwner; }
      this.onUpdate(); return;
    }

    if (action.type === 'PASS_TRIX' && this.phase === 'PLAYING' && this.currentContract === 'trix' && seat === this.turn) {
      if (!this.hands[seat].some(c => this.isTrixLegal(c))) {
        if (this.memory) this.memory.recordTrixPass(seat, this.trixTable);
        this.lastEvent = { type: 'pass', seat, detail: '' };
        this.advanceTrixTurn(); this.onUpdate();
      }
      return;
    }

    if (action.type === 'PLAY_CARD' && this.phase === 'PLAYING' && seat === this.turn) {
      const hand = this.hands[seat], idx = hand.findIndex(c => c.id === action.cardId);
      if (idx === -1) return;
      const card = hand[idx];

      if (this.currentContract === 'trix') {
        if (!this.isTrixLegal(card)) return;
        hand.splice(idx, 1);
        this.trixTable[card.s].push(card.v);
        this.trixTable[card.s].sort((a, b) => a - b);
        this.lastTrixPlayedId = card.id;
        if (this.memory) this.memory.recordTrixLadderPlay(seat, card);
        this.lastEvent = { type: 'card', seat, detail: card.id };
        if (hand.length === 0 && !this.trixFinishOrder.includes(seat)) {
          this.trixFinishOrder.push(seat);
          this.scores[seat] += [200, 150, 100, 50][this.trixFinishOrder.length - 1];
        }
        if (this.trixFinishOrder.length === 4) this.finishContract('🏆 انتهى طلب التريكس وتم توزيع النقاط (+200/+150/+100/+50)!');
        else this.advanceTrixTurn();
        this.onUpdate(); return;
      }

      if (!this.isTrickLegal(seat, card)) return;
      hand.splice(idx, 1);
      const isLead = this.trick.length === 0;
      if (isLead) this.leadSuit = card.s;
      const effectiveLead = isLead ? card.s : this.trick[0].card.s;
      this.trick.push({ seat, card, doubled: this.doubledCards[card.id] !== undefined });
      if (this.memory) this.memory.recordCard(seat, card, effectiveLead, isLead, null);
      this.lastEvent = { type: 'card', seat, detail: card.id };
      if (this.trick.length === 4) this.resolveTrick();
      else this.turn = (this.turn + 1) % 4;
      this.onUpdate(); return;
    }

    if (action.type === 'NEXT_ROUND' && this.phase === 'ROUND_END') {
      const maxPerKingdom = this.getKingdomContracts().length;
      if (this.usedContracts[this.kingdomOwner].length >= maxPerKingdom) this.kingdomOwner++;
      if (this.kingdomOwner >= 4) {
        this.phase = 'GAME_OVER';
        if (this.mode === 'team') {
          const sumA = this.scores[0] + this.scores[2], sumB = this.scores[1] + this.scores[3];
          const isTeamA = sumA >= sumB;
          this.winnerSeats = isTeamA ? [0, 2] : [1, 3];
          this.winner = isTeamA ? `الفريق الأول (مجموع ${sumA} نقطة)` : `الفريق الثاني (مجموع ${sumB} نقطة)`;
        } else {
          const maxScore = Math.max(...this.scores), winIdx = this.scores.indexOf(maxScore);
          this.winnerSeats = [winIdx]; this.winner = `مقعد ${winIdx + 1} (${maxScore} نقطة)`;
        }
      } else { this.round++; this.startNewContractRound(); }
      this.onUpdate();
    }
  }

  isTrixLegal(card) {
    const arr = this.trixTable[card.s];
    if (card.v === 9) return true;
    if (arr.length === 0) return false;
    return card.v === arr[0] - 1 || card.v === arr[arr.length - 1] + 1;
  }

  advanceTrixTurn() {
    let next = (this.turn + 1) % 4, tries = 0;
    while (this.hands[next].length === 0 && tries < 4) { next = (next + 1) % 4; tries++; }
    this.turn = next;
  }

  isTrickLegal(seat, card) {
    const effectiveLead = this.trick.length > 0 ? this.trick[0].card.s : null;
    if (!effectiveLead) return true;
    const hasLead = this.hands[seat].some(c => c.s === effectiveLead);
    return !hasLead || card.s === effectiveLead;
  }

  resolveTrick() {
    this.resolving = true;
    const effectiveLead = this.trick[0].card.s;
    let best = this.trick[0];
    for (let i = 1; i < 4; i++) if (this.trick[i].card.s === effectiveLead && this.trick[i].card.v > best.card.v) best = this.trick[i];
    const winnerSeat = best.seat;
    this.tricksWon[winnerSeat]++;
    const cards = this.trick.map(t => t.card);
    let earlyEnd = false, earlyMsg = '';

    if (this.currentContract === 'complex') {
      this.scores[winnerSeat] -= 15;
      const dCount = cards.filter(c => c.s === '♦').length;
      if (dCount > 0) { this.scores[winnerSeat] -= dCount * 10; this.diamondsEaten += dCount; }
      const qs = cards.filter(c => c.r === 'Q');
      for (const q of qs) {
        this.eatenPenalties[winnerSeat].push(q.id);
        const doubler = this.doubledCards[q.id];
        if (doubler !== undefined) { this.scores[winnerSeat] -= 50; if (winnerSeat !== doubler) this.scores[doubler] += 25; }
        else this.scores[winnerSeat] -= 25;
      }
      this.queensEaten += qs.length;
      const kh = cards.find(c => c.r === 'K' && c.s === '♥');
      if (kh) {
        this.eatenPenalties[winnerSeat].push(kh.id);
        const doubler = this.doubledCards[kh.id];
        if (doubler !== undefined) { this.scores[winnerSeat] -= 150; if (winnerSeat !== doubler) this.scores[doubler] += 75; }
        else this.scores[winnerSeat] -= 75;
        this.kingEaten = true;
        this.lastEvent = { type: 'king_eaten', seat: winnerSeat, detail: 'K♥' };
      }
    } else if (this.currentContract === 'collections') {
      this.scores[winnerSeat] -= 15;
    } else if (this.currentContract === 'diamonds') {
      const dCount = cards.filter(c => c.s === '♦').length;
      if (dCount > 0) {
        this.scores[winnerSeat] -= dCount * 10; this.diamondsEaten += dCount;
        if (this.diamondsEaten >= 13) { earlyEnd = true; earlyMsg = '♦️ انتهت جميع أوراق الديناري (13)!'; }
      }
    } else if (this.currentContract === 'queens') {
      const qs = cards.filter(c => c.r === 'Q');
      for (const q of qs) {
        this.eatenPenalties[winnerSeat].push(q.id);
        const doubler = this.doubledCards[q.id];
        if (doubler !== undefined) { this.scores[winnerSeat] -= 50; if (winnerSeat !== doubler) this.scores[doubler] += 25; }
        else this.scores[winnerSeat] -= 25;
      }
      if (qs.length > 0) { this.queensEaten += qs.length; if (this.queensEaten >= 4) { earlyEnd = true; earlyMsg = '👸 تم أكل البنات الأربع بالكامل!'; } }
    } else if (this.currentContract === 'king') {
      const kh = cards.find(c => c.r === 'K' && c.s === '♥');
      if (kh) {
        this.eatenPenalties[winnerSeat].push(kh.id);
        const doubler = this.doubledCards[kh.id];
        const callerPartner = (this.kingdomOwner + 2) % 4;
        const selfOrPartnerCalled = (winnerSeat === this.kingdomOwner) || (this.mode === 'team' && winnerSeat === callerPartner);

        if (doubler !== undefined) {
          this.scores[winnerSeat] -= 150;
          if (winnerSeat !== doubler) this.scores[doubler] += 75;
          earlyMsg = '👑 تم أكل شيخ الكبة المدبّل (-150 نقطة)!';
        } else if (selfOrPartnerCalled) {
          this.scores[winnerSeat] -= 150;
          earlyMsg = '👑💥 أكل شيخ الكبة على نفسه (تدبيل تلقائي -150 نقطة)!';
        } else {
          this.scores[winnerSeat] -= 75;
          earlyMsg = '👑 تم أكل شيخ الكبة (-75 نقطة)!';
        }
        this.kingEaten = true; earlyEnd = true;
        this.lastEvent = { type: 'king_eaten', seat: winnerSeat, detail: 'K♥' };
      }
    }

    this.trickWinnerSeat = winnerSeat;
    this.lastTrick = { cards: [...this.trick], winnerSeat };
    this.turn = winnerSeat;

    if (earlyEnd) {
      this.earlyEndNotice = `${earlyMsg} سينتهي الدق خلال 3 ثوانٍ`;
      this.earlyEndDeadline = Date.now() + EARLY_END_MS;
      setTimeout(() => {
        this.trick = []; this.trickWinnerSeat = -1; this.leadSuit = null;
        this.earlyEndNotice = ''; this.earlyEndDeadline = null; this.resolving = false;
        if (this.memory) this.memory.recordTrickEnd();
        this.finishContract(`✅ ${earlyMsg} انتهى الدق وتحدثت النقاط.`);
        this.onUpdate();
      }, EARLY_END_MS);
      return;
    }

    setTimeout(() => {
      this.trick = []; this.trickWinnerSeat = -1; this.leadSuit = null; this.resolving = false;
      if (this.memory) this.memory.recordTrickEnd();
      this.lastEvent = { type: 'trick_win', seat: winnerSeat, detail: '' };
      if (this.hands[0].length === 0) this.finishContract('✅ انتهى الطلب وتم تحديث جدول النقاط!');
      this.onUpdate();
    }, 1050);
  }

  finishContract(msg) {
    this.lastRoundSummary = msg;
    const rows = [];
    for (let i = 0; i < 4; i++) {
      const start = this.roundStartScores ? this.roundStartScores[i] : 0;
      rows.push({ type: 'player', seat: i, target: null, won: this.tricksWon[i], delta: this.scores[i] - start, total: this.scores[i] });
    }
    this.roundHistory.push({ round: this.round, label: `مملكة ${this.kingdomOwner + 1} • ${CONTRACT_NAMES[this.currentContract] || ''}`, rows: rows.map(r => ({ ...r })) });
    this.roundBreakdown = [...rows].sort((a, b) => b.total - a.total);
    this.phase = 'ROUND_END';
  }

  playBotTurn(seat, personality = null) {
    if (this.resolving) return;
    const p = personality || BotBrain.getPersonality(seat, this.botDifficulty);
    if (this.phase === 'CHOOSE_CONTRACT' && seat === this.kingdomOwner) {
      const avail = this.getKingdomContracts().filter(c => !this.usedContracts[seat].includes(c));
      if (avail.length) this.handleAction(seat, { type: 'CHOOSE_CONTRACT', contract: BotBrain.chooseTrixContract(this.hands[seat], avail) });
      return;
    }
    if (this.phase === 'DOUBLING' && !this.doubleDecided[seat]) {
      this.handleAction(seat, { type: 'TRIX_DOUBLE', cardIds: BotBrain.chooseTrixDoubles(this.hands[seat], this.currentContract, p) });
      return;
    }
    if (this.phase === 'PLAYING' && seat === this.turn) {
      const doubledList = Object.keys(this.doubledCards);
      if (this.currentContract === 'trix') {
        const legal = this.hands[seat].filter(c => this.isTrixLegal(c));
        if (legal.length) {
          let chosen = BotBrain.chooseTrixCard({
            contract: 'trix', hand: this.hands[seat], legal, trick: [], leadSuit: null,
            trixTable: this.trixTable, personality: p, seat, isTeamMode: this.mode === 'team',
            doubledCards: doubledList, memory: this.memory
          });
          if (!chosen || !this.isTrixLegal(chosen)) chosen = legal[0];
          this.handleAction(seat, { type: 'PLAY_CARD', cardId: chosen.id });
        } else this.handleAction(seat, { type: 'PASS_TRIX' });
      } else if (this.trick.length < 4) {
        const legal = this.hands[seat].filter(c => this.isTrickLegal(seat, c));
        if (legal.length) {
          let chosen = BotBrain.chooseTrixCard({
            contract: this.currentContract, hand: this.hands[seat], legal, trick: this.trick,
            leadSuit: this.trick.length > 0 ? this.trick[0].card.s : null,
            trixTable: this.trixTable, personality: p, seat, isTeamMode: this.mode === 'team',
            doubledCards: doubledList, memory: this.memory
          });
          if (!chosen || !this.isTrickLegal(seat, chosen)) chosen = legal[0];
          this.handleAction(seat, { type: 'PLAY_CARD', cardId: chosen.id });
        }
      }
    }
  }

  getCoachTip(seat) {
    if (!this.isTraining || this.resolving) return null;
    if (this.phase === 'CHOOSE_CONTRACT' && seat === this.kingdomOwner) {
      const avail = this.getKingdomContracts().filter(c => !this.usedContracts[seat].includes(c));
      const best = BotBrain.chooseTrixContract(this.hands[seat], avail);
      return { cardId: null, text: `🎓 اقتراح المدرّب لمملكتك: اختر (${CONTRACT_NAMES[best]}) لأنه الأنسب لتوزيع أوراقك.` };
    }
    if (this.phase === 'DOUBLING' && !this.doubleDecided[seat]) return { cardId: null, text: '🎓 التدبيل يضاعف العقوبة على من يأكلها ويعطيك نصفها مكافأة إذا تخلصت منها بأمان!' };
    if (this.phase === 'PLAYING' && seat === this.turn) {
      const legal = this.currentContract === 'trix' ? this.hands[seat].filter(c => this.isTrixLegal(c)) : this.hands[seat].filter(c => this.isTrickLegal(seat, c));
      if (!legal.length && this.currentContract === 'trix') return { cardId: null, text: '🎓 لا توجد ورقة متصلة بالسلم حالياً — اضغط (باس) لتمرير الدور.' };
      const dec = BotBrain.chooseTrixDecision({
        contract: this.currentContract, hand: this.hands[seat], legal, trick: this.trick,
        leadSuit: this.trick.length > 0 ? this.trick[0].card.s : null,
        trixTable: this.trixTable, personality: BotBrain.getPersonality(0, 'pro'),
        seat, isTeamMode: this.mode === 'team', doubledCards: Object.keys(this.doubledCards), memory: this.memory
      });
      if (dec.card) return { cardId: dec.card.id, text: `🎓 اقتراح المدرّب (${dec.card.r}${dec.card.s}): ${dec.reason}` };
    }
    return null;
  }

  getPublicState(seat) {
    const myHand = this.hands[seat] || [];
    let legalCardIds = [];
    if (this.phase === 'PLAYING' && this.turn === seat && !this.resolving) {
      legalCardIds = this.currentContract === 'trix' ? myHand.filter(c => this.isTrixLegal(c)).map(c => c.id) : myHand.filter(c => this.isTrickLegal(seat, c)).map(c => c.id);
    }
    const playerDetails = [];
    for (let i = 0; i < 4; i++) {
      const start = this.roundStartScores ? this.roundStartScores[i] : 0;
      const curDelta = this.scores[i] - start;
      playerDetails.push({
        seat: i, bidLabel: i === this.kingdomOwner ? (CONTRACT_NAMES[this.currentContract] || 'صاحب المملكة') : '—',
        wonLabel: `دق ${curDelta >= 0 ? '+' : ''}${curDelta}`, roundPts: curDelta, total: this.scores[i],
        eatenCards: this.showEatenCards ? this.eatenPenalties[i] : []
      });
    }
    return {
      game: 'trix', mode: this.mode, isComplex: this.isComplex, isTraining: this.isTraining, coachTip: this.getCoachTip(seat),
      doublingEnabled: this.doublingEnabled, showEatenCards: this.showEatenCards,
      availableContracts: this.getKingdomContracts(),
      doubledCardIds: Object.keys(this.doubledCards),
      myDoubleableCards: this.phase === 'DOUBLING' && !this.doubleDecided[seat] ? this.getDoubleableCards(seat) : [],
      phase: this.phase, round: this.round, scores: this.scores,
      teamTotals: { teamA: this.scores[0] + this.scores[2], teamB: this.scores[1] + this.scores[3] },
      playerDetails, kingdomOwner: this.kingdomOwner, currentContract: this.currentContract,
      usedContracts: this.usedContracts[this.kingdomOwner] || [], turn: this.turn, activeSeat: this.getActiveSeat(),
      trick: this.trick, trickWinnerSeat: this.trickWinnerSeat, earlyEndNotice: this.earlyEndNotice,
      earlyEndDeadline: this.earlyEndDeadline, lastTrick: this.lastTrick,
      trixTable: this.trixTable, lastTrixPlayedId: this.lastTrixPlayedId,
      queensEaten: this.queensEaten, diamondsEaten: this.diamondsEaten,
      lastRoundSummary: this.lastRoundSummary, roundBreakdown: this.roundBreakdown, roundHistory: this.roundHistory,
      winner: this.winner, winnerSeats: this.winnerSeats, lastEvent: this.lastEvent,
      handCounts: this.hands.map(h => h.length), myHand, legalCardIds
    };
  }
}
module.exports = TrixEngine;
