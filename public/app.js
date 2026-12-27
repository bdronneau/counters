import { BELOTE_TOTAL, BELOTE_CAPOT, TAROT_TARGETS, TAROT_TOTAL, scoreBelote, scoreTarot } from "./rules.js";
import { CARDS, formatNumber, renderCard } from "./share.js";
import { drawScores } from "./image.js";

const STORAGE_KEY = "compteur";
const COLOR_COUNT = 8;
const TAROT_MIN = 3;
const TAROT_MAX = 5;

const HOLD_DELAY = 350;
const HOLD_SLOP = 12;
const SETTLE_DELAY = 1200;

const $ = (selector) => document.querySelector(selector);
const tilesList = $("#tiles");
const tiles = new Map();

// State

// Browsers that block site data throw on any localStorage access: the game then lives in memory only.
function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

const newTeams = () => [
  { id: 1, name: "Nous", color: 1, points: 0 },
  { id: 2, name: "Eux", color: 0, points: 0 },
];

const newGame = (mode) => ({ players: mode === "belote" ? newTeams() : [], rounds: [] });

const state = load() ?? {
  mode: "libre",
  sort: { key: "order", desc: false },
  nextId: 3,
  games: { libre: newGame("libre"), belote: newGame("belote"), tarot: newGame("tarot") },
};

const game = () => state.games[state.mode];
const total = (player) => game().rounds.reduce((sum, round) => sum + (round.scores[player.id] ?? 0), player.points);

const formatSigned = (n) => (n > 0 ? `+${n}` : formatNumber(n));

const finishedParties = () => game().parties ?? [];

/** Finished parties, then the current one once it has scores. Players keep their latest name everywhere. */
function allParties() {
  const { players, rounds } = game();
  const names = new Map(players.map((player) => [player.id, player.name]));
  const parties = finishedParties().map(({ deals, standings }) => ({
    deals,
    standings: standings.map((entry) => ({ ...entry, name: names.get(entry.id) ?? entry.name })),
  }));
  if (hasScores()) {
    parties.push({ deals: rounds.length, standings: players.map((player) => ({ id: player.id, name: player.name, color: player.color, points: total(player) })) });
  }
  return parties;
}

const hasScores = () => game().players.length > 0 && (game().rounds.length > 0 || game().players.some((player) => player.points !== 0));

function clearScores() {
  game().rounds = [];
  game().formerNames = {};
  for (const player of game().players) player.points = 0;
  recentChanges.clear();
}

function resetGame() {
  state.games[state.mode] = newGame(state.mode);
  recentChanges.clear();
  // Tiles are bound to their player object, and the belote teams keep the same ids.
  tilesList.replaceChildren();
  tiles.clear();
}

/** Whether the current mode holds anything a reset would remove. */
function isUntouched() {
  const { players, rounds } = game();
  const initial = newGame(state.mode).players;
  return (
    rounds.length === 0 &&
    finishedParties().length === 0 &&
    players.length === initial.length &&
    players.every((player, index) => player.name === initial[index].name && player.points === 0)
  );
}

function defaultName(players) {
  const taken = new Set(players.map((player) => player.name));
  let number = 1;
  while (taken.has(`Joueur ${number}`)) number++;
  return `Joueur ${number}`;
}

function addPlayer(name) {
  const { players } = game();
  const used = new Set(players.map((player) => player.color));
  let color = 0;
  while (used.has(color)) color++;
  if (color >= COLOR_COUNT) color = players.length % COLOR_COUNT;
  players.push({ id: state.nextId++, name: name || defaultName(players), color, points: 0 });
}

