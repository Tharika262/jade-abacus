"use strict";

(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const movesLeft = document.getElementById("moves-left");
  const breathFill = document.getElementById("breath-fill");
  const message = document.getElementById("game-message");
  const restartButton = document.getElementById("restart-button");
  const startButton = document.getElementById("start-button");
  const startPanel = document.getElementById("start-panel");
  const playPanel = document.getElementById("play-panel");
  const headerStatus = document.getElementById("header-status").querySelector("span");

  const SIZE = 4;
  const TARGET = 10;
  const MAX_MOVES = 18;
  const BOARD = { x: 88, y: 105, cell: 104 };
  const beadColors = ["#6e9a79", "#87aa83", "#a3b789", "#537e68"];

  let board = [];
  let selected = null;
  let moves = MAX_MOVES;
  let finished = false;
  let started = false;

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
    if (!started || finished) return;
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
    drawTerrace();
    drawStonePath();
    drawColumns();
    drawGardenTrees();
    drawJadeDecorations();
    drawPlants();

    for (let i = 0; i < 52; i += 1) {
      const x = (i * 197 + 31) % canvas.width;
      const y = (i * 113 + 17) % 210;
      ctx.fillStyle = `rgba(223, 215, 176, ${0.15 + ((i * 7) % 4) * 0.07})`;
      ctx.fillRect(x, y, 1, 1);
    }

    ctx.strokeStyle = "rgba(206, 184, 116, .2)";
    ctx.lineWidth = 1;
    ctx.strokeRect(BOARD.x - 12, BOARD.y - 12, BOARD.cell * SIZE + 24, BOARD.cell * SIZE + 24);
    ctx.strokeStyle = "rgba(206, 184, 116, .12)";
    ctx.strokeRect(BOARD.x - 18, BOARD.y - 18, BOARD.cell * SIZE + 36, BOARD.cell * SIZE + 36);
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
    const ground = ctx.createLinearGradient(0, 360, 0, canvas.height);
    ground.addColorStop(0, "#26382b");
    ground.addColorStop(.38, "#1c2a20");
    ground.addColorStop(1, "#111b15");
    ctx.fillStyle = ground;
    ctx.fillRect(0, 360, canvas.width, canvas.height - 360);

    ctx.fillStyle = "#344537";
    ctx.fillRect(566, 363, 194, 9);
    ctx.fillStyle = "#27372b";
    ctx.fillRect(577, 372, 183, 8);
    ctx.fillStyle = "#1e2d22";
    ctx.fillRect(588, 380, 172, 8);
    ctx.strokeStyle = "rgba(209, 185, 118, .44)";
    ctx.beginPath();
    ctx.moveTo(566, 363.5);
    ctx.lineTo(760, 363.5);
    ctx.moveTo(577, 372.5);
    ctx.lineTo(760, 372.5);
    ctx.stroke();

    ctx.strokeStyle = "rgba(183, 168, 122, .16)";
    ctx.lineWidth = 1;
    for (let y = 535; y < 570; y += 17) {
      ctx.beginPath();
      ctx.moveTo(0, y + .5);
      ctx.lineTo(canvas.width, y + .5);
      ctx.stroke();
      for (let x = ((y / 17) % 2) * 34; x < canvas.width; x += 68) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4, y + 17);
        ctx.stroke();
      }
    }
  }

  function drawStonePath() {
    ctx.beginPath();
    ctx.moveTo(570, 570);
    ctx.bezierCurveTo(610, 520, 579, 477, 606, 438);
    ctx.bezierCurveTo(620, 416, 626, 402, 629, 388);
    ctx.lineTo(680, 388);
    ctx.bezierCurveTo(675, 427, 657, 450, 653, 473);
    ctx.bezierCurveTo(644, 510, 702, 539, 741, 570);
    ctx.closePath();
    const stone = ctx.createLinearGradient(585, 410, 724, 555);
    stone.addColorStop(0, "#59604c");
    stone.addColorStop(.45, "#424b3d");
    stone.addColorStop(1, "#303a30");
    ctx.fillStyle = stone;
    ctx.fill();
    ctx.strokeStyle = "rgba(204, 185, 128, .34)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.strokeStyle = "rgba(206, 194, 153, .22)";
    ctx.lineWidth = 1;
    [
      [[602, 548], [682, 548]],
      [[594, 529], [672, 529]],
      [[589, 510], [661, 510]],
      [[590, 490], [657, 490]],
      [[597, 470], [652, 470]],
      [[602, 451], [652, 451]],
      [[614, 432], [655, 432]],
      [[621, 414], [661, 414]],
      [[625, 398], [672, 398]]
    ].forEach((edge) => {
      ctx.beginPath();
      ctx.moveTo(edge[0][0], edge[0][1]);
      ctx.lineTo(edge[1][0], edge[1][1]);
      ctx.stroke();
    });

    ctx.strokeStyle = "rgba(20, 29, 22, .42)";
    ctx.beginPath();
    ctx.moveTo(639, 408);
    ctx.lineTo(632, 421);
    ctx.lineTo(639, 427);
    ctx.moveTo(621, 479);
    ctx.lineTo(630, 485);
    ctx.lineTo(625, 496);
    ctx.stroke();
  }

  function drawColumns() {
    const positions = [
      { x: 526, y: 279, width: 29, height: 123 },
      { x: 723, y: 284, width: 31, height: 118 }
    ];
    positions.forEach(({ x, y, width, height }) => {
      const stone = ctx.createLinearGradient(x, y, x + width, y);
      stone.addColorStop(0, "#655f49");
      stone.addColorStop(.24, "#a0926c");
      stone.addColorStop(.56, "#766e53");
      stone.addColorStop(1, "#393d31");
      ctx.fillStyle = stone;
      ctx.fillRect(x + 5, y + 13, width - 10, height - 23);
      ctx.fillStyle = "#8f805c";
      ctx.fillRect(x, y + 8, width, 8);
      ctx.fillRect(x + 2, y + 3, width - 4, 5);
      ctx.fillRect(x - 3, y + height - 12, width + 6, 8);
      ctx.fillRect(x - 6, y + height - 4, width + 12, 5);
      ctx.strokeStyle = "rgba(224, 199, 132, .42)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 5.5, y + 13.5, width - 11, height - 24);
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 24);
      ctx.lineTo(x + width - 8, y + 24);
      ctx.moveTo(x + 8, y + height - 21);
      ctx.lineTo(x + width - 8, y + height - 21);
      ctx.stroke();
    });
  }

  function drawJadeDecorations() {
    [
      { x: 590, y: 414, radius: 11 },
      { x: 703, y: 438, radius: 9 }
    ].forEach(({ x, y, radius }) => {
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 44);
      glow.addColorStop(0, "rgba(116, 196, 128, .34)");
      glow.addColorStop(1, "rgba(116, 196, 128, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x - 44, y - 44, 88, 88);

      ctx.fillStyle = "#766b4d";
      ctx.fillRect(x - 10, y + radius + 5, 20, 13);
      ctx.fillRect(x - 14, y + radius + 18, 28, 5);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      const jade = ctx.createRadialGradient(x - 4, y - 5, 1, x, y, radius);
      jade.addColorStop(0, "#d0d5a1");
      jade.addColorStop(.4, "#78b17f");
      jade.addColorStop(1, "#28553d");
      ctx.fillStyle = jade;
      ctx.shadowColor = "rgba(130, 206, 137, .65)";
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(221, 202, 137, .72)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, radius + 4, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(204, 180, 110, .48)";
      ctx.stroke();
    });
  }

  function drawPlants() {
    const clusters = [
      { x: 25, y: 513, scale: .8 },
      { x: 567, y: 503, scale: .75 },
      { x: 752, y: 516, scale: 1 }
    ];
    clusters.forEach(({ x, y, scale }) => {
      ctx.strokeStyle = "rgba(114, 139, 86, .8)";
      ctx.lineWidth = 2;
      for (let stem = -1; stem <= 1; stem += 1) {
        const stemX = x + stem * 8 * scale;
        ctx.beginPath();
        ctx.moveTo(stemX, y);
        ctx.quadraticCurveTo(stemX - 7 * scale, y - 28 * scale, stemX + stem * 10 * scale, y - 52 * scale);
        ctx.stroke();
      }
      for (let leaf = 0; leaf < 7; leaf += 1) {
        const leafX = x + ((leaf % 3) - 1) * 12 * scale;
        const leafY = y - (12 + Math.floor(leaf / 3) * 15) * scale;
        ctx.save();
        ctx.translate(leafX, leafY);
        ctx.rotate((leaf % 2 ? 1 : -1) * .55);
        ctx.beginPath();
        ctx.ellipse(0, 0, 4 * scale, 10 * scale, 0, 0, Math.PI * 2);
        ctx.fillStyle = leaf % 2 ? "#52784d" : "#6f925b";
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "rgba(31, 51, 34, .9)";
      ctx.beginPath();
      ctx.ellipse(x, y + 1, 21 * scale, 6 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.strokeStyle = "rgba(91, 126, 78, .65)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i += 1) {
      const x = 570 + i * 6;
      ctx.beginPath();
      ctx.moveTo(x, 476);
      ctx.quadraticCurveTo(x - 10, 455 - i * 2, x - 5, 442 - i * 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x - 6, 451 - i * 3, 3, 8, -.5, 0, Math.PI * 2);
      ctx.fillStyle = "#5e824f";
      ctx.fill();
    }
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
        ctx.fillStyle = isSelected ? "rgba(129, 158, 103, .23)" : "rgba(17, 28, 21, .66)";
        ctx.fillRect(x + 3, y + 3, BOARD.cell - 6, BOARD.cell - 6);
        ctx.strokeStyle = isSelected ? "rgba(213, 194, 125, .92)" : "rgba(190, 171, 113, .24)";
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
  startButton.addEventListener("click", () => {
    started = true;
    startPanel.hidden = true;
    playPanel.hidden = false;
    restartButton.hidden = false;
    headerStatus.textContent = "WARD ACTIVE";
    canvas.classList.remove("is-preview");
    restart();
  });
  restartButton.addEventListener("click", restart);

  board = makeSolvedBoard();
  canvas.classList.add("is-preview");
  draw();
})();
