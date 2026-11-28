const STORAGE_KEYS = {
  settings: "wahrheit-pflicht-settings",
  game: "wahrheit-pflicht-game",
};

const screens = {
  home: document.querySelector("#home-screen"),
  setup: document.querySelector("#setup-screen"),
  game: document.querySelector("#game-screen"),
  end: document.querySelector("#end-screen"),
};

const playerCountSelect = document.querySelector("#player-count");
const playerFields = document.querySelector("#player-fields");
const setupForm = document.querySelector("#setup-form");
const setupError = document.querySelector("#setup-error");
const appNotice = document.querySelector("#app-notice");
const fullscreenToggle = document.querySelector('[data-action="toggle-fullscreen"]');
const fullscreenLabel = document.querySelector("#fullscreen-label");
const orientationHint = document.querySelector("#orientation-hint");

const defaultSettings = {
  playerCount: 4,
  players: ["Spieler 1", "Spieler 2", "Spieler 3", "Spieler 4"],
  pointsMin: 1,
  pointsMax: 3,
  questionModes: ["klassisch"],
  customQuestions: [],
};

const legacyQuestionModeIds = {
  classic: "klassisch",
  funny: "entspannt",
  embarrassing: "klassisch",
  personal: "entspannt",
  "deep-talk": "geheimnisse",
  friends: "stiften",
};

let settings = loadSettings();
let game = loadGame();
let playerNames = settings.players.slice();
let portraitLockFailed = true;

function getQuestionModeOptions() {
  const modes = window.GAME_QUESTION_MODES
    .filter((mode) => Array.isArray(mode.questions) && mode.questions.length > 0)
    .map(({ id, label }) => ({ id, label }));
  return [...modes, { id: "mixed", label: "Gemischt" }];
}

function getAllQuestions() {
  return window.GAME_QUESTION_MODES.flatMap((mode) =>
    mode.questions.map((question) => ({ ...question, mode: mode.id })),
  );
}

function findQuestionById(questionId) {
  return [...getAllQuestions(), ...getCustomQuestions()].find((question) => question.id === questionId);
}

function getCustomQuestions(customQuestions = settings.customQuestions) {
  return customQuestions.map((text, index) => ({
    id: `custom-${index + 1}`,
    mode: "custom",
    text,
  }));
}

function parseCustomQuestions(value) {
  return value
    .split("/")
    .map((question) => question.trim())
    .filter((question) => question.length > 0);
}

function showScreen(name) {
  Object.entries(screens).forEach(([screenName, screen]) => {
    const isActive = screenName === name;
    screen.hidden = !isActive;
    screen.classList.toggle("screen--active", isActive);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showNotice(message) {
  appNotice.textContent = message;
  appNotice.hidden = false;
}

function updateOrientationHint() {
  const isLandscape = typeof window.matchMedia === "function"
    ? window.matchMedia("(orientation: landscape)").matches
    : window.innerWidth > window.innerHeight;
  const isSmallViewport = Math.min(window.innerWidth, window.innerHeight) <= 700;
  orientationHint.hidden = !(portraitLockFailed && isLandscape && isSmallViewport);
}

function updateFullscreenToggle() {
  const isFullscreen = Boolean(document.fullscreenElement);
  fullscreenLabel.textContent = isFullscreen ? "Vollbild deaktivieren" : "Vollbild aktivieren";
  fullscreenToggle.setAttribute("aria-label", fullscreenLabel.textContent);
  fullscreenToggle.setAttribute("aria-pressed", String(isFullscreen));
}

async function lockPortrait() {
  const orientation = window.screen && window.screen.orientation;
  if (!orientation || typeof orientation.lock !== "function") {
    portraitLockFailed = true;
    updateOrientationHint();
    return false;
  }

  try {
    await orientation.lock("portrait");
    portraitLockFailed = false;
    updateOrientationHint();
    return true;
  } catch (error) {
    console.warn("Das Hochformat konnte nicht gesperrt werden.", error);
    portraitLockFailed = true;
    updateOrientationHint();
    return false;
  }
}

function handleFullscreenRequestError(error) {
  console.warn("Der Vollbildmodus konnte nicht aktiviert werden.", error);
  showNotice("Vollbild konnte nicht aktiviert werden. Das Spiel läuft normal weiter.");
  portraitLockFailed = true;
  updateOrientationHint();
  void lockPortrait();
}

function handleFullscreenExitError(error) {
  console.warn("Der Vollbildmodus konnte nicht beendet werden.", error);
  showNotice("Vollbild konnte nicht beendet werden. Das Spiel läuft normal weiter.");
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    console.info("Offline-Nutzung wird von diesem Browser nicht unterstützt.");
    return;
  }

  const isSecureContext = location.protocol === "https:" ||
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1";
  if (!isSecureContext) return;

  navigator.serviceWorker.register("./service-worker.js")
    .catch((error) => {
      console.error("Der Service Worker konnte nicht registriert werden.", error);
      showNotice("Die Offline-Funktion konnte nicht aktiviert werden.");
    });
}

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    console.error("Der lokale Speicher konnte nicht gelesen werden.", error);
    showNotice("Speichern ist in diesem Browser nicht verfügbar. Das Spiel funktioniert bis zum Schließen des Tabs.");
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error("Der Spielstand konnte nicht gespeichert werden.", error);
    showNotice("Der Spielstand konnte nicht gespeichert werden. Prüft den verfügbaren Gerätespeicher.");
  }
}