const comparators = {
  order: () => 0,
  name: (a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base", numeric: true }),
  points: (a, b) => total(a) - total(b),
};

function sortedPlayers() {
  const { players } = game();
  if (state.mode === "belote") return players;
  const compare = comparators[state.sort.key];
  const direction = state.sort.desc ? -1 : 1;
  return players.toSorted((a, b) => direction * compare(a, b));
}

// Rendering

const recentChanges = new Map();

function createTile(player) {
  const tile = $("#tile").content.firstElementChild.cloneNode(true);
  bindHalf(tile.querySelector(".minus"), player, -1);
  bindHalf(tile.querySelector(".plus"), player, 1);
  tile.querySelector(".name").addEventListener("click", () => openPlayerDialog(player));
  return tile;
}

function updateTile(player) {
  const tile = tiles.get(player.id);
  const change = recentChanges.get(player.id);
  tile.dataset.color = player.color;
  tile.querySelector(".name span").textContent = player.name;
  tile.querySelector(".name").setAttribute("aria-label", `Modifier ${player.name}`);
  tile.querySelector(".minus").setAttribute("aria-label", `Retirer un point à ${player.name}`);
  tile.querySelector(".plus").setAttribute("aria-label", `Ajouter un point à ${player.name}`);
  tile.querySelector("output").textContent = formatNumber(total(player));
  tile.querySelector(".delta").textContent = change ? formatSigned(change) : "";
}

function renderTiles() {
  const players = sortedPlayers();
  const ids = new Set(players.map((player) => player.id));
  for (const [id, tile] of tiles) {
    if (ids.has(id)) continue;
    tile.remove();
    tiles.delete(id);
  }

  const positions = new Map([...tiles.values()].map((tile) => [tile, tile.getBoundingClientRect().top]));
  for (const player of players) {
    if (!tiles.has(player.id)) tiles.set(player.id, createTile(player));
    updateTile(player);
  }

  const ordered = players.map((player) => tiles.get(player.id));
  if (ordered.every((tile, index) => tile === tilesList.children[index])) return;

  const focused = document.activeElement;
  tilesList.append(...ordered);
  if (tilesList.contains(focused)) focused.focus({ preventScroll: true });

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const [tile, top] of positions) {
    const offset = top - tile.getBoundingClientRect().top;
    if (offset) tile.animate([{ transform: `translateY(${offset}px)` }, { transform: "none" }], { duration: 260, easing: "ease-out" });
  }
}

function updateHeaderActions() {
  $("#finish").disabled = !hasScores() && finishedParties().length === 0;
  $("#reset").disabled = isUntouched();
}

function render() {
  const { players, rounds } = game();
  const isLibre = state.mode === "libre";
  const isTarot = state.mode === "tarot";
  const carry = rounds.at(-1)?.carry ?? 0;

  $(`#modes [value="${state.mode}"]`).checked = true;
  $("#sorts").hidden = state.mode === "belote" || players.length < 2;
  for (const button of document.querySelectorAll("[data-sort]")) {
    const active = button.dataset.sort === state.sort.key;
    const label = button.dataset.sort === "name" ? "Nom" : button.dataset.sort === "points" ? "Points" : "Ajout";
    const reversible = active && state.sort.key !== "order";
    button.textContent = reversible ? `${label} ${state.sort.desc ? "↓" : "↑"}` : label;
    button.setAttribute("aria-pressed", active);
    if (reversible) button.setAttribute("aria-label", `${label}, ordre ${state.sort.desc ? "décroissant" : "croissant"}`);
    else button.removeAttribute("aria-label");
  }

  $("#empty").hidden = players.length > 0;
  $("#add").hidden = state.mode === "belote" || (isTarot && players.length >= TAROT_MAX);
  $("#deals").hidden = isLibre;
  $("#deal").disabled = isTarot && (players.length < TAROT_MIN || players.length > TAROT_MAX);
  $("#history").textContent = `Donnes jouées (${rounds.length})`;
  $("#history").disabled = rounds.length === 0;
  updateHeaderActions();
  const notices = [];
  if (finishedParties().length) notices.push(`Partie ${finishedParties().length + 1}.`);
  if (isTarot && players.length < TAROT_MIN) notices.push("Il faut 3 à 5 joueurs pour saisir une donne.");
  if (carry) notices.push(`Litige : ${carry} points pour le vainqueur de la prochaine donne.`);
  $("#notice").textContent = notices.join(" ");

  renderTiles();
}

function commit() {
  save();
  render();
}

// Tap and hold

const holds = new Map();
let settleTimer;

function settleLater() {
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    if (holds.size) return;
    recentChanges.clear();
    render();
  }, SETTLE_DELAY);
}

function changePoints(player, amount) {
  player.points += amount;
  recentChanges.set(player.id, (recentChanges.get(player.id) ?? 0) + amount);
  updateTile(player);
  updateHeaderActions();
}

