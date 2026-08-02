(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const boardElement = $("#board");
  const numberPad = $("#numberPad");
  const loadingElement = $("#boardLoading");
  const winDialog = $("#winDialog");
  const fireworksCanvas = $("#fireworksCanvas");
  const fireworksContext = fireworksCanvas.getContext("2d");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const labels = {
    easy: { name: "简单", caption: "适合轻松热身" },
    medium: { name: "中等", caption: "需要一点推理" },
    hard: { name: "困难", caption: "留给专注时刻" }
  };

  const targets = {
    4: { easy: 10, medium: 8, hard: 6 },
    6: { easy: 23, medium: 18, hard: 14 },
    9: { easy: 43, medium: 35, hard: 29 }
  };

  const sizeOptions = {
    4: { name: "四宫格", caption: "轻巧 4 × 4", boxRows: 2, boxColumns: 2 },
    6: { name: "六宫格", caption: "进阶 6 × 6", boxRows: 2, boxColumns: 3 },
    9: { name: "九宫格", caption: "经典 9 × 9", boxRows: 3, boxColumns: 3 }
  };

  const savedSize = Number(localStorage.getItem("sudoku-size"));
  const savedDifficulty = localStorage.getItem("sudoku-difficulty");

  const state = {
    size: sizeOptions[savedSize] ? savedSize : 9,
    difficulty: labels[savedDifficulty] ? savedDifficulty : "easy",
    puzzle: [],
    solution: [],
    values: [],
    selected: -1,
    history: [],
    mistakes: 0,
    hintsLeft: 3,
    seconds: 0,
    timerId: null,
    complete: false,
    generating: false
  };

  const celebration = {
    particles: [],
    frameId: null,
    burstTimers: [],
    dialogTimer: null,
    endAt: 0
  };

  const fireworkColors = ["#647564", "#a75948", "#c4964a", "#788873", "#d6aa68"];

  function resizeFireworksCanvas() {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    fireworksCanvas.width = Math.round(window.innerWidth * pixelRatio);
    fireworksCanvas.height = Math.round(window.innerHeight * pixelRatio);
    fireworksContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

  function addFirework(relativeX, relativeY) {
    const centerX = window.innerWidth * relativeX;
    const centerY = window.innerHeight * relativeY;
    const color = fireworkColors[Math.floor(Math.random() * fireworkColors.length)];
    const particleCount = window.innerWidth < 600 ? 30 : 42;

    for (let index = 0; index < particleCount; index += 1) {
      const angle = (Math.PI * 2 * index) / particleCount + (Math.random() - .5) * .12;
      const speed = 3.2 + Math.random() * 5.6;
      celebration.particles.push({
        x: centerX,
        y: centerY,
        previousX: centerX,
        previousY: centerY,
        velocityX: Math.cos(angle) * speed,
        velocityY: Math.sin(angle) * speed,
        gravity: .045 + Math.random() * .025,
        drag: .982,
        alpha: .95,
        decay: .009 + Math.random() * .006,
        size: 1.2 + Math.random() * 1.7,
        color
      });
    }
  }

  function drawFireworks() {
    fireworksContext.clearRect(0, 0, window.innerWidth, window.innerHeight);
    fireworksContext.lineCap = "round";

    celebration.particles.forEach((particle) => {
      particle.previousX = particle.x;
      particle.previousY = particle.y;
      particle.velocityX *= particle.drag;
      particle.velocityY = particle.velocityY * particle.drag + particle.gravity;
      particle.x += particle.velocityX;
      particle.y += particle.velocityY;
      particle.alpha -= particle.decay;

      fireworksContext.globalAlpha = Math.max(particle.alpha, 0);
      fireworksContext.strokeStyle = particle.color;
      fireworksContext.lineWidth = particle.size;
      fireworksContext.beginPath();
      fireworksContext.moveTo(
        particle.x - particle.velocityX * 2.6,
        particle.y - particle.velocityY * 2.6
      );
      fireworksContext.lineTo(particle.x, particle.y);
      fireworksContext.stroke();
    });

    fireworksContext.globalAlpha = 1;
    celebration.particles = celebration.particles.filter((particle) => particle.alpha > .02);
    if (celebration.particles.length || performance.now() < celebration.endAt) {
      celebration.frameId = window.requestAnimationFrame(drawFireworks);
    } else {
      fireworksCanvas.classList.remove("active");
      celebration.frameId = null;
    }
  }

  function stopFireworks() {
    celebration.burstTimers.forEach((timer) => clearTimeout(timer));
    celebration.burstTimers = [];
    clearTimeout(celebration.dialogTimer);
    if (celebration.frameId) window.cancelAnimationFrame(celebration.frameId);
    celebration.frameId = null;
    celebration.particles = [];
    fireworksContext.clearRect(0, 0, fireworksCanvas.width, fireworksCanvas.height);
    fireworksCanvas.classList.remove("active");
  }

  function launchFireworks() {
    if (reducedMotion.matches) return;
    stopFireworks();
    resizeFireworksCanvas();
    fireworksCanvas.classList.add("active");

    const bursts = [
      { delay: 0, x: .24, y: .28 },
      { delay: 230, x: .74, y: .22 },
      { delay: 470, x: .5, y: .38 },
      { delay: 720, x: .16, y: .53 },
      { delay: 870, x: .84, y: .47 }
    ];
    celebration.endAt = performance.now() + 2800;
    celebration.burstTimers = bursts.slice(1).map(({ delay, x, y }) => window.setTimeout(() => addFirework(x, y), delay));
    addFirework(bursts[0].x, bursts[0].y);
    celebration.frameId = window.requestAnimationFrame(drawFireworks);
  }

  function shuffle(items) {
    const copy = [...items];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [copy[index], copy[randomIndex]] = [copy[randomIndex], copy[index]];
    }
    return copy;
  }

  function createSolvedGrid(size) {
    const { boxRows, boxColumns } = sizeOptions[size];
    const pattern = (row, column) => (boxColumns * (row % boxRows) + Math.floor(row / boxRows) + column) % size;
    const rowGroups = shuffle(Array.from({ length: size / boxRows }, (_, index) => index));
    const rows = rowGroups.flatMap((group) => shuffle(Array.from({ length: boxRows }, (_, index) => group * boxRows + index)));
    const columnGroups = shuffle(Array.from({ length: size / boxColumns }, (_, index) => index));
    const columns = columnGroups.flatMap((group) => shuffle(Array.from({ length: boxColumns }, (_, index) => group * boxColumns + index)));
    const numbers = shuffle(Array.from({ length: size }, (_, index) => index + 1));
    return rows.flatMap((row) => columns.map((column) => numbers[pattern(row, column)]));
  }

  function candidatesFor(values, position, size) {
    const { boxRows, boxColumns } = sizeOptions[size];
    const row = Math.floor(position / size);
    const column = position % size;
    const used = new Set();

    for (let index = 0; index < size; index += 1) {
      used.add(values[row * size + index]);
      used.add(values[index * size + column]);
    }

    const startRow = Math.floor(row / boxRows) * boxRows;
    const startColumn = Math.floor(column / boxColumns) * boxColumns;
    for (let rowOffset = 0; rowOffset < boxRows; rowOffset += 1) {
      for (let columnOffset = 0; columnOffset < boxColumns; columnOffset += 1) {
        used.add(values[(startRow + rowOffset) * size + startColumn + columnOffset]);
      }
    }

    return Array.from({ length: size }, (_, index) => index + 1).filter((number) => !used.has(number));
  }

  function countSolutions(values, size, limit = 2) {
    let bestPosition = -1;
    let bestCandidates = null;

    for (let position = 0; position < values.length; position += 1) {
      if (values[position] !== 0) continue;
      const candidates = candidatesFor(values, position, size);
      if (candidates.length === 0) return 0;
      if (!bestCandidates || candidates.length < bestCandidates.length) {
        bestPosition = position;
        bestCandidates = candidates;
        if (candidates.length === 1) break;
      }
    }

    if (bestPosition === -1) return 1;

    let solutions = 0;
    for (const candidate of bestCandidates) {
      values[bestPosition] = candidate;
      solutions += countSolutions(values, size, limit - solutions);
      values[bestPosition] = 0;
      if (solutions >= limit) return solutions;
    }
    return solutions;
  }

  function carvePuzzle(solution, size, clueTarget) {
    const puzzle = [...solution];
    const positions = shuffle(Array.from({ length: size * size }, (_, index) => index));
    let clues = size * size;

    for (const position of positions) {
      if (clues <= clueTarget) break;
      const backup = puzzle[position];
      puzzle[position] = 0;
      if (countSolutions([...puzzle], size, 2) !== 1) {
        puzzle[position] = backup;
      } else {
        clues -= 1;
      }
    }
    return puzzle;
  }

  function buildPuzzle(size, difficulty) {
    const clueTarget = targets[size][difficulty];
    let best = null;
    let bestSolution = null;

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const solution = createSolvedGrid(size);
      const puzzle = carvePuzzle(solution, size, clueTarget);
      if (!best || puzzle.filter(Boolean).length < best.filter(Boolean).length) {
        best = puzzle;
        bestSolution = solution;
      }
      if (puzzle.filter(Boolean).length <= clueTarget) break;
    }
    return { puzzle: best, solution: bestSolution };
  }

  function formatTime(totalSeconds) {
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
  }

  function startTimer() {
    clearInterval(state.timerId);
    state.timerId = window.setInterval(() => {
      if (!state.complete && !state.generating) {
        state.seconds += 1;
        $("#timer").textContent = formatTime(state.seconds);
      }
    }, 1000);
  }

  function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 1800);
  }

  function updateLabels() {
    const roundText = `${sizeOptions[state.size].name} · ${labels[state.difficulty].name}`;
    $("#roundLabel").textContent = roundText;
    $("#roundLabelMobile").textContent = roundText;
    $("#sizeCaption").textContent = sizeOptions[state.size].caption;
    $("#difficultyCaption").textContent = labels[state.difficulty].caption;
    $("#resultMode").textContent = roundText;

    document.querySelectorAll("#sizeSelector button").forEach((button) => {
      button.classList.toggle("active", Number(button.dataset.size) === state.size);
    });
    document.querySelectorAll("#difficultySelector button").forEach((button) => {
      button.classList.toggle("active", button.dataset.difficulty === state.difficulty);
    });
  }

  function renderNumberPad() {
    numberPad.innerHTML = "";
    numberPad.style.setProperty("--size", state.size);
    for (let number = 1; number <= state.size; number += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "number-button";
      button.textContent = number;
      button.setAttribute("aria-label", `填写数字 ${number}`);
      button.addEventListener("click", () => placeNumber(number));
      numberPad.appendChild(button);
    }
    updateNumberPad();
  }

  function updateNumberPad() {
    const counts = Array(state.size + 1).fill(0);
    state.values.forEach((value) => { if (value) counts[value] += 1; });
    numberPad.querySelectorAll(".number-button").forEach((button, index) => {
      button.classList.toggle("complete", counts[index + 1] >= state.size);
    });
  }

  function cellClasses(position) {
    const row = Math.floor(position / state.size);
    const column = position % state.size;
    const { boxRows, boxColumns } = sizeOptions[state.size];
    const classes = ["cell"];
    if ((column + 1) % boxColumns === 0 && column !== state.size - 1) classes.push("block-right");
    if ((row + 1) % boxRows === 0 && row !== state.size - 1) classes.push("block-bottom");
    if (column === state.size - 1) classes.push("edge-right");
    if (row === state.size - 1) classes.push("edge-bottom");
    if (state.puzzle[position]) classes.push("given");
    return classes;
  }

  function renderBoard() {
    boardElement.innerHTML = "";
    boardElement.style.setProperty("--size", state.size);
    boardElement.dataset.size = state.size;

    state.values.forEach((value, position) => {
      const row = Math.floor(position / state.size);
      const column = position % state.size;
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = cellClasses(position).join(" ");
      cell.dataset.position = position;
      cell.textContent = value || "";
      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-label", `第 ${row + 1} 行，第 ${column + 1} 列${value ? `，数字 ${value}` : "，空格"}`);
      cell.addEventListener("click", () => selectCell(position));
      boardElement.appendChild(cell);
    });
    refreshHighlights();
  }

  function refreshCells(changedPosition = -1) {
    boardElement.querySelectorAll(".cell").forEach((cell, position) => {
      const value = state.values[position];
      cell.textContent = value || "";
      cell.classList.toggle("wrong", Boolean(value && !state.puzzle[position] && value !== state.solution[position]));
      cell.classList.remove("just-filled");
      cell.setAttribute("aria-label", `第 ${Math.floor(position / state.size) + 1} 行，第 ${(position % state.size) + 1} 列${value ? `，数字 ${value}` : "，空格"}`);
    });
    if (changedPosition >= 0) {
      const changedCell = boardElement.children[changedPosition];
      changedCell.classList.add("just-filled");
    }
    refreshHighlights();
    updateNumberPad();
    updateStats();
  }

  function refreshHighlights() {
    const selected = state.selected;
    const selectedRow = Math.floor(selected / state.size);
    const selectedColumn = selected % state.size;
    const { boxRows, boxColumns } = sizeOptions[state.size];
    const selectedValue = selected >= 0 ? state.values[selected] : 0;

    boardElement.querySelectorAll(".cell").forEach((cell, position) => {
      const row = Math.floor(position / state.size);
      const column = position % state.size;
      const isPeer = selected >= 0 && (
        row === selectedRow ||
        column === selectedColumn ||
        (Math.floor(row / boxRows) === Math.floor(selectedRow / boxRows) && Math.floor(column / boxColumns) === Math.floor(selectedColumn / boxColumns))
      );
      cell.classList.toggle("selected", position === selected);
      cell.classList.toggle("peer", isPeer && position !== selected);
      cell.classList.toggle("same", Boolean(selectedValue && state.values[position] === selectedValue && position !== selected));
    });
  }

  function selectCell(position) {
    if (state.generating) return;
    state.selected = position;
    refreshHighlights();
  }

  function findFirstEditableEmpty() {
    return state.values.findIndex((value, position) => !value && !state.puzzle[position]);
  }

  function placeNumber(number) {
    if (state.complete || state.generating) return;
    if (state.selected < 0) state.selected = findFirstEditableEmpty();
    const position = state.selected;
    if (position < 0 || state.puzzle[position]) {
      showToast("请选择一个空白格");
      return;
    }

    const previous = state.values[position];
    if (previous === number) return;
    state.history.push({ position, previous, next: number });
    state.values[position] = number;
    if (number !== state.solution[position]) {
      state.mistakes += 1;
      showToast("这个数字不太合适，再想想");
    }
    refreshCells(position);
    checkCompletion();
  }

  function eraseSelected() {
    if (state.complete || state.selected < 0 || state.puzzle[state.selected] || !state.values[state.selected]) return;
    const position = state.selected;
    const previous = state.values[position];
    state.history.push({ position, previous, next: 0 });
    state.values[position] = 0;
    refreshCells(position);
  }

  function undo() {
    const action = state.history.pop();
    if (!action || state.complete) {
      showToast("暂时没有可以撤销的步骤");
      return;
    }
    state.values[action.position] = action.previous;
    state.selected = action.position;
    refreshCells(action.position);
  }

  function useHint() {
    if (state.complete) return;
    if (state.hintsLeft <= 0) {
      showToast("本局的提示已经用完了");
      return;
    }

    let position = state.selected;
    if (position < 0 || state.puzzle[position] || state.values[position] === state.solution[position]) {
      position = state.values.findIndex((value, index) => !state.puzzle[index] && value !== state.solution[index]);
    }
    if (position < 0) return;

    state.history.push({ position, previous: state.values[position], next: state.solution[position] });
    state.values[position] = state.solution[position];
    state.selected = position;
    state.hintsLeft -= 1;
    $("#hintCount").textContent = state.hintsLeft;
    refreshCells(position);
    checkCompletion();
  }

  function updateStats() {
    $("#mistakes").textContent = state.mistakes;
    const filled = state.values.filter(Boolean).length;
    $("#progress").textContent = `${Math.round((filled / (state.size * state.size)) * 100)}%`;
    $("#undoButton").disabled = state.history.length === 0;
    $("#hintButton").disabled = state.hintsLeft === 0;
  }

  function checkCompletion() {
    if (!state.values.every((value, index) => value === state.solution[index])) return;
    state.complete = true;
    clearInterval(state.timerId);
    $("#resultTime").textContent = `用时 ${formatTime(state.seconds)}`;
    $("#resultMistakes").textContent = `${state.mistakes} 次错误`;
    launchFireworks();
    celebration.dialogTimer = window.setTimeout(() => {
      if (state.complete && !winDialog.open) winDialog.showModal();
    }, reducedMotion.matches ? 250 : 1050);
  }

  function resetGame() {
    if (state.complete) return;
    state.values = [...state.puzzle];
    state.selected = findFirstEditableEmpty();
    state.history = [];
    state.mistakes = 0;
    state.hintsLeft = 3;
    state.seconds = 0;
    $("#timer").textContent = "00:00";
    $("#hintCount").textContent = "3";
    renderBoard();
    updateNumberPad();
    updateStats();
    showToast("棋盘已恢复到初始状态");
  }

  function newGame() {
    if (state.generating) return;
    state.generating = true;
    stopFireworks();
    loadingElement.classList.add("show");
    winDialog.close();
    updateLabels();

    window.setTimeout(() => {
      const generated = buildPuzzle(state.size, state.difficulty);
      state.puzzle = generated.puzzle;
      state.solution = generated.solution;
      state.values = [...generated.puzzle];
      state.selected = state.values.findIndex((value) => value === 0);
      state.history = [];
      state.mistakes = 0;
      state.hintsLeft = 3;
      state.seconds = 0;
      state.complete = false;
      state.generating = false;

      $("#timer").textContent = "00:00";
      $("#hintCount").textContent = "3";
      renderBoard();
      renderNumberPad();
      updateStats();
      loadingElement.classList.remove("show");
      startTimer();
    }, 80);
  }

  function changeSize(size) {
    if (state.size === size) return;
    state.size = size;
    localStorage.setItem("sudoku-size", String(size));
    if (state.generating) {
      updateLabels();
      return;
    }
    newGame();
  }

  function changeDifficulty(difficulty) {
    if (state.difficulty === difficulty) return;
    state.difficulty = difficulty;
    localStorage.setItem("sudoku-difficulty", difficulty);
    if (state.generating) {
      updateLabels();
      return;
    }
    newGame();
  }

  function moveSelection(rowDelta, columnDelta) {
    if (state.selected < 0) state.selected = 0;
    const row = Math.floor(state.selected / state.size);
    const column = state.selected % state.size;
    const nextRow = (row + rowDelta + state.size) % state.size;
    const nextColumn = (column + columnDelta + state.size) % state.size;
    selectCell(nextRow * state.size + nextColumn);
  }

  $("#sizeSelector").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-size]");
    if (button) changeSize(Number(button.dataset.size));
  });
  $("#difficultySelector").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-difficulty]");
    if (button) changeDifficulty(button.dataset.difficulty);
  });

  ["#newGameButton", "#newGameTop", "#nextGameButton"].forEach((selector) => $(selector).addEventListener("click", newGame));
  $("#resetButton").addEventListener("click", resetGame);
  $("#undoButton").addEventListener("click", undo);
  $("#eraseButton").addEventListener("click", eraseSelected);
  $("#hintButton").addEventListener("click", useHint);
  $("#closeDialogButton").addEventListener("click", () => winDialog.close());
  winDialog.addEventListener("click", (event) => {
    if (event.target === winDialog) winDialog.close();
  });

  document.addEventListener("keydown", (event) => {
    if (winDialog.open || state.generating) return;
    if (/^[1-9]$/.test(event.key)) {
      const number = Number(event.key);
      if (number <= state.size) placeNumber(number);
    } else if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") {
      event.preventDefault();
      eraseSelected();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undo();
    } else if (event.key === "ArrowUp") moveSelection(-1, 0);
    else if (event.key === "ArrowDown") moveSelection(1, 0);
    else if (event.key === "ArrowLeft") moveSelection(0, -1);
    else if (event.key === "ArrowRight") moveSelection(0, 1);
  });

  updateLabels();
  newGame();
})();
