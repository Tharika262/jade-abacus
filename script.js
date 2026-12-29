"use strict";

(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const movesLeft = document.getElementById("moves-left");
  const breathFill = document.getElementById("breath-fill");
  const message = document.getElementById("game-message");
  const restartButton = document.getElementById("restart-button");

  const SIZE = 4;
  const TARGET = 10;
  const MAX_MOVES = 18;
  const BOARD = { x: 104, y: 101, cell: 112 };
  const beadColors = ["#6e9a79", "#87aa83", "#a3b789", "#537e68"];

  let board = [];
  let selected = null;
  let moves = MAX_MOVES;
  let finished = false;

  function makeSolvedBoard() {
    return Array.from({ length: SIZE }, (_, row) =>
      Array.from({ length: SIZE }, (_, col) => ((row + col) % SIZE) + 1)
    );
  }

  function restart() {
    board = makeSolvedBoard();
    selected = null;
    moves = MAX_MOVES;
    finished = false;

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

    updateStatus("Select a bead, then an adjacent bead to shift them.");
    draw();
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

  function sums() {
    const rows = board.map((row) => row.reduce((total, value) => total + value, 0));
    const columns = Array.from({ length: SIZE }, (_, col) =>
      board.reduce((total, row) => total + row[col], 0)
    );
    return { rows, columns };
  }

  function isBalanced() {
    const totals = sums();
    return totals.rows.every((sum) => sum === TARGET) &&
      totals.columns.every((sum) => sum === TARGET);
  }

  function chooseCell(row, col) {
    if (finished) return;
    if (!selected) {
      selected = [row, col];
      updateStatus("Now choose a bead beside it. The ward is listening.");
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
      updateStatus("Only neighboring beads can cross. Choose its neighbor.");
      draw();
      return;
    }

    swap(selected, [row, col]);
    selected = null;
    moves -= 1;
    if (isBalanced()) {
      finished = true;
      updateStatus("The lines are quiet. For now, the thing below cannot count you.", "win");
    } else if (moves === 0) {
      finished = true;
      updateStatus("The count has found you. Reset the ward and try another path.", "loss");
    } else {
      updateStatus("The beads shift. Something shifts with them.");
    }
    draw();
  }

  function drawBackground() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const glow = ctx.createRadialGradient(380, 300, 30, 380, 300, 350);
    glow.addColorStop(0, "rgba(77, 117, 84, .13)");
    glow.addColorStop(1, "rgba(8, 14, 12, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 42; i += 1) {
      const x = (i * 197 + 31) % canvas.width;
      const y = (i * 113 + 17) % canvas.height;
      ctx.fillStyle = `rgba(185, 202, 166, ${0.08 + ((i * 7) % 4) * 0.025})`;
      ctx.fillRect(x, y, 1, 1);
    }

    ctx.strokeStyle = "rgba(178, 198, 169, .09)";
    ctx.lineWidth = 1;
    ctx.strokeRect(BOARD.x - 12, BOARD.y - 12, BOARD.cell * SIZE + 24, BOARD.cell * SIZE + 24);
    ctx.strokeStyle = "rgba(178, 198, 169, .045)";
    ctx.strokeRect(BOARD.x - 18, BOARD.y - 18, BOARD.cell * SIZE + 36, BOARD.cell * SIZE + 36);
  }

  function drawTotals() {
    const totals = sums();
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
    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const x = BOARD.x + col * BOARD.cell;
        const y = BOARD.y + row * BOARD.cell;
        const isSelected = selected && selected[0] === row && selected[1] === col;
        ctx.fillStyle = isSelected ? "rgba(122, 161, 121, .18)" : "rgba(18, 28, 24, .62)";
        ctx.fillRect(x + 3, y + 3, BOARD.cell - 6, BOARD.cell - 6);
        ctx.strokeStyle = isSelected ? "rgba(183, 219, 160, .76)" : "rgba(168, 194, 161, .13)";
        ctx.lineWidth = isSelected ? 2 : 1;
        ctx.strokeRect(x + 3.5, y + 3.5, BOARD.cell - 7, BOARD.cell - 7);

        const centerX = x + BOARD.cell / 2;
        const centerY = y + BOARD.cell / 2;
        const radius = 25 + board[row][col] * 1.25;
        const bead = ctx.createRadialGradient(centerX - 8, centerY - 9, 2, centerX, centerY, radius);
        bead.addColorStop(0, "#c2d0a0");
        bead.addColorStop(.28, beadColors[board[row][col] - 1]);
        bead.addColorStop(1, "#294c3a");
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.fillStyle = bead;
        ctx.shadowColor = isSelected ? "rgba(173, 221, 154, .58)" : "rgba(0, 0, 0, .5)";
        ctx.shadowBlur = isSelected ? 22 : 12;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(205, 220, 171, .42)";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = "rgba(18, 35, 25, .75)";
        ctx.font = "17px 'Courier New', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(board[row][col]), centerX, centerY + 1);
        ctx.fillStyle = "rgba(227, 233, 196, .45)";
        ctx.fillRect(centerX - 1, centerY - radius + 7, 2, 4);
      }
    }
  }

  function draw() {
    drawBackground();
    drawTotals();
    drawBoard();
  }

  function pointerToCell(event) {
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * (canvas.width / bounds.width);
    const y = (event.clientY - bounds.top) * (canvas.height / bounds.height);
    const col = Math.floor((x - BOARD.x) / BOARD.cell);
    const row = Math.floor((y - BOARD.y) / BOARD.cell);
    if (row < 0 || row >= SIZE || col < 0 || col >= SIZE) return null;
    return [row, col];
  }

  canvas.addEventListener("click", (event) => {
    const cell = pointerToCell(event);
    if (cell) chooseCell(cell[0], cell[1]);
  });
  restartButton.addEventListener("click", restart);

  restart();
})();