function holdPace(ticks) {
  if (ticks < 12) return { step: 1, delay: 200 - ticks * 10 };
  if (ticks < 32) return { step: 5, delay: 130 };
  return { step: 10, delay: 110 };
}

/** Next multiple of `step` strictly beyond `value`, so fast holds land on round scores. */
const nextStop = (value, sign, step) => sign * (Math.floor((sign * value) / step) + 1) * step;

function tick(hold) {
  const { step, delay } = holdPace(hold.ticks++);
  const current = total(hold.player);
  changePoints(hold.player, nextStop(current, hold.sign, step) - current);
  hold.timer = setTimeout(tick, delay, hold);
}

function endHold(pointerId) {
  const hold = holds.get(pointerId);
  if (!hold) return;
  clearTimeout(hold.timer);
  holds.delete(pointerId);
  hold.button.classList.remove("held");
  if (hold.ticks) save();
  settleLater();
}

function endAllHolds() {
  for (const pointerId of [...holds.keys()]) endHold(pointerId);
}

function bindHalf(button, player, sign) {
  const tap = () => {
    navigator.vibrate?.(8);
    changePoints(player, sign);
    save();
    settleLater();
  };

  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const hold = { button, player, sign, ticks: 0, x: event.clientX, y: event.clientY };
    hold.timer = setTimeout(() => {
      button.classList.add("held");
      navigator.vibrate?.(15);
      tick(hold);
    }, HOLD_DELAY);
    holds.set(event.pointerId, hold);
  });

  button.addEventListener("pointermove", (event) => {
    const hold = holds.get(event.pointerId);
    if (hold && !hold.ticks && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > HOLD_SLOP) endHold(event.pointerId);
  });

  // Browsers send no click when several fingers overlap, so pointers are counted on pointerup.
  button.addEventListener("pointerup", ({ pointerId }) => {
    const hold = holds.get(pointerId);
    if (hold && !hold.ticks) tap();
    endHold(pointerId);
  });

  for (const type of ["pointercancel", "pointerleave"]) {
    button.addEventListener(type, (event) => endHold(event.pointerId));
  }

  // Clicks from a keyboard or a screen reader have detail 0.
  button.addEventListener("click", (event) => {
    if (event.detail === 0) tap();
  });
}

// Once a hold is counting, a drifting finger must not start a scroll that would cancel it.
tilesList.addEventListener(
  "touchmove",
  (event) => {
    if ([...holds.values()].some((hold) => hold.ticks)) event.preventDefault();
  },
  { passive: false },
);

document.addEventListener("contextmenu", (event) => {
  if (!event.target.closest('input:not([type="radio"]), #card, #card-image')) event.preventDefault();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) endAllHolds();
});

// Header and footer

$("#modes").addEventListener("change", (event) => {
  state.mode = event.target.value;
  recentChanges.clear();
  commit();
});

$("#sorts").addEventListener("click", (event) => {
  const key = event.target.dataset.sort;
  if (!key) return;
  const { sort } = state;
  if (key !== sort.key) state.sort = { key, desc: key === "points" };
  else if (key !== "order") sort.desc = !sort.desc;
  commit();
});

$("#add").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = event.target.elements.name;
  addPlayer(input.value.trim());
  input.value = "";
  commit();
  const added = game().players.at(-1);
  tiles.get(added.id).scrollIntoView({ block: "nearest" });
});

// Dialogs

function openDialog(selector) {
  // Another finger may still be counting on a player this dialog can remove.
  endAllHolds();
  const dialog = $(selector);
  dialog.returnValue = "";
  dialog.showModal();
  dialog.scrollTop = 0;
}

for (const dialog of document.querySelectorAll("dialog")) {
  let pressedBackdrop = false;
  dialog.addEventListener("pointerdown", (event) => {
    pressedBackdrop = event.target === dialog;
  });
  dialog.addEventListener("click", (event) => {
    if ((pressedBackdrop && event.target === dialog) || event.target.closest("[data-close]")) dialog.close();
  });
}

let editedPlayer;

function openPlayerDialog(player) {
  editedPlayer = player;
  $("#player-dialog input").value = player.name;
  $('#player-dialog [value="remove"]').hidden = state.mode === "belote";
  openDialog("#player-dialog");
}

