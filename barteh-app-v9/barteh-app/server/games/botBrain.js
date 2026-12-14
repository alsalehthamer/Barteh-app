// ============================================================
// Barteh Human-Like Adaptive Bot Brain (v9.0 Pro)
// - 4 distinct human personalities & IQ tiers
// - 100% fair: ONLY observes its own hand + public table info
// - Tracks revealed 4 cards in Tarneeb 41 until played
// - Exact per-suit card counting & remaining cards deduction
// - Ironclad follow-suit enforcement (never revokes / منقّف)
// - Goal-oriented play (meet target -> disrupt opponents / rescue negative partner)
// - Daqqa signaling in Tarneeb 61 + Voiding & Choking in Trix
// - Dynamic human-like thinking delays & event-driven reactions
// ============================================================

const SUITS = ['♠', '♥', '♣', '♦'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

const BOT_PERSONALITIES = [
  {
    id: 'analyst',
    name: 'أبو شاكر',
    title: 'المحنّك',
    badge: '🧠',
    iq: 0.97,
    aggression: 0.15,
    trumpLeadBias: 0.65,
    thinkMin: 900,
    thinkMax: 1550,
    phrases: {
      partnerWin: ['كفو عليك 👏', 'لعبة معلمين 🎯', 'أحلى شريك 🔥'],
      daqqaAck: ['أبشر، وصلت الإشارة 👊', 'فهمت عليك يا شريك 👌'],
      kingEaten: ['يا ساتر راح شيخ الكبة! 😱', 'مبروك الشيخ يا بطل 😂'],
      doubleBroken: ['راح الدبل عليك يا بطل 🔥', 'الحسابات كانت غلط بالدبل 🧠'],
      kaboot: ['كبوت عالمي! 👑', 'يا لطيف عالكبوت 🔥']
    }
  },
  {
    id: 'bold',
    name: 'أبو العبد',
    title: 'الجريء',
    badge: '🔥',
    iq: 0.87,
    aggression: 0.72,
    trumpLeadBias: 0.82,
    thinkMin: 680,
    thinkMax: 1200,
    phrases: {
      partnerWin: ['هيك الشغل يا كبير 🔥', 'نار يا حبيبي نار 👏'],
      daqqaAck: ['جاييك الطرنيب والطلب 👊🔥', 'على راسي أحلى دقّة!'],
      kingEaten: ['أكلها الشيخ وبالهنا والشفا 😂🔥', 'ضربة معلم! 😱'],
      doubleBroken: ['الدبل للمغامرين بس 🔥😎', 'انكسر الدبل! يا ساتر 💥'],
      kaboot: ['سحق شامل! كبوت 👑🔥', 'ما خلينا شي عالطاولة 💪']
    }
  },
  {
    id: 'cautious',
    name: 'أبو سمرة',
    title: 'الحذر',
    badge: '🛡️',
    iq: 0.91,
    aggression: -0.40,
    trumpLeadBias: 0.35,
    thinkMin: 1000,
    thinkMax: 1700,
    phrases: {
      partnerWin: ['ممتاز، خليك هادي 🛡️', 'أحسنت يا شريك 👏'],
      daqqaAck: ['تمام، مسجّلة عندي 👊', 'وصلت يا غالي 🛡️'],
      kingEaten: ['الحمد لله ما إجا عندي 😅', 'يا ساتر عالشيخ 😱'],
      doubleBroken: ['قلتلكم الدبل فيه خطورة 🛡️', 'الحذر واجب يا جماعة 😅'],
      kaboot: ['ما شاء الله كبوت نظيف 👑', 'لعبة محسوبة صح 🎯']
    }
  },
  {
    id: 'adaptive',
    name: 'جيميني',
    title: 'المتعلّم',
    badge: '⚡',
    iq: 0.95,
    aggression: 0.12,
    trumpLeadBias: 0.58,
    thinkMin: 780,
    thinkMax: 1400,
    phrases: {
      partnerWin: ['تناغم ممتاز ⚡', 'قرأتها صح 👏'],
      daqqaAck: ['إشارة واضحة، تم التنفيذ ⚡👊', 'وصلت يا شريك 🎯'],
      kingEaten: ['انتهى شيخ الكبة! ⚡😱', 'توقيت قاتل للشيخ!'],
      doubleBroken: ['سجّلت الملاحظة، الدبل انكسر ⚡', 'مغامرة قوية بس ما زبطت 😅'],
      kaboot: ['أداء مثالي 100% — كبوت! 👑⚡', 'يا سلام عالسيطرة 🔥']
    }
  }
];

function getPersonality(seatIndex) {
  return BOT_PERSONALITIES[seatIndex % BOT_PERSONALITIES.length];
}

class SessionLearning {
  constructor() {
    this.seatStats = [0, 1, 2, 3].map(() => ({
      rounds: 0,
      bidsTotal: 0,
      successes: 0,
      breaks: 0,
      earlyTrumpLeads: 0,
      riskOffset: 0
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
      if (surplus >= 2) st.riskOffset = Math.min(0.85, st.riskOffset + 0.18);
      else st.riskOffset = Math.min(0.6, st.riskOffset + 0.06);
    } else {
      st.breaks++;
      st.riskOffset = Math.max(-1.1, st.riskOffset - 0.35);
    }
  }

  recordTrumpLead(seat) {
    if (this.seatStats[seat]) this.seatStats[seat].earlyTrumpLeads++;
  }

  // قراءة أسلوب الخصوم (للشخصية المتعلّمة جيميني ⚡)
  getAdaptiveOffset(mySeat) {
    const opp1 = this.seatStats[(mySeat + 1) % 4];
    const opp2 = this.seatStats[(mySeat + 3) % 4];
    const totalRounds = opp1.rounds + opp2.rounds;
    if (totalRounds < 2) return 0;
    const avgOppBid = (opp1.bidsTotal + opp2.bidsTotal) / totalRounds;
    const breakRate = (opp1.breaks + opp2.breaks) / totalRounds;
    // إذا كان الخصوم يبالغون بالمزايدة وينكسرون، يتجه البوت للعب الآمن وكسرهم
    if (breakRate >= 0.45) return -0.25;
    if (avgOppBid >= 4.2) return 0.2;
    return 0;
  }
}

// ذاكرة الجولة: عدّ دقيق للورق + حفظ الأوراق المكشوفة علناً (آخر 4 ورقات في 41) + القطع
class RoundMemory {
  constructor() {
    this.reset();
  }

  reset() {
    this.played = new Set();
    this.playedBySuit = { '♠': 0, '♥': 0, '♣': 0, '♦': 0 };
    this.voids = [new Set(), new Set(), new Set(), new Set()];
    this.knownPublicCards = [[], [], [], []]; // الأوراق المكشوفة علناً (مثل آخر 4 ورقات في الـ 41)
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

  recordCard(seat, card, leadSuit) {
    if (!card || this.played.has(card.id)) return;
    this.played.add(card.id);
    if (this.playedBySuit[card.s] !== undefined) {
      this.playedBySuit[card.s]++;
    }
    if (this.knownPublicCards[seat]) {
      this.knownPublicCards[seat] = this.knownPublicCards[seat].filter(c => c.id !== card.id);
    }
    if (leadSuit && card.s !== leadSuit && this.voids[seat]) {
      this.voids[seat].add(leadSuit);
    }
  }

  recordTrickEnd() {
    this.tricksPlayed++;
  }

  isVoid(seat, suit) {
    return this.voids[seat] && this.voids[seat].has(suit);
  }

  // هل نعرف من الكشف العلني أن لاعباً معيناً ما زال يحمل ورقة أعلى من ورقتنا؟
  seatKnownHigher(seat, card) {
    const list = this.knownPublicCards[seat] || [];
    return list.some(c => c.s === card.s && c.v > card.v);
  }

  seatKnownTrump(seat, trumpSuit) {
    const list = this.knownPublicCards[seat] || [];
    return list.some(c => c.s === trumpSuit);
  }

  getPlayedCount(suit) {
    return this.playedBySuit[suit] || 0;
  }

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

  isMaster(card, myHand) {
    return this.countRemainingHigher(card, myHand) === 0;
  }
}

function evaluateHandTricks(hand, trumpSuit, personality, learning, seat, memory = null) {
  let expected = 0;
  const bySuit = { '♠': [], '♥': [], '♣': [], '♦': [] };
  for (const c of hand) bySuit[c.s].push(c);

  const trumps = trumpSuit ? bySuit[trumpSuit] : [];
  const trumpCount = trumps.length;

  for (const c of trumps) {
    if (c.v === 12) expected += 1.0;
    else if (c.v === 11) expected += (trumpCount >= 2 ? 0.9 : 0.55);
    else if (c.v === 10) expected += (trumpCount >= 3 ? 0.75 : 0.35);
    else if (c.v === 9) expected += (trumpCount >= 4 ? 0.5 : 0.2);
  }
  if (trumpCount >= 4) expected += (trumpCount - 3) * 0.75;

  for (const s of SUITS) {
    if (s === trumpSuit) continue;
    const list = bySuit[s];
    const len = list.length;
    if (len === 0 && trumpCount >= 2) expected += 0.85;
    else if (len === 1 && trumpCount >= 2) expected += 0.45;

    for (const c of list) {
      if (c.v === 12) expected += (len <= 4 ? 0.92 : 0.72);
      else if (c.v === 11 && len >= 2) expected += (len <= 4 ? 0.65 : 0.4);
      else if (c.v === 10 && len >= 3) expected += 0.3;
    }
  }

  // استثمار الأوراق الـ 4 المكشوفة علناً في تقييم المزايدة (إذا كان الخصم يملك آس الطرنيب المكشوف)
  if (memory && trumpSuit) {
    const opp1 = (seat + 1) % 4;
    const opp2 = (seat + 3) % 4;
    const oppHasKnownHighTrump =
      (memory.knownPublicCards[opp1] || []).some(c => c.s === trumpSuit && c.v >= 11) ||
      (memory.knownPublicCards[opp2] || []).some(c => c.s === trumpSuit && c.v >= 11);
    if (oppHasKnownHighTrump) expected -= 0.35;
  }

  const learnedOffset = learning && learning.seatStats[seat] ? learning.seatStats[seat].riskOffset : 0;
  const adaptiveOffset = (personality.id === 'adaptive' && learning) ? learning.getAdaptiveOffset(seat) : 0;
  const noise = (1 - personality.iq) * (Math.random() - 0.5) * 1.1;
  return Math.max(0, expected + personality.aggression * 0.62 + learnedOffset + adaptiveOffset + noise);
}

// قرار البوت بضرب دقّة 👊 في طرنيب 61
function shouldBotDaqqa({ seat, chosenCard, hand, trick, trump, daqqaAvailable, isTeamMode }) {
  if (!isTeamMode || !daqqaAvailable || !chosenCard) return false;
  if (chosenCard.s === trump) return false;
  // إذا كان البوت يرمي ورقة خارج النوع أو يفتح نوعاً يملك فيه الآس أو يملك طرنيباً قوياً وقطعاً
  const remainingSameSuit = hand.filter(c => c.s === chosenCard.s && c.id !== chosenCard.id);
  const trumpsCount = hand.filter(c => c.s === trump).length;
  // حالة 1: رمى آخر ورقة من نوع معين ولديه طرنيب قوي -> يدقّ لشريكه ليفتح له هذا النوع
  if (trick.length > 0 && remainingSameSuit.length === 0 && trumpsCount >= 2 && Math.random() < 0.45) {
    return true;
  }
  // حالة 2: يملك الآس من هذا النوع ويريد من شريكه إرجاعه
  if (remainingSameSuit.some(c => c.v === 12) && Math.random() < 0.35) {
    return true;
  }
  return false;
}

// اختيار أفضل ورقة بشكل بشري منطقي مع الوعي بالهدف والشريك السالب وعدّ الورق
function chooseTrickCard({
  seat, hand, legal, trick, leadSuit, trump, isTeamMode,
  memory, personality, learning, partnerDaqqaSuit = null,
  scores = null, bids = null, tricksWon = null
}) {
  // قفل صارم: اشتقاق النوع الملعوب مباشرة من أول ورقة على الطاولة
  const actualLead = (trick && trick.length > 0) ? trick[0].card.s : null;
  let safeLegal = legal;
  if (actualLead) {
    const sameSuit = hand.filter(c => c.s === actualLead);
    safeLegal = sameSuit.length > 0 ? sameSuit : hand;
  }
  if (!safeLegal || !safeLegal.length) return null;
  if (safeLegal.length === 1) return safeLegal[0];

  const partner = (seat + 2) % 4;
  const oppLeft = (seat + 1) % 4;
  const oppRight = (seat + 3) % 4;
  const smartCheck = Math.random() < personality.iq;

  // وعي الهدف والشريك السالب
  const myBid = bids && bids[seat] !== null ? bids[seat] : null;
  const myWon = tricksWon ? (tricksWon[seat] || 0) : 0;
  const targetMet = myBid !== null && myWon >= myBid;
  const partnerNeedsRescue = isTeamMode && scores && scores[partner] <= 0 && scores[seat] > 15;

  // قراءة سلوك الخصوم: هل أحد الخصوم طلب طلباً كبيراً (>= 5) مما يعني يداً ثقيلة بالطرنيب؟
  const heavyTrumpOpp = bids && ((bids[oppLeft] >= 5) || (bids[oppRight] >= 5));

  // === الحالة 1: البوت يفتتح اللطشة (Lead) ===
  if (!actualLead) {
    if (partnerDaqqaSuit) {
      const req = safeLegal.filter(c => c.s === partnerDaqqaSuit).sort((a, b) => b.v - a.v);
      if (req.length) return req[0];
    }

    const trumpsInHand = safeLegal.filter(c => c.s === trump).sort((a, b) => b.v - a.v);
    const nonTrumps = safeLegal.filter(c => c.s !== trump);
    const remEnemyTrumps = memory ? memory.countRemainingInSuit(trump, hand) : 4;

    // إذا كان البوت حقق طلبه أو يريد إنقاذ شريكه السالب: يفتح ورقة صغيرة ليمرر الدور لشريكه أو يكسر الخصم
    if (partnerNeedsRescue && nonTrumps.length && Math.random() < 0.7) {
      const lowSafe = nonTrumps.filter(c => !memory || (!memory.isVoid(oppLeft, c.s) && !memory.isVoid(oppRight, c.s))).sort((a, b) => a.v - b.v);
      if (lowSafe.length) return lowSafe[0];
    }

    // 1) سحب الطرنيب إذا كان لديه طرنيب قوي والخصم ليس صاحب طلب ضخم وما زال للخصوم طرنيب
    if (!heavyTrumpOpp && trumpsInHand.length >= 3 && remEnemyTrumps > 0 && Math.random() < personality.trumpLeadBias) {
      if (smartCheck && memory && memory.isMaster(trumpsInHand[0], hand)) {
        if (learning) learning.recordTrumpLead(seat);
        return trumpsInHand[0];
      }
    }

    // 2) لعب ورقة ماستر مضمونة (ومراعاة الأوراق المكشوفة للخصوم)
    if (smartCheck && memory && nonTrumps.length) {
      const safeMasters = nonTrumps.filter(c =>
        memory.isMaster(c, hand) &&
        memory.countRemainingInSuit(c.s, hand) > 0 &&
        !memory.isVoid(oppLeft, c.s) &&
        !memory.isVoid(oppRight, c.s)
      ).sort((a, b) => b.v - a.v);
      if (safeMasters.length) return safeMasters[0];
    }

    // 3) إذا نفد طرنيب الخصوم بالكامل: لعب أي ورقة ماستر فوراً
    if (smartCheck && memory && remEnemyTrumps === 0 && nonTrumps.length) {
      const guaranteedMasters = nonTrumps.filter(c => memory.isMaster(c, hand)).sort((a, b) => b.v - a.v);
      if (guaranteedMasters.length) return guaranteedMasters[0];
    }

    // 4) تجنّب فتح نوع قطع منه خصم أو يعرف من الكشف أن الخصم يملك فيه ورقة أعلى
    if (smartCheck && memory && nonTrumps.length) {
      const safeNonTrumps = nonTrumps.filter(c =>
        memory.countRemainingInSuit(c.s, hand) > 0 &&
        !memory.isVoid(oppLeft, c.s) &&
        !memory.isVoid(oppRight, c.s) &&
        !memory.seatKnownHigher(oppLeft, c) &&
        !memory.seatKnownHigher(oppRight, c)
      );
      if (safeNonTrumps.length) {
        safeNonTrumps.sort((a, b) => {
          const remA = memory.countRemainingInSuit(a.s, hand);
          const remB = memory.countRemainingInSuit(b.s, hand);
          const scA = (targetMet ? -a.v : (a.v >= 11 ? 50 + a.v : -a.v)) + remA * 2;
          const scB = (targetMet ? -b.v : (b.v >= 11 ? 50 + b.v : -b.v)) + remB * 2;
          return scB - scA;
        });
        return safeNonTrumps[0];
      }
    }

    if (nonTrumps.length) {
      nonTrumps.sort((a, b) => (targetMet || personality.aggression <= 0) ? a.v - b.v : b.v - a.v);
      return nonTrumps[0];
    }
    return safeLegal.sort((a, b) => a.v - b.v)[0];
  }

  // === الحالة 2: متابعة اللطشة ===
  let best = trick[0];
  for (let i = 1; i < trick.length; i++) {
    const cur = trick[i];
    const curT = cur.card.s === trump;
    const bestT = best.card.s === trump;
    if (curT && !bestT) best = cur;
    else if (curT && bestT && cur.card.v > best.card.v) best = cur;
    else if (!curT && !bestT && cur.card.s === actualLead && cur.card.v > best.card.v) best = cur;
  }

  const partnerWinning = isTeamMode && best.seat === partner;
  const isLastToPlay = trick.length === 3;
  const partnerCardIsMaster = smartCheck && memory && best.card.s === actualLead && memory.isMaster(best.card, hand);
  const nextSeat = (seat + 1) % 4;
  const nextOppVoidInLead = smartCheck && memory && memory.isVoid(nextSeat, actualLead);

  // إذا كان الزميل رابحاً (وخاصة إذا كان الزميل بالسالب ويحتاج اللطشة!) -> لا نأكل عنه ولا نطرنب عليه
  const partnerLikelySafe = partnerWinning && (
    isLastToPlay ||
    best.card.s === trump ||
    partnerCardIsMaster ||
    partnerNeedsRescue ||
    (best.card.v >= 10 && !nextOppVoidInLead)
  );

  if (partnerLikelySafe) {
    const nonTrumps = safeLegal.filter(c => c.s !== trump).sort((a, b) => a.v - b.v);
    return nonTrumps.length ? nonTrumps[0] : safeLegal.sort((a, b) => a.v - b.v)[0];
  }

  const winningCards = safeLegal.filter(c => {
    const cT = c.s === trump;
    const bT = best.card.s === trump;
    if (cT && !bT) return true;
    if (cT && bT) return c.v > best.card.v;
    return !bT && c.s === actualLead && c.v > best.card.v;
  });

  if (winningCards.length) {
    // إذا حقق البوت طلبه والخصم الذي يربح حالياً قد حقق طلبه أصلاً، لا يحرق طرنيباً غالياً بدون داعٍ
    const oppWinningSeat = best.seat;
    const oppNeedsTricks = !bids || bids[oppWinningSeat] === null || (tricksWon && tricksWon[oppWinningSeat] < bids[oppWinningSeat]);

    const nonTrumpWinners = winningCards.filter(c => c.s !== trump).sort((a, b) => a.v - b.v);
    if (nonTrumpWinners.length) {
      if (isLastToPlay || !smartCheck) return nonTrumpWinners[0];
      const masterWin = memory && nonTrumpWinners.find(c => memory.isMaster(c, hand));
      return masterWin || nonTrumpWinners[nonTrumpWinners.length - 1];
    }

    // الطرنبة: نطرنب بأصغر طرنيب رابح، خاصة إذا لم نحقق هدفنا أو لمنع الخصم من تحقيق طلبه
    if (!targetMet || oppNeedsTricks) {
      winningCards.sort((a, b) => a.v - b.v);
      return winningCards[0];
    }
  }

  const nonTrumps = safeLegal.filter(c => c.s !== trump).sort((a, b) => a.v - b.v);
  return nonTrumps.length ? nonTrumps[0] : safeLegal.sort((a, b) => a.v - b.v)[0];
}

function chooseTrixContract(hand, availableContracts) {
  const bySuit = { '♠': [], '♥': [], '♣': [], '♦': [] };
  for (const c of hand) bySuit[c.s].push(c);

  const hasKingHearts = hand.some(c => c.r === 'K' && c.s === '♥');
  const queensCount = hand.filter(c => c.r === 'Q').length;
  const diamondsCount = bySuit['♦'].length;
  const avgVal = hand.reduce((s, c) => s + c.v, 0) / Math.max(1, hand.length);
  const jacksAndTens = hand.filter(c => c.v === 9 || c.v === 8 || c.v === 10).length;

  const scores = {
    trix: jacksAndTens * 2.2 - Math.abs(avgVal - 6.5),
    king: hasKingHearts ? -10 : (bySuit['♥'].length >= 3 ? 6 : 3),
    queens: (4 - queensCount) * 2.4 - (avgVal > 7 ? 2 : 0),
    diamonds: (5 - diamondsCount) * 2.2,
    collections: (7 - avgVal) * 2.0
  };

  availableContracts.sort((a, b) => (scores[b] || 0) - (scores[a] || 0));
  return availableContracts[0];
}

// تكتيكات تريكس الاحترافية: تفريغ النوع القصير + الخنق في طلب التريكس + تجنب رمي السوالب على الشريك
function chooseTrixCard({ contract, hand, legal, trick, leadSuit, trixTable, personality, seat = 0, isTeamMode = false }) {
  const actualLead = (contract !== 'trix' && trick && trick.length > 0) ? trick[0].card.s : null;
  let safeLegal = legal;
  if (actualLead) {
    const sameSuit = hand.filter(c => c.s === actualLead);
    safeLegal = sameSuit.length > 0 ? sameSuit : hand;
  }
  if (!safeLegal || !safeLegal.length) return null;
  if (safeLegal.length === 1) return safeLegal[0];

  // === طلب التريكس (الخنق + فتح السلسلة الخاصة) ===
  if (contract === 'trix') {
    const scored = safeLegal.map(c => {
      let sc = 0;
      const mySameSuit = hand.filter(h => h.s === c.s);
      // عدد الأوراق التي يفتحها لعب هذه الورقة لصالح البوت نفسه
      const unlocksUp = c.v >= 9 ? mySameSuit.filter(h => h.v > c.v).length : 0;
      const unlocksDown = c.v <= 9 ? mySameSuit.filter(h => h.v < c.v).length : 0;
      sc += (unlocksUp + unlocksDown) * 4.5;

      // الجاك: يُفضل لعبه إذا كان يملك سلسلة جيدة حوله، ويؤخره للخنق إذا كان وحيداً
      if (c.r === 'J') sc += (mySameSuit.length >= 3 ? 9 : 2);
      if (c.v === 12 || c.v === 0) sc += 5; // إنهاء الطرف (آس أو 2) بدون فتح شيء للخصوم!
      return { c, sc };
    });
    scored.sort((a, b) => b.sc - a.sc);
    return scored[0].c;
  }

  // === طلبات التجنب (شيخ الكبة، البنات، الديناري، اللطوش) ===
  const suitCounts = { '♠': 0, '♥': 0, '♣': 0, '♦': 0 };
  for (const c of hand) suitCounts[c.s]++;

  if (!actualLead) {
    // تأسيس القطع (تفريغ النوع القصير): إذا كان يحمل شيخ الكبة أو بنات، يفضّل تفريغ نوع قصير منخفض ليرميها لاحقاً
    const hasDanger = (contract === 'king' && hand.some(c => c.r === 'K' && c.s === '♥')) ||
                      (contract === 'queens' && hand.some(c => c.r === 'Q'));
    const safe = [...safeLegal].sort((a, b) => {
      let penA = a.v;
      let penB = b.v;
      if (contract === 'king' && a.s === '♥' && a.r === 'K') penA += 120;
      if (contract === 'king' && b.s === '♥' && b.r === 'K') penB += 120;
      if (contract === 'queens' && a.r === 'Q') penA += 60;
      if (contract === 'queens' && b.r === 'Q') penB += 60;
      if (contract === 'diamonds' && a.s === '♦') penA += 25;
      if (contract === 'diamonds' && b.s === '♦') penB += 25;
      // تشجيع تفريغ النوع القصير (ورقة أو ورقتين منخفضة)
      if (hasDanger) {
        if (suitCounts[a.s] <= 2 && a.v <= 7 && a.s !== '♥') penA -= 10;
        if (suitCounts[b.s] <= 2 && b.v <= 7 && b.s !== '♥') penB -= 10;
      }
      return penA - penB;
    });
    return safe[0];
  }

  const followingSuit = safeLegal[0].s === actualLead;
  let best = trick[0];
  for (const t of trick) {
    if (t.card.s === actualLead && t.card.v > best.card.v) best = t;
  }
  const currentMax = best.card.v;
  const partnerWinning = isTeamMode && best.seat === ((seat + 2) % 4);

  if (followingSuit) {
    const under = safeLegal.filter(c => c.v < currentMax).sort((a, b) => b.v - a.v);
    if (under.length) return under[0];
    const sorted = [...safeLegal].sort((a, b) => a.v - b.v);
    return trick.length === 3 ? sorted[sorted.length - 1] : sorted[0];
  }

  if (partnerWinning) {
    const clean = safeLegal.filter(c =>
      !(contract === 'king' && c.r === 'K' && c.s === '♥') &&
      !(contract === 'queens' && c.r === 'Q') &&
      !(contract === 'diamonds' && c.s === '♦')
    ).sort((a, b) => b.v - a.v);
    if (clean.length) return clean[0];
  }

  if (contract === 'king') {
    const kh = safeLegal.find(c => c.r === 'K' && c.s === '♥');
    if (kh) return kh;
  }
  if (contract === 'queens') {
    const q = safeLegal.find(c => c.r === 'Q');
    if (q) return q;
  }
  if (contract === 'diamonds') {
    const d = safeLegal.filter(c => c.s === '♦').sort((a, b) => b.v - a.v);
    if (d.length) return d[0];
  }
  return [...safeLegal].sort((a, b) => b.v - a.v)[0];
}

// إيقاع تفكير بشري ديناميكي حسب صعوبة القرار
function getThinkDelay(personality, decisionLevel = 'normal') {
  if (decisionLevel === 'forced') return 360 + Math.floor(Math.random() * 200);
  if (decisionLevel === 'critical') return 1450 + Math.floor(Math.random() * 650);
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
  BOT_PERSONALITIES,
  getPersonality,
  SessionLearning,
  RoundMemory,
  evaluateHandTricks,
  shouldBotDaqqa,
  chooseTrickCard,
  chooseTrixContract,
  chooseTrixCard,
  getThinkDelay,
  maybePickReaction
};