function loadSettings() {
  const saved = readStorage(STORAGE_KEYS.settings);
  if (!saved) return { ...defaultSettings, players: defaultSettings.players.slice() };

  try {
    const parsed = JSON.parse(saved);
    const availableModes = getQuestionModeOptions().map((mode) => mode.id);
    const savedModes = Array.isArray(parsed.questionModes)
      ? parsed.questionModes
      : [parsed.questionMode || "klassisch"];
    const migratedModes = savedModes
      .map((mode) => (availableModes.includes(mode) ? mode : legacyQuestionModeIds[mode]))
      .filter((mode) => availableModes.includes(mode));
    const questionModes = [...new Set(migratedModes.length > 0 ? migratedModes : ["klassisch"])];
    const customQuestions = Array.isArray(parsed.customQuestions)
      ? parsed.customQuestions
          .filter((question) => typeof question === "string")
          .map((question) => question.trim())
          .filter((question) => question.length > 0)
      : [];
    if (
      Number.isInteger(parsed.playerCount) &&
      parsed.playerCount >= 2 &&
      parsed.playerCount <= 20 &&
      Array.isArray(parsed.players) &&
      parsed.players.length === parsed.playerCount &&
      Number.isInteger(parsed.pointsMin) &&
      Number.isInteger(parsed.pointsMax) &&
      parsed.pointsMin >= 0 &&
      parsed.pointsMax <= 99 &&
      parsed.pointsMin <= parsed.pointsMax &&
      questionModes.length > 0
    ) {
      return {
        playerCount: parsed.playerCount,
        players: parsed.players,
        pointsMin: parsed.pointsMin,
        pointsMax: parsed.pointsMax,
        questionModes,
        customQuestions,
      };
    }
  } catch (error) {
    console.error("Die gespeicherten Spieleinstellungen sind ungültig.", error);
  }
  return { ...defaultSettings, players: defaultSettings.players.slice() };
}

function loadGame() {
  const saved = readStorage(STORAGE_KEYS.game);
  if (!saved) return null;

  try {
    const parsed = JSON.parse(saved);
    const playersAreValid =
      Array.isArray(parsed.players) &&
      parsed.players.length >= 2 &&
      parsed.players.length <= 20 &&
      parsed.players.every((player) => typeof player === "string" && player.trim().length > 0) &&
      new Set(parsed.players.map((player) => player.normalize("NFC").toLocaleLowerCase("de"))).size ===
        parsed.players.length;
    const savedQuestionId =
      parsed.currentQuestion && typeof parsed.currentQuestion.id === "string"
        ? parsed.currentQuestion.id
        : null;
    const currentQuestion = savedQuestionId ? findQuestionById(savedQuestionId) : null;
    const savedQuestionText =
      parsed.currentQuestion && typeof parsed.currentQuestion.text === "string"
        ? parsed.currentQuestion.text
        : null;
    const validPlayer =
      playersAreValid &&
      typeof parsed.player === "string" &&
      parsed.players.includes(parsed.player);
    const validPlayerBag =
      playersAreValid &&
      Array.isArray(parsed.playerBag) &&
      parsed.playerBag.length < parsed.players.length &&
      parsed.playerBag.every(
        (player, index) =>
          typeof player === "string" &&
          parsed.players.includes(player) &&
          player !== parsed.player &&
          parsed.playerBag.indexOf(player) === index,
      );
    if (
      validPlayer &&
      validPlayerBag &&
      currentQuestion &&
      savedQuestionText !== null &&
      Number.isInteger(parsed.round) &&
      parsed.round >= 1 &&
      Number.isInteger(parsed.points) &&
      parsed.points >= 0 &&
      parsed.points <= 99 &&
      Array.isArray(parsed.usedQuestionIds)
    ) {
      const questionIds = new Set(
        [...getAllQuestions(), ...getCustomQuestions()].map((question) => question.id),
      );
      return {
        ...parsed,
        currentQuestion: { ...currentQuestion, text: savedQuestionText },
        usedQuestionIds: parsed.usedQuestionIds.filter((questionId) => questionIds.has(questionId)),
      };
    }

    if (parsed.currentQuestion && parsed.currentQuestion.category === "dare") {
      try {
        localStorage.removeItem(STORAGE_KEYS.game);
      } catch (error) {
        console.error("Der alte Spielstand konnte nicht entfernt werden.", error);
      }
      showNotice("Ein alter Spielstand mit Aufgaben wurde beendet. Richtet eine neue Runde ein.");
    } else if (Array.isArray(parsed.players) && parsed.currentQuestion && Number.isInteger(parsed.round)) {
      try {
        localStorage.removeItem(STORAGE_KEYS.game);
      } catch (error) {
        console.error("Der nicht mehr kompatible Spielstand konnte nicht entfernt werden.", error);
      }
      showNotice("Ein alter Spielstand wurde beendet. Richtet eine neue Runde ein.");
    }
  } catch (error) {
    console.error("Der gespeicherte Spielstand ist ungültig.", error);
  }
  return null;
}

