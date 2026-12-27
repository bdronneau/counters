export const BELOTE_TOTAL = 162;
export const BELOTE_CAPOT = 252;
const BELOTE_BONUS = 20;

export const TAROT_TOTAL = 91;
export const TAROT_TARGETS = [56, 51, 41, 36];

/**
 * Scores one belote deal. Sides are 0 and 1.
 * `points` are trick points with the dix de der, without belote-rebelote.
 * `carry` is what earlier drawn deals left for the next winner.
 */
export function scoreBelote({ taker, points, belote = null, capot = null, carry = 0 }) {
  const defense = 1 - taker;
  const tricks = capot === null ? points : [0, 1].map((side) => (side === capot ? BELOTE_CAPOT : 0));
  const bonus = [0, 1].map((side) => (side === belote ? BELOTE_BONUS : 0));
  const gap = tricks[taker] + bonus[taker] - tricks[defense] - bonus[defense];

  if (gap === 0) {
    const scores = [...bonus];
    scores[defense] += tricks[defense];
    return { outcome: "draw", scores, carry: carry + tricks[taker] };
  }

  const scores = [...bonus];
  if (gap > 0) {
    scores[taker] += tricks[taker] + carry;
    scores[defense] += tricks[defense];
    return { outcome: "made", scores, carry: 0 };
  }
  scores[defense] += (capot === defense ? BELOTE_CAPOT : BELOTE_TOTAL) + carry;
  return { outcome: "failed", scores, carry: 0 };
}

/**
 * Scores one tarot deal for 3 to 5 players.
 * `contract` is the multiplier, `petit` is 1 (attack), -1 (defense) or 0,
 * `partner` is null when the taker plays alone.
 */
export function scoreTarot({ players, taker, partner = null, contract, bouts, points, petit = 0, handful = 0, slam = 0 }) {
  const gap = points - TAROT_TARGETS[bouts];
  const sign = gap >= 0 ? 1 : -1;
  const unit = (sign * (25 + Math.abs(gap)) + 10 * petit) * contract + sign * handful + slam;

  const attackers = partner === null ? 1 : 2;
  const takerShare = players.length - attackers - (attackers - 1);
  const scores = {};
  for (const id of players) {
    if (id === taker) scores[id] = unit * takerShare;
    else if (id === partner) scores[id] = unit;
    else scores[id] = -unit;
  }
  return { gap, scores };
}
