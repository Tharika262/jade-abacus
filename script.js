"use strict";

(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const movesLeft = document.getElementById("moves-left");
  const breathFill = document.getElementById("breath-fill");
  const message = document.getElementById("game-message");
  const restartButton = document.getElementById("restart-button");
  const restartLabel = document.getElementById("restart-label");
  const startButton = document.getElementById("start-button");
  const advancedStartButton = document.getElementById("advanced-start-button");
  const startPanel = document.getElementById("start-panel");
  const playPanel = document.getElementById("play-panel");
  const headerStatus = document.getElementById("header-status").querySelector("span");
  const pauseButton = document.getElementById("pause-button");
  const pairModeButton = document.getElementById("pair-mode-button");
  const bridgeCount = document.getElementById("bridge-count");
  const pauseOverlay = document.getElementById("pause-overlay");
  const resumeButton = document.getElementById("resume-button");
  const gameShell = document.querySelector(".game-shell");
  const columnSumValues = Array.from(document.querySelectorAll("[data-column-sum]"));
  const columnSumCards = Array.from(document.querySelectorAll(".column-total"));
  const columnSumFeedback = Array.from(document.querySelectorAll("[data-column-feedback]"));
  const columnSumTargets = Array.from(document.querySelectorAll("[data-column-target]"));
  const ledgerStatus = document.getElementById("ledger-status");
  const ledgerStatusText = document.getElementById("ledger-status-text");
  const ledgerStatusIcon = ledgerStatus.querySelector(".ledger-status-icon");
  const hazardStatus = document.getElementById("hazard-status");
  const hazardStatusText = document.getElementById("hazard-status-text");

  const GAME_STATE = Object.freeze({
    START: "START",
    PLAYING: "PLAYING",
    LEVEL_COMPLETE: "LEVEL-COMPLETE",
    GAME_OVER: "GAME-OVER",
    PAUSED: "PAUSED"
  });
  const VALID_TRANSITIONS = Object.freeze({
    [GAME_STATE.START]: [GAME_STATE.PLAYING],
    [GAME_STATE.PLAYING]: [GAME_STATE.PAUSED, GAME_STATE.LEVEL_COMPLETE, GAME_STATE.GAME_OVER],
    [GAME_STATE.LEVEL_COMPLETE]: [GAME_STATE.PLAYING, GAME_STATE.START],
    [GAME_STATE.GAME_OVER]: [GAME_STATE.PLAYING, GAME_STATE.START],
    [GAME_STATE.PAUSED]: [GAME_STATE.PLAYING]
  });
  const HAZARD_STATE = Object.freeze({
    STABLE: "stable",
    CRACKING: "cracking",
    CRITICAL: "critical",
    BROKEN: "broken"
  });
  const HAZARD_TURNS = Object.freeze({ CRACKING: 4, CRITICAL: 9, BROKEN: 13 });

  const SIZE = 4;
  const TARGET = 10;
  const MAX_MOVES = 18;
  const BEAD_ANIMATION_MS = 220;
  const LEDGER_ANIMATION_MS = 720;
  const BOARD = { x: 104, y: 101, cell: 112 };
  const positiveColors = ["#6e9a79", "#87aa83", "#a3b789", "#537e68", "#b8c68b"];
  const negativeColors = ["#8b657c", "#705169", "#9a7487", "#60465f", "#503b54"];

  let board = [];
  let hazards = [];
  let advancedMode = false;
  let selected = null;
  let pairSelection = null;
  let stablePairs = [];
  let pairMode = false;
  let drag = null;
  let movementAnimation = null;
  let animationFrame = null;
  let hazardAnimationFrame = null;
  let hazardAnimationStartedAt = null;
  let hazardVisualProgress = 1;
  let ledgerProgress = 0;
  let ledgerUnlocked = false;
  let ledgerAnimationFrame = null;
  let ledgerAnimationStart = null;
  let ledgerAnimationFrom = 0;
  let ledgerAnimationTarget = 0;
  let moves = MAX_MOVES;
  let gameState = GAME_STATE.START;

  function makeSolvedBoard() {
    return [
      [-3, 3, 5, 5],
      [3, -3, 5, 5],
      [5, 5, -4, 4],
      [5, 5, 4, -4]
    ];
  }

  function preparePuzzle(useAdvancedHazards) {
    clearMovementAnimation();
    clearHazardAnimation();
    advancedMode = useAdvancedHazards;
    board = makeSolvedBoard();
    hazards = board.map((row) => row.map((value) =>
      advancedMode && value === -4
        ? { state: HAZARD_STATE.STABLE, turns: 0 }
        : null
    ));
    selected = null;
    pairSelection = null;
    stablePairs = [];
    pairMode = false;
    updatePairModeUi();
    updateBridgeCount();
    updateHazardStatus();
    drag = null;
    canvas.style.cursor = "grab";
    moves = MAX_MOVES;

    let previous = null;
    for (let i = 0; i < 9; i += 1) {
      const options = [];
      for (let row = 0; row < SIZE; row += 1) {
        for (let col = 0; col < SIZE; col += 1) {
          if (col < SIZE - 1) options.push([[row, col], [row, col + 1]]);
          if (row < SIZE - 1) options.push([[row, col], [row + 1, col]]);
        }
      }
      let choice = options[Math.floor(Math.random() * options.length)];
      while (previous && samePair(choice, previous)) {
        choice = options[Math.floor(Math.random() * options.length)];
      }
      swap(choice[0], choice[1]);
      previous = [choice[0], choice[1]];
    }
    updateLedgerLock(true);
  }

  function samePair(first, second) {
    return first[0][0] === second[1][0] &&
      first[0][1] === second[1][1] &&
      first[1][0] === second[0][0] &&
      first[1][1] === second[0][1];
  }

  function swap(first, second) {
    const temporary = board[first[0]][first[1]];
    board[first[0]][first[1]] = board[second[0]][second[1]];
    board[second[0]][second[1]] = temporary;
    const temporaryHazard = hazards[first[0]][first[1]];
    hazards[first[0]][first[1]] = hazards[second[0]][second[1]];
    hazards[second[0]][second[1]] = temporaryHazard;
    const remainingPairs = stablePairs.filter((pair) =>
      ![pair.first, pair.second].some((cell) =>
        (cell[0] === first[0] && cell[1] === first[1]) ||
        (cell[0] === second[0] && cell[1] === second[1])
      )
    );
    const bridgeBroken = remainingPairs.length !== stablePairs.length;
    stablePairs = remainingPairs;
    if (bridgeBroken) updateBridgeCount();
    return bridgeBroken;
  }

  function updateStatus(text, state) {
    movesLeft.textContent = String(moves);
    breathFill.style.width = `${(moves / MAX_MOVES) * 100}%`;
    breathFill.style.background = moves <= 5 ? "#bd7665" : "#91b79a";
    message.className = "message";
    if (state) message.classList.add(`is-${state}`);
    const statusText = message.querySelector("span:last-child");
    statusText.textContent = text;
  }

  function transitionTo(nextState, statusText) {
    if (!Object.values(GAME_STATE).includes(nextState)) {
      throw new Error(`Unknown game state: ${nextState}`);
    }
    if (nextState !== gameState && !VALID_TRANSITIONS[gameState].includes(nextState)) {
      throw new Error(`Invalid game state transition: ${gameState} -> ${nextState}`);
    }

    gameState = nextState;
    gameShell.dataset.gameState = gameState;
    startPanel.hidden = gameState !== GAME_STATE.START;
    playPanel.hidden = gameState === GAME_STATE.START;
    restartButton.hidden = gameState === GAME_STATE.START;
    pairModeButton.hidden = gameState !== GAME_STATE.PLAYING;
    pauseButton.hidden = gameState !== GAME_STATE.PLAYING;
    pauseOverlay.hidden = gameState !== GAME_STATE.PAUSED;
    hazardStatus.hidden = !advancedMode || gameState === GAME_STATE.START;
    if (gameState !== GAME_STATE.PLAYING) {
      pairMode = false;
      pairSelection = null;
      selected = null;
      updatePairModeUi();
    }
    canvas.classList.toggle("is-preview", gameState === GAME_STATE.START);
    headerStatus.textContent = {
      [GAME_STATE.START]: "GARDEN AT REST",
      [GAME_STATE.PLAYING]: "WARD ACTIVE",
      [GAME_STATE.LEVEL_COMPLETE]: "WARD SEALED",
      [GAME_STATE.GAME_OVER]: "THE COUNT CLAIMS YOU",
      [GAME_STATE.PAUSED]: "TIME SUSPENDED"
    }[gameState];
    restartLabel.textContent = gameState === GAME_STATE.LEVEL_COMPLETE ||
      gameState === GAME_STATE.GAME_OVER ? "PLAY AGAIN" : "RESET THE WARD";

    const messages = {
      [GAME_STATE.START]: "The garden waits. Enter when you are ready.",
      [GAME_STATE.PLAYING]: "Pair mode links equal-and-opposite blocks; move mode slides or swaps counters.",
      [GAME_STATE.PAUSED]: "The garden holds its breath. Your count will wait.",
      [GAME_STATE.LEVEL_COMPLETE]: "The lines are quiet. For now, the thing below cannot count you.",
      [GAME_STATE.GAME_OVER]: advancedMode
        ? "The advanced ward has claimed the count. Reset and move before the counterweights fail."
        : "The count has found you. Try again and complete every stable bridge."
    };
    const tone = gameState === GAME_STATE.LEVEL_COMPLETE ? "win" :
      gameState === GAME_STATE.GAME_OVER ? "loss" : undefined;
    updateStatus(statusText || messages[gameState], tone);
    draw();

    if (gameState === GAME_STATE.PAUSED) resumeButton.focus();
  }

  function startGame(useAdvancedHazards) {
    preparePuzzle(useAdvancedHazards);
    transitionTo(
      GAME_STATE.PLAYING,
      advancedMode
        ? "The advanced ward awakens. Counterweights fracture with each move."
        : undefined
    );
  }

  function restartGame() {
    preparePuzzle(advancedMode);
    transitionTo(
      GAME_STATE.PLAYING,
      advancedMode
        ? "The advanced ward resets. Keep the counterweights intact."
        : "A new count begins. Restore every line to ten."
    );
  }

  function pauseGame() {
    selected = null;
    drag = null;
    canvas.style.cursor = "grab";
    transitionTo(GAME_STATE.PAUSED);
  }

  function resumeGame() {
    transitionTo(GAME_STATE.PLAYING, "The count resumes. Choose a bead to continue.");
    pauseButton.focus();
  }

  function sums() {
    const rows = board.map((row) => row.reduce((total, value) => total + value, 0));
    const columns = Array.from({ length: SIZE }, (_, col) =>
      board.reduce((total, row) => total + row[col], 0)
    );
    return { rows, columns };
  }

  function areSumsBalanced() {
    const totals = sums();
    return totals.rows.every((sum) => sum === TARGET) &&
      totals.columns.every((sum) => sum === TARGET);
  }

  function allNegativeBlocksPaired() {
    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        if (board[row][col] < 0 && !isCellPaired([row, col])) return false;
      }
    }
    return true;
  }

  function isSolved() {
    return areSumsBalanced() && allNegativeBlocksPaired();
  }

  function columnsAreBalanced() {
    return sums().columns.every((sum) => sum === TARGET);
  }

  function negativeBlockCount() {
    return board.reduce((count, row) => count + row.filter((value) => value < 0).length, 0);
  }

  function updateBridgeCount() {
    bridgeCount.textContent = `${stablePairs.length}/${negativeBlockCount()}`;
  }

  function isCellPaired(cell) {
    return stablePairs.some((pair) =>
      [pair.first, pair.second].some((endpoint) =>
        endpoint[0] === cell[0] && endpoint[1] === cell[1]
      )
    );
  }

  function updatePairModeUi() {
    pairModeButton.setAttribute("aria-pressed", String(pairMode));
    pairModeButton.classList.toggle("is-active", pairMode);
  }

  function updateHazardStatus() {
    if (!advancedMode) {
      hazardStatus.dataset.hazardState = "inactive";
      hazardStatusText.textContent = "COUNTERWEIGHTS INACTIVE";
      return;
    }

    let turns = 0;
    let state = HAZARD_STATE.STABLE;
    hazards.forEach((row) => row.forEach((hazard) => {
      if (hazard && hazard.turns >= turns) {
        turns = hazard.turns;
        state = hazard.state;
      }
    }));

    let text;
    if (state === HAZARD_STATE.BROKEN) {
      text = "COUNTERWEIGHT COLLAPSED — THE ADVANCED WARD HAS FAILED";
    } else if (state === HAZARD_STATE.CRITICAL) {
      text = `COUNTERWEIGHTS CRITICAL — COLLAPSE IN ${HAZARD_TURNS.BROKEN - turns} MOVES`;
    } else if (state === HAZARD_STATE.CRACKING) {
      text = `COUNTERWEIGHTS CRACKING — CRITICAL IN ${HAZARD_TURNS.CRITICAL - turns} MOVES`;
    } else {
      text = `COUNTERWEIGHTS STABLE — FIRST CRACKS IN ${HAZARD_TURNS.CRACKING - turns} MOVES`;
    }

    hazardStatus.dataset.hazardState = state;
    hazardStatusText.textContent = text;
  }

  function advanceHazards() {
    if (!advancedMode) return null;

    let changed = false;
    let collapsed = false;
    let messageText = null;
    hazards.forEach((row) => row.forEach((hazard) => {
      if (!hazard || hazard.state === HAZARD_STATE.BROKEN) return;
      hazard.turns += 1;
      let nextState = HAZARD_STATE.STABLE;
      if (hazard.turns >= HAZARD_TURNS.BROKEN) {
        nextState = HAZARD_STATE.BROKEN;
      } else if (hazard.turns >= HAZARD_TURNS.CRITICAL) {
        nextState = HAZARD_STATE.CRITICAL;
      } else if (hazard.turns >= HAZARD_TURNS.CRACKING) {
        nextState = HAZARD_STATE.CRACKING;
      }

      if (nextState !== hazard.state) {
        hazard.state = nextState;
        changed = true;
        if (nextState === HAZARD_STATE.CRACKING) {
          messageText = "Hairline cracks spread across the stone counterweights.";
        } else if (nextState === HAZARD_STATE.CRITICAL) {
          messageText = "The counterweights groan; only four moves remain before collapse.";
        } else if (nextState === HAZARD_STATE.BROKEN) {
          messageText = "A stone counterweight collapses. The advanced ward is lost.";
          collapsed = true;
        }
      }
    }));

    updateHazardStatus();
    if (changed) startHazardCrackAnimation();
    return { collapsed, message: messageText };
  }

  function startHazardCrackAnimation() {
    if (hazardAnimationFrame !== null) cancelAnimationFrame(hazardAnimationFrame);
    hazardAnimationStartedAt = null;
    hazardVisualProgress = 0;
    hazardAnimationFrame = requestAnimationFrame(stepHazardCrackAnimation);
  }

  function stepHazardCrackAnimation(timestamp) {
    if (hazardAnimationStartedAt === null) hazardAnimationStartedAt = timestamp;
    hazardVisualProgress = Math.min(1, (timestamp - hazardAnimationStartedAt) / 560);
    draw();
    if (hazardVisualProgress < 1) {
      hazardAnimationFrame = requestAnimationFrame(stepHazardCrackAnimation);
    } else {
      hazardAnimationFrame = null;
      hazardAnimationStartedAt = null;
    }
  }

  function clearHazardAnimation() {
    if (hazardAnimationFrame !== null) cancelAnimationFrame(hazardAnimationFrame);
    hazardAnimationFrame = null;
    hazardAnimationStartedAt = null;
    hazardVisualProgress = 1;
  }

  function togglePairMode() {
    if (gameState !== GAME_STATE.PLAYING) return;
    pairMode = !pairMode;
    pairSelection = null;
    selected = null;
    updatePairModeUi();
    updateStatus(pairMode
      ? "Pair mode: choose a block, then an equal-value block of opposite polarity."
      : "Move mode: drag counters or select neighboring blocks to swap.");
    draw();
  }

  function choosePairCell(row, col) {
    const cell = [row, col];
    if (isCellPaired(cell)) {
      updateStatus("That block already belongs to a stable bridge.");
      return;
    }
    if (!pairSelection) {
      pairSelection = cell;
      selected = cell;
      const value = board[row][col];
      updateStatus(`Selected ${value > 0 ? "+" : "−"}${Math.abs(value)}. Choose its equal opposite.`);
      draw();
      return;
    }
    if (pairSelection[0] === row && pairSelection[1] === col) {
      pairSelection = null;
      selected = null;
      updateStatus("Pair selection cleared. Choose a block to begin a bridge.");
      draw();
      return;
    }

    const firstValue = board[pairSelection[0]][pairSelection[1]];
    const secondValue = board[row][col];
    if (firstValue * secondValue >= 0 || Math.abs(firstValue) !== Math.abs(secondValue)) {
      updateStatus("Invalid bridge. Pair equal values with opposite polarity, such as +3 and −3.");
      draw();
      return;
    }

    stablePairs.push({ first: pairSelection, second: cell });
    const magnitude = Math.abs(firstValue);
    pairSelection = null;
    selected = null;
    updateBridgeCount();
    updateStatus(`Stable bridge formed: +${magnitude} and −${magnitude} cancel.`);
    draw();
    if (isSolved()) transitionTo(GAME_STATE.LEVEL_COMPLETE);
  }

  function setLedgerStatus(state) {
    const status = {
      dormant: ["LEDGER DORMANT — BEGIN TO TEST THE COLUMN SEALS", "▣"],
      locked: ["LEDGER LOCKED — BALANCE EVERY COLUMN TO 10", "▣"],
      unlocking: ["LEDGER UNLOCKING — COLUMN SEALS SET", "◈"],
      unlocked: ["LEDGER UNLOCKED — COLUMN SEALS SET", "◇"],
      locking: ["LEDGER RELOCKING — A COLUMN HAS SHIFTED", "▣"]
    }[state];
    ledgerStatus.dataset.lockState = state;
    ledgerStatusText.textContent = status[0];
    ledgerStatusIcon.textContent = status[1];
  }

  function updateLedgerLock(force) {
    const shouldUnlock = columnsAreBalanced();
    if (shouldUnlock === ledgerUnlocked && !force) return;

    ledgerUnlocked = shouldUnlock;
    ledgerAnimationTarget = shouldUnlock ? 1 : 0;
    if (ledgerAnimationFrame !== null) cancelAnimationFrame(ledgerAnimationFrame);
    ledgerAnimationFrame = null;
    ledgerAnimationStart = null;

    if (ledgerProgress === ledgerAnimationTarget) {
      setLedgerStatus(shouldUnlock ? "unlocked" : "locked");
      draw();
      return;
    }

    ledgerAnimationFrom = ledgerProgress;
    setLedgerStatus(shouldUnlock ? "unlocking" : "locking");
    ledgerAnimationFrame = requestAnimationFrame(animateLedgerLock);
  }

  function animateLedgerLock(timestamp) {
    if (ledgerAnimationStart === null) ledgerAnimationStart = timestamp;
    const linearProgress = Math.min(1, (timestamp - ledgerAnimationStart) / LEDGER_ANIMATION_MS);
    const easedProgress = linearProgress < .5
      ? 4 * linearProgress * linearProgress * linearProgress
      : 1 - Math.pow(-2 * linearProgress + 2, 3) / 2;
    ledgerProgress = ledgerAnimationFrom +
      (ledgerAnimationTarget - ledgerAnimationFrom) * easedProgress;
    draw();

    if (linearProgress < 1) {
      ledgerAnimationFrame = requestAnimationFrame(animateLedgerLock);
    } else {
      ledgerProgress = ledgerAnimationTarget;
      ledgerAnimationFrame = null;
      ledgerAnimationStart = null;
      setLedgerStatus(ledgerUnlocked ? "unlocked" : "locked");
      draw();
    }
  }

  function updateColumnTotals(columns) {
    columns.forEach((total, index) => {
      const value = columnSumValues[index];
      const card = columnSumCards[index];
      const feedback = columnSumFeedback[index];
      const target = columnSumTargets[index];
      if (!value || !card || !feedback || !target) {
        throw new Error(`Missing display for abacus column ${index + 1}`);
      }
      const displayedTotal = String(total);
      const balanced = total === TARGET;
      const feedbackText = balanced ? "BALANCED" : "UNBALANCED";
      const accessibleStatus = `Rod ${index + 1}: ${balanced ? "balanced" : "unbalanced"}, total ${total}, target ${TARGET}`;
      if (value.textContent !== displayedTotal) value.textContent = displayedTotal;
      if (target.textContent !== String(TARGET)) target.textContent = String(TARGET);
      if (feedback.textContent !== feedbackText) feedback.textContent = feedbackText;
      if (card.getAttribute("aria-label") !== accessibleStatus) card.setAttribute("aria-label", accessibleStatus);
      card.classList.toggle("is-balanced", balanced);
    });
  }

  function chooseCell(row, col) {
    if (gameState !== GAME_STATE.PLAYING || movementAnimation) return;
    if (pairMode) {
      choosePairCell(row, col);
      return;
    }
    if (!selected) {
      selected = [row, col];
      updateStatus("Choose a neighboring counter, or drag it along a rod or rail.");
      draw();
      return;
    }

    const [selectedRow, selectedCol] = selected;
    const adjacent = Math.abs(selectedRow - row) + Math.abs(selectedCol - col) === 1;
    if (selectedRow === row && selectedCol === col) {
      selected = null;
      updateStatus("Selection cleared. Choose a bead to begin.");
      draw();
      return;
    }
    if (!adjacent) {
      selected = [row, col];
      updateStatus("Click swaps need neighbors; drag along a shared rod or rail.");
      draw();
      return;
    }

    applyMove(selected, [row, col]);
  }

  function applyMove(from, to, draggedPosition) {
    const fromValue = board[from[0]][from[1]];
    const toValue = board[to[0]][to[1]];
    const fromHazard = hazards[from[0]][from[1]];
    const toHazard = hazards[to[0]][to[1]];
    const bridgeBroken = swap(from, to);
    const hazardResult = advanceHazards();
    selected = null;
    moves -= 1;
    updateLedgerLock();
    const fromPosition = draggedPosition || cellCenter(from);
    animateMovement([
      { value: fromValue, hazard: fromHazard, from: fromPosition, to: cellCenter(to) },
      { value: toValue, hazard: toHazard, from: cellCenter(to), to: cellCenter(from) }
    ], [from, to]);
    if (hazardResult && hazardResult.collapsed) {
      transitionTo(GAME_STATE.GAME_OVER, hazardResult.message);
    } else if (isSolved()) {
      transitionTo(GAME_STATE.LEVEL_COMPLETE);
    } else if (moves === 0) {
      transitionTo(GAME_STATE.GAME_OVER);
    } else {
      updateStatus(hazardResult && hazardResult.message
        ? hazardResult.message
        : bridgeBroken
          ? "Moving a paired block broke its stable bridge."
          : "The blocks shift. Something shifts with them.");
      draw();
    }
  }

  function cellCenter(cell) {
    return {
      x: BOARD.x + cell[1] * BOARD.cell + BOARD.cell / 2,
      y: BOARD.y + cell[0] * BOARD.cell + BOARD.cell / 2
    };
  }

  function clearMovementAnimation() {
    if (animationFrame !== null) cancelAnimationFrame(animationFrame);
    animationFrame = null;
    movementAnimation = null;
  }

  function animateMovement(beads, blockedCells) {
    clearMovementAnimation();
    movementAnimation = {
      beads,
      blockedCells,
      startedAt: null,
      progress: 0
    };
    animationFrame = requestAnimationFrame(stepMovementAnimation);
  }

  function stepMovementAnimation(timestamp) {
    if (!movementAnimation) return;
    if (movementAnimation.startedAt === null) movementAnimation.startedAt = timestamp;
    const linearProgress = Math.min(1, (timestamp - movementAnimation.startedAt) / BEAD_ANIMATION_MS);
    movementAnimation.progress = linearProgress < .5
      ? 4 * linearProgress * linearProgress * linearProgress
      : 1 - Math.pow(-2 * linearProgress + 2, 3) / 2;
    draw();

    if (linearProgress < 1) {
      animationFrame = requestAnimationFrame(stepMovementAnimation);
    } else {
      movementAnimation = null;
      animationFrame = null;
      draw();
    }
  }

  function drawBackground() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
    sky.addColorStop(0, "#192821");
    sky.addColorStop(.54, "#1a2921");
    sky.addColorStop(1, "#101914");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const moonGlow = ctx.createRadialGradient(644, 88, 8, 644, 88, 110);
    moonGlow.addColorStop(0, "rgba(224, 206, 147, .2)");
    moonGlow.addColorStop(1, "rgba(224, 206, 147, 0)");
    ctx.fillStyle = moonGlow;
    ctx.fillRect(524, 0, 236, 220);
    ctx.beginPath();
    ctx.arc(644, 87, 30, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(223, 212, 171, .83)";
    ctx.shadowColor = "rgba(224, 209, 157, .46)";
    ctx.shadowBlur = 28;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(655, 80, 27, 0, Math.PI * 2);
    ctx.fillStyle = "#192720";
    ctx.fill();

    ctx.fillStyle = "#23362b";
    ctx.beginPath();
    ctx.moveTo(0, 266);
    ctx.lineTo(86, 206);
    ctx.lineTo(135, 247);
    ctx.lineTo(223, 188);
    ctx.lineTo(302, 251);
    ctx.lineTo(393, 202);
    ctx.lineTo(481, 261);
    ctx.lineTo(566, 208);
    ctx.lineTo(650, 252);
    ctx.lineTo(760, 195);
    ctx.lineTo(760, 382);
    ctx.lineTo(0, 382);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(12, 22, 17, .66)";
    ctx.beginPath();
    ctx.moveTo(0, 316);
    ctx.lineTo(112, 266);
    ctx.lineTo(181, 301);
    ctx.lineTo(300, 242);
    ctx.lineTo(401, 303);
    ctx.lineTo(532, 257);
    ctx.lineTo(620, 297);
    ctx.lineTo(760, 245);
    ctx.lineTo(760, 411);
    ctx.lineTo(0, 411);
    ctx.closePath();
    ctx.fill();

    drawPalace();
    drawLedgerLock();
    drawGardenTrees();
    drawTerrace();
    drawStonePath();
    drawPillars();
    drawJadeLanterns();
    drawForegroundPlants();

    for (let i = 0; i < 52; i += 1) {
      const x = (i * 197 + 31) % canvas.width;
      const y = (i * 113 + 17) % 210;
      ctx.fillStyle = `rgba(223, 215, 176, ${0.15 + ((i * 7) % 4) * 0.07})`;
      ctx.fillRect(x, y, 1, 1);
    }

  }

  function drawPalace() {
    ctx.fillStyle = "#111c16";
    ctx.fillRect(592, 260, 145, 105);
    ctx.fillRect(608, 226, 112, 42);
    ctx.fillRect(621, 199, 86, 34);
    ctx.fillStyle = "#c2a867";
    ctx.globalAlpha = .68;
    ctx.beginPath();
    ctx.moveTo(575, 264);
    ctx.lineTo(630, 242);
    ctx.lineTo(649, 249);
    ctx.lineTo(666, 230);
    ctx.lineTo(684, 246);
    ctx.lineTo(746, 264);
    ctx.lineTo(731, 269);
    ctx.lineTo(591, 269);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(601, 229);
    ctx.lineTo(646, 211);
    ctx.lineTo(662, 218);
    ctx.lineTo(676, 200);
    ctx.lineTo(692, 217);
    ctx.lineTo(728, 229);
    ctx.lineTo(718, 234);
    ctx.lineTo(611, 234);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(211, 181, 104, .52)";
    for (let x = 611; x < 722; x += 22) {
      ctx.fillRect(x, 281, 3, 73);
      ctx.fillRect(x + 9, 244, 2, 15);
    }
    ctx.fillStyle = "rgba(222, 184, 100, .66)";
    ctx.fillRect(650, 309, 28, 56);
    ctx.fillStyle = "rgba(17, 26, 19, .9)";
    ctx.fillRect(658, 318, 12, 47);
    ctx.strokeStyle = "rgba(221, 193, 124, .34)";
    ctx.beginPath();
    ctx.moveTo(583, 270);
    ctx.lineTo(738, 270);
    ctx.moveTo(605, 237);
    ctx.lineTo(724, 237);
    ctx.stroke();
  }

  function drawLedgerLock() {
    const x = 664;
    const y = 338;
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 62);
    glow.addColorStop(0, `rgba(157, 211, 135, ${.06 + ledgerProgress * .3})`);
    glow.addColorStop(1, "rgba(133, 188, 118, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 64, y - 64, 128, 128);

    roundedRectPath(x - 28, y - 30, 56, 64, 6);
    const plaque = ctx.createLinearGradient(x - 28, y - 30, x + 28, y + 34);
    plaque.addColorStop(0, "#85785a");
    plaque.addColorStop(.5, "#4e5542");
    plaque.addColorStop(1, "#333d31");
    ctx.fillStyle = plaque;
    ctx.shadowColor = "rgba(0, 0, 0, .6)";
    ctx.shadowBlur = 9;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(224, 201, 135, ${.58 + ledgerProgress * .38})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    roundedRectPath(x - 18, y - 23, 36, 44, 3);
    ctx.fillStyle = "#1b2c21";
    ctx.fill();
    ctx.strokeStyle = "rgba(199, 183, 124, .62)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = "rgba(195, 190, 145, .48)";
    ctx.beginPath();
    ctx.moveTo(x, y - 20);
    ctx.lineTo(x, y + 17);
    ctx.moveTo(x - 13, y - 11);
    ctx.lineTo(x - 4, y - 11);
    ctx.moveTo(x + 4, y - 11);
    ctx.lineTo(x + 13, y - 11);
    ctx.moveTo(x - 13, y - 5);
    ctx.lineTo(x - 4, y - 5);
    ctx.moveTo(x + 4, y - 5);
    ctx.lineTo(x + 13, y - 5);
    ctx.stroke();

    ctx.save();
    ctx.translate(x, y - 6 - ledgerProgress * 10);
    ctx.rotate(-ledgerProgress * .58);
    ctx.beginPath();
    ctx.moveTo(-6, 8);
    ctx.lineTo(-6, 0);
    ctx.bezierCurveTo(-6, -12, 6, -12, 6, 0);
    ctx.lineTo(6, 8);
    ctx.strokeStyle = "#d6c17e";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    roundedRectPath(x - 11, y - 1, 22, 18, 3);
    const lockBody = ctx.createLinearGradient(x - 11, y - 1, x + 11, y + 17);
    lockBody.addColorStop(0, ledgerProgress > .5 ? "#a5c887" : "#c0a866");
    lockBody.addColorStop(1, ledgerProgress > .5 ? "#547e52" : "#74613d");
    ctx.fillStyle = lockBody;
    ctx.fill();
    ctx.strokeStyle = "rgba(242, 222, 164, .85)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y + 5, 2, 0, Math.PI * 2);
    ctx.fillStyle = "#26352a";
    ctx.fill();
    ctx.fillRect(x - 1, y + 6, 2, 4);

    ctx.fillStyle = "rgba(231, 217, 171, .88)";
    ctx.font = "7px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LEDGER", x, y + 27);
  }

  function drawGardenTrees() {
    ctx.strokeStyle = "rgba(13, 23, 16, .95)";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(746, 366);
    ctx.bezierCurveTo(724, 315, 757, 277, 733, 229);
    ctx.moveTo(736, 293);
    ctx.quadraticCurveTo(708, 280, 704, 258);
    ctx.moveTo(741, 271);
    ctx.quadraticCurveTo(765, 255, 763, 237);
    ctx.stroke();
    ctx.fillStyle = "rgba(63, 91, 56, .78)";
    [[718, 252, 22], [745, 238, 24], [758, 266, 21], [731, 276, 19], [709, 273, 15]].forEach(([x, y, radius]) => {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.strokeStyle = "rgba(190, 166, 102, .26)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(34, 227);
    ctx.quadraticCurveTo(78, 257, 69, 303);
    ctx.moveTo(50, 242);
    ctx.quadraticCurveTo(81, 240, 91, 219);
    ctx.stroke();
  }

  function drawTerrace() {
    const steps = [
      { y: 390, height: 28, color: "#354538" },
      { y: 418, height: 34, color: "#26372b" },
      { y: 452, height: 36, color: "#1d2c22" },
      { y: 488, height: 82, color: "#17241b" }
    ];
    steps.forEach((step, index) => {
      ctx.fillStyle = step.color;
      ctx.fillRect(0, step.y, canvas.width, step.height);
      ctx.strokeStyle = index < 3 ? "rgba(192, 170, 111, .36)" : "rgba(192, 170, 111, .18)";
      ctx.beginPath();
      ctx.moveTo(0, step.y + .5);
      ctx.lineTo(canvas.width, step.y + .5);
      ctx.stroke();
      ctx.strokeStyle = "rgba(205, 190, 140, .08)";
      for (let x = (index * 37) % 92; x < canvas.width; x += 92) {
        ctx.beginPath();
        ctx.moveTo(x, step.y + 7);
        ctx.lineTo(x - 9, step.y + step.height - 4);
        ctx.stroke();
      }
    });
    ctx.fillStyle = "rgba(181, 153, 85, .55)";
    [625, 690, 724].forEach((x, index) => {
      const y = 376 - index * 3;
      ctx.fillRect(x, y, 2, 17);
      ctx.beginPath();
      ctx.arc(x + 1, y - 3, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawStonePath() {
    const stones = [
      { y: 367, left: 638, right: 684 },
      { y: 394, left: 628, right: 696 },
      { y: 427, left: 616, right: 710 },
      { y: 466, left: 602, right: 727 },
      { y: 511, left: 586, right: 748 },
      { y: 570, left: 565, right: 773 }
    ];
    const path = ctx.createLinearGradient(0, 360, 0, canvas.height);
    path.addColorStop(0, "#45513e");
    path.addColorStop(.55, "#323c30");
    path.addColorStop(1, "#242e25");
    ctx.beginPath();
    ctx.moveTo(stones[0].left, stones[0].y);
    ctx.lineTo(stones[0].right, stones[0].y);
    stones.slice(1).forEach((stone) => ctx.lineTo(stone.right, stone.y));
    ctx.lineTo(stones[stones.length - 1].left, stones[stones.length - 1].y);
    stones.slice(0, -1).reverse().forEach((stone) => ctx.lineTo(stone.left, stone.y));
    ctx.closePath();
    ctx.fillStyle = path;
    ctx.fill();

    ctx.strokeStyle = "rgba(209, 190, 132, .48)";
    ctx.lineWidth = 1;
    [0, stones.length - 1].forEach((index) => {
      ctx.beginPath();
      ctx.moveTo(stones[index].left, stones[index].y);
      ctx.lineTo(stones[index].right, stones[index].y);
      ctx.stroke();
    });

    for (let i = 1; i < stones.length; i += 1) {
      const upper = stones[i - 1];
      const lower = stones[i];
      const y = (upper.y + lower.y) / 2;
      const left = (upper.left + lower.left) / 2;
      const right = (upper.right + lower.right) / 2;
      ctx.strokeStyle = "rgba(218, 204, 158, .28)";
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.moveTo((left + right) / 2, y + 1);
      ctx.lineTo((left + right) / 2 - 4, lower.y - 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(9, 17, 12, .38)";
      ctx.beginPath();
      ctx.moveTo(left + 3, y + 3);
      ctx.lineTo(right - 3, y + 3);
      ctx.stroke();
    }

    const moonlitPath = ctx.createLinearGradient(628, 370, 690, 540);
    moonlitPath.addColorStop(0, "rgba(216, 205, 159, .25)");
    moonlitPath.addColorStop(1, "rgba(216, 205, 159, 0)");
    ctx.fillStyle = moonlitPath;
    ctx.beginPath();
    ctx.moveTo(647, 368);
    ctx.lineTo(675, 368);
    ctx.lineTo(711, 570);
    ctx.lineTo(621, 570);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(132, 166, 119, .55)";
    ctx.beginPath();
    ctx.moveTo(640, 376);
    ctx.lineTo(575, 570);
    ctx.moveTo(682, 376);
    ctx.lineTo(760, 570);
    ctx.stroke();
  }

  function drawPillars() {
    drawPillar(590, 354, 124);
    drawPillar(729, 354, 116);
  }

  function drawPillar(x, y, height) {
    const width = 17;
    const baseY = y + height;
    const stone = ctx.createLinearGradient(x, 0, x + width, 0);
    stone.addColorStop(0, "#5a604c");
    stone.addColorStop(.28, "#9a9070");
    stone.addColorStop(.55, "#77765e");
    stone.addColorStop(1, "#373f32");
    ctx.fillStyle = "rgba(11, 18, 13, .45)";
    ctx.fillRect(x - 5, y + 7, width + 10, height);
    ctx.fillStyle = stone;
    ctx.fillRect(x, y + 7, width, height - 7);
    ctx.fillStyle = "#8b8468";
    ctx.fillRect(x - 5, y + 3, width + 10, 7);
    ctx.fillRect(x - 8, y - 2, width + 16, 7);
    ctx.fillRect(x - 9, baseY - 5, width + 18, 8);
    ctx.fillRect(x - 13, baseY + 2, width + 26, 7);
    ctx.strokeStyle = "rgba(226, 205, 145, .64)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 14);
    ctx.lineTo(x + 2, baseY - 8);
    ctx.moveTo(x + width - 2, y + 14);
    ctx.lineTo(x + width - 2, baseY - 8);
    ctx.stroke();
    ctx.fillStyle = "#789b74";
    ctx.fillRect(x + 6, y + 34, 5, 23);
    ctx.fillStyle = "rgba(216, 194, 129, .9)";
    ctx.beginPath();
    ctx.arc(x + 8.5, y + 30, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawJadeLanterns() {
    [579, 710].forEach((x, index) => {
      const y = 386 + index * 6;
      const glow = ctx.createRadialGradient(x, y - 5, 2, x, y - 5, 39);
      glow.addColorStop(0, "rgba(136, 205, 147, .3)");
      glow.addColorStop(1, "rgba(136, 205, 147, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x - 40, y - 44, 80, 80);

      ctx.fillStyle = "#293b2d";
      ctx.fillRect(x - 7, y + 4, 14, 14);
      ctx.fillRect(x - 11, y + 17, 22, 4);
      ctx.fillStyle = "#789778";
      ctx.fillRect(x - 12, y - 2, 24, 4);
      ctx.fillRect(x - 8, y - 12, 16, 10);
      ctx.fillStyle = "rgba(168, 218, 158, .88)";
      ctx.beginPath();
      ctx.arc(x, y - 7, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(212, 195, 139, .62)";
      ctx.strokeRect(x - 8.5, y - 12.5, 17, 11);
    });
  }

  function drawForegroundPlants() {
    const clusters = [
      { x: 35, y: 500, scale: 1.15 },
      { x: 570, y: 517, scale: 1.05 },
      { x: 752, y: 512, scale: 1.3 }
    ];
    clusters.forEach(({ x, y, scale }) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.fillStyle = "rgba(20, 38, 25, .92)";
      ctx.beginPath();
      ctx.ellipse(0, 14, 24, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let leaf = 0; leaf < 7; leaf += 1) {
        const angle = -Math.PI * .92 + leaf * .3;
        const length = 20 + (leaf % 3) * 5;
        ctx.save();
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.ellipse(0, -length / 2, 5, length / 2, 0, 0, Math.PI * 2);
        ctx.fillStyle = leaf % 2 === 0 ? "#426444" : "#547950";
        ctx.fill();
        ctx.strokeStyle = "rgba(176, 195, 119, .38)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -length + 3);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    });
  }

  function roundedRectPath(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawTabletBase() {
    const tablet = { x: 82, y: 91, width: 490, height: 472 };
    const stone = ctx.createLinearGradient(tablet.x, tablet.y, tablet.x + tablet.width, tablet.y + tablet.height);
    stone.addColorStop(0, "#8c8063");
    stone.addColorStop(.18, "#5e5a48");
    stone.addColorStop(.52, "#777158");
    stone.addColorStop(.82, "#4e5140");
    stone.addColorStop(1, "#888065");
    roundedRectPath(tablet.x, tablet.y, tablet.width, tablet.height, 17);
    ctx.fillStyle = stone;
    ctx.shadowColor = "rgba(0, 0, 0, .62)";
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(227, 205, 147, .72)";
    ctx.lineWidth = 2;
    ctx.stroke();

    roundedRectPath(tablet.x + 7, tablet.y + 7, tablet.width - 14, tablet.height - 14, 13);
    ctx.strokeStyle = "rgba(36, 43, 32, .9)";
    ctx.lineWidth = 2;
    ctx.stroke();
    roundedRectPath(tablet.x + 14, tablet.y + 14, tablet.width - 28, tablet.height - 28, 10);
    const inset = ctx.createLinearGradient(0, tablet.y, 0, tablet.y + tablet.height);
    inset.addColorStop(0, "#414638");
    inset.addColorStop(.5, "#303a30");
    inset.addColorStop(1, "#202b24");
    ctx.fillStyle = inset;
    ctx.fill();
    ctx.strokeStyle = "rgba(206, 184, 116, .37)";
    ctx.lineWidth = 1;
    ctx.stroke();

    for (let i = 0; i < 76; i += 1) {
      const x = tablet.x + 12 + ((i * 149 + 31) % (tablet.width - 24));
      const y = tablet.y + 11 + ((i * 83 + 17) % (tablet.height - 22));
      const length = 2 + (i % 5);
      ctx.strokeStyle = i % 2 === 0 ? "rgba(229, 215, 174, .12)" : "rgba(13, 22, 16, .15)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + length, y + (i % 3) - 1);
      ctx.stroke();
    }

    [[96, 105], [558, 105], [96, 548], [558, 548]].forEach(([x, y]) => {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#b9a16a";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = "#364536";
      ctx.fill();
    });

    ctx.strokeStyle = "rgba(213, 192, 132, .38)";
    ctx.beginPath();
    ctx.moveTo(tablet.x + 27, tablet.y + 21);
    ctx.lineTo(tablet.x + tablet.width - 27, tablet.y + 21);
    ctx.moveTo(tablet.x + 27, tablet.y + tablet.height - 21);
    ctx.lineTo(tablet.x + tablet.width - 27, tablet.y + tablet.height - 21);
    ctx.stroke();
  }

  function drawTabletRails() {
    const railTop = BOARD.y + 15;
    const railBottom = BOARD.y + BOARD.cell * SIZE - 15;
    const railLeft = BOARD.x + 10;
    const railRight = BOARD.x + BOARD.cell * SIZE - 10;

    for (let col = 0; col < SIZE; col += 1) {
      const x = BOARD.x + col * BOARD.cell + BOARD.cell / 2;
      const rod = ctx.createLinearGradient(x - 7, 0, x + 7, 0);
      rod.addColorStop(0, "#1c2a22");
      rod.addColorStop(.35, "#91a176");
      rod.addColorStop(.52, "#d0bd7e");
      rod.addColorStop(.72, "#637b5d");
      rod.addColorStop(1, "#1a2921");
      roundedRectPath(x - 6, railTop, 12, railBottom - railTop, 6);
      ctx.fillStyle = "rgba(9, 15, 11, .7)";
      ctx.fill();
      roundedRectPath(x - 3.5, railTop + 3, 7, railBottom - railTop - 6, 3.5);
      ctx.fillStyle = rod;
      ctx.fill();
      ctx.strokeStyle = "rgba(220, 207, 151, .38)";
      ctx.lineWidth = 1;
      ctx.stroke();

      [railTop + 4, railBottom - 4].forEach((y) => {
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#8c805f";
        ctx.fill();
        ctx.strokeStyle = "rgba(235, 213, 151, .62)";
        ctx.stroke();
      });
    }

    for (let row = 0; row < SIZE; row += 1) {
      const y = BOARD.y + row * BOARD.cell + BOARD.cell / 2;
      const rail = ctx.createLinearGradient(0, y - 7, 0, y + 7);
      rail.addColorStop(0, "#c2b588");
      rail.addColorStop(.28, "#6c6d55");
      rail.addColorStop(.62, "#aaa17a");
      rail.addColorStop(1, "#393f32");
      roundedRectPath(railLeft, y - 7, railRight - railLeft, 14, 7);
      ctx.fillStyle = "rgba(8, 14, 10, .7)";
      ctx.fill();
      roundedRectPath(railLeft, y - 4, railRight - railLeft, 8, 4);
      ctx.fillStyle = rail;
      ctx.fill();
      ctx.strokeStyle = "rgba(228, 213, 169, .6)";
      ctx.lineWidth = 1;
      ctx.stroke();

      [railLeft, railRight].forEach((x) => {
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#a79565";
        ctx.fill();
        ctx.strokeStyle = "rgba(238, 218, 164, .72)";
        ctx.stroke();
      });
    }
  }

  function drawTotals() {
    const totals = sums();
    updateColumnTotals(totals.columns);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "10px 'Courier New', monospace";
    for (let col = 0; col < SIZE; col += 1) {
      const x = BOARD.x + col * BOARD.cell + BOARD.cell / 2;
      const total = totals.columns[col];
      ctx.fillStyle = total === TARGET ? "#a5c5a1" : "#9b7669";
      ctx.fillText(String(total), x, BOARD.y - 30);
      ctx.fillStyle = "rgba(174, 193, 165, .35)";
      ctx.fillText("↓", x, BOARD.y - 13);
    }
    for (let row = 0; row < SIZE; row += 1) {
      const y = BOARD.y + row * BOARD.cell + BOARD.cell / 2;
      const total = totals.rows[row];
      ctx.textAlign = "right";
      ctx.fillStyle = total === TARGET ? "#a5c5a1" : "#9b7669";
      ctx.fillText(`${total}  ›`, BOARD.x - 20, y);
    }
  }

  function drawBoard() {
    drawTabletRails();
    drawStableBridges();
    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const isAnimating = movementAnimation && movementAnimation.blockedCells.some(
          ([blockedRow, blockedCol]) => blockedRow === row && blockedCol === col
        );
        const isDragging = drag && drag.from[0] === row && drag.from[1] === col;
        if (isAnimating || isDragging) continue;

        const x = BOARD.x + col * BOARD.cell + BOARD.cell / 2;
        const y = BOARD.y + row * BOARD.cell + BOARD.cell / 2;
        const isSelected = selected && selected[0] === row && selected[1] === col;
        drawBead(
          x,
          y,
          Boolean(isSelected),
          board[row][col],
          isCellPaired([row, col]),
          hazards[row][col]
        );
      }
    }

    if (movementAnimation) {
      movementAnimation.beads.forEach((bead) => {
        const x = bead.from.x + (bead.to.x - bead.from.x) * movementAnimation.progress;
        const y = bead.from.y + (bead.to.y - bead.from.y) * movementAnimation.progress;
        drawBead(x, y, true, bead.value, false, bead.hazard);
      });
    }

    if (drag) {
      if (drag.valid && drag.target) {
        const [targetRow, targetCol] = drag.target;
        const targetX = BOARD.x + targetCol * BOARD.cell + BOARD.cell / 2;
        const targetY = BOARD.y + targetRow * BOARD.cell + BOARD.cell / 2;
        ctx.beginPath();
        ctx.arc(targetX, targetY, 37, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(233, 211, 139, .82)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      drawBead(
        drag.x,
        drag.y,
        true,
        board[drag.from[0]][drag.from[1]],
        isCellPaired(drag.from),
        hazards[drag.from[0]][drag.from[1]]
      );
    }
  }

  function drawStableBridges() {
    stablePairs.forEach((pair) => {
      const start = drag && drag.from[0] === pair.first[0] && drag.from[1] === pair.first[1]
        ? { x: drag.x, y: drag.y }
        : cellCenter(pair.first);
      const end = drag && drag.from[0] === pair.second[0] && drag.from[1] === pair.second[1]
        ? { x: drag.x, y: drag.y }
        : cellCenter(pair.second);
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy) || 1;
      const control = {
        x: (start.x + end.x) / 2 - (dy / length) * 28,
        y: (start.y + end.y) / 2 + (dx / length) * 28
      };

      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.quadraticCurveTo(control.x, control.y, end.x, end.y);
      ctx.strokeStyle = "rgba(151, 209, 146, .28)";
      ctx.lineWidth = 10;
      ctx.shadowColor = "rgba(149, 220, 147, .72)";
      ctx.shadowBlur = 16;
      ctx.stroke();
      ctx.shadowBlur = 0;
      const bridge = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
      bridge.addColorStop(0, "#9ed5a0");
      bridge.addColorStop(.5, "#e0ce8b");
      bridge.addColorStop(1, "#c791a1");
      ctx.strokeStyle = bridge;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.save();
      ctx.translate(control.x, control.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#d9d092";
      ctx.shadowColor = "rgba(173, 220, 152, .75)";
      ctx.shadowBlur = 10;
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
      ctx.shadowBlur = 0;
    });
  }

  function drawBead(x, y, isSelected, value, isPaired, hazard) {
    const magnitude = Math.abs(value);
    const positive = value > 0;
    const radius = 25 + magnitude * 1.25;
    const colors = positive ? positiveColors : negativeColors;
    const bead = ctx.createRadialGradient(x - 9, y - 11, 2, x, y, radius);
    bead.addColorStop(0, positive ? "#e0e0b0" : "#dfb4bd");
    bead.addColorStop(.28, colors[magnitude - 1]);
    bead.addColorStop(.72, positive ? "#52795b" : "#573c55");
    bead.addColorStop(1, positive ? "#203d30" : "#2d2534");
    if (positive) {
      ctx.beginPath();
      ctx.ellipse(x, y, radius + 1, radius * .88, 0, 0, Math.PI * 2);
    } else {
      const half = radius * .82;
      roundedRectPath(x - half, y - half, half * 2, half * 2, 8);
    }
    ctx.fillStyle = bead;
    ctx.shadowColor = isSelected
      ? "rgba(239, 218, 147, .82)"
      : isPaired ? "rgba(164, 221, 150, .68)"
        : positive ? "rgba(0, 0, 0, .5)" : "rgba(18, 8, 24, .65)";
    ctx.shadowBlur = isSelected ? 22 : isPaired ? 17 : 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = isSelected
      ? "rgba(242, 222, 151, .98)"
      : isPaired ? "rgba(195, 223, 148, .98)"
        : positive ? "rgba(211, 205, 154, .72)" : "rgba(219, 158, 177, .84)";
    ctx.lineWidth = isSelected || isPaired ? 2 : 1;
    ctx.stroke();

    if (positive) {
      ctx.beginPath();
      ctx.ellipse(x, y, radius * .72, radius * .25, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(215, 197, 128, .65)";
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y, radius * .61, radius * .16, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(24, 53, 38, .72)";
      ctx.stroke();
    } else {
      const half = radius * .62;
      roundedRectPath(x - half, y - half, half * 2, half * 2, 4);
      ctx.strokeStyle = "rgba(235, 183, 197, .54)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - half + 4, y - half + 4);
      ctx.lineTo(x - half + 10, y - half + 4);
      ctx.moveTo(x + half - 10, y + half - 4);
      ctx.lineTo(x + half - 4, y + half - 4);
      ctx.strokeStyle = "rgba(243, 208, 213, .78)";
      ctx.stroke();
    }

    ctx.fillStyle = positive ? "rgba(20, 38, 26, .9)" : "rgba(255, 229, 232, .94)";
    ctx.font = "16px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${positive ? "+" : "−"}${magnitude}`, x, y + 1);
    ctx.fillStyle = positive ? "rgba(240, 228, 172, .82)" : "rgba(255, 216, 226, .9)";
    ctx.fillRect(x - 1, y - radius * .56, 2, 4);
    if (isPaired) {
      ctx.beginPath();
      ctx.arc(x + radius * .62, y - radius * .5, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#e7d48e";
      ctx.fill();
    }
    if (hazard) drawHazardCracks(x, y, radius, hazard);
  }

  function drawHazardCracks(x, y, radius, hazard) {
    if (hazard.state === HAZARD_STATE.STABLE) {
      ctx.beginPath();
      ctx.moveTo(x + radius * .5, y - radius * .8);
      ctx.lineTo(x + radius * .79, y - radius * .29);
      ctx.lineTo(x + radius * .21, y - radius * .29);
      ctx.closePath();
      ctx.fillStyle = "#d8b274";
      ctx.fill();
      ctx.fillStyle = "#3e2d2b";
      ctx.font = "bold 8px 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("!", x + radius * .5, y - radius * .47);
      return;
    }

    const cracks = [
      [[-12, -18], [-3, -10], [-10, -2], [-2, 5], [-7, 17]],
      [[7, -17], [1, -8], [10, -1], [4, 7], [12, 16]],
      [[-3, -10], [4, -13], [9, -18]],
      [[4, 7], [-2, 11], [1, 17]]
    ];
    const crackCount = hazard.state === HAZARD_STATE.CRACKING ? 1 :
      hazard.state === HAZARD_STATE.CRITICAL ? 3 : cracks.length;
    ctx.save();
    ctx.strokeStyle = hazard.state === HAZARD_STATE.CRACKING
      ? "rgba(240, 205, 154, .94)"
      : hazard.state === HAZARD_STATE.CRITICAL
        ? "rgba(244, 157, 117, .98)"
        : "rgba(249, 124, 109, 1)";
    ctx.lineWidth = hazard.state === HAZARD_STATE.BROKEN ? 2 : 1.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let index = 0; index < crackCount; index += 1) {
      drawCrackPath(x, y, cracks[index], hazardVisualProgress);
    }
    if (hazard.state === HAZARD_STATE.BROKEN) {
      ctx.fillStyle = "rgba(20, 15, 20, .58)";
      ctx.beginPath();
      ctx.moveTo(x - radius * .74, y - radius * .35);
      ctx.lineTo(x - radius * .18, y - radius * .55);
      ctx.lineTo(x + radius * .25, y - radius * .1);
      ctx.lineTo(x + radius * .72, y + radius * .02);
      ctx.lineTo(x + radius * .3, y + radius * .28);
      ctx.lineTo(x - radius * .24, y + radius * .13);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCrackPath(x, y, points, progress) {
    let remaining = progress * (points.length - 1);
    if (remaining <= 0) return;
    ctx.beginPath();
    ctx.moveTo(x + points[0][0], y + points[0][1]);
    for (let index = 0; index < points.length - 1 && remaining > 0; index += 1) {
      const start = points[index];
      const end = points[index + 1];
      const segmentProgress = Math.min(1, remaining);
      ctx.lineTo(
        x + start[0] + (end[0] - start[0]) * segmentProgress,
        y + start[1] + (end[1] - start[1]) * segmentProgress
      );
      remaining -= 1;
    }
    ctx.stroke();
  }

  function draw() {
    drawBackground();
    drawTabletBase();
    drawTotals();
    drawBoard();
  }

  function pointerToPoint(event) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * (canvas.width / bounds.width),
      y: (event.clientY - bounds.top) * (canvas.height / bounds.height)
    };
  }

  function cellAtPoint(x, y) {
    const col = Math.floor((x - BOARD.x) / BOARD.cell);
    const row = Math.floor((y - BOARD.y) / BOARD.cell);
    if (row < 0 || row >= SIZE || col < 0 || col >= SIZE) return null;
    return [row, col];
  }

  function nearestCell(x, y) {
    const col = Math.round((x - BOARD.x - BOARD.cell / 2) / BOARD.cell);
    const row = Math.round((y - BOARD.y - BOARD.cell / 2) / BOARD.cell);
    if (row < 0 || row >= SIZE || col < 0 || col >= SIZE) return null;
    return [row, col];
  }

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function updateDrag(event) {
    const point = pointerToPoint(event);
    const deltaX = point.x - drag.startX;
    const deltaY = point.y - drag.startY;
    const crossedThreshold = !drag.moved && Math.hypot(deltaX, deltaY) >= 7;
    if (crossedThreshold) {
      drag.moved = true;
      drag.axis = Math.abs(deltaX) >= Math.abs(deltaY) ? "row" : "column";
      selected = null;
      updateStatus("Slide along a rail or rod, then release to place the bead.");
    }

    const minX = BOARD.x + BOARD.cell / 2;
    const maxX = BOARD.x + (SIZE - .5) * BOARD.cell;
    const minY = BOARD.y + BOARD.cell / 2;
    const maxY = BOARD.y + (SIZE - .5) * BOARD.cell;
    if (drag.axis === "row") {
      drag.x = clamp(point.x - drag.offsetX, minX, maxX);
      drag.y = BOARD.y + drag.from[0] * BOARD.cell + BOARD.cell / 2;
    } else if (drag.axis === "column") {
      drag.x = BOARD.x + drag.from[1] * BOARD.cell + BOARD.cell / 2;
      drag.y = clamp(point.y - drag.offsetY, minY, maxY);
    } else {
      drag.x = clamp(point.x - drag.offsetX, minX, maxX);
      drag.y = clamp(point.y - drag.offsetY, minY, maxY);
    }

    drag.target = drag.moved ? nearestCell(drag.x, drag.y) : drag.from;
    drag.valid = Boolean(
      drag.target &&
      ((drag.axis === "row" && drag.target[0] === drag.from[0]) ||
        (drag.axis === "column" && drag.target[1] === drag.from[1])) &&
      (drag.target[0] !== drag.from[0] || drag.target[1] !== drag.from[1])
    );
    draw();
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (gameState !== GAME_STATE.PLAYING || movementAnimation || drag || event.button !== 0) return;
    const point = pointerToPoint(event);
    const cell = cellAtPoint(point.x, point.y);
    if (!cell) return;
    const center = cellCenter(cell);
    const hitX = (point.x - center.x) / 44;
    const hitY = (point.y - center.y) / 40;
    if (hitX * hitX + hitY * hitY > 1) return;
    event.preventDefault();
    if (pairMode) {
      chooseCell(cell[0], cell[1]);
      return;
    }
    drag = {
      pointerId: event.pointerId,
      from: cell,
      startX: point.x,
      startY: point.y,
      offsetX: point.x - center.x,
      offsetY: point.y - center.y,
      x: center.x,
      y: center.y,
      target: cell,
      axis: null,
      moved: false,
      valid: false
    };
    canvas.style.cursor = "grabbing";
    canvas.setPointerCapture(event.pointerId);
    draw();
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    updateDrag(event);
  });

  canvas.addEventListener("pointerup", (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    updateDrag(event);
    const completedDrag = drag;
    drag = null;
    canvas.style.cursor = "grab";
    if (!completedDrag.moved) {
      chooseCell(completedDrag.from[0], completedDrag.from[1]);
    } else if (completedDrag.valid) {
      applyMove(completedDrag.from, completedDrag.target, {
        x: completedDrag.x,
        y: completedDrag.y
      });
    } else {
      selected = null;
      updateStatus("Slide at least one place along the same rod or rail.");
      animateMovement([{
        value: board[completedDrag.from[0]][completedDrag.from[1]],
        hazard: hazards[completedDrag.from[0]][completedDrag.from[1]],
        from: { x: completedDrag.x, y: completedDrag.y },
        to: cellCenter(completedDrag.from)
      }], [completedDrag.from]);
    }
  });

  function cancelDrag(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const canceledDrag = drag;
    drag = null;
    canvas.style.cursor = "grab";
    animateMovement([{
      value: board[canceledDrag.from[0]][canceledDrag.from[1]],
      hazard: hazards[canceledDrag.from[0]][canceledDrag.from[1]],
      from: { x: canceledDrag.x, y: canceledDrag.y },
      to: cellCenter(canceledDrag.from)
    }], [canceledDrag.from]);
  }

  canvas.addEventListener("pointercancel", cancelDrag);
  canvas.addEventListener("lostpointercapture", cancelDrag);
  startButton.addEventListener("click", () => startGame(false));
  advancedStartButton.addEventListener("click", () => startGame(true));
  pairModeButton.addEventListener("click", togglePairMode);
  pauseButton.addEventListener("click", pauseGame);
  resumeButton.addEventListener("click", resumeGame);
  restartButton.addEventListener("click", restartGame);

  board = makeSolvedBoard();
  hazards = board.map((row) => row.map(() => null));
  transitionTo(GAME_STATE.START);
})();
