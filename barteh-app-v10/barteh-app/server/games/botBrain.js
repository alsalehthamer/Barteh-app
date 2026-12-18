// ============================================================
// Barteh Pro Logical Bot Brain & Smart Coach (v10.0)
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
    this.voids = [new Set(), new Set(), new Set(), new Set()];
    this.knownPublicCards = [[], [], [], []];
    this.openedSuits = [null, null, null, null];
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

function chooseTrixContract(hand, availableContracts) {
  const bySuit = { '♠': [], '♥': [], '♣': [], '♦': [] };
  for (const c of hand) bySuit[c.s].push(c);
  const hasKingHearts = hand.some(c => c.r === 'K' && c.s === '♥');
  const queensCount = hand.filter(c => c.r === 'Q').length;
  const diamondsCount = bySuit['♦'].length;
  const avgVal = hand.reduce((s, c) => s + c.v, 0) / Math.max(1, hand.length);
  const jacksAndTens = hand.filter(c => c.v === 9 || c.v === 8 || c.v === 10).length;
  const scores = {
    trix: jacksAndTens * 2.4 - Math.abs(avgVal - 6.5),
    king: hasKingHearts ? -12 : (bySuit['♥'].length >= 3 ? 6.5 : 3.2),
    queens: (4 - queensCount) * 2.5 - (avgVal > 7 ? 2 : 0),
    diamonds: (5 - diamondsCount) * 2.3,
    collections: (7 - avgVal) * 2.1
  };
  availableContracts.sort((a, b) => (scores[b] || 0) - (scores[a] || 0));
  return availableContracts[0];
}

function chooseTrixDoubles(hand, contract, personality) {
  const doubles = [];
  if (contract === 'king') {
    const kh = hand.find(c => c.r === 'K' && c.s === '♥');
    const hearts = hand.filter(c => c.s === '♥').length;
    if (kh && (hearts >= 4 || (hearts >= 3 && personality.aggression >= 0.1))) doubles.push(kh.id);
  } else if (contract === 'queens') {
    for (const q of hand.filter(c => c.r === 'Q')) {
      const sameSuit = hand.filter(c => c.s === q.s).length;
      if (sameSuit >= 4 || (sameSuit >= 3 && personality.aggression >= 0.2)) doubles.push(q.id);
    }
  }
  return doubles;
}

