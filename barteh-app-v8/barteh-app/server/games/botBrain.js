// ============================================================
// Barteh Human-Like Adaptive Bot Brain (v8.0)
// - 4 distinct human personalities & IQ tiers
// - 100% fair: ONLY observes its own hand + public table cards
// - Exact per-suit card counting & remaining cards deduction
// - Ironclad follow-suit enforcement (never revokes / منقّف)
// - Online session learning + Trix partnership awareness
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
    thinkMin: 950,
    thinkMax: 1650,
    phrases: {
      partnerWin: ['كفو عليك 👏', 'لعبة معلمين 🎯', 'أحلى شريك 🔥'],
      selfWin: ['محسوبة بالملي 🧠', 'وين رايح يا بطل 😎'],
      broken: ['غلطة شاطر 😅', 'الجولة الجاية إليك يا صاحبي']
    }
  },
  {
    id: 'bold',
    name: 'أبو العبد',
    title: 'الجريء',
    badge: '🔥',
    iq: 0.86,
    aggression: 0.72,
    trumpLeadBias: 0.82,
    thinkMin: 700,
    thinkMax: 1250,
    phrases: {
      partnerWin: ['هيك الشغل يا كبير 🔥', 'نار يا حبيبي نار 👏'],
      selfWin: ['على قدّها وقدود 💪', 'كبيرها ما بيخوفني 🔥'],
      broken: ['المغامرة إلها ضريبتها 😅', 'الجاي أقوى!']
    }
  },
  {
    id: 'cautious',
    name: 'أبو سمرة',
    title: 'الحذر',
    badge: '🛡️',
    iq: 0.90,
    aggression: -0.42,
    trumpLeadBias: 0.35,
    thinkMin: 1050,
    thinkMax: 1750,
    phrases: {
      partnerWin: ['ممتاز، خليك هادي 🛡️', 'أحسنت يا شريك 👏'],
      selfWin: ['العقل زينة 🎯', 'خطوة بخطوة'],
      broken: ['كنت حاسس فيها خطورة 😅', 'لازم ننتبه أكتر']
    }
  },
  {
    id: 'adaptive',
    name: 'جيميني',
    title: 'المتعلّم',
    badge: '⚡',
    iq: 0.94,
    aggression: 0.12,
    trumpLeadBias: 0.58,
    thinkMin: 800,
    thinkMax: 1450,
    phrases: {
      partnerWin: ['تناغم ممتاز ⚡', 'قرأتها صح 👏'],
      selfWin: ['تعلّمنا من الجولة الماضية 😉', 'بالصميم 🎯'],
      broken: ['سجّلت الملاحظة، الجاية غير ⚡', 'حظ أوفر 😅']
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
}

// ذاكرة الجولة الواحدة: عدّ دقيق لعدد الأوراق الملعوبة والمتبقية من كل نوع
class RoundMemory {
  constructor() {
    this.reset();
  }

  reset() {
    this.played = new Set();
    this.playedBySuit = { '♠': 0, '♥': 0, '♣': 0, '♦': 0 };
    this.voids = [new Set(), new Set(), new Set(), new Set()];
    this.tricksPlayed = 0;
  }

  recordCard(seat, card, leadSuit) {
    if (!card || this.played.has(card.id)) return;
    this.played.add(card.id);
    if (this.playedBySuit[card.s] !== undefined) {
      this.playedBySuit[card.s]++;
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

  // عدد الأوراق التي لُعبت من هذا النوع حتى الآن
  getPlayedCount(suit) {
    return this.playedBySuit[suit] || 0;
  }

  // عدد الأوراق المتبقية من هذا النوع عند اللاعبين الثلاثة الآخرين
  countRemainingInSuit(suit, myHand) {
    const myCount = myHand.filter(c => c.s === suit).length;
    return Math.max(0, 13 - this.getPlayedCount(suit) - myCount);
  }

  // عدد الأوراق الأعلى من ورقتي والتي ما زالت خارج يدي ولم تُلعب بعد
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

function evaluateHandTricks(hand, trumpSuit, personality, learning, seat) {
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

  const learnedOffset = learning && learning.seatStats[seat] ? learning.seatStats[seat].riskOffset : 0;
  const noise = (1 - personality.iq) * (Math.random() - 0.5) * 1.2;
  return Math.max(0, expected + personality.aggression * 0.65 + learnedOffset + noise);
}

// اختيار أفضل ورقة بشكل بشري منطقي مع قفل صارم يمنع رمي ورقة مخالفة للنوع الملعوب
function chooseTrickCard({
  seat, hand, legal, trick, leadSuit, trump, isTeamMode,
  memory, personality, learning, partnerDaqqaSuit = null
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

  // === الحالة 1: البوت يفتتح اللطشة (Lead) ===
  if (!actualLead) {
    if (partnerDaqqaSuit) {
      const req = safeLegal.filter(c => c.s === partnerDaqqaSuit).sort((a, b) => b.v - a.v);
      if (req.length) return req[0];
    }

    const trumpsInHand = safeLegal.filter(c => c.s === trump).sort((a, b) => b.v - a.v);
    const nonTrumps = safeLegal.filter(c => c.s !== trump);
    const remEnemyTrumps = memory ? memory.countRemainingInSuit(trump, hand) : 4;

    // 1) سحب الطرنيب فقط إذا كان الخصوم ما زال لديهم طرنيب
    if (trumpsInHand.length >= 3 && remEnemyTrumps > 0 && Math.random() < personality.trumpLeadBias) {
      if (smartCheck && memory && memory.isMaster(trumpsInHand[0], hand)) {
        if (learning) learning.recordTrumpLead(seat);
        return trumpsInHand[0];
      }
    }

    // 2) لعب ورقة ماستر مضمونة (لا يوجد أعلى منها + تبقى ورق من نوعها عند الآخرين + لا يوجد خصم قاطع)
    if (smartCheck && memory && nonTrumps.length) {
      const safeMasters = nonTrumps.filter(c =>
        memory.isMaster(c, hand) &&
        memory.countRemainingInSuit(c.s, hand) > 0 &&
        !memory.isVoid(oppLeft, c.s) &&
        !memory.isVoid(oppRight, c.s)
      ).sort((a, b) => b.v - a.v);
      if (safeMasters.length) return safeMasters[0];
    }

    // 3) إذا نفد طرنيب الخصوم بالكامل: لعب أي ورقة ماستر فوراً لأنها مضمونة 100%!
    if (smartCheck && memory && remEnemyTrumps === 0 && nonTrumps.length) {
      const guaranteedMasters = nonTrumps.filter(c => memory.isMaster(c, hand)).sort((a, b) => b.v - a.v);
      if (guaranteedMasters.length) return guaranteedMasters[0];
    }

    // 4) تجنّب فتح نوع نفد من أيدي الآخرين أو قطع منه خصم (حتى لا يطرنب)
    if (smartCheck && memory && nonTrumps.length) {
      const safeNonTrumps = nonTrumps.filter(c =>
        memory.countRemainingInSuit(c.s, hand) > 0 &&
        !memory.isVoid(oppLeft, c.s) &&
        !memory.isVoid(oppRight, c.s)
      );
      if (safeNonTrumps.length) {
        safeNonTrumps.sort((a, b) => {
          // يفضّل النوع الذي ما زال فيه أوراق كثيرة خارج يده لتجنب الطرنبة
          const remA = memory.countRemainingInSuit(a.s, hand);
          const remB = memory.countRemainingInSuit(b.s, hand);
          const scA = (a.v >= 11 ? 50 + a.v : -a.v) + remA * 2;
          const scB = (b.v >= 11 ? 50 + b.v : -b.v) + remB * 2;
          return scB - scA;
        });
        return safeNonTrumps[0];
      }
    }

    if (nonTrumps.length) {
      nonTrumps.sort((a, b) => personality.aggression > 0 ? b.v - a.v : a.v - b.v);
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

  const partnerLikelySafe = partnerWinning && (
    isLastToPlay ||
    best.card.s === trump ||
    partnerCardIsMaster ||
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
    const nonTrumpWinners = winningCards.filter(c => c.s !== trump).sort((a, b) => a.v - b.v);
    if (nonTrumpWinners.length) {
      if (isLastToPlay || !smartCheck) return nonTrumpWinners[0];
      // إذا كان يملك ورقة ماستر غير طرنيب يأكل بها، وإلا أصغر ورقة رابحة
      const masterWin = memory && nonTrumpWinners.find(c => memory.isMaster(c, hand));
      return masterWin || nonTrumpWinners[nonTrumpWinners.length - 1];
    }
    winningCards.sort((a, b) => a.v - b.v);
    return winningCards[0];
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

function chooseTrixCard({ contract, hand, legal, trick, leadSuit, trixTable, personality, seat = 0, isTeamMode = false }) {
  const actualLead = (contract !== 'trix' && trick && trick.length > 0) ? trick[0].card.s : null;
  let safeLegal = legal;
  if (actualLead) {
    const sameSuit = hand.filter(c => c.s === actualLead);
    safeLegal = sameSuit.length > 0 ? sameSuit : hand;
  }
  if (!safeLegal || !safeLegal.length) return null;
  if (safeLegal.length === 1) return safeLegal[0];

  if (contract === 'trix') {
    const scored = safeLegal.map(c => {
      let sc = 0;
      if (c.r === 'J') sc += 8;
      const hasNextUp = hand.some(h => h.s === c.s && h.v === c.v + 1);
      const hasNextDown = hand.some(h => h.s === c.s && h.v === c.v - 1);
      if (c.v >= 9 && hasNextUp) sc += 5;
      if (c.v <= 9 && hasNextDown) sc += 5;
      if (c.v === 12 || c.v === 0) sc += 4;
      return { c, sc };
    });
    scored.sort((a, b) => b.sc - a.sc);
    return scored[0].c;
  }

  if (!actualLead) {
    const safe = [...safeLegal].sort((a, b) => {
      const penA = (contract === 'king' && a.s === '♥' && a.r === 'K') ? 100 : (contract === 'queens' && a.r === 'Q' ? 50 : a.v);
      const penB = (contract === 'king' && b.s === '♥' && b.r === 'K') ? 100 : (contract === 'queens' && b.r === 'Q' ? 50 : b.v);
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

  // خاوٍ من النوع: في الشراكة لا نرمي أوراق سلبية على زميلنا إذا كان هو الرابح!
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

function getThinkDelay(personality, isSimpleDecision = false) {
  if (isSimpleDecision) return 550 + Math.floor(Math.random() * 250);
  const span = Math.max(200, personality.thinkMax - personality.thinkMin);
  return personality.thinkMin + Math.floor(Math.random() * span);
}

function maybePickReaction(personality, eventType) {
  if (Math.random() > 0.20) return null;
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
  chooseTrickCard,
  chooseTrixContract,
  chooseTrixCard,
  getThinkDelay,
  maybePickReaction
};
