// ============================================================
// Barteh Pro Logical Bot Brain & Smart Coach (v13.0)
// ============================================================

const SUITS = ['♠', '♥', '♣', '♦'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUIT_NAMES_AR = { '♠': 'البستوني', '♥': 'الكبة', '♣': 'السباتي', '♦': 'الديناري' };

const BOT_PERSONALITIES = [
  {
    id: 'analyst', name: 'أبو شاكر', title: 'المحنّك', badge: '🧠',
    iq: 0.98, aggression: 0.14, trumpLeadBias: 0.72, thinkMin: 880, thinkMax: 1500,
    phrases: {
      partnerWin: ['كفو عليك 👏', 'لعبة معلمين 🎯', 'أحلى شريك 🔥'],
      daqqaAck: ['أبشر، وصلت الإشارة 👊', 'فهمت عليك يا شريك 👌'],
      kingEaten: ['يا ساتر راح شيخ الكبة! 😱', 'مبروك الشيخ يا بطل 😂'],
      doubleBroken: ['راح الدبل عليك يا بطل 🔥', 'الحسابات كانت غلط بالدبل 🧠'],
      kaboot: ['كبوت عالمي! 👑', 'يا لطيف عالكبوت 🔥'],
      trixDouble: ['دبّلناها! خليك جاهز ⚡', 'تحدي التدبيل شغال 🔥']
    }
  },
  {
    id: 'bold', name: 'أبو العبد', title: 'الجريء', badge: '🔥',
    iq: 0.90, aggression: 0.68, trumpLeadBias: 0.85, thinkMin: 680, thinkMax: 1180,
    phrases: {
      partnerWin: ['هيك الشغل يا كبير 🔥', 'نار يا حبيبي نار 👏'],
      daqqaAck: ['جاييك الطرنيب والطلب 👊🔥', 'على راسي أحلى دقّة!'],
      kingEaten: ['أكلها الشيخ وبالهنا والشفا 😂🔥', 'ضربة معلم! 😱'],
      doubleBroken: ['الدبل للمغامرين بس 🔥😎', 'انكسر الدبل! يا ساتر 💥'],
      kaboot: ['سحق شامل! كبوت 👑🔥', 'ما خلينا شي عالطاولة 💪'],
      trixDouble: ['تدبيل نار! مين قدّها 🔥', 'دبّلها وخلّي اللعب يحمى!']
    }
  },
  {
    id: 'cautious', name: 'أبو سمرة', title: 'الحذر', badge: '🛡️',
    iq: 0.93, aggression: -0.38, trumpLeadBias: 0.45, thinkMin: 980, thinkMax: 1650,
    phrases: {
      partnerWin: ['ممتاز، خليك هادي 🛡️', 'أحسنت يا شريك 👏'],
      daqqaAck: ['تمام، مسجّلة عندي 👊', 'وصلت يا غالي 🛡️'],
      kingEaten: ['الحمد لله ما إجا عندي 😅', 'يا ساتر عالشيخ 😱'],
      doubleBroken: ['قلتلكم الدبل فيه خطورة 🛡️', 'الحذر واجب يا جماعة 😅'],
      kaboot: ['ما شاء الله كبوت نظيف 👑', 'لعبة محسوبة صح 🎯'],
      trixDouble: ['التدبيل خطير، لازم ننتبه 🛡️', 'خليكم حذرين من المدبّلة!']
    }
  },
  {
    id: 'adaptive', name: 'جيميني', title: 'المتعلّم', badge: '⚡',
    iq: 0.96, aggression: 0.12, trumpLeadBias: 0.65, thinkMin: 760, thinkMax: 1350,
    phrases: {
      partnerWin: ['تناغم ممتاز ⚡', 'قرأتها صح 👏'],
      daqqaAck: ['إشارة واضحة، تم التنفيذ ⚡👊', 'وصلت يا شريك 🎯'],
      kingEaten: ['انتهى شيخ الكبة! ⚡😱', 'توقيت قاتل للشيخ!'],
      doubleBroken: ['سجّلت الملاحظة، الدبل انكسر ⚡', 'مغامرة قوية بس ما زبطت 😅'],
      kaboot: ['أداء مثالي 100% — كبوت! 👑⚡', 'يا سلام عالسيطرة 🔥'],
      trixDouble: ['قرأت التحدي، تم التدبيل ⚡', 'لعبة حماسية مع التدبيل!']
    }
  }
];

function getPersonality(seatIndex, difficulty = 'pro') {
  const base = BOT_PERSONALITIES[seatIndex % BOT_PERSONALITIES.length];
  if (difficulty === 'medium') {
    return { ...base, iq: Math.max(0.68, base.iq - 0.22), difficulty: 'medium' };
  }
  return { ...base, difficulty: 'pro' };
}

class SessionLearning {
  constructor() {
    this.seatStats = [0, 1, 2, 3].map(() => ({
      rounds: 0, bidsTotal: 0, successes: 0, breaks: 0, earlyTrumpLeads: 0, riskOffset: 0
    }));
  }
  recordBidOutcome(seat, bid, tricksWon, succeeded) {
    const st = this.seatStats[seat];
    if (!st) return;
    st.rounds++;
    st.bidsTotal += bid;
    if (succeeded) {
      st.successes++;
      const surplus = tricksWon - bid;
      if (surplus >= 2) st.riskOffset = Math.min(0.8, st.riskOffset + 0.16);
      else st.riskOffset = Math.min(0.55, st.riskOffset + 0.05);
    } else {
      st.breaks++;
      st.riskOffset = Math.max(-1.0, st.riskOffset - 0.32);
    }
  }
  recordTrumpLead(seat) {
    if (this.seatStats[seat]) this.seatStats[seat].earlyTrumpLeads++;
  }
  getAdaptiveOffset(mySeat) {
    const opp1 = this.seatStats[(mySeat + 1) % 4];
    const opp2 = this.seatStats[(mySeat + 3) % 4];
    const totalRounds = opp1.rounds + opp2.rounds;
    if (totalRounds < 2) return 0;
    const avgOppBid = (opp1.bidsTotal + opp2.bidsTotal) / totalRounds;
    const breakRate = (opp1.breaks + opp2.breaks) / totalRounds;
    if (breakRate >= 0.45) return -0.22;
    if (avgOppBid >= 4.2) return 0.18;
    return 0;
  }
}

class RoundMemory {
  constructor() { this.reset(); }
  reset() {
    this.played = new Set();
    this.playedBySuit = { '♠': 0, '♥': 0, '♣': 0, '♦': 0 };
    this.suitLeadCounts = { '♠': 0, '♥': 0, '♣': 0, '♦': 0 };
    this.voids = [new Set(), new Set(), new Set(), new Set()];
    this.knownPublicCards = [[], [], [], []];
    this.openedSuits = [null, null, null, null];
    this.highPlayedBySeat = [0, 1, 2, 3].map(() => ({ '♠': 0, '♥': 0, '♣': 0, '♦': 0 }));
    this.trixSuitPlays = [0, 1, 2, 3].map(() => ({ '♠': 0, '♥': 0, '♣': 0, '♦': 0 }));
    this.trixPassedSuits = [new Set(), new Set(), new Set(), new Set()];
    this.heartsLeadCount = 0;
    this.heartCutOccurred = false;
    this.partnerHighHeartOnSecond = [false, false, false, false];
    this.heartProbed = false;
    this.tricksPlayed = 0;
  }
  recordRevealedCards(revealedList) {
    if (!Array.isArray(revealedList)) return;
    for (const item of revealedList) {
      if (item && item.card && this.knownPublicCards[item.seat]) {
        this.knownPublicCards[item.seat].push(item.card);
      }
    }
  }
  recordCard(seat, card, leadSuit, isLead = false, trumpSuit = null) {
    if (!card || this.played.has(card.id)) return;
    this.played.add(card.id);
    if (this.playedBySuit[card.s] !== undefined) this.playedBySuit[card.s]++;
    if (isLead && this.suitLeadCounts[card.s] !== undefined) {
      this.suitLeadCounts[card.s]++;
      if (card.s === '♥') {
        this.heartProbed = true;
        this.heartsLeadCount++;
      }
    }
    if (leadSuit === '♥' && this.heartsLeadCount >= 2 && card.s === '♥' && card.v >= 8) {
      this.partnerHighHeartOnSecond[seat] = true;
    }
    if (leadSuit === '♥' && card.s !== '♥') {
      this.heartCutOccurred = true;
    }
    if (card.v >= 10 && this.highPlayedBySeat[seat]) {
      this.highPlayedBySeat[seat][card.s]++;
    }
    if (this.knownPublicCards[seat]) {
      this.knownPublicCards[seat] = this.knownPublicCards[seat].filter(c => c.id !== card.id);
    }
    if (isLead && card.s !== trumpSuit && !this.openedSuits[seat]) {
      this.openedSuits[seat] = card.s;
    }
    if (leadSuit && card.s !== leadSuit && this.voids[seat]) {
      this.voids[seat].add(leadSuit);
    }
  }
  recordTrixLadderPlay(seat, card) {
    if (!card) return;
    this.played.add(card.id);
    if (this.trixSuitPlays[seat] && this.trixSuitPlays[seat][card.s] !== undefined) {
      this.trixSuitPlays[seat][card.s]++;
    }
  }
  recordTrixPass(seat, trixTable) {
    if (!trixTable || !this.trixPassedSuits[seat]) return;
    for (const s of SUITS) {
      if (trixTable[s] && trixTable[s].length > 0) this.trixPassedSuits[seat].add(s);
    }
  }
  isQueenPlayed(suit) { return this.played.has(`Q${suit}`); }
  partnerShedHighInSuit(seat, suit) {
    const p = (seat + 2) % 4;
    return (this.voids[p] && this.voids[p].has(suit)) || (this.highPlayedBySeat[p] && this.highPlayedBySeat[p][suit] >= 1);
  }
  recordTrickEnd() { this.tricksPlayed++; }
  isVoid(seat, suit) { return this.voids[seat] && this.voids[seat].has(suit); }
  getPartnerPreferredSuit(seat) { return this.openedSuits[(seat + 2) % 4] || null; }
  seatKnownHigher(seat, card) {
    const list = this.knownPublicCards[seat] || [];
    return list.some(c => c.s === card.s && c.v > card.v);
  }
  getPlayedCount(suit) { return this.playedBySuit[suit] || 0; }
  countRemainingInSuit(suit, myHand) {
    const myCount = myHand.filter(c => c.s === suit).length;
    return Math.max(0, 13 - this.getPlayedCount(suit) - myCount);
  }
  countRemainingHigher(card, myHand) {
    const mySameSuit = new Set(myHand.filter(c => c.s === card.s).map(c => c.v));
    let higher = 0;
    for (let v = card.v + 1; v < 13; v++) {
      const id = `${RANKS[v]}${card.s}`;
      if (!this.played.has(id) && !mySameSuit.has(v)) higher++;
    }
    return higher;
  }
  isMaster(card, myHand) { return this.countRemainingHigher(card, myHand) === 0; }
}

function computePartnerSignal(hand) {
  let maxSuitLen = 0, honors = 0;
  const counts = { '♠': 0, '♥': 0, '♣': 0, '♦': 0 };
  for (const c of hand) {
    counts[c.s]++;
    if (counts[c.s] > maxSuitLen) maxSuitLen = counts[c.s];
    if (c.v >= 12) honors += 1.5;
    else if (c.v === 11) honors += 1.0;
    else if (c.v === 10) honors += 0.6;
  }
  const power = honors + (maxSuitLen >= 5 ? 1.5 : (maxSuitLen === 4 ? 0.6 : 0));
  if (power >= 5.2) return 'جيد جداً';
  if (power >= 2.8) return 'جيد';
  return 'سيئ';
}

function parsePartnerSignalBonus(signalText) {
  if (!signalText) return 2.0;
  if (signalText.includes('جيد جداً')) return 3.3;
  if (signalText.includes('جيد')) return 2.1;
  if (signalText.includes('سيئ')) return 0.75;
  return 2.0;
}

function evaluateHandTricks(hand, trumpSuit, personality, learning, seat, memory = null) {
  let expected = 0;
  const bySuit = { '♠': [], '♥': [], '♣': [], '♦': [] };
  for (const c of hand) bySuit[c.s].push(c);

  const trumps = trumpSuit ? bySuit[trumpSuit] : [];
  const trumpCount = trumps.length;

  for (const c of trumps) {
    if (c.v === 12) expected += 1.0;
    else if (c.v === 11) expected += (trumpCount >= 2 ? 0.92 : 0.55);
    else if (c.v === 10) expected += (trumpCount >= 3 ? 0.78 : 0.35);
    else if (c.v === 9) expected += (trumpCount >= 4 ? 0.55 : 0.2);
  }
  if (trumpCount >= 4) expected += (trumpCount - 3) * 0.85;

  for (const s of SUITS) {
    if (s === trumpSuit) continue;
    const list = bySuit[s];
    const len = list.length;
    if (len === 0 && trumpCount >= 2) expected += 0.85;
    else if (len === 1 && trumpCount >= 2) expected += 0.45;
    for (const c of list) {
      if (c.v === 12) expected += (len <= 4 ? 0.95 : 0.75);
      else if (c.v === 11 && len >= 2) expected += (len <= 4 ? 0.68 : 0.42);
      else if (c.v === 10 && len >= 3) expected += 0.32;
    }
    if (trumpCount >= 5 && len >= 4 && list.filter(c => c.v >= 10).length >= 2) expected += 0.85;
  }

  if (memory && trumpSuit) {
    const opp1 = (seat + 1) % 4, opp2 = (seat + 3) % 4;
    const oppHasKnownHighTrump =
      (memory.knownPublicCards[opp1] || []).some(c => c.s === trumpSuit && c.v >= 11) ||
      (memory.knownPublicCards[opp2] || []).some(c => c.s === trumpSuit && c.v >= 11);
    if (oppHasKnownHighTrump) expected -= 0.35;
  }

  const learnedOffset = learning && learning.seatStats[seat] ? learning.seatStats[seat].riskOffset : 0;
  const adaptiveOffset = (personality.id === 'adaptive' && learning) ? learning.getAdaptiveOffset(seat) : 0;
  const noise = (1 - personality.iq) * (Math.random() - 0.5) * 0.95;
  return Math.max(0, expected + personality.aggression * 0.55 + learnedOffset + adaptiveOffset + noise);
}

function pickSmartDiscard(candidates, hand, trump, memory) {
  const nonTrumps = candidates.filter(c => c.s !== trump);
  const pool = nonTrumps.length ? nonTrumps : candidates;
  const bySuit = { '♠': [], '♥': [], '♣': [], '♦': [] };
  for (const c of hand) bySuit[c.s].push(c);

  const scored = pool.map(c => {
    let keepScore = c.v;
    const suitCards = bySuit[c.s] || [];
    const hasKing = suitCards.some(x => x.v === 11);
    const hasQueen = suitCards.some(x => x.v === 10);
    if (hasKing && c.v < 11 && suitCards.length === 2) keepScore += 18;
    if (hasQueen && c.v < 10 && suitCards.length === 3) keepScore += 12;
    if (memory && memory.isMaster(c, hand)) keepScore += 30;
    return { c, keepScore };
  });
  scored.sort((a, b) => a.keepScore - b.keepScore);
  return scored[0].c;
}

function findStrongSideSuit(hand, trump) {
  const bySuit = { '♠': [], '♥': [], '♣': [], '♦': [] };
  for (const c of hand) { if (c.s !== trump) bySuit[c.s].push(c); }
  let bestSuit = null, bestScore = 0;
  for (const s of SUITS) {
    if (s === trump) continue;
    const list = bySuit[s].sort((a, b) => b.v - a.v);
    if (list.length < 3) continue;
    const highCount = list.filter(c => c.v >= 9).length;
    if ((list.length >= 4 && highCount >= 2) || (list.length >= 3 && highCount >= 3)) {
      const sc = list.length * 2 + highCount * 3;
      if (sc > bestScore) { bestScore = sc; bestSuit = { suit: s, cards: list }; }
    }
  }
  return bestSuit;
}

function shouldBotDaqqa({ seat, chosenCard, hand, trick, trump, daqqaAvailable, isTeamMode }) {
  if (!isTeamMode || !daqqaAvailable || !chosenCard || chosenCard.s === trump) return false;
  const remainingSameSuit = hand.filter(c => c.s === chosenCard.s && c.id !== chosenCard.id);
  const trumpsCount = hand.filter(c => c.s === trump).length;
  if (trick.length > 0 && remainingSameSuit.length === 0 && trumpsCount >= 2 && Math.random() < 0.45) return true;
  if (remainingSameSuit.some(c => c.v === 12) && Math.random() < 0.35) return true;
  return false;
}

function chooseTrickDecision({
  seat, hand, legal, trick, leadSuit, trump, isTeamMode,
  memory, personality, learning, partnerDaqqaSuit = null,
  scores = null, bids = null, tricksWon = null
}) {
  const actualLead = (trick && trick.length > 0) ? trick[0].card.s : null;
  let safeLegal = legal;
  if (actualLead) {
    const sameSuit = hand.filter(c => c.s === actualLead);
    safeLegal = sameSuit.length > 0 ? sameSuit : hand;
  }
  if (!safeLegal || !safeLegal.length) return { card: null, reason: '' };
  if (safeLegal.length === 1) return { card: safeLegal[0], reason: 'الورقة الوحيدة المسموحة من هذا النوع.' };

  const partner = (seat + 2) % 4;
  const oppLeft = (seat + 1) % 4;
  const oppRight = (seat + 3) % 4;
  const smartCheck = Math.random() < personality.iq;

  const myBid = bids && bids[seat] !== null ? bids[seat] : null;
  const myWon = tricksWon ? (tricksWon[seat] || 0) : 0;
  const targetMet = myBid !== null && myWon >= myBid;
  const partnerNeedsRescue = isTeamMode && scores && scores[partner] <= 0 && scores[seat] > 15;

  if (!actualLead) {
    if (partnerDaqqaSuit) {
      const req = safeLegal.filter(c => c.s === partnerDaqqaSuit).sort((a, b) => b.v - a.v);
      if (req.length) return { card: req[0], reason: `استجابة لدقّة شريكك بطلب ${SUIT_NAMES_AR[partnerDaqqaSuit]}.` };
    }

    const trumpsInHand = safeLegal.filter(c => c.s === trump).sort((a, b) => b.v - a.v);
    const nonTrumps = safeLegal.filter(c => c.s !== trump);
    const remEnemyTrumps = memory ? memory.countRemainingInSuit(trump, hand) : 4;
    const strongSide = findStrongSideSuit(hand, trump);

    // 1) 5+ طرنيب (أو طرنيب طويل) + نوع جانبي قوي -> سحب الطرنيب أولاً
    if (smartCheck && trumpsInHand.length >= 4 && remEnemyTrumps > 0 && (trumpsInHand.length >= 5 || strongSide)) {
      if (learning) learning.recordTrumpLead(seat);
      return {
        card: trumpsInHand[0],
        reason: `سحب الطرنيب لتنظيف أيدي الخصوم (تبقّى ${remEnemyTrumps} طرنيب خارج يدك) قبل الاستيلاء بالنوع القوي.`
      };
    }

    // 2) الاستيلاء بالنوع القوي أو تطيير الورقة الأعلى الناقصة (مثل القص أو الختيار)
    if (smartCheck && strongSide && (remEnemyTrumps === 0 || trumpsInHand.length <= 1)) {
      const topCard = strongSide.cards[0];
      if (memory && memory.isMaster(topCard, hand)) {
        return { card: topCard, reason: `الاستيلاء على اللطوش بالورقة الأعلى في ${SUIT_NAMES_AR[strongSide.suit]} بعد نفاد طرنيب الخصوم.` };
      }
      if (memory && memory.countRemainingHigher(topCard, hand) === 1 && strongSide.cards.length >= 3) {
        return { card: topCard, reason: `تطيير الورقة الأعلى الناقصة في ${SUIT_NAMES_AR[strongSide.suit]} لكي تصبح باقي أوراقك ماسترات مضمونة.` };
      }
    }

    // 3) تناغم الشركاء: العودة بالنوع الذي افتتحه الشريك
    if (isTeamMode && smartCheck && memory) {
      const prefSuit = memory.getPartnerPreferredSuit(seat);
      if (prefSuit && prefSuit !== trump) {
        const prefCards = nonTrumps.filter(c => c.s === prefSuit).sort((a, b) => b.v - a.v);
        if (prefCards.length && !memory.isVoid(oppLeft, prefSuit) && !memory.isVoid(oppRight, prefSuit)) {
          return { card: prefCards[0], reason: `تناغم مع شريكك: العودة بنوع ${SUIT_NAMES_AR[prefSuit]} الذي افتتحه سابقاً.` };
        }
      }
    }

    // 4) إنقاذ الشريك السالب
    if (partnerNeedsRescue && nonTrumps.length && Math.random() < 0.72) {
      const lowSafe = nonTrumps.filter(c => !memory || (!memory.isVoid(oppLeft, c.s) && !memory.isVoid(oppRight, c.s))).sort((a, b) => a.v - b.v);
      if (lowSafe.length) return { card: lowSafe[0], reason: 'تمرير الدور لشريكك لمساعدته على الخروج من الرصيد السالب.' };
    }

    // 5) ماستر مضمون
    if (smartCheck && memory && nonTrumps.length) {
      const safeMasters = nonTrumps.filter(c =>
        memory.isMaster(c, hand) &&
        (remEnemyTrumps === 0 || (memory.countRemainingInSuit(c.s, hand) > 0 && !memory.isVoid(oppLeft, c.s) && !memory.isVoid(oppRight, c.s)))
      ).sort((a, b) => b.v - a.v);
      if (safeMasters.length) return { card: safeMasters[0], reason: `لعب الورقة الماستر المضمونة (${safeMasters[0].r}${safeMasters[0].s}).` };
    }

    // 6) صناعة القطع المبكّر
    if (smartCheck && trumpsInHand.length >= 3 && nonTrumps.length && (!memory || memory.tricksPlayed <= 5)) {
      const counts = { '♠': 0, '♥': 0, '♣': 0, '♦': 0 };
      for (const c of nonTrumps) counts[c.s]++;
      const shortWeak = nonTrumps.filter(c => counts[c.s] === 1 && c.v <= 9).sort((a, b) => a.v - b.v);
      if (shortWeak.length) return { card: shortWeak[0], reason: `تفريغ نوع ${SUIT_NAMES_AR[shortWeak[0].s]} القصير لفتح باب الطرنبة لاحقاً.` };
    }

    if (smartCheck && memory && nonTrumps.length) {
      const safeNonTrumps = nonTrumps.filter(c =>
        memory.countRemainingInSuit(c.s, hand) > 0 &&
        !memory.isVoid(oppLeft, c.s) && !memory.isVoid(oppRight, c.s) &&
        !memory.seatKnownHigher(oppLeft, c) && !memory.seatKnownHigher(oppRight, c)
      );
      if (safeNonTrumps.length) {
        return { card: pickSmartDiscard(safeNonTrumps, hand, trump, memory), reason: 'افتتاح آمن مع حماية الأوراق العالية وتجنب أنواع قطع الخصوم.' };
      }
    }
    return { card: pickSmartDiscard(safeLegal, hand, trump, memory), reason: 'افتتاح متوازن لحماية أوراقك القوية.' };
  }

  let best = trick[0];
  for (let i = 1; i < trick.length; i++) {
    const cur = trick[i];
    const curT = cur.card.s === trump, bestT = best.card.s === trump;
    if (curT && !bestT) best = cur;
    else if (curT && bestT && cur.card.v > best.card.v) best = cur;
    else if (!curT && !bestT && cur.card.s === actualLead && cur.card.v > best.card.v) best = cur;
  }

  const partnerWinning = isTeamMode && best.seat === partner;
  const isLastToPlay = trick.length === 3;
  const isThirdHand = trick.length === 2;
  const partnerCardIsMaster = smartCheck && memory && best.card.s === actualLead && memory.isMaster(best.card, hand);
  const nextOppVoidInLead = smartCheck && memory && memory.isVoid((seat + 1) % 4, actualLead);

  if (partnerWinning && (isLastToPlay || best.card.s === trump || partnerCardIsMaster || partnerNeedsRescue || (best.card.v >= 11 && !nextOppVoidInLead))) {
    return { card: pickSmartDiscard(safeLegal, hand, trump, memory), reason: 'شريكك رابح اللطشة بالفعل — نرمي أرخص ورقة ونوفّر أوراقك القوية والطرنيب.' };
  }

  const winningCards = safeLegal.filter(c => {
    const cT = c.s === trump, bT = best.card.s === trump;
    if (cT && !bT) return true;
    if (cT && bT) return c.v > best.card.v;
    return !bT && c.s === actualLead && c.v > best.card.v;
  });

  if (winningCards.length) {
    const oppNeedsTricks = !bids || bids[best.seat] === null || (tricksWon && tricksWon[best.seat] < bids[best.seat]);
    const nonTrumpWinners = winningCards.filter(c => c.s !== trump).sort((a, b) => a.v - b.v);
    if (nonTrumpWinners.length) {
      if (isLastToPlay || !smartCheck) return { card: nonTrumpWinners[0], reason: 'أكل اللطشة بأصغر ورقة كافية للفوز وتوفير الأعلى.' };
      if (isThirdHand) {
        const masterWin = memory && nonTrumpWinners.find(c => memory.isMaster(c, hand));
        return { card: masterWin || nonTrumpWinners[nonTrumpWinners.length - 1], reason: 'قاعدة اللاعب الثالث: العب عالياً لضمان اللطشة أو إجبار الخصم على حرق ورقة كبيرة.' };
      }
      const masterWin = memory && nonTrumpWinners.find(c => memory.isMaster(c, hand));
      return { card: masterWin || nonTrumpWinners[0], reason: 'أكل اللطشة بذكاء مع الحفاظ على التوازن.' };
    }
    if (!targetMet || oppNeedsTricks) {
      winningCards.sort((a, b) => a.v - b.v);
      return { card: winningCards[0], reason: 'الطرنبة بأصغر طرنيب كافٍ لكسب اللطشة ومنع الخصم.' };
    }
  }

  return { card: pickSmartDiscard(safeLegal, hand, trump, memory), reason: 'لا يمكن ربح هذه اللطشة — التخلص من ورقة ضعيفة مع حماية الملوك والبنات.' };
}

function chooseTrickCard(params) { return chooseTrickDecision(params).card; }

// ============================================================
// v11.0 Trix Pro Contract Selection (User's Exact Logic)
// ============================================================
function chooseTrixContract(hand, availableContracts) {
  const bySuit = { '♠': [], '♥': [], '♣': [], '♦': [] };
  for (const c of hand) bySuit[c.s].push(c);
  for (const s of SUITS) bySuit[s].sort((a, b) => b.v - a.v);

  const hasKH = hand.some(c => c.r === 'K' && c.s === '♥');
  const heartsLen = bySuit['♥'].length;
  const nonHeartLens = ['♠', '♣', '♦'].map(s => bySuit[s].length).sort((a, b) => a - b);
  const hasVeryShortNonHeart = nonHeartLens[0] <= 2 || (nonHeartLens[0] + nonHeartLens[1] <= 3);

  // 1) تريكس: ورق عالٍ ومتسلسل قدر الإمكان
  const highCount = hand.filter(c => c.v >= 8).length;
  let seqLinks = 0;
  for (const s of SUITS) {
    const arr = bySuit[s];
    for (let i = 0; i < arr.length - 1; i++) if (arr[i].v - arr[i + 1].v === 1) seqLinks++;
  }
  const jacks = hand.filter(c => c.r === 'J').length;
  const trixScore = highCount * 1.6 + seqLinks * 1.5 + jacks * 1.4 - 6;

  // 2) شيخ الكبة: لديه K♥ + 4 كبة على الأقل + نوع أو نوعين قصيرين (<= 3 ورقات)
  let kingScore = -6;
  if (hasKH) {
    const otherHearts = heartsLen - 1;
    if (otherHearts >= 4 && hasVeryShortNonHeart) kingScore = 13.5;
    else if (otherHearts >= 3 && nonHeartLens[0] <= 2) kingScore = 9.5;
    else kingScore = -12;
  } else {
    const hasAH = hand.some(c => c.r === 'A' && c.s === '♥');
    kingScore = (hasAH && heartsLen <= 2) ? -5 : (heartsLen >= 3 ? 5.5 : 4.0);
  }

  // 3) البنات: ورق ضعيف + نوع قليل + كل بنت محمية بـ 3 ورقات على الأقل
  const avgVal = hand.reduce((s, c) => s + c.v, 0) / Math.max(1, hand.length);
  const queensHeld = hand.filter(c => c.r === 'Q');
  const allQueensProtected = queensHeld.every(q => bySuit[q.s].length >= 4);
  const minSuitLen = Math.min(...SUITS.map(s => bySuit[s].length));
  let queensScore = (7.2 - avgVal) * 2.1 + (minSuitLen <= 2 ? 2.5 : 0);
  if (queensHeld.length > 0) queensScore += allQueensProtected ? 3.5 : -6.5 * queensHeld.length;

  // 4) اللطوش: ورق ضعيف (<= 3 لطوش) + نوع خفيف لتهريب العالي
  const likelyTricks = hand.filter(c => c.v >= 11).length + (hand.filter(c => c.v === 10).length * 0.5);
  const collectionsScore = (likelyTricks <= 3 ? (4.5 - likelyTricks) * 2.8 : -4) + (minSuitLen <= 2 ? 2.2 : 0) + (6.8 - avgVal);

  // 5) الديناري: ديناري ضعيف + إمكانية تفريغ نوع آخر لتحميل الديناري
  const dCards = bySuit['♦'];
  const highDiamonds = dCards.filter(c => c.v >= 9).length;
  const nonDLens = ['♠', '♥', '♣'].map(s => bySuit[s].length).sort((a, b) => a - b);
  const diamondsScore = (highDiamonds === 0 ? 7.5 : (highDiamonds === 1 ? 3.5 : -3 * highDiamonds))
    + (dCards.length <= 3 ? 2.0 : 0) + (nonDLens[0] <= 2 ? 2.8 : 0);

  const complexScore = (queensScore + collectionsScore + diamondsScore + kingScore) / 4;
  const scores = { trix: trixScore, king: kingScore, queens: queensScore, collections: collectionsScore, diamonds: diamondsScore, complex: complexScore };
  availableContracts.sort((a, b) => (scores[b] || 0) - (scores[a] || 0));
  return availableContracts[0];
}

function chooseTrixDoubles(hand, contract, personality) {
  const doubles = [];
  if (contract === 'king') {
    const kh = hand.find(c => c.r === 'K' && c.s === '♥');
    const hearts = hand.filter(c => c.s === '♥').length;
    const minOther = Math.min(...['♠', '♣', '♦'].map(s => hand.filter(c => c.s === s).length));
    if (kh && hearts >= 5 && minOther <= 2) doubles.push(kh.id);
    else if (kh && hearts >= 4 && minOther <= 1 && personality.aggression >= 0.1) doubles.push(kh.id);
  } else if (contract === 'queens' || contract === 'complex') {
    if (contract === 'complex') {
      const kh = hand.find(c => c.r === 'K' && c.s === '♥');
      const hearts = hand.filter(c => c.s === '♥').length;
      const minOther = Math.min(...['♠', '♣', '♦'].map(s => hand.filter(c => c.s === s).length));
      if (kh && hearts >= 5 && minOther <= 2) doubles.push(kh.id);
    }
    for (const q of hand.filter(c => c.r === 'Q')) {
      if (hand.filter(c => c.s === q.s).length >= 4) doubles.push(q.id);
    }
  }
  return doubles;
}

// ============================================================
// v11.0 Trix Pro Card Decision Engine (All 5 Contracts + Memory + Partnership)
// ============================================================
function chooseTrixDecision({
  contract, hand, legal, trick, leadSuit, trixTable, personality,
  seat = 0, isTeamMode = false, doubledCards = [], memory = null
}) {
  const actualLead = (contract !== 'trix' && trick && trick.length > 0) ? trick[0].card.s : null;
  let safeLegal = legal;
  if (actualLead) {
    const sameSuit = hand.filter(c => c.s === actualLead);
    safeLegal = sameSuit.length > 0 ? sameSuit : hand;
  }
  if (!safeLegal || !safeLegal.length) return { card: null, reason: '' };
  if (safeLegal.length === 1) return { card: safeLegal[0], reason: 'الورقة الوحيدة المتاحة للعب الآن.' };

  const partner = (seat + 2) % 4;
  const opp1 = (seat + 1) % 4;
  const opp2 = (seat + 3) % 4;
  const doubledSet = new Set(doubledCards || []);

  // A) طلب التريكس (السلم حول J): مساعدة الشريك + خنق الخصوم
  if (contract === 'trix') {
    const scored = safeLegal.map(c => {
      let sc = 0;
      const mySameSuit = hand.filter(h => h.s === c.s);
      const unlocksUp = c.v >= 9 ? mySameSuit.filter(h => h.v > c.v).length : 0;
      const unlocksDown = c.v <= 9 ? mySameSuit.filter(h => h.v < c.v).length : 0;
      sc += (unlocksUp + unlocksDown) * 5.2;

      if (isTeamMode && memory && memory.trixSuitPlays) {
        const partnerPlays = memory.trixSuitPlays[partner][c.s] || 0;
        const oppPlays = (memory.trixSuitPlays[opp1][c.s] || 0) + (memory.trixSuitPlays[opp2][c.s] || 0);
        const partnerPassedSuit = memory.trixPassedSuits && memory.trixPassedSuits[partner].has(c.s);
        if (partnerPlays >= 2) sc += 6.0;
        else if (partnerPlays === 1) sc += 2.5;
        if (partnerPassedSuit && oppPlays >= 2) sc -= 4.5;
        else if (oppPlays >= 3 && partnerPlays === 0) sc -= 4.2;
      }

      if (c.r === 'J') sc += (mySameSuit.length >= 3 ? 8.8 : 1.5);
      if (c.v === 12 || c.v === 0) sc += 6.5;
      return { c, sc };
    });
    scored.sort((a, b) => b.sc - a.sc);
    const chosen = scored[0].c;
    return { card: chosen, reason: `فتح مسارك ومسار شريكك في ${SUIT_NAMES_AR[chosen.s]} مع حبس أوراق الخصوم.` };
  }

  const bySuit = { '♠': [], '♥': [], '♣': [], '♦': [] };
  for (const c of hand) bySuit[c.s].push(c);
  for (const s of SUITS) bySuit[s].sort((a, b) => a.v - b.v);

  // B) الافتتاح (Lead) + ذكاء تفادي الفرش (Anti-Self-Trap)
  if (!actualLead) {
    if (contract === 'king') {
      const hasKH = hand.some(c => c.r === 'K' && c.s === '♥');
      const nonHearts = safeLegal.filter(c => c.s !== '♥');

      if (hasKH && nonHearts.length) {
        const shortSuits = ['♠', '♣', '♦'].filter(s => bySuit[s].length > 0).sort((a, b) => bySuit[a].length - bySuit[b].length || bySuit[a][0].v - bySuit[b][0].v);
        if (shortSuits.length) {
          const targetSuit = shortSuits[0];
          return { card: bySuit[targetSuit][0], reason: `تفريغ أقصر نوع (${SUIT_NAMES_AR[targetSuit]}) لفتح مجال تحميل شيخ الكبة على الخصوم.` };
        }
      }

      // فتح الكبة مرتين متتاليتين إذا لم يكن لديه الشيخ ولم يحدث قطع ولم يشر الشريك بورقة عالية في المرة الثانية
      const heartsLed = memory ? (memory.heartsLeadCount || 0) : 0;
      const heartCut = memory ? !!memory.heartCutOccurred : false;
      const partnerSignaledStop = isTeamMode && memory && memory.partnerHighHeartOnSecond && memory.partnerHighHeartOnSecond[partner];
      const partnerVoidHearts = isTeamMode && memory && memory.isVoid(partner, '♥');

      if (!hasKH && heartsLed < 2 && !heartCut && !partnerVoidHearts && !partnerSignaledStop) {
        const safeLowHearts = bySuit['♥'].filter(c => c.v < 11);
        if (safeLowHearts.length >= 1) {
          return {
            card: safeLowHearts[0],
            reason: heartsLed === 0
              ? 'فتح الكبة للمرة الأولى لجسّ النبض وسحب الكبة.'
              : 'إعادة فتح الكبة للمرة الثانية للضغط على حامل الشيخ (لا يوجد قطع أو إشارة توقف من الشريك).'
          };
        }
      }

      if (nonHearts.length) {
        const pref = isTeamMode && memory ? memory.getPartnerPreferredSuit(seat) : null;
        if (pref && pref !== '♥' && bySuit[pref].length) {
          return { card: bySuit[pref][0], reason: `تجاوب مع شريكك بلعب ورقة صغيرة من ${SUIT_NAMES_AR[pref]}.` };
        }
        return { card: [...nonHearts].sort((a, b) => a.v - b.v)[0], reason: partnerSignaledStop ? 'التوقف عن الكبة استجابة لإشارة شريكك والتحويل لنوع آمن.' : 'افتتاح آمن خارج الكبة.' };
      }
      const nonKingH = safeLegal.filter(c => !(c.r === 'K' && c.s === '♥')).sort((a, b) => a.v - b.v);
      return { card: nonKingH[0] || safeLegal[0], reason: 'لعب أضعف ورقة كبة متاحة.' };
    }

    if (contract === 'queens') {
      const partnerCut = isTeamMode && memory ? memory.getPartnerPreferredSuit(seat) : null;
      const candidateSuits = SUITS.filter(s => bySuit[s].length > 0).filter(s => {
        if (isTeamMode && memory && !memory.isQueenPlayed(s)) {
          if ((memory.suitLeadCounts[s] || 0) >= 2 && bySuit[s].length >= 4 && !bySuit[s].some(c => c.r === 'Q')) return false;
          if (memory.isVoid(partner, s)) return false;
        }
        return true;
      });
      const longWeak = candidateSuits.filter(s => bySuit[s].length >= 4 && bySuit[s][bySuit[s].length - 1].v <= 8).sort((a, b) => bySuit[b].length - bySuit[a].length);
      if (longWeak.length) {
        const s = longWeak[0];
        return { card: bySuit[s][0], reason: `الافتتاح بأطول نوع ضعيف (${SUIT_NAMES_AR[s]}) لسحب أوراق البنات بأمان.` };
      }
      if (partnerCut && candidateSuits.includes(partnerCut)) {
        const safeP = bySuit[partnerCut].filter(c => c.r !== 'Q');
        if (safeP.length) return { card: safeP[0], reason: `مساعدة شريكك بلعب ورقة منخفضة من ${SUIT_NAMES_AR[partnerCut]}.` };
      }
      const safe = [...safeLegal].sort((a, b) => {
        const pA = a.r === 'Q' ? 80 : (a.v >= 11 && memory && !memory.isQueenPlayed(a.s) ? 50 + a.v : a.v);
        const pB = b.r === 'Q' ? 80 : (b.v >= 11 && memory && !memory.isQueenPlayed(b.s) ? 50 + b.v : b.v);
        return pA - pB;
      });
      return { card: safe[0], reason: 'افتتاح بأكثر ورقة آمنة بعيداً عن البنات والصور العالية.' };
    }

    if (contract === 'diamonds') {
      const dCards = bySuit['♦'];
      const highDiamonds = dCards.filter(c => c.v >= 8);
      const lowEscapeDiamonds = dCards.filter(c => c.v <= 5 && (!memory || memory.countRemainingHigher(c, hand) >= 1));
      const nonDSuits = ['♠', '♥', '♣'].filter(s => bySuit[s].length > 0);
      const allNonDAreHigh = nonDSuits.length === 0 || nonDSuits.every(s => bySuit[s][0].v >= 8);

      // تفادي الفرش: استخدام ورقة النجاة الصغيرة (مثل 4♦) مبكراً لتمرير الدور للخصوم بدل حبسها للنهاية
      if (lowEscapeDiamonds.length > 0 && (allNonDAreHigh || (highDiamonds.length >= 2 && hand.length <= 7))) {
        const esc = lowEscapeDiamonds[0];
        return { card: esc, reason: `ورقة نجاة (${esc.r}${esc.s}) لتمرير الدور للخصوم وتفادي الفرش بالأوراق العالية!` };
      }

      const safeShortNonD = nonDSuits
        .filter(s => bySuit[s][0].v <= 7)
        .sort((a, b) => bySuit[a].length - bySuit[b].length || bySuit[a][0].v - bySuit[b][0].v);
      if (safeShortNonD.length) {
        const s = safeShortNonD[0];
        return { card: bySuit[s][0], reason: `تفريغ أقصر نوع (${SUIT_NAMES_AR[s]}) للتمكن من تهريب الديناري العالي على الخصوم.` };
      }

      if (dCards.length > 0 && (!memory || memory.countRemainingHigher(dCards[0], hand) >= 1)) {
        return { card: dCards[0], reason: `تمرير اللعب بأضعف ورقة ديناري (${dCards[0].r}♦) لتفادي الفرش.` };
      }

      if (nonDSuits.length) {
        nonDSuits.sort((a, b) => bySuit[a][0].v - bySuit[b][0].v);
        return { card: bySuit[nonDSuits[0]][0], reason: 'افتتاح بأقل ورقة متاحة لتفادي أكل الديناري.' };
      }
      return { card: dCards[0], reason: 'مضطر لافتتاح الديناري — البدء بأضعف ورقة ديناري.' };
    }

    if (contract === 'complex') {
      const safeComplex = safeLegal.filter(c => !(c.r === 'K' && c.s === '♥') && c.r !== 'Q');
      const pool = safeComplex.length ? safeComplex : safeLegal;
      const escapePool = pool.filter(c => c.s !== '♦' && c.s !== '♥' && (!memory || memory.countRemainingHigher(c, hand) >= 1))
        .sort((a, b) => (bySuit[a.s].length * 3 + a.v) - (bySuit[b.s].length * 3 + b.v));
      if (escapePool.length) return { card: escapePool[0], reason: `في كومبلكس: تفريغ ${SUIT_NAMES_AR[escapePool[0].s]} الضعيف وتمرير الدور بأمان.` };
      const lowPick = [...pool].sort((a, b) => a.v - b.v)[0];
      return { card: lowPick, reason: 'في كومبلكس: افتتاح بأضعف ورقة آمنة لتفادي اللطش والديناري والبنات.' };
    }

    // اللطوش: ورقة نجاة مضمونة التمرير قبل حبس النفس
    const escapeCandidates = safeLegal
      .filter(c => !memory || memory.countRemainingHigher(c, hand) >= 2)
      .sort((a, b) => (bySuit[a.s].length * 3 + a.v) - (bySuit[b.s].length * 3 + b.v));
    if (escapeCandidates.length) {
      const pick = escapeCandidates[0];
      return { card: pick, reason: `تفريغ أقل وأضعف نوع (${SUIT_NAMES_AR[pick.s]}) وتمرير الدور بأمان لتفادي الفرش.` };
    }
    const sortedSuits = SUITS.filter(s => bySuit[s].length > 0).sort((a, b) => (bySuit[a].length * 3 + bySuit[a][0].v) - (bySuit[b].length * 3 + bySuit[b][0].v));
    const bestSuit = sortedSuits[0];
    return { card: bySuit[bestSuit][0], reason: `تفريغ أقل وأضعف نوع (${SUIT_NAMES_AR[bestSuit]}) لتهريب الأوراق العالية لاحقاً.` };
  }

  // C) متابعة اللطشة
  const followingSuit = safeLegal[0].s === actualLead;
  const isLastToPlay = trick.length === 3;
  let best = trick[0];
  for (const t of trick) if (t.card.s === actualLead && t.card.v > best.card.v) best = t;
  const currentMax = best.card.v;
  const partnerWinning = isTeamMode && best.seat === partner;
  const trickCards = trick.map(t => t.card);

  if (followingSuit) {
    if (contract === 'king' && actualLead === '♥') {
      const hasKHInTrick = trickCards.some(c => c.r === 'K' && c.s === '♥');
      const aceH = safeLegal.find(c => c.r === 'A' && c.s === '♥');
      if (isLastToPlay && !hasKHInTrick && aceH) {
        return { card: aceH, reason: 'أنت الأخير ولا يوجد شيخ الكبة في اللطشة — تخلّص من قص الكبة (A♥) فوراً بأمان!' };
      }
      if (isTeamMode && memory && memory.heartsLeadCount >= 2 && hand.some(c => c.r === 'K' && c.s === '♥')) {
        const signalH = safeLegal.filter(c => c.v < currentMax && c.v >= 8 && !(c.r === 'K' && c.s === '♥')).sort((a, b) => b.v - a.v);
        if (signalH.length) return { card: signalH[0], reason: 'إرسال إشارة كبة عالية لشريكك للتوقف عن فتح الكبة.' };
      }
      const safeUnder = safeLegal.filter(c => c.v < currentMax && !(c.r === 'K' && c.s === '♥')).sort((a, b) => b.v - a.v);
      if (safeUnder.length) return { card: safeUnder[0], reason: 'النزول تحت أعلى ورقة لتجنب أكل لطشة الكبة.' };
      if (hasKHInTrick) {
        const nonAce = safeLegal.filter(c => c.r !== 'A').sort((a, b) => a.v - b.v);
        if (nonAce.length) return { card: nonAce[0], reason: 'شيخ الكبة في اللطشة — تجنّب أكله بأي ثمن!' };
      }
    }

    if (contract === 'queens') {
      const hasQInTrick = trickCards.some(c => c.r === 'Q');
      if (isLastToPlay && !hasQInTrick) {
        const highDump = safeLegal.filter(c => c.v >= 11).sort((a, b) => b.v - a.v);
        if (highDump.length) return { card: highDump[0], reason: 'أنت الأخير ولا توجد بنت في اللطشة — تخلّص من القص/الختيار بأمان!' };
      }
      const myQ = safeLegal.find(c => c.r === 'Q');
      if (myQ && currentMax > 10 && (!partnerWinning || safeLegal.length === 1)) {
        return { card: myQ, reason: 'توجد ورقة أعلى من البنت عند الخصم — فرصة ذهبية لتنزيل البنت عليه!' };
      }
    }

    if (contract === 'collections' && isTeamMode && isLastToPlay && partnerWinning) {
      const reliefHigh = safeLegal.filter(c => c.v >= 11 && c.v > currentMax).sort((a, b) => b.v - a.v);
      if (reliefHigh.length) {
        return { card: reliefHigh[0], reason: 'شريكك سيأكل اللطشة لا محالة — نأكل بالقص/الختيار لتخفيف الخسارة والتخلص من الورقة العالية.' };
      }
    }

    const under = safeLegal.filter(c => c.v < currentMax && !(contract === 'king' && c.r === 'K' && c.s === '♥')).sort((a, b) => b.v - a.v);
    if (under.length) return { card: under[0], reason: 'النزول بأعلى ورقة آمنة تحت أعلى ورقة على الطاولة.' };

    const sorted = [...safeLegal].sort((a, b) => a.v - b.v);
    if (isLastToPlay) {
      const nonPenalty = sorted.filter(c => !(contract === 'king' && c.r === 'K' && c.s === '♥') && !(contract === 'queens' && c.r === 'Q'));
      if (nonPenalty.length) return { card: nonPenalty[nonPenalty.length - 1], reason: 'مجبر على أكل اللطشة — التخلص من أعلى ورقة لتفادي الفرش لاحقاً.' };
    }
    return { card: sorted[0], reason: 'مجبر على الصعود — اختيار أقل ورقة ممكنة.' };
  }

  const partnerLikelyEating = partnerWinning && (isLastToPlay || best.card.v >= 10);

  if (contract === 'king') {
    const kh = safeLegal.find(c => c.r === 'K' && c.s === '♥');
    const ah = safeLegal.find(c => c.r === 'A' && c.s === '♥');
    const safeToLoadKH = !partnerWinning && (isLastToPlay || !isTeamMode || (memory && memory.partnerShedHighInSuit(seat, actualLead)));
    if (kh && safeToLoadKH) return { card: kh, reason: 'فرصة مثالية: تحميل شيخ الكبة على الخصم بأمان!' };
    if (ah && !partnerLikelyEating) return { card: ah, reason: 'تهريب قص الكبة (A♥) فوراً للتخلص من خطره!' };
    if (kh && partnerLikelyEating) {
      const clean = safeLegal.filter(c => c.id !== kh.id).sort((a, b) => b.v - a.v);
      if (clean.length) return { card: clean[0], reason: 'حماية شريكك من شيخ الكبة — تهريب أعلى ورقة آمنة بدلاً منه.' };
    }
    if (ah) return { card: ah, reason: 'تهريب قص الكبة (A♥) بأمان.' };
  }

  if (contract === 'queens') {
    const myQueens = safeLegal.filter(c => c.r === 'Q');
    if (myQueens.length && !partnerLikelyEating) {
      const dq = myQueens.find(q => doubledSet.has(q.id));
      return { card: dq || myQueens[0], reason: dq ? 'تحميل البنت المدبّلة (×2) على الخصم!' : 'تحميل البنت على الخصم بأمان!' };
    }
    const highThreat = safeLegal.filter(c => c.v >= 11 && (!memory || !memory.isQueenPlayed(c.s))).sort((a, b) => b.v - a.v);
    if (highThreat.length) return { card: highThreat[0], reason: 'تهريب القص/الختيار قبل أن يُؤكل عليه بنت!' };
    if (partnerLikelyEating) {
      const clean = safeLegal.filter(c => c.r !== 'Q').sort((a, b) => b.v - a.v);
      if (clean.length) return { card: clean[0], reason: 'حماية شريكك من البنات — تهريب أعلى ورقة آمنة.' };
    }
  }

  if (contract === 'diamonds') {
    const myDiamonds = safeLegal.filter(c => c.s === '♦').sort((a, b) => b.v - a.v);
    if (myDiamonds.length && !partnerLikelyEating) return { card: myDiamonds[0], reason: 'إطعام أعلى ورقة ديناري للخصم!' };
    if (partnerLikelyEating) {
      const nonD = safeLegal.filter(c => c.s !== '♦').sort((a, b) => b.v - a.v);
      if (nonD.length) return { card: nonD[0], reason: 'حماية شريكك من الديناري — تهريب أعلى ورقة من نوع آخر.' };
    }
  }

  if (contract === 'complex') {
    const kh = safeLegal.find(c => c.r === 'K' && c.s === '♥');
    if (kh && !partnerLikelyEating) return { card: kh, reason: 'كومبلكس: رمي شيخ الكبة (-75) على الخصم!' };
    const myQ = safeLegal.find(c => c.r === 'Q');
    if (myQ && !partnerLikelyEating) return { card: myQ, reason: 'كومبلكس: رمي البنت (-25) على الخصم!' };
    const myD = safeLegal.filter(c => c.s === '♦').sort((a, b) => b.v - a.v);
    if (myD.length && !partnerLikelyEating) return { card: myD[0], reason: 'كومبلكس: إطعام أعلى ورقة ديناري للخصم!' };
    if (partnerLikelyEating) {
      const clean = safeLegal.filter(c => !(c.r === 'K' && c.s === '♥') && c.r !== 'Q' && c.s !== '♦').sort((a, b) => b.v - a.v);
      if (clean.length) return { card: clean[0], reason: 'كومبلكس: حماية شريكك وتهريب ورقة عالية غير مؤذية.' };
    }
  }

  const highest = [...safeLegal].sort((a, b) => b.v - a.v)[0];
  return { card: highest, reason: 'تهريب أعلى ورقة خطرة في يدك.' };
}

function chooseTrixCard(params) { return chooseTrixDecision(params).card; }

function getThinkDelay(personality, decisionLevel = 'normal', speedMode = 'normal') {
  const mult = speedMode === 'fast' ? 0.52 : 1.0;
  if (decisionLevel === 'forced') return Math.round((340 + Math.floor(Math.random() * 170)) * mult);
  if (decisionLevel === 'critical') return Math.round((1350 + Math.floor(Math.random() * 550)) * mult);
  const span = Math.max(200, personality.thinkMax - personality.thinkMin);
  return Math.round((personality.thinkMin + Math.floor(Math.random() * span)) * mult);
}

function maybePickReaction(personality, eventType, probability = 0.32) {
  if (Math.random() > probability) return null;
  const list = personality.phrases && personality.phrases[eventType];
  if (!list || !list.length) return null;
  return list[Math.floor(Math.random() * list.length)];
}

module.exports = {
  BOT_PERSONALITIES, getPersonality, SessionLearning, RoundMemory,
  computePartnerSignal, parsePartnerSignalBonus, evaluateHandTricks,
  shouldBotDaqqa, chooseTrickDecision, chooseTrickCard,
  chooseTrixContract, chooseTrixDoubles, chooseTrixDecision, chooseTrixCard,
  getThinkDelay, maybePickReaction
};