function chooseTrixDecision({ contract, hand, legal, trick, leadSuit, trixTable, personality, seat = 0, isTeamMode = false, doubledCards = [] }) {
  const actualLead = (contract !== 'trix' && trick && trick.length > 0) ? trick[0].card.s : null;
  let safeLegal = legal;
  if (actualLead) {
    const sameSuit = hand.filter(c => c.s === actualLead);
    safeLegal = sameSuit.length > 0 ? sameSuit : hand;
  }
  if (!safeLegal || !safeLegal.length) return { card: null, reason: '' };
  if (safeLegal.length === 1) return { card: safeLegal[0], reason: 'الورقة الوحيدة المتاحة للعب الآن.' };

  const doubledSet = new Set(doubledCards || []);

  if (contract === 'trix') {
    const scored = safeLegal.map(c => {
      let sc = 0;
      const mySameSuit = hand.filter(h => h.s === c.s);
      const unlocksUp = c.v >= 9 ? mySameSuit.filter(h => h.v > c.v).length : 0;
      const unlocksDown = c.v <= 9 ? mySameSuit.filter(h => h.v < c.v).length : 0;
      sc += (unlocksUp + unlocksDown) * 4.8;
      if (c.r === 'J') sc += (mySameSuit.length >= 3 ? 9 : 1.5);
      if (c.v === 12 || c.v === 0) sc += 5.5;
      return { c, sc };
    });
    scored.sort((a, b) => b.sc - a.sc);
    return { card: scored[0].c, reason: 'فتح سلسلتك الخاصة مع خنق أوراق الخصوم في طلب التريكس.' };
  }

  const suitCounts = { '♠': 0, '♥': 0, '♣': 0, '♦': 0 };
  for (const c of hand) suitCounts[c.s]++;

  if (!actualLead) {
    if (contract === 'king' && !hand.some(c => c.r === 'K' && c.s === '♥')) {
      const lowHearts = safeLegal.filter(c => c.s === '♥' && c.v < 11).sort((a, b) => a.v - b.v);
      if (lowHearts.length >= 2) return { card: lowHearts[0], reason: 'استفزاز الكبة لإجبار حامل شيخ الكبة على كشفه أو أكله.' };
    }
    const hasDanger = (contract === 'king' && hand.some(c => c.r === 'K' && c.s === '♥')) ||
                      (contract === 'queens' && hand.some(c => c.r === 'Q'));
    const safe = [...safeLegal].sort((a, b) => {
      let penA = a.v, penB = b.v;
      if (contract === 'king' && a.s === '♥' && a.r === 'K') penA += 140;
      if (contract === 'king' && b.s === '♥' && b.r === 'K') penB += 140;
      if (contract === 'queens' && a.r === 'Q') penA += doubledSet.has(a.id) ? 100 : 65;
      if (contract === 'queens' && b.r === 'Q') penB += doubledSet.has(b.id) ? 100 : 65;
      if (contract === 'diamonds' && a.s === '♦') penA += 25;
      if (contract === 'diamonds' && b.s === '♦') penB += 25;
      if (hasDanger) {
        if (suitCounts[a.s] <= 2 && a.v <= 7 && a.s !== '♥') penA -= 10;
        if (suitCounts[b.s] <= 2 && b.v <= 7 && b.s !== '♥') penB -= 10;
      }
      return penA - penB;
    });
    return { card: safe[0], reason: 'افتتاح بأكثر ورقة آمنة لتجنب أكل النقاط السلبية.' };
  }

  const followingSuit = safeLegal[0].s === actualLead;
  let best = trick[0];
  for (const t of trick) { if (t.card.s === actualLead && t.card.v > best.card.v) best = t; }
  const partnerWinning = isTeamMode && best.seat === ((seat + 2) % 4);

  if (followingSuit) {
    const under = safeLegal.filter(c => c.v < best.card.v).sort((a, b) => b.v - a.v);
    if (under.length) return { card: under[0], reason: 'النزول تحت أعلى ورقة على الطاولة لتفادي أكل اللطشة.' };
    const sorted = [...safeLegal].sort((a, b) => a.v - b.v);
    return { card: trick.length === 3 ? sorted[sorted.length - 1] : sorted[0], reason: 'مجبر على أكل اللطشة — التخلص من الورقة الأنسب.' };
  }

  if (partnerWinning) {
    const clean = safeLegal.filter(c =>
      !(contract === 'king' && c.r === 'K' && c.s === '♥') &&
      !(contract === 'queens' && c.r === 'Q') &&
      !(contract === 'diamonds' && c.s === '♦')
    ).sort((a, b) => b.v - a.v);
    if (clean.length) return { card: clean[0], reason: 'حماية شريكك من الأوراق السلبية لأنه يربح اللطشة.' };
  }

  if (contract === 'king') {
    const kh = safeLegal.find(c => c.r === 'K' && c.s === '♥');
    if (kh) return { card: kh, reason: 'فرصة ذهبية: رمي شيخ الكبة على الخصم!' };
  }
  if (contract === 'queens') {
    const dq = safeLegal.find(c => c.r === 'Q' && doubledSet.has(c.id));
    if (dq) return { card: dq, reason: 'رمي البنت المدبّلة (×2) على الخصم!' };
    const q = safeLegal.find(c => c.r === 'Q');
    if (q) return { card: q, reason: 'التخلص من البنت على الخصم!' };
  }
  if (contract === 'diamonds') {
    const d = safeLegal.filter(c => c.s === '♦').sort((a, b) => b.v - a.v);
    if (d.length) return { card: d[0], reason: 'التخلص من أعلى ورقة ديناري على الخصم.' };
  }
  return { card: [...safeLegal].sort((a, b) => b.v - a.v)[0], reason: 'التخلص من أعلى ورقة خطرة في يدك.' };
}

function chooseTrixCard(params) { return chooseTrixDecision(params).card; }

function getThinkDelay(personality, decisionLevel = 'normal') {
  if (decisionLevel === 'forced') return 350 + Math.floor(Math.random() * 180);
  if (decisionLevel === 'critical') return 1400 + Math.floor(Math.random() * 600);
  const span = Math.max(200, personality.thinkMax - personality.thinkMin);
  return personality.thinkMin + Math.floor(Math.random() * span);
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