function initializeSetup() {
  playerCountSelect.replaceChildren();
  for (let count = 2; count <= 20; count += 1) {
    const option = document.createElement("option");
    option.value = String(count);
    option.textContent = String(count);
    playerCountSelect.append(option);
  }

  const questionModeOptions = document.querySelector("#question-mode-options");
  questionModeOptions.replaceChildren();
  getQuestionModeOptions().forEach(({ id, label }) => {
    const choice = document.createElement("label");
    choice.className = "mode-option";
    choice.htmlFor = `question-mode-${id}`;

    const input = document.createElement("input");
    input.id = `question-mode-${id}`;
    input.type = "checkbox";
    input.name = "questionModes";
    input.value = id;
    input.checked = settings.questionModes.includes(id);

    const text = document.createElement("span");
    text.textContent = label;

    choice.append(input, text);
    questionModeOptions.append(choice);
  });

  playerCountSelect.value = String(settings.playerCount);
  document.querySelector("#points-min").value = String(settings.pointsMin);
  document.querySelector("#points-max").value = String(settings.pointsMax);
  document.querySelector("#custom-questions").value = settings.customQuestions.join(" / ");
  renderPlayerFields();
}

function renderPlayerFields() {
  const count = Number(playerCountSelect.value);
  const fragment = document.createDocumentFragment();

  for (let index = 0; index < count; index += 1) {
    const label = document.createElement("label");
    label.className = "field player-field";
    label.htmlFor = `player-${index + 1}`;

    const name = document.createElement("span");
    name.textContent = `Spieler ${String(index + 1).padStart(2, "0")}`;

    const input = document.createElement("input");
    input.id = `player-${index + 1}`;
    input.name = "playerName";
    input.type = "text";
    input.autocomplete = "off";
    input.maxLength = 40;
    input.placeholder = `Name ${index + 1}`;
    input.required = true;
    input.value = playerNames[index] || "";
    input.addEventListener("input", () => {
      playerNames[index] = input.value;
    });

    label.append(name, input);
    fragment.append(label);
  }
  playerFields.replaceChildren(fragment);
}

