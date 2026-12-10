// ============================================================
// Barteh Human-Like Adaptive Bot Brain (v6.0)
// - Distinct human personalities & IQ tiers
// - Purely fair: ONLY observes its own hand + public table cards
// - Card counting (tracks played cards & master cards)
// - Void deduction (remembers who ran out of a suit)
// - Online session learning (adapts bidding & play from outcomes)
// ============================================================

const SUITS = ['♠', '♥', '♣', '♦'];

const BOT_PERSONALITIES = [
  {
    id: 'analyst',
    name: 'أبو شاكر',
    title: 'المحنّك',
    badge: '🧠',
    iq: 0.96,           // دقة عالية في عدّ الورق والقطع
    aggression: 0.15,   // مزايدة محسوبة بدقة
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
    iq: 0.84,
    aggression: 0.75,   // يميل للمغامرة وطلب الدبل
    trumpLeadBias: 0.85,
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
    iq: 0.88,
    aggression: -0.45,  // متحفظ بالمزايدة ويحمي أوراقه العالية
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
    iq: 0.92,
    aggression: 0.10,   // يتكيف بسرعة مع أسلوب اللاعبين البشر
    trumpLeadBias: 0.55,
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

// ذاكرة التعلّم المستمرة طوال الجلسة داخل الغرفة
class SessionLearning {
  constructor() {
    this.seatStats = [0, 1, 2, 3].map(() => ({
      rounds: 0,
      bidsTotal: 0,
      successes: 0,
      breaks: 0,
      earlyTrumpLeads: 0,
      riskOffset: 0 // يتعدل تلقائياً: سالب إذا انكسر كثيراً، موجب إذا نجح بسهولة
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

  // قراءة أسلوب الخصوم (هل الخصم جريء/يغامر أم حذر؟)
  getOpponentAggression(mySeat) {
    const opp1 = this.seatStats[(mySeat + 1) % 4];
    const opp2 = this.seatStats[(mySeat + 3) % 4];
    const avgBreaks = ((opp1.breaks / Math.max(1, opp1.rounds)) + (opp2.breaks / Math.max(1, opp2.rounds))) / 2;
    return avgBreaks; // كلما زاد كسر الخصوم، عرف البوت أنهم يبالغون في الطلب
  }
}

// ذاكرة الجولة الواحدة: عدّ الورق واكتشاف القطع (بدون أي غش أو رؤية ورق الخصوم)
class RoundMemory {
  constructor() {
    this.reset();
  }

  reset() {
    this.played = new Set(); // card ids e.g. 'A♠'
    this.voids = [new Set(), new Set(), new Set(), new Set()];
    this.tricksPlayed = 0;
  }

  recordCard(seat, card, leadSuit) {
    if (!card) return;
    this.played.add(card.id);
    if (leadSuit && card.s !== leadSuit) {
      this.voids[seat].add(leadSuit);
    }
  }

  recordTrickEnd() {
    this.tricksPlayed++;
  }

  isVoid(seat, suit) {
    return this.voids[seat] && this.voids[seat].has(suit);
  }

  // هل هذه الورقة هي الأعلى المتبقية من نوعها (ماستر)؟
  isMaster(card, myHand) {
    const mySameSuit = new Set(myHand.filter(c => c.s === card.s).map(c => c.v));
    const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
    for (let v = card.v + 1; v < 13; v++) {
      const id = `${RANKS[v]}${card.s}`;
      if (!this.played.has(id) && !mySameSuit.has(v)) {
        return false; // توجد ورقة أعلى ما زالت خارج يدي ولم تُلعب بعد
      }
    }
    return true;
  }

  countRemainingInSuit(suit, myHand) {
    const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
    const myIds = new Set(myHand.map(c => c.id));
    let rem = 0;
    for (let v = 0; v < 13; v++) {
      const id = `${RANKS[v]}${suit}`;
      if (!this.played.has(id) && !myIds.has(id)) rem++;
    }
    return rem;
  }
}

// تقييم قوة اليد بشكل بشري منطقي (آسات، ملوك محمية، طول الطرنيب، والقطع للطرنبة)
function evaluateHandTricks(hand, trumpSuit, personality, learning, seat) {
  let expected = 0;
  const bySuit = { '♠': [], '♥': [], '♣': [], '♦': [] };
  for (const c of hand) bySuit[c.s].push(c);

  const trumps = trumpSuit ? bySuit[trumpSuit] : [];
  const trumpCount = trumps.length;

  // تقييم الطرنيب
  for (const c of trumps) {
    if (c.v === 12) expected += 1.0;        // Ace of trump
    else if (c.v === 11) expected += (trumpCount >= 2 ? 0.9 : 0.55);
    else if (c.v === 10) expected += (trumpCount >= 3 ? 0.75 : 0.35);
    else if (c.v === 9) expected += (trumpCount >= 4 ? 0.5 : 0.2);
  }
  if (trumpCount >= 4) expected += (trumpCount - 3) * 0.75;

  // تقييم الأنواع الأخرى + قيمة القطع (Void / Singleton) إذا كان لديه طرنيب
  for (const s of SUITS) {
    if (s === trumpSuit) continue;
    const list = bySuit[s];
    const len = list.length;
    if (len === 0 && trumpCount >= 2) expected += 0.85;
    else if (len === 1 && trumpCount >= 2) expected += 0.45;

    for (const c of list) {
      if (c.v === 12) expected += (len <= 4 ? 0.92 : 0.72); // Ace
      else if (c.v === 11 && len >= 2) expected += (len <= 4 ? 0.65 : 0.4); // Protected King
      else if (c.v === 10 && len >= 3) expected += 0.3; // Protected Queen
    }
  }

  // تعديل حسب شخصية البوت + التعلّم التراكمي من الجولات السابقة
  const learnedOffset = learning && learning.seatStats[seat] ? learning.seatStats[seat].riskOffset : 0;
  const noise = (1 - personality.iq) * (Math.random() - 0.5) * 1.4; // خطأ تقدير بشري خفيف حسب الذكاء
  return Math.max(0, expected + personality.aggression * 0.65 + learnedOffset + noise);
}

// اختيار أفضل ورقة بشكل بشري منطقي في ألعاب الطرنيب (41 و 61)
function chooseTrickCard({
  seat, hand, legal, trick, leadSuit, trump, isTeamMode,
  memory, personality, learning, partnerDaqqaSuit = null
}) {
  if (!legal.length) return null;
  if (legal.length === 1) return legal[0];

  const partner = (seat + 2) % 4;
  const oppLeft = (seat + 1) % 4;
  const oppRight = (seat + 3) % 4;
  const smartCheck = Math.random() < personality.iq; // البوت الأذكى يطبق عدّ الورق بدقة أعلى

  // === الحالة 1: البوت هو من يفتتح اللطشة (Lead) ===
  if (trick.length === 0) {
    // 1) احترام دقّة الشريك في طرنيب 61
    if (partnerDaqqaSuit) {
      const req = legal.filter(c => c.s === partnerDaqqaSuit).sort((a, b) => b.v - a.v);
      if (req.length) return req[0];
    }

    const trumpsInHand = legal.filter(c => c.s === trump).sort((a, b) => b.v - a.v);
    const nonTrumps = legal.filter(c => c.s !== trump);
    const remEnemyTrumps = smartCheck && memory ? memory.countRemainingInSuit(trump, hand) : 4;

    // 2) سحب الطرنيب إذا كان لديه طرنيب قوي والخصوم ما زال لديهم طرنيب
    if (trumpsInHand.length >= 3 && remEnemyTrumps > 0 && Math.random() < personality.trumpLeadBias) {
      if (smartCheck && memory && memory.isMaster(trumpsInHand[0], hand)) {
        if (learning) learning.recordTrumpLead(seat);
        return trumpsInHand[0];
      }
    }

    // 3) لعب ورقة ماستر (أعلى ورقة متبقية) في نوع ليس لدى الخصوم فيه قطع معروف
    if (smartCheck && memory && nonTrumps.length) {
      const safeMasters = nonTrumps.filter(c =>
        memory.isMaster(c, hand) &&
        !memory.isVoid(oppLeft, c.s) &&
        !memory.isVoid(oppRight, c.s)
      ).sort((a, b) => b.v - a.v);
      if (safeMasters.length) return safeMasters[0];
    }

    // 4) تجنّب اللعب في نوع معروف أن أحد الخصوم قاطع منه (حتى لا يطرنب علينا)
    if (smartCheck && memory && nonTrumps.length) {
      const safeNonTrumps = nonTrumps.filter(c => !memory.isVoid(oppLeft, c.s) && !memory.isVoid(oppRight, c.s));
      if (safeNonTrumps.length) {
        // إذا كان لديه ورقة عالية آمنة أو يرمي من نوع طويل بحذر
        safeNonTrumps.sort((a, b) => (b.v >= 11 ? 100 + b.v : -b.v) - (a.v >= 11 ? 100 + a.v : -a.v));
        return safeNonTrumps[0];
      }
    }

    // 5) احتياط: لعب أعلى ورقة غير طرنيب أو أقل ورقة حسب الشخصية
    if (nonTrumps.length) {
      nonTrumps.sort((a, b) => personality.aggression > 0 ? b.v - a.v : a.v - b.v);
      return nonTrumps[0];
    }
    return legal.sort((a, b) => a.v - b.v)[0];
  }

  // === الحالة 2: البوت يتابع اللطشة (Follow / Ruff / Discard) ===
  let best = trick[0];
  for (let i = 1; i < trick.length; i++) {
    const cur = trick[i];
    const curT = cur.card.s === trump;
    const bestT = best.card.s === trump;
    if (curT && !bestT) best = cur;
    else if (curT && bestT && cur.card.v > best.card.v) best = cur;
    else if (!curT && !bestT && cur.card.s === leadSuit && cur.card.v > best.card.v) best = cur;
  }

  const partnerWinning = isTeamMode && best.seat === partner;
  const isLastToPlay = trick.length === 3;
  const partnerCardIsMaster = smartCheck && memory && best.card.s === leadSuit && memory.isMaster(best.card, hand);
  const nextSeat = (seat + 1) % 4;
  const nextOppVoidInLead = smartCheck && memory && memory.isVoid(nextSeat, leadSuit);

  // هل الزميل شبه متأكد من الفوز باللطشة؟
  const partnerLikelySafe = partnerWinning && (
    isLastToPlay ||
    best.card.s === trump ||
    partnerCardIsMaster ||
    (best.card.v >= 10 && !nextOppVoidInLead)
  );

  // عدم الطرنبة على الزميل الرابح أبداً: نرمي أرخص ورقة غير طرنيب
  if (partnerLikelySafe) {
    const nonTrumps = legal.filter(c => c.s !== trump).sort((a, b) => a.v - b.v);
    return nonTrumps.length ? nonTrumps[0] : legal.sort((a, b) => a.v - b.v)[0];
  }

  // تحديد الأوراق القادرة على الفوز باللطشة حالياً
  const winningCards = legal.filter(c => {
    const cT = c.s === trump;
    const bT = best.card.s === trump;
    if (cT && !bT) return true;
    if (cT && bT) return c.v > best.card.v;
    return !bT && c.s === leadSuit && c.v > best.card.v;
  });

  if (winningCards.length) {
    const nonTrumpWinners = winningCards.filter(c => c.s !== trump).sort((a, b) => a.v - b.v);
    if (nonTrumpWinners.length) {
      // إذا كان الأخير: يأكل بأصغر ورقة رابحة. إذا قبله خصم: المحنّك يأكل بورقة قوية تضمن اللطشة
      if (isLastToPlay || !smartCheck) return nonTrumpWinners[0];
      return nonTrumpWinners[nonTrumpWinners.length - 1];
    }
    // الطرنبة بأصغر طرنيب رابح لتوفير الطرنيب الكبير
    winningCards.sort((a, b) => a.v - b.v);
    return winningCards[0];
  }

  // لا يستطيع الفوز: يتخلص من أرخص ورقة غير طرنيب (ويحمي الملوك والبنات المحمية)
  const nonTrumps = legal.filter(c => c.s !== trump).sort((a, b) => a.v - b.v);
  return nonTrumps.length ? nonTrumps[0] : legal.sort((a, b) => a.v - b.v)[0];
}

// اختيار ذكي للطلب في تريكس بناءً على أوراق البوت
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

// اختيار ذكي للورقة في طلبات تريكس (تجنب الكلّوش، الديناري، البنات، شيخ الكبة)
function chooseTrixCard({ contract, hand, legal, trick, leadSuit, trixTable, personality }) {
  if (!legal.length) return null;
  if (legal.length === 1) return legal[0];

  // طلب التريكس نفسه (الجاك صعوداً ونزولاً)
  if (contract === 'trix') {
    // يفضل لعب الجاك أو الأوراق التي تفتح له أوراقه المقفلة
    const scored = legal.map(c => {
      let sc = 0;
      if (c.r === 'J') sc += 8;
      // إذا كان يملك ورقة تالية بعد هذه الورقة بنفس النوع، فتحها مفيد له
      const hasNextUp = hand.some(h => h.s === c.s && h.v === c.v + 1);
      const hasNextDown = hand.some(h => h.s === c.s && h.v === c.v - 1);
      if (c.v >= 9 && hasNextUp) sc += 5;
      if (c.v <= 9 && hasNextDown) sc += 5;
      if (c.v === 12 || c.v === 0) sc += 4; // التخلص من الآس أو الاثنين
      return { c, sc };
    });
    scored.sort((a, b) => b.sc - a.sc);
    return scored[0].c;
  }

  // طلبات التجنّب (collections, diamonds, queens, king)
  if (trick.length === 0) {
    // الافتتاح بأصغر ورقة آمنة (وتجنب الكبة إذا كان يحمل شيخ الكبة)
    const safe = [...legal].sort((a, b) => {
      const penA = (contract === 'king' && a.s === '♥' && a.r === 'K') ? 100 : (contract === 'queens' && a.r === 'Q' ? 50 : a.v);
      const penB = (contract === 'king' && b.s === '♥' && b.r === 'K') ? 100 : (contract === 'queens' && b.r === 'Q' ? 50 : b.v);
      return penA - penB;
    });
    return safe[0];
  }

  const followingSuit = legal[0].s === leadSuit;
  let currentMax = -1;
  for (const t of trick) {
    if (t.card.s === leadSuit && t.card.v > currentMax) currentMax = t.card.v;
  }

  if (followingSuit) {
    // حاول دائماً أن تنزل تحت أعلى ورقة على الطاولة (Ducking) لتتجنب أكل اللطشة!
    const under = legal.filter(c => c.v < currentMax).sort((a, b) => b.v - a.v);
    if (under.length) return under[0]; // أعلى ورقة آمنة تحت الماكس
    // إذا مجبر يأكل وهو آخر لاعب: يرمي أعلى ورقة ليتخلص منها، وإلا يرمي أقل ورقة فوق الماكس
    const sorted = [...legal].sort((a, b) => a.v - b.v);
    return trick.length === 3 ? sorted[sorted.length - 1] : sorted[0];
  }

  // خاوٍ من النوع: فرصة ذهبية للتخلص من أخطر ورقة سلبية!
  if (contract === 'king') {
    const kh = legal.find(c => c.r === 'K' && c.s === '♥');
    if (kh) return kh;
  }
  if (contract === 'queens') {
    const q = legal.find(c => c.r === 'Q');
    if (q) return q;
  }
  if (contract === 'diamonds') {
    const d = legal.filter(c => c.s === '♦').sort((a, b) => b.v - a.v);
    if (d.length) return d[0];
  }
  return [...legal].sort((a, b) => b.v - a.v)[0];
}

function getThinkDelay(personality, isSimpleDecision = false) {
  if (isSimpleDecision) return 550 + Math.floor(Math.random() * 250);
  const span = Math.max(200, personality.thinkMax - personality.thinkMin);
  return personality.thinkMin + Math.floor(Math.random() * span);
}

function maybePickReaction(personality, eventType) {
  if (Math.random() > 0.22) return null; // ردة فعل طبيعية نادرة بدون إزعاج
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
