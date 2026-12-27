import assert from "node:assert/strict";
import { test } from "node:test";
import { CARDS, renderCard, summarize } from "../public/share.js";

const party = (deals, ...entries) => ({
  deals,
  standings: entries.map(([id, name, points]) => ({ id, name, color: id - 1, points })),
});
const ranks = (entries) => entries.map(({ name, rank }) => [name, rank]);

test("le plus haut score gagne, les ex æquo partagent leur rang", () => {
  const { parties, overall } = summarize([party(0, [1, "Ana", 5], [2, "Ben", 9], [3, "Cam", 9], [4, "Dan", -2])], false);
  assert.deepEqual(ranks(parties[0].standings), [["Ben", 1], ["Cam", 1], ["Ana", 3], ["Dan", 4]]);
  assert.equal(overall, null);
});

test("le plus bas score gagne", () => {
  const { parties } = summarize([party(0, [1, "Ana", 5], [2, "Ben", 9], [3, "Cam", -1])], true);
  assert.deepEqual(ranks(parties[0].standings), [["Cam", 1], ["Ana", 2], ["Ben", 3]]);
});

test("le bilan classe par victoires puis par cumul, même si un joueur manque une partie", () => {
  const { overall } = summarize(
    [party(0, [1, "Ana", 10], [2, "Ben", 100]), party(0, [1, "Ana", 20], [2, "Ben", 5], [3, "Cam", 1]), party(0, [1, "Ana", 8], [2, "Ben", 7])],
    false,
  );
  assert.deepEqual(
    overall.map(({ name, wins, points, rank }) => [name, wins, points, rank]),
    [["Ana", 2, 38, 1], ["Ben", 1, 112, 2], ["Cam", 0, 1, 3]],
  );
});

test("chaque carte contient toutes les parties et le bilan", () => {
  const parties = [party(12, [1, "Nous", 1010], [2, "Eux", 820]), party(1, [1, "Nous", -40], [2, "Eux", 501])];
  for (const card of Object.keys(CARDS)) {
    const text = renderCard(card, { title: "Belote", date: "27 décembre 2026", parties, lowWins: false });
    for (const expected of ["1010", "820", "−40", "501", "970", "1321", "27 décembre 2026"]) assert.ok(text.includes(expected), `${card}: ${expected}`);
    assert.match(text, /bilan/i);
  }
});

test("le ticket garde des bords alignés avec des noms longs", () => {
  const parties = [party(0, [1, "Jean-Christophe de la Tour", -12345], [2, "Al", 0]), party(120, [1, "Jean-Christophe de la Tour", 7], [2, "Al", 123456])];
  const lines = renderCard("ticket", { title: "Scores", date: "27 septembre 2026", parties, lowWins: true }).split("\n");
  assert.deepEqual(new Set(lines.map((line) => line.length)), new Set([30]));
});

test("les barres restent valides avec des scores nuls ou négatifs", () => {
  const text = renderCard("bars", { title: "Tarot", date: "d", parties: [party(1, [1, "Ana", 160], [2, "Ben", -80], [3, "Cam", 0])], lowWins: false });
  const lengths = text.split("\n").flatMap((line) => line.match(/^(🟨|🟦|🟥)+/u)?.[0] ?? []).map((bar) => [...bar].length);
  assert.deepEqual(lengths, [10, 4, 1]);
});