function validateSetup() {
  const names = Array.from(playerFields.querySelectorAll("input")).map((input) => input.value.trim());
  const normalizedNames = names.map((name) => name.normalize("NFC").toLocaleLowerCase("de"));
  const minimum = Number(document.querySelector("#points-min").value);
  const maximum = Number(document.querySelector("#points-max").value);

  if (names.some((name) => name.length === 0)) {
    return { error: "Bitte tragt für alle Spieler einen Namen ein." };
  }
  if (normalizedNames.some((name, index) => normalizedNames.indexOf(name) !== index)) {
    return { error: "Jeder Spielername muss einzigartig sein." };
  }
  if (
    !Number.isInteger(minimum) ||
    !Number.isInteger(maximum) ||
    minimum < 0 ||
    maximum > 99 ||
    minimum > maximum
  ) {
    return { error: "Bitte wählt gültige Strafpunkte zwischen 0 und 99. Das Minimum darf nicht höher als das Maximum sein." };
  }

  const questionModes = Array.from(
    setupForm.querySelectorAll('input[name="questionModes"]:checked'),
    (input) => input.value,
  );
  if (questionModes.length === 0) {
    return { error: "Bitte wählt mindestens einen Fragenmodus aus." };
  }

  const customQuestions = parseCustomQuestions(document.querySelector("#custom-questions").value);
  const hasAvailableQuestion = getQuestionPool(questionModes, customQuestions).some((question) =>
    canUseQuestion(question, names.length),
  );
  if (!hasAvailableQuestion) {
    return { error: "Für diese Spieleranzahl gibt es in der Auswahl keine passende Frage." };
  }

  return {
    settings: {
      playerCount: names.length,
      players: names,
      pointsMin: minimum,
      pointsMax: maximum,
      questionModes,
      customQuestions,
    },
  };
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function randomInteger(minimum, maximum) {
  return Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
}

function shufflePlayers(players) {
  const shuffled = players.slice();
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function drawPlayer(players, playerBag, previousPlayer) {
  let bag = playerBag.slice();
  if (bag.length === 0) {
    bag = shufflePlayers(players);
    if (bag.length > 1 && bag[0] === previousPlayer) {
      const swapIndex = 1 + Math.floor(Math.random() * (bag.length - 1));
      [bag[0], bag[swapIndex]] = [bag[swapIndex], bag[0]];
    }
  }

  return { player: bag.shift(), playerBag: bag };
}

function getQuestionPool(modes, customQuestions = settings.customQuestions) {
  const questions = getAllQuestions();
  const selectedQuestions = modes.includes("mixed")
    ? questions
    : questions.filter((question) => modes.includes(question.mode));
  return [...selectedQuestions, ...getCustomQuestions(customQuestions)];
}

function getQuestionPlaceholders(text) {
  return [...new Set(text.match(/\[PLAYER(?:1|2)?\]/g) || [])];
}

function canUseQuestion(question, playerCount) {
  return getQuestionPlaceholders(question.text).length <= playerCount - 1;
}

function resolveQuestionText(text, players, currentPlayer) {
  const placeholders = getQuestionPlaceholders(text);
  const availablePlayers = players.filter((player) => player !== currentPlayer);
  if (placeholders.length > availablePlayers.length) return null;

  const replacements = new Map();
  placeholders.forEach((placeholder) => {
    const index = Math.floor(Math.random() * availablePlayers.length);
    replacements.set(placeholder, availablePlayers.splice(index, 1)[0]);
  });
  return text.replace(/\[PLAYER(?:1|2)?\]/g, (placeholder) => replacements.get(placeholder));
}

function chooseQuestion(previousQuestionId, usedQuestionIds, currentPlayer) {
  const pool = getQuestionPool(settings.questionModes).filter((question) =>
    canUseQuestion(question, settings.players.length),
  );
  let available = pool.filter((question) => !usedQuestionIds.includes(question.id));
  let updatedUsedIds = usedQuestionIds.slice();

  if (available.length === 0) {
    updatedUsedIds = previousQuestionId ? [previousQuestionId] : [];
    available = pool.slice();
  }

  const withoutPrevious = available.filter((question) => question.id !== previousQuestionId);
  if (withoutPrevious.length > 0) available = withoutPrevious;

  const question = randomItem(available);
  const text = resolveQuestionText(question.text, settings.players, currentPlayer);
  return {
    question: { ...question, text },
    usedQuestionIds: [...updatedUsedIds, question.id],
  };
}

function createRound(roundNumber, previousQuestionId, usedQuestionIds, playerBag, previousPlayer) {
  const selectedPlayer = drawPlayer(settings.players, playerBag, previousPlayer);
  const selected = chooseQuestion(previousQuestionId, usedQuestionIds, selectedPlayer.player);

  return {
    round: roundNumber,
    players: settings.players.slice(),
    player: selectedPlayer.player,
    playerBag: selectedPlayer.playerBag,
    currentQuestion: selected.question,
    points: randomInteger(settings.pointsMin, settings.pointsMax),
    usedQuestionIds: selected.usedQuestionIds,
  };
}

function persistGame() {
  writeStorage(STORAGE_KEYS.game, game);
}

function renderGame() {
  const question = game.currentQuestion;
  const questionMode = window.GAME_QUESTION_MODES.find((mode) => mode.id === question.mode);
  document.querySelector("#round-label").textContent = `Runde ${game.round}`;
  document.querySelector("#round-player").textContent = game.player;
  document.querySelector("#question-mode-label").textContent = question.mode === "custom"
    ? "Eigene Fragen"
    : questionMode
    ? questionMode.label
    : "Gemischt";
  document.querySelector("#question-text").textContent = question.text;
  document.querySelector("#points-value").textContent = String(game.points);
  showScreen("game");
}

function startGame() {
  game = createRound(1, null, [], [], null);
  persistGame();
  renderGame();
}

function advanceRound() {
  game = createRound(
    game.round + 1,
    game.currentQuestion.id,
    game.usedQuestionIds,
    game.playerBag,
    game.player,
  );
  persistGame();
  renderGame();
}

function endGame() {
  game = null;
  try {
    localStorage.removeItem(STORAGE_KEYS.game);
  } catch (error) {
    console.error("Der gespeicherte Spielstand konnte nicht entfernt werden.", error);
    showNotice("Der gespeicherte Spielstand konnte nicht entfernt werden.");
  }
  showScreen("end");
}

playerCountSelect.addEventListener("change", () => {
  renderPlayerFields();
});

document.addEventListener("fullscreenchange", () => {
  updateFullscreenToggle();
  if (!document.fullscreenElement) portraitLockFailed = true;
  updateOrientationHint();
});

window.addEventListener("resize", updateOrientationHint);
window.addEventListener("orientationchange", updateOrientationHint);

if (window.screen && window.screen.orientation &&
    typeof window.screen.orientation.addEventListener === "function") {
  window.screen.orientation.addEventListener("change", updateOrientationHint);
}

document.querySelectorAll("[data-mode-action]").forEach((control) => {
  control.addEventListener("click", () => {
    const shouldSelectAll = control.dataset.modeAction === "all";
    setupForm.querySelectorAll('input[name="questionModes"]').forEach((input) => {
      input.checked = shouldSelectAll;
    });
    setupError.hidden = true;
  });
});

setupForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const result = validateSetup();
  if (result.error) {
    setupError.textContent = result.error;
    setupError.hidden = false;
    return;
  }

  setupError.hidden = true;
  settings = result.settings;
  playerNames = settings.players.slice();
  writeStorage(STORAGE_KEYS.settings, settings);
  startGame();
});

