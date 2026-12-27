import assert from "node:assert/strict";
import { test } from "node:test";
import { scoreBelote, scoreTarot } from "../public/rules.js";

test("belote", async (t) => {
  const cases = [
    ["contrat réussi", { taker: 0, points: [95, 67] }, { outcome: "made", scores: [95, 67], carry: 0 }],
    ["dedans", { taker: 0, points: [70, 92] }, { outcome: "failed", scores: [0, 162], carry: 0 }],
    ["la belote de la défense met le preneur dedans", { taker: 0, points: [87, 75], belote: 1 }, { outcome: "failed", scores: [0, 182], carry: 0 }],
    ["le preneur dedans garde sa belote", { taker: 0, points: [60, 102], belote: 0 }, { outcome: "failed", scores: [20, 162], carry: 0 }],
    ["litige à 81", { taker: 1, points: [81, 81] }, { outcome: "draw", scores: [81, 0], carry: 81 }],
    ["litige à 91 avec belote du preneur", { taker: 0, points: [71, 91], belote: 0 }, { outcome: "draw", scores: [20, 91], carry: 71 }],
    ["la défense gagne le litige précédent", { taker: 0, points: [60, 102], carry: 81 }, { outcome: "failed", scores: [0, 243], carry: 0 }],
    ["le preneur gagne le litige précédent", { taker: 1, points: [62, 100], carry: 81 }, { outcome: "made", scores: [62, 181], carry: 0 }],
    ["deux litiges de suite se cumulent", { taker: 0, points: [81, 81], carry: 81 }, { outcome: "draw", scores: [0, 81], carry: 162 }],
    ["capot du preneur avec belote", { taker: 0, capot: 0, belote: 0 }, { outcome: "made", scores: [272, 0], carry: 0 }],
    ["preneur capot", { taker: 0, capot: 1, belote: 0 }, { outcome: "failed", scores: [20, 252], carry: 0 }],
    ["litige avec belote de la défense", { taker: 0, points: [91, 71], belote: 1 }, { outcome: "draw", scores: [0, 91], carry: 91 }],
    ["capot du preneur, belote de la défense", { taker: 0, capot: 0, belote: 1 }, { outcome: "made", scores: [252, 20], carry: 0 }],
    ["capot du preneur après un litige", { taker: 0, capot: 0, carry: 81 }, { outcome: "made", scores: [333, 0], carry: 0 }],
    ["preneur capot après un litige", { taker: 0, capot: 1, carry: 81 }, { outcome: "failed", scores: [0, 333], carry: 0 }],
  ];
  for (const [name, deal, expected] of cases) {
    await t.test(name, () => assert.deepEqual(scoreBelote(deal), expected));
  }
});

test("tarot", async (t) => {
  const four = [1, 2, 3, 4];
  const five = [1, 2, 3, 4, 5];
  const cases = [
    ["garde réussie de 8 à quatre", { players: four, taker: 1, contract: 2, bouts: 2, points: 49 }, [198, -66, -66, -66]],
    ["contrat fait tout juste", { players: four, taker: 1, contract: 1, bouts: 3, points: 36 }, [75, -25, -25, -25]],
    ["chute : la poignée va à la défense", { players: four, taker: 2, contract: 1, bouts: 1, points: 46, handful: 20 }, [50, -150, 50, 50]],
    ["petit au bout de la défense sur contrat réussi", { players: four, taker: 1, contract: 2, bouts: 2, points: 46, petit: -1 }, [120, -40, -40, -40]],
    ["petit au bout de l'attaque sur contrat chuté", { players: four, taker: 1, contract: 4, bouts: 0, points: 51, petit: 1 }, [-240, 80, 80, 80]],
    ["chelem annoncé", { players: four, taker: 1, contract: 6, bouts: 3, points: 91, slam: 400 }, [2640, -880, -880, -880]],
    ["trois joueurs", { players: [1, 2, 3], taker: 3, contract: 1, bouts: 2, points: 41 }, [-25, -25, 50]],
    ["cinq joueurs avec un appelé", { players: five, taker: 1, partner: 4, contract: 2, bouts: 2, points: 46 }, [120, -60, -60, 60, -60]],
    ["cinq joueurs, preneur seul", { players: five, taker: 1, contract: 2, bouts: 2, points: 46 }, [240, -60, -60, -60, -60]],
    ["poignée sur contrat réussi", { players: four, taker: 1, contract: 1, bouts: 3, points: 36, handful: 30 }, [165, -55, -55, -55]],
    ["chelem réussi sans annonce", { players: four, taker: 1, contract: 1, bouts: 3, points: 91, slam: 200 }, [840, -280, -280, -280]],
    ["chelem annoncé et raté", { players: four, taker: 1, contract: 2, bouts: 3, points: 80, slam: -200 }, [-186, 62, 62, 62]],
    ["garde contre", { players: four, taker: 1, contract: 6, bouts: 1, points: 51 }, [450, -150, -150, -150]],
    ["chute à trois", { players: [1, 2, 3], taker: 1, contract: 1, bouts: 0, points: 50 }, [-62, 31, 31]],
    ["chute à cinq avec un appelé", { players: five, taker: 1, partner: 2, contract: 2, bouts: 2, points: 40 }, [-104, -52, 52, 52, 52]],
  ];
  for (const [name, deal, expected] of cases) {
    await t.test(name, () => {
      const { scores } = scoreTarot(deal);
      assert.deepEqual(deal.players.map((id) => scores[id]), expected);
      assert.equal(expected.reduce((sum, n) => sum + n, 0), 0);
    });
  }
});
