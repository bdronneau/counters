const MEDALS = ["🥇", "🥈", "🥉"];
// Same order as the tile colors in style.css.
const BLOCKS = ["🟨", "🟦", "🟥", "🟩", "🌸", "🟪", "🟧", "🧊"];
const BAR_LENGTH = 10;
const TICKET_WIDTH = 26;

export const formatNumber = (n) => String(n).replace("-", "−");

export const plural = (count, noun) => `${count} ${noun}${count > 1 ? "s" : ""}`;
const place = (rank) => MEDALS[rank - 1] ?? `${rank}.`;

/** Best first; tied entries share the same rank. */
function rankBy(entries, compare) {
  const sorted = entries.toSorted(compare);
  let rank = 1;
  return sorted.map((entry, index) => {
    if (index > 0 && compare(sorted[index - 1], entry) !== 0) rank = index + 1;
    return { ...entry, rank };
  });
}

/**
 * Ranks every party, and all of them together once there are two or more.
 * A party is `{ deals, standings: [{ id, name, color, points }] }`.
 */
export function summarize(parties, lowWins) {
  const byPoints = (a, b) => (lowWins ? a.points - b.points : b.points - a.points);
  const ranked = parties.map(({ deals, standings }) => ({ deals, standings: rankBy(standings, byPoints) }));
  if (ranked.length < 2) return { parties: ranked, overall: null };

  const totals = new Map();
  for (const { standings } of ranked) {
    for (const { id, name, color, points, rank } of standings) {
      const sum = totals.get(id) ?? { points: 0, wins: 0 };
      totals.set(id, { id, name, color, points: sum.points + points, wins: sum.wins + (rank === 1 ? 1 : 0) });
    }
  }
  return { parties: ranked, overall: rankBy([...totals.values()], (a, b) => b.wins - a.wins || byPoints(a, b)) };
}

const partyTitle = ({ deals }, index) => `Partie ${index + 1}${deals ? ` (${plural(deals, "donne")})` : ""}`;

function podium({ title, date, note, parties, overall }) {
  const blocks = [[`🃏 ${title.toUpperCase()}`, date, ...note]];
  parties.forEach((party, index) => {
    blocks.push([partyTitle(party, index), ...party.standings.map((entry) => `${place(entry.rank)} ${entry.name} : ${formatNumber(entry.points)}`)]);
  });
  if (overall) {
    blocks.push([
      `🏆 BILAN DES ${parties.length} PARTIES`,
      ...overall.map((entry) => `${place(entry.rank)} ${entry.name} : ${plural(entry.wins, "victoire")}, ${formatNumber(entry.points)} pts`),
    ]);
  }
  return blocks.map((lines) => lines.join("\n")).join("\n\n");
}

function bars({ title, date, note, parties, overall }) {
  const chart = (standings) => {
    const points = standings.map((entry) => entry.points);
    const floor = Math.min(0, ...points);
    const span = Math.max(...points) - floor || 1;
    return standings.map((entry) => {
      const length = 1 + Math.round(((entry.points - floor) / span) * (BAR_LENGTH - 1));
      const wins = entry.wins === undefined ? "" : `, ${plural(entry.wins, "victoire")}`;
      return `${entry.name}${entry.rank === 1 ? " 👑" : ""}\n${BLOCKS[entry.color].repeat(length)} ${formatNumber(entry.points)}${wins}`;
    });
  };
  const blocks = [[`📊 ${title}, ${date}`, ...note]];
  parties.forEach((party, index) => blocks.push([partyTitle(party, index), ...chart(party.standings)]));
  if (overall) blocks.push([`🏆 Bilan des ${parties.length} parties`, ...chart(overall)]);
  return blocks.map((lines) => lines.join("\n")).join("\n\n");
}

function ticket({ title, date, note, parties, overall }) {
  const rule = (left, line, right) => left + line.repeat(TICKET_WIDTH + 2) + right;
  const row = (text) => `║ ${text.padEnd(TICKET_WIDTH)} ║`;
  const centered = (text) => row(" ".repeat(Math.floor((TICKET_WIDTH - text.length) / 2)) + text);
  const entryRow = ({ rank, name }, value) => {
    const start = `${rank}. `;
    const room = TICKET_WIDTH - start.length - value.length - 3;
    const letters = [...name];
    const label = letters.length > room ? `${letters.slice(0, room - 1).join("")}…` : name;
    return row(`${start}${label} ${".".repeat(TICKET_WIDTH - start.length - label.length - value.length - 2)} ${value}`);
  };

  const sections = parties.map((party, index) => [
    row(partyTitle(party, index).toUpperCase()),
    ...party.standings.map((entry) => entryRow(entry, formatNumber(entry.points))),
  ]);
  if (overall) {
    sections.push([row("BILAN (V = VICTOIRES)"), ...overall.map((entry) => entryRow(entry, `${entry.wins}V ${formatNumber(entry.points)}`))]);
  }
  return [
    rule("╔", "═", "╗"),
    ...[title.toUpperCase(), date, ...note].map(centered),
    rule("╠", "═", "╣"),
    sections.map((lines) => lines.join("\n")).join(`\n${rule("╟", "─", "╢")}\n`),
    rule("╚", "═", "╝"),
  ].join("\n");
}

function short({ title, date, note, parties, overall }) {
  const lines = [`${title}, ${date}`, ...note];
  parties.forEach(({ standings }, index) => {
    lines.push(`P${index + 1} : ${standings.map((entry) => `${entry.name} ${formatNumber(entry.points)}`).join(", ")}`);
  });
  if (overall) lines.push(`Bilan : ${overall.map((entry) => `${entry.name} ${entry.wins}V (${formatNumber(entry.points)})`).join(", ")}`);
  return lines.join("\n");
}

/** `mono` cards only line up in a fixed-width font, which chat apps use between triple backticks. */
export const CARDS = {
  podium: { label: "Podium", render: podium },
  bars: { label: "Barres", render: bars },
  ticket: { label: "Ticket", render: ticket, mono: true },
  short: { label: "Court", render: short },
};

export function renderCard(card, { title, date, parties, lowWins }) {
  const note = lowWins ? ["Le plus bas score gagne"] : [];
  return CARDS[card].render({ title, date, note, ...summarize(parties, lowWins) });
}