$("#player-dialog").addEventListener("close", ({ target }) => {
  if (target.returnValue === "save") {
    editedPlayer.name = $("#player-dialog input").value.trim() || editedPlayer.name;
  } else if (target.returnValue === "remove") {
    game().players = game().players.filter((player) => player !== editedPlayer);
    game().formerNames = { ...game().formerNames, [editedPlayer.id]: editedPlayer.name };
  } else return;
  commit();
});

const TITLES = { libre: "Scores", belote: "Belote", tarot: "Tarot" };

const cardStyle = () => state.card ?? "image";

const shareData = () => ({
  title: TITLES[state.mode],
  date: new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }),
  parties: allParties(),
  lowWins: state.mode === "libre" && Boolean(game().lowWins),
});

const shareText = () => renderCard(cardStyle(), shareData());

/** The text to send: chat apps need the backticks to pick a fixed-width font. */
const sentText = () => (CARDS[cardStyle()].mono ? `\`\`\`\n${shareText()}\n\`\`\`` : shareText());

const pngFile = (parts) => new File(parts, "scores.png", { type: "image/png" });
const canShareImage = Boolean(navigator.canShare?.({ files: [pngFile([])] }));

// Encoded with the preview: Safari only opens the share sheet right after the tap.
let imageFile;

function renderImage() {
  const canvas = $("#card-image");
  const data = shareData();
  drawScores(canvas, data);
  canvas.setAttribute("aria-label", renderCard("short", data));
  imageFile = null;
  canvas.toBlob((blob) => {
    imageFile = pngFile([blob]);
    for (const button of [$("#share"), $("#save"), $("#copy")]) button.disabled = false;
  }, "image/png");
}

function renderCardPreview() {
  const isImage = cardStyle() === "image";
  const mono = !isImage && Boolean(CARDS[cardStyle()].mono);
  $("#card-image").hidden = !isImage;
  $("#card").hidden = isImage;
  $("#card").classList.toggle("mono", mono);
  $("#card-hint").hidden = !mono;
  $("#share").hidden = isImage ? !canShareImage : !navigator.share;
  $("#save").hidden = !isImage || canShareImage;
  $("#copy").hidden = isImage && !window.ClipboardItem;
  $("#copy").textContent = isImage ? "Copier l’image" : "Copier le texte";
  $("#share-status").textContent = "";
  for (const button of [$("#share"), $("#save"), $("#copy")]) button.disabled = isImage;
  if (isImage) renderImage();
  else $("#card").textContent = shareText();
}

$("#finish").addEventListener("click", () => {
  const cards = [["image", "Image"], ...Object.entries(CARDS).map(([id, card]) => [id, card.label])];
  const options = [choice("card", "Style de la carte", cards, cardStyle())];
  if (state.mode === "libre") {
    options.unshift(choice("winner", "Qui gagne ?", [["high", "Le plus haut score"], ["low", "Le plus bas score"]], game().lowWins ? "low" : "high"));
  }
  $("#finish-options").replaceChildren(...options);
  $("#next").disabled = !hasScores();
  renderCardPreview();
  openDialog("#finish-dialog");
});

$("#finish-options").addEventListener("change", ({ target }) => {
  if (target.name === "card") state.card = target.value;
  else game().lowWins = target.value === "low";
  save();
  renderCardPreview();
});

$("#share").addEventListener("click", async () => {
  try {
    await navigator.share(cardStyle() === "image" ? { files: [imageFile] } : { text: sentText() });
  } catch (error) {
    // AbortError: the user closed the share sheet.
    if (error.name !== "AbortError") $("#share-status").textContent = "Le partage n’a pas marché. Essayez de copier à la place.";
  }
});

