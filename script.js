(() => {
  const MAX_TURN = 20;
  const START_CANDY = 3;
  const CRITICAL_RATE = 0.1;
  const THINK_DELAY_MS = 700;

  const FACES = ["🎃", "😏", "😈", "👁️", "😨"];

  // Small pixel-style SVGs encoded as data URIs for clearer graphics
  function svgDataUri(svg) {
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  const CPU_SVGS = [
    svgDataUri('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" fill="#ff9b33"/><rect x="12" y="30" width="72" height="40" fill="#fff7" rx="6"/></svg>'),
    svgDataUri('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" fill="#ff6f91"/><circle cx="48" cy="44" r="18" fill="#2b2b2b"/></svg>')
  ];

  const PLAYER_SVG = svgDataUri('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" fill="#f6f0c4"/><rect x="32" y="28" width="32" height="40" fill="#6b3" rx="6"/></svg>');

  const CANDY_SVG = svgDataUri('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><rect width="24" height="24" rx="4" fill="#ffde59"/><circle cx="8" cy="12" r="3" fill="#ff6b6b"/><circle cx="16" cy="12" r="3" fill="#9d4edd"/></svg>');

  const ICONS = {
    trick: svgDataUri('<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"><rect width="36" height="36" fill="#ff9100" rx="6"/><path d="M8 28 L28 8" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>'),
    treat: svgDataUri('<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"><rect width="36" height="36" fill="#9d4edd" rx="6"/><circle cx="18" cy="14" r="7" fill="#fff"/><rect x="16" y="21" width="4" height="8" fill="#fff"/></svg>'),
    show: svgDataUri('<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"><rect width="36" height="36" fill="#39ff14" rx="6"/><path d="M10 22 L18 12 L26 22" stroke="#000" stroke-width="2" fill="none"/></svg>'),
    hide: svgDataUri('<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"><rect width="36" height="36" fill="#66c2ff" rx="6"/><circle cx="18" cy="18" r="6" fill="#000"/></svg>')
  };

  const state = {
    turn: 1,
    phase: "attack",
    playerCandy: START_CANDY,
    cpuCandy: START_CANDY,
    chosenAttack: null,
    chosenGuard: null,
    lastPlayerAttack: null,
    lastPlayerGuard: null,
    isOver: false,
    attackBias: 0.72,
    defendBias: 0.72
  };

  const el = {
    cpuFace: document.getElementById("cpuFace"),
    cpuLives: document.getElementById("cpuLives"),
    playerLives: document.getElementById("playerLives"),
    result: document.getElementById("result"),
    burst: document.getElementById("burst"),
    choices: document.getElementById("choices"),
    runBtn: document.getElementById("runBtn"),
    final: document.getElementById("final"),
    finalIcon: document.getElementById("finalIcon"),
    restart: document.getElementById("restart")
  };
  el.stateLabel = document.getElementById('stateLabel');
  el.choicesHelp = document.getElementById('choicesHelp');
  el.overlay = document.getElementById('overlay');
  el.overlayStart = document.getElementById('overlayStart');

  function rand() {
    return Math.random();
  }

  function weighted(probability) {
    return rand() < probability;
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function clampCandy(value) {
    return Math.max(0, value);
  }

  function renderLives(target, count) {
    target.innerHTML = "";

    if (count <= 0) {
      // show skull as simple text fallback
      target.textContent = "☠️";
      return;
    }

    for (let i = 0; i < count; i += 1) {
      const img = document.createElement('img');
      img.className = 'life';
      img.src = CANDY_SVG;
      img.alt = 'candy';
      target.appendChild(img);
    }
  }

  function choiceMeta() {
    if (state.phase === "attack") {
      return [
        { key: "trick", icon: "🗡️", secondary: false },
        { key: "treat", icon: "🍭", secondary: false }
      ];
    }

    return [
      { key: "show", icon: "✋", secondary: true },
      { key: "hide", icon: "🙈", secondary: true }
    ];
  }

  function renderChoices() {
    const selected = state.phase === "attack" ? state.chosenAttack : state.chosenGuard;
    const list = choiceMeta();

    el.choices.innerHTML = "";

    list.forEach((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "choice" + (item.secondary ? " secondary" : "");
      button.dataset.value = item.key;
      const img = document.createElement('img');
      img.className = 'choice-icon';
      img.src = ICONS[item.key] || '';
      img.alt = item.key;
      button.appendChild(img);
      const label = document.createElement('span');
      label.className = 'choice-text';
      const LABEL_MAP = { trick: '攻撃', treat: '回復', show: '見せる', hide: '隠す' };
      label.textContent = LABEL_MAP[item.key] || item.key;
      button.appendChild(label);

      if (item.key === selected) {
        button.classList.add("active");
      }

      el.choices.appendChild(button);
    });
  }

  function setThinkingFace() {
    // pick a random CPU face SVG for variety
    const idx = Math.floor(rand() * CPU_SVGS.length);
    if (el.cpuFace) el.cpuFace.src = CPU_SVGS[idx];
  }

  function burst(icon) {
    el.burst.textContent = icon;
    el.burst.classList.add("show");
    setTimeout(() => el.burst.classList.remove("show"), 420);
  }

  function stadiumFlash() {
    const lights = document.getElementById('stadiumLights');
    if (!lights) return;
    lights.classList.add('active');
    setTimeout(() => lights.classList.remove('active'), 700);
  }

  function spawnConfetti(count) {
    const root = document.getElementById('arena') || document.body;
    for (let i = 0; i < count; i++) {
      const c = document.createElement('div');
      c.className = 'confetti';
      c.style.background = i % 2 ? '#ffcc66' : '#b78bff';
      c.style.left = (40 + Math.random() * 20) + '%';
      c.style.animationDuration = 800 + Math.floor(Math.random() * 600) + 'ms';
      root.appendChild(c);
      setTimeout(() => c.remove(), 1800);
    }
  }

  function syncRunButton() {
    if (state.isOver) {
      el.runBtn.disabled = true;
      return;
    }

    if (state.phase === "attack") {
      el.runBtn.textContent = "▶️";
      el.runBtn.disabled = !state.chosenAttack;
      return;
    }

    el.runBtn.textContent = "⏭️";
    el.runBtn.disabled = !state.chosenGuard;
  }

  function render() {
    renderLives(el.cpuLives, state.cpuCandy);
    renderLives(el.playerLives, state.playerCandy);
    renderChoices();
    syncRunButton();
    if (el.stateLabel) el.stateLabel.textContent = state.phase === 'attack' ? '今は攻撃です' : '今は守備です';
    if (el.choicesHelp) el.choicesHelp.textContent = state.phase === 'attack' ? 'カードを選んで ▶ を押してください' : '守備カードを選んで ⏭ を押してください';
  }

  function translateOutcome(sym) {
    if (!sym) return '';
    if (sym.indexOf('💀') >= 0) return '決着！';
    if (sym.indexOf('☠️') >= 0) return 'やられた…';
    if (sym.indexOf('🏆') >= 0) return '勝利！';
    if (sym.indexOf('🍬') >= 0) return 'キャンディ増加';
    if (sym.indexOf('🩸') >= 0) return '吸収';
    if (sym.indexOf('🧱') >= 0) return '失敗';
    if (sym.indexOf('🛡️') >= 0) return '防御成功';
    if (sym.indexOf('💥') >= 0) return '大ダメージ';
    return sym;
  }

  function highlightFirstChoice() {
    const first = document.querySelector('.choice');
    if (!first) return;
    first.classList.add('pulse');
  }

  function cpuChooseDefense() {
    if (!state.lastPlayerAttack) {
      return weighted(0.5) ? "show" : "hide";
    }

    if (state.lastPlayerAttack === "trick") {
      return weighted(state.defendBias) ? "show" : "hide";
    }

    return weighted(state.defendBias) ? "hide" : "show";
  }

  function cpuChooseAttack() {
    if (!state.lastPlayerGuard) {
      return weighted(0.5) ? "trick" : "treat";
    }

    if (state.lastPlayerGuard === "show") {
      return weighted(state.attackBias) ? "treat" : "trick";
    }

    return weighted(state.attackBias) ? "trick" : "treat";
  }

  function resolvePlayerAttack(playerAttack, cpuDefense) {
    if (playerAttack === "trick") {
      if (cpuDefense === "hide") {
        state.cpuCandy = 0;
        return { ended: true, result: "💀", fx: "💥" };
      }
      return { ended: false, result: "🧱", fx: "❌" };
    }

    if (cpuDefense === "show") {
      const critical = weighted(CRITICAL_RATE);
      const amount = critical ? 2 : 1;
      state.playerCandy += amount;
      state.cpuCandy = clampCandy(state.cpuCandy - amount);
      return { ended: false, result: critical ? "🍬🍬" : "🍬", fx: critical ? "✨" : "⬆️" };
    }

    return { ended: false, result: "💨", fx: "➖" };
  }

  function resolveCpuAttack(cpuAttack, playerDefense) {
    if (cpuAttack === "trick") {
      if (playerDefense === "hide") {
        state.playerCandy = 0;
        return { ended: true, result: "☠️", fx: "💥" };
      }
      return { ended: false, result: "🛡️", fx: "✅" };
    }

    if (playerDefense === "show") {
      const critical = weighted(CRITICAL_RATE);
      const amount = critical ? 2 : 1;
      state.cpuCandy += amount;
      state.playerCandy = clampCandy(state.playerCandy - amount);
      return { ended: false, result: critical ? "🩸🩸" : "🩸", fx: critical ? "⚡" : "⬇️" };
    }

    return { ended: false, result: "🌫️", fx: "➖" };
  }

  function finish(icon) {
    state.isOver = true;
    el.finalIcon.textContent = icon;
    el.final.classList.add("show");
    syncRunButton();
  }

  function evaluateByTurnLimit() {
    if (state.playerCandy > state.cpuCandy) {
      finish("🏆");
      return;
    }

    if (state.playerCandy < state.cpuCandy) {
      finish("💀");
      return;
    }

    finish("🤝");
  }

  async function runTurn() {
    if (state.isOver) {
      return;
    }

    el.runBtn.disabled = true;
    el.result.textContent = "考え中…";
    el.cpuFace.classList.add("shake");
    setThinkingFace();
    await wait(THINK_DELAY_MS);
    el.cpuFace.classList.remove("shake");

    if (state.phase === "attack") {
      if (!state.chosenAttack) {
        syncRunButton();
        return;
      }

      const playerAttack = state.chosenAttack;
      const cpuDefense = cpuChooseDefense();
      const outcome = resolvePlayerAttack(playerAttack, cpuDefense);

      el.result.textContent = translateOutcome(outcome.result);
      burst(outcome.fx);

      if (outcome.ended) {
        stadiumFlash();
        spawnConfetti(12);
        finish("🏆");
        renderLives(el.cpuLives, state.cpuCandy);
        return;
      }

      state.lastPlayerAttack = playerAttack;
      state.chosenAttack = null;
      state.phase = "defense";
      render();
      return;
    }

    if (!state.chosenGuard) {
      syncRunButton();
      return;
    }

    const playerGuard = state.chosenGuard;
    const cpuAttack = cpuChooseAttack();
    const outcome = resolveCpuAttack(cpuAttack, playerGuard);

    el.result.textContent = translateOutcome(outcome.result);
    burst(outcome.fx);

    if (outcome.ended) {
      stadiumFlash();
      spawnConfetti(8);
      finish("💀");
      renderLives(el.playerLives, state.playerCandy);
      return;
    }

    state.lastPlayerGuard = playerGuard;
    state.chosenGuard = null;
    state.phase = "attack";
    state.turn += 1;

    if (state.turn > MAX_TURN) {
      evaluateByTurnLimit();
      return;
    }

    render();
  }

  function start() {
    state.turn = 1;
    state.phase = "attack";
    state.playerCandy = START_CANDY;
    state.cpuCandy = START_CANDY;
    state.chosenAttack = null;
    state.chosenGuard = null;
    state.lastPlayerAttack = null;
    state.lastPlayerGuard = null;
    state.isOver = false;
    state.attackBias = 0.65 + rand() * 0.2;
    state.defendBias = 0.65 + rand() * 0.2;

    if (el.cpuFace) el.cpuFace.src = CPU_SVGS[0];
    if (document.getElementById('playerFace')) document.getElementById('playerFace').src = PLAYER_SVG;
    el.result.textContent = "⚔️";
    el.burst.textContent = "";
    el.burst.classList.remove("show");
    el.final.classList.remove("show");

    render();
  }

  el.choices.addEventListener("click", (event) => {
    if (state.isOver) {
      return;
    }

    const button = event.target.closest(".choice");
    if (!button) {
      return;
    }

    const value = button.dataset.value;

    if (state.phase === "attack") {
      state.chosenAttack = value;
    } else {
      state.chosenGuard = value;
    }

    renderChoices();
    syncRunButton();
    // remove hint pulse when user interacts
    document.querySelectorAll('.choice.pulse').forEach((c) => c.classList.remove('pulse'));
  });

  // Overlay start: hide overlay and hint first choice
  if (el.overlayStart) {
    el.overlayStart.addEventListener('click', () => {
      if (el.overlay && el.overlay.parentNode) el.overlay.parentNode.removeChild(el.overlay);
      // slight delay to ensure choices rendered
      setTimeout(() => highlightFirstChoice(), 120);
    });
  }

  el.runBtn.addEventListener("click", runTurn);
  el.restart.addEventListener("click", start);

  start();
  // show initial hint pulse for first-time users (overlay blocks interaction)
  setTimeout(() => { highlightFirstChoice(); }, 180);
})();