document.querySelectorAll("[data-action]").forEach((control) => {
  control.addEventListener("click", (event) => {
    event.preventDefault();
    const action = control.dataset.action;

    if (action === "start") {
      if (document.fullscreenElement) {
        void lockPortrait();
      } else if (typeof document.documentElement.requestFullscreen === "function") {
        try {
          document.documentElement.requestFullscreen({ navigationUI: "hide" })
            .then(() => {
              updateFullscreenToggle();
              void lockPortrait();
            })
            .catch(handleFullscreenRequestError);
        } catch (error) {
          handleFullscreenRequestError(error);
        }
      } else {
        showNotice("Vollbild wird von diesem Browser nicht unterstützt. Das Spiel läuft normal weiter.");
        portraitLockFailed = true;
        void lockPortrait();
      }
      showScreen("setup");
    } else if (action === "toggle-fullscreen") {
      if (document.fullscreenElement) {
        if (typeof document.exitFullscreen === "function") {
          try {
            document.exitFullscreen()
              .then(updateFullscreenToggle)
              .catch(handleFullscreenExitError);
          } catch (error) {
            handleFullscreenExitError(error);
          }
        } else {
          showNotice("Vollbild kann in diesem Browser nicht beendet werden.");
        }
      } else if (typeof document.documentElement.requestFullscreen === "function") {
        try {
          document.documentElement.requestFullscreen({ navigationUI: "hide" })
            .then(() => {
              updateFullscreenToggle();
              void lockPortrait();
            })
            .catch(handleFullscreenRequestError);
        } catch (error) {
          handleFullscreenRequestError(error);
        }
      } else {
        showNotice("Vollbild wird von diesem Browser nicht unterstützt. Das Spiel läuft normal weiter.");
        portraitLockFailed = true;
        void lockPortrait();
      }
    } else if (action === "home") {
      showScreen("home");
    } else if (action === "next-round") {
      advanceRound();
    } else if (action === "end") {
      endGame();
    } else if (action === "new-game") {
      playerNames = settings.players.slice();
      initializeSetup();
      showScreen("setup");
    }
  });
});

initializeSetup();
updateFullscreenToggle();
updateOrientationHint();
registerServiceWorker();
if (game) {
  settings = {
    ...settings,
    playerCount: game.players.length,
    players: game.players,
  };
  renderGame();
} else {
  showScreen("home");
}