$("#save").addEventListener("click", () => {
  const link = element("a", { href: URL.createObjectURL(imageFile), download: imageFile.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
});

$("#copy").addEventListener("click", async () => {
  const isImage = cardStyle() === "image";
  try {
    if (isImage) await navigator.clipboard.write([new ClipboardItem({ "image/png": imageFile })]);
    else await navigator.clipboard.writeText(sentText());
    $("#share-status").textContent = isImage ? "Image copiée." : "Texte copié.";
  } catch {
    $("#share-status").textContent = isImage ? "Copie refusée par le navigateur." : "Copie refusée par le navigateur. Sélectionnez le texte de la carte.";
  }
});

$("#next").addEventListener("click", () => {
  game().parties = allParties();
  clearScores();
  $("#finish-dialog").close();
  commit();
});

$("#reset").addEventListener("click", () => {
  $('#reset-dialog [value="current"]').hidden = !hasScores();
  $('#reset-dialog [value="all"]').hidden = finishedParties().length === 0;
  $('#reset-dialog [value="everything"]').textContent = state.mode === "belote" ? "Tout effacer, noms des équipes compris" : "Tout supprimer, joueurs compris";
  openDialog("#reset-dialog");
});

$("#reset-dialog").addEventListener("close", ({ target }) => {
  const { returnValue } = target;
  if (returnValue === "everything") resetGame();
  else if (returnValue === "all" || returnValue === "current") {
    if (returnValue === "all") game().parties = [];
    clearScores();
  } else return;
  commit();
});

$("#memo").addEventListener("click", () => {
  for (const section of document.querySelectorAll("[data-memo]")) section.hidden = section.dataset.memo !== state.mode;
  openDialog("#memo-dialog");
});

function scoreList(scores) {
  const { players, formerNames } = game();
  const names = { ...formerNames, ...Object.fromEntries(players.map((player) => [player.id, player.name])) };
  const items = Object.entries(scores).map(([id, points]) =>
    element("li", {}, `${names[id] ?? "Joueur retiré"} `, element("b", {}, formatSigned(points))),
  );
  return element("ul", { className: "scores" }, ...items);
}

$("#history").addEventListener("click", () => {
  $("#rounds").replaceChildren(...game().rounds.map((round) => element("li", {}, round.label, scoreList(round.scores))));
  openDialog("#history-dialog");
});

$("#history-dialog").addEventListener("close", ({ target }) => {
  if (target.returnValue !== "undo") return;
  game().rounds.pop();
  commit();
});

// Deal entry

const dealForm = $("#deal-dialog form");
let readDeal;

function element(tag, properties, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

/** Radio group; without a `checked` value the user has to choose. */
function choice(name, legend, options, checked) {
  const labels = options.map(([value, text]) =>
    element("label", {}, element("input", { type: "radio", name, value, required: true, defaultChecked: value === checked }), element("span", {}, text)),
  );
  return element("fieldset", { className: "choice" }, element("legend", {}, legend), element("div", {}, ...labels));
}

/** Two inputs that always add up to `sum`. */
function split(legend, names, sum, hint) {
  const inputs = names.map(() => element("input", { type: "number", inputMode: "numeric", min: 0, max: sum, step: 1, required: true }));
  inputs.forEach((input, index) => {
    input.addEventListener("input", () => {
      inputs[1 - index].value = input.value !== "" && input.validity.valid ? sum - input.valueAsNumber : "";
    });
  });
  const labels = inputs.map((input, index) => element("label", {}, names[index], input));
  const fieldset = element("fieldset", { className: "split" }, element("legend", {}, legend), element("div", {}, ...labels));
  if (hint) fieldset.append(element("p", {}, hint));
  return { fieldset, inputs };
}

const checkedValue = (name) => dealForm.elements[name].value;

function beloteDeal() {
  const { players, rounds } = game();
  const teams = players.map((player, side) => [String(side), player.name]);
  const points = split("Points des plis, dix de der compris", players.map((player) => player.name), BELOTE_TOTAL);
  const fields = [
    choice("taker", "Preneur", teams),
    points.fieldset,
    choice("belote", "Belote-rebelote", [["", "Personne"], ...teams], ""),
    choice("capot", `Capot (${BELOTE_CAPOT})`, [["", "Non"], ...teams], ""),
  ];
  const side = (name) => (checkedValue(name) === "" ? null : Number(checkedValue(name)));

  const read = () => {
    const capot = side("capot");
    points.fieldset.disabled = capot !== null;
    if (!dealForm.checkValidity()) return null;
    const taker = side("taker");
    const result = scoreBelote({
      taker,
      points: points.inputs.map((input) => input.valueAsNumber),
      belote: side("belote"),
      capot,
      carry: rounds.at(-1)?.carry ?? 0,
    });
    const outcome = { made: "contrat réussi", failed: "dedans", draw: `litige, ${result.carry} points remis en jeu` }[result.outcome];
    return {
      label: `${players[taker].name} prend : ${outcome}`,
      scores: Object.fromEntries(players.map((player, index) => [player.id, result.scores[index]])),
      carry: result.carry,
    };
  };
  return { fields, read };
}

const CONTRACTS = [
  ["1", "Petite"],
  ["2", "Garde"],
  ["4", "Garde sans"],
  ["6", "Garde contre"],
];

function tarotDeal() {
  const { players } = game();
  const options = players.map((player) => [String(player.id), player.name]);
  const points = split(
    "Points des plis",
    ["Attaque", "Défense"],
    TAROT_TOTAL,
    players.length === 4 ? "" : "Arrondissez le demi-point selon votre convention.",
  );
  const fields = [
    choice("taker", "Preneur", options),
    ...(players.length === 5 ? [choice("partner", "Joueur appelé", [["", "Seul"], ...options])] : []),
    choice("contract", "Contrat", CONTRACTS),
    choice("bouts", "Bouts de l’attaque (points à faire)", TAROT_TARGETS.map((target, count) => [String(count), `${count} (${target})`])),
    points.fieldset,
    choice("petit", "Petit au bout", [["0", "Non"], ["1", "Attaque"], ["-1", "Défense"]], "0"),
    choice("handful", "Poignée", [["0", "Non"], ["20", "Simple"], ["30", "Double"], ["40", "Triple"]], "0"),
    choice("slam", "Chelem", [["0", "Non"], ["400", "Annoncé, réussi"], ["200", "Réussi sans annonce"], ["-200", "Annoncé, raté"]], "0"),
  ];

  const read = () => {
    const taker = checkedValue("taker");
    if (players.length === 5) {
      for (const radio of dealForm.elements.partner) {
        radio.disabled = radio.value !== "" && radio.value === taker;
        if (radio.disabled) radio.checked = false;
      }
    }
    if (!dealForm.checkValidity()) return null;
    const partner = players.length === 5 ? checkedValue("partner") : "";
    const { gap, scores } = scoreTarot({
      players: players.map((player) => player.id),
      taker: Number(taker),
      partner: partner === "" ? null : Number(partner),
      contract: Number(checkedValue("contract")),
      bouts: Number(checkedValue("bouts")),
      points: points.inputs[0].valueAsNumber,
      petit: Number(checkedValue("petit")),
      handful: Number(checkedValue("handful")),
      slam: Number(checkedValue("slam")),
    });
    const contract = CONTRACTS.find(([value]) => value === checkedValue("contract"))[1];
    const takerName = players.find((player) => player.id === Number(taker)).name;
    const outcome = gap === 0 ? "faite de justesse" : gap > 0 ? `faite de ${gap}` : `chutée de ${-gap}`;
    return { label: `${takerName}, ${contract.toLowerCase()} ${outcome}`, scores };
  };
  return { fields, read };
}

function previewDeal() {
  const round = readDeal();
  $("#deal-preview").replaceChildren(
    ...(round ? [element("p", {}, round.label), scoreList(round.scores)] : [element("p", {}, "Complétez la donne pour voir le résultat.")]),
  );
}

$("#deal").addEventListener("click", () => {
  const deal = state.mode === "belote" ? beloteDeal() : tarotDeal();
  readDeal = deal.read;
  $("#deal-fields").replaceChildren(...deal.fields);
  previewDeal();
  openDialog("#deal-dialog");
});

dealForm.addEventListener("input", previewDeal);

dealForm.addEventListener("submit", (event) => {
  event.preventDefault();
  game().rounds.push(readDeal());
  $("#deal-dialog").close();
  commit();
});

render();

// Updates

if ("serviceWorker" in navigator) {
  const { serviceWorker } = navigator;
  serviceWorker.register("sw.js");
  serviceWorker.addEventListener("message", ({ data }) => {
    if (data === "update-ready") $("#update").hidden = false;
  });
  // An installed app stays in memory for days: coming back to it is no page load.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) serviceWorker.controller?.postMessage("check-update");
  });
  // The service worker switches to the staged version on the next page load.
  $("#update button").addEventListener("click", () => {
    endAllHolds();
    location.reload();
  });
}
