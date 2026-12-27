import { formatNumber, plural, summarize } from "./share.js";

const WIDTH = 1080;
const MARGIN = 64;
const ROW_HEIGHT = 76;
const GROUND = "#14171c";
const INK = "#f3f5f8";
const SOFT = "#a9b1bd";
const LINE = "#3b424d";
// Background and text, same order as the tile colors in style.css.
const COLORS = [
  ["#f2b705", GROUND],
  ["#1f5fbf", "#ffffff"],
  ["#c93a28", "#ffffff"],
  ["#1f7a4d", "#ffffff"],
  ["#f08fb4", GROUND],
  ["#6b4ba8", "#ffffff"],
  ["#f07f2e", GROUND],
  ["#6cc5d9", GROUND],
];

const tileHeight = ({ rank }) => (rank === 1 ? 230 : 150);

/** Draws the scores as a picture: a tile per player, then a score sheet once there are two parties or more. */
export function drawScores(canvas, { title, date, parties, lowWins }) {
  const { parties: ranked, overall } = summarize(parties, lowWins);
  const standings = overall ?? ranked[0].standings;
  const deals = ranked[0].deals;
  const subtitle = [date, overall ? `bilan des ${ranked.length} parties` : deals ? plural(deals, "donne") : ""].filter(Boolean).join(", ");

  const headerHeight = lowWins ? 280 : 232;
  const tilesHeight = standings.reduce((sum, entry) => sum + tileHeight(entry), 0);
  const sheetHeight = overall ? 56 + (ranked.length + 1) * ROW_HEIGHT : 0;
  canvas.width = WIDTH;
  canvas.height = headerHeight + tilesHeight + sheetHeight + MARGIN;

  const context = canvas.getContext("2d");
  const family = getComputedStyle(document.documentElement).fontFamily;
  context.textBaseline = "middle";
  context.fillStyle = GROUND;
  context.fillRect(0, 0, WIDTH, canvas.height);

  /** Writes one line, cut to `room`, and returns its width. */
  const write = (text, x, y, { size, weight = 600, color = INK, align = "left", room = WIDTH - 2 * MARGIN }) => {
    context.font = `${weight} ${size}px ${family}`;
    context.fillStyle = color;
    context.textAlign = align;
    const letters = [...text];
    let line = text;
    while (letters.length > 1 && context.measureText(line).width > room) {
      letters.pop();
      line = `${letters.join("").trimEnd()}…`;
    }
    context.fillText(line, x, y);
    return context.measureText(line).width;
  };

  write(title, MARGIN, 96, { size: 92, weight: 800 });
  write(subtitle, MARGIN, 172, { size: 38, color: SOFT });
  if (lowWins) write("Le plus bas score gagne", MARGIN, 222, { size: 38, color: SOFT });

  let top = headerHeight;
  for (const entry of standings) {
    const height = tileHeight(entry);
    const middle = top + height / 2;
    const first = entry.rank === 1;
    const [background, color] = COLORS[entry.color];
    context.fillStyle = background;
    context.fillRect(0, top, WIDTH, height);

    const result = overall ? plural(entry.wins, "victoire") : formatNumber(entry.points);
    const size = overall ? (first ? 76 : 52) : first ? 150 : 88;
    const taken = write(result, WIDTH - MARGIN, middle, { size, weight: 800, color, align: "right" });
    const nameLeft = MARGIN + 84;
    const room = WIDTH - MARGIN - taken - 32 - nameLeft;
    const nameSize = first ? 72 : 52;
    write(String(entry.rank), MARGIN, middle, { size: nameSize, weight: 800, color });
    write(entry.name, nameLeft, overall ? middle - (first ? 26 : 20) : middle, { size: nameSize, weight: 700, color, room });
    if (overall) write(`${formatNumber(entry.points)} point${Math.abs(entry.points) > 1 ? "s" : ""}`, nameLeft, middle + (first ? 44 : 34), { size: 36, color, room });
    top += height;
  }
  if (!overall) return;

  // Score sheet: a line per party, a column per player.
  top += 56;
  const labelWidth = 170;
  const column = (WIDTH - 2 * MARGIN - labelWidth) / standings.length;
  const center = (index) => MARGIN + labelWidth + column * (index + 0.5);
  standings.forEach((entry, index) => {
    write(entry.name, center(index), top + ROW_HEIGHT / 2, { size: Math.min(34, column / 2.6), color: SOFT, align: "center", room: column - 12 });
  });
  // A cut name still reads, a cut score is wrong: the longest one sets the size of all.
  context.font = `800 38px ${family}`;
  const longest = Math.max(...ranked.flatMap((party) => party.standings.map(({ points }) => context.measureText(formatNumber(points)).width)));
  const size = 38 * Math.min(1, (column - 24) / longest);
  ranked.forEach(({ standings: results }, row) => {
    const y = top + ROW_HEIGHT * (row + 1);
    context.fillStyle = LINE;
    context.fillRect(MARGIN, y, WIDTH - 2 * MARGIN, 2);
    write(`Partie ${row + 1}`, MARGIN, y + ROW_HEIGHT / 2, { size: 34, color: SOFT, room: labelWidth - 12 });
    standings.forEach(({ id }, index) => {
      const result = results.find((entry) => entry.id === id);
      if (!result) return;
      const won = result.rank === 1;
      const [background, color] = COLORS[result.color];
      if (won) {
        const width = Math.min(column - 8, 150);
        context.fillStyle = background;
        context.beginPath();
        context.roundRect(center(index) - width / 2, y + 11, width, ROW_HEIGHT - 20, 16);
        context.fill();
      }
      write(formatNumber(result.points), center(index), y + ROW_HEIGHT / 2 + 1, { size, weight: won ? 800 : 600, color: won ? color : INK, align: "center" });
    });
  });
}
