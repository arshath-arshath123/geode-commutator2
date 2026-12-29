(() => {
  "use strict";

  // --- Canvas & Rendering Context ---
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const viewport = {
    width: 0,
    height: 0,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
  };

  function initCanvasDimensions() {
    viewport.width = window.innerWidth;
    viewport.height = window.innerHeight;
    viewport.dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(viewport.width * viewport.dpr);
    canvas.height = Math.floor(viewport.height * viewport.dpr);
    canvas.style.width = `${viewport.width}px`;
    canvas.style.height = `${viewport.height}px`;

    ctx.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
  }

  window.addEventListener("resize", () => {
    initCanvasDimensions();
    if (typeof buildGeodeHollowEnvironment === "function") {
      buildGeodeHollowEnvironment();
    }
  });
  initCanvasDimensions();

  // --- Game State Machine ---
  const GAME_STATES = Object.freeze({
    MENU: "MENU",
    INSTRUCTIONS: "INSTRUCTIONS",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    WON: "WON",
    LOST: "LOST",
    EXITED: "EXITED",
  });

  // --- Custom Simulation State Variables ---
  const state = {
    current: GAME_STATES.MENU,
    level: 1,
    lossReason: "",
    elapsedTime: 0,
    tickCount: 0,
    resonance: 100,       // Core resonance (%)
    stability: 100,       // Chamber stability (%)
    fluxScore: 0,         // Accumulated commutator flux
    polarity: 1,          // +1 (Amethyst) or -1 (Citrine)
    player: {
      x: viewport.width / 2,
      y: viewport.height / 2,
      vx: 0,
      vy: 0,
      radius: 22,
      angle: 0,
      angularSpeed: 1.8,
      accel: 1100,
      damping: 0.9,
      pulseTimer: 0,
    },
    geodes: [],
    particles: [],
    arcs: [],
    arcTimer: 0,
    environment: {
      wallPoints: [],
      crystalClusters: [],
      ambientSpores: [],
      poolY: 0,
    },
    board: {
      cx: 0,
      cy: 0,
      width: 420,
      height: 240,
      nodes: [],
      pathways: [],
      rotors: [],
      poweredPaths: new Set(),
      currentParticles: [],
      currentSpawnTimer: 0,
      flowOffset: 0,
      targetPattern: {},
      patternIndex: 0,
      matchesCompleted: 0,
      refundCount: 0,
      movesRemaining: 8,
      maxMoves: 8,
      cycleHoldTime: 0,
      requiredCycleTime: 3.0,
      shardWarning: false,
      selectedNodeId: null,
      hoveredNodeId: null,
    },
  };

  // --- Input & Player Controls ---
  const input = {
    keys: new Set(),
    mouse: {
      x: viewport.width / 2,
      y: viewport.height / 2,
      down: false,
    },
  };

  function resetSimulation() {
    state.elapsedTime = 0;
    state.tickCount = 0;
    state.resonance = 100;
    state.stability = 100;
    state.fluxScore = 0;
    state.polarity = 1;

    state.player.x = viewport.width / 2;
    state.player.y = viewport.height / 2;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.angle = 0;
    state.player.pulseTimer = 0;

    state.geodes = state.level === 1 ? [] : spawnInitialGeodes(6);
    state.particles = [];
    state.arcs = [];
    state.arcTimer = 0;
    buildGeodeHollowEnvironment();
    buildCommutatorBoard();
  }

  function buildCommutatorBoard() {
    const cx = viewport.width / 2;
    const cy = viewport.height / 2;
    const bw = Math.min(460, viewport.width * 0.56);
    const bh = Math.min(250, viewport.height * 0.38);

    state.board.cx = cx;
    state.board.cy = cy;
    state.board.width = bw;
    state.board.height = bh;
    state.board.flowOffset = 0;

    const leftX = cx - bw * 0.42;
    const midLeftX = cx - bw * 0.16;
    const midRightX = cx + bw * 0.16;
    const rightX = cx + bw * 0.42;
    const topY = cy - bh * 0.28;
    const botY = cy + bh * 0.28;

    let nodes;
    let pathways;
    let rotors;

    if (state.level === 1) {
      // Level 1: Beginner-friendly board (1 source, 2 contact nodes, 1 output, 1 rotor)
      nodes = [
        { id: "in1", label: "IN-1", type: "input", x: leftX, y: cy, polarity: 1, active: true, cooldown: 0, glowPhase: 0 },
        { id: "q1", label: "Q1", type: "node", x: midLeftX, y: cy, polarity: 1, active: true, cooldown: 0, glowPhase: 0.5 },
        { id: "q2", label: "Q2", type: "node", x: midRightX, y: cy, polarity: 1, active: false, cooldown: 0, glowPhase: 1.5 },
        { id: "out1", label: "OUT-1", type: "output", x: rightX, y: cy, polarity: 1, active: false, cooldown: 0, glowPhase: 0.8 },
      ];
      pathways = [
        { from: "in1", to: "q1" },
        { from: "q1", to: "q2" },
        { from: "q2", to: "out1" },
      ];
      rotors = [
        {
          x: cx,
          y: cy - bh * 0.26,
          radius: 30,
          angle: 0,
          speed: 1.2,
          direction: 1,
          teeth: 8,
          style: "gear",
          pulsePhase: 0,
          linkedNodes: ["q1", "q2"],
          inSync: true,
        },
      ];
    } else {
      nodes = [
        { id: "in1", label: "IN-1", type: "input", x: leftX, y: topY, polarity: 1, active: true, cooldown: 0, glowPhase: 0 },
        { id: "in2", label: "IN-2", type: "input", x: leftX, y: botY, polarity: -1, active: true, cooldown: 0, glowPhase: 1 },
        { id: "q1", label: "Q1", type: "node", x: midLeftX, y: topY, polarity: 1, active: true, cooldown: 0, glowPhase: 0.5 },
        { id: "q2", label: "Q2", type: "node", x: midLeftX, y: botY, polarity: -1, active: false, cooldown: 0, glowPhase: 1.5 },
        { id: "q3", label: "Q3", type: "node", x: cx, y: topY - 14, polarity: 1, active: false, cooldown: 0, glowPhase: 2.0 },
        { id: "q4", label: "Q4", type: "node", x: cx, y: cy, polarity: 1, active: true, cooldown: 0, glowPhase: 2.2 },
        { id: "q5", label: "Q5", type: "node", x: cx, y: botY + 14, polarity: -1, active: false, cooldown: 0, glowPhase: 2.4 },
        { id: "q6", label: "Q6", type: "node", x: midRightX, y: topY, polarity: 1, active: true, cooldown: 0, glowPhase: 2.7 },
        { id: "q7", label: "Q7", type: "node", x: midRightX, y: botY, polarity: -1, active: false, cooldown: 0, glowPhase: 3.0 },
        { id: "out1", label: "OUT-1", type: "output", x: rightX, y: topY, polarity: 1, active: true, cooldown: 0, glowPhase: 0.8 },
        { id: "out2", label: "OUT-2", type: "output", x: rightX, y: botY, polarity: -1, active: true, cooldown: 0, glowPhase: 1.8 },
      ];
      pathways = [
        { from: "in1", to: "q1" },
        { from: "in2", to: "q2" },
        { from: "q1", to: "q3" },
        { from: "q1", to: "q4" },
        { from: "q2", to: "q4" },
        { from: "q2", to: "q5" },
        { from: "q3", to: "q6" },
        { from: "q4", to: "q6" },
        { from: "q4", to: "q7" },
        { from: "q5", to: "q7" },
        { from: "q6", to: "out1" },
        { from: "q7", to: "out2" },
      ];
      rotors = [
        {
          x: cx - bw * 0.28,
          y: cy - bh * 0.14,
          radius: 32,
          angle: 0,
          speed: 1.9,
          direction: 1,
          teeth: 8,
          style: "gear",
          pulsePhase: 0,
          linkedNodes: ["q1"],
          inSync: true,
        },
        {
          x: cx - bw * 0.28,
          y: cy + bh * 0.14,
          radius: 32,
          angle: 1.1,
          speed: 2.4,
          direction: -1,
          teeth: 8,
          style: "turbine",
          pulsePhase: 0.7,
          linkedNodes: ["q2"],
          inSync: true,
        },
        {
          x: cx,
          y: cy,
          radius: 44,
          angle: 0.4,
          speed: 2.6,
          direction: -1,
          teeth: 10,
          style: "commutator",
          pulsePhase: 1.2,
          linkedNodes: ["q3"],
          inSync: true,
        },
        {
          x: cx + bw * 0.28,
          y: cy,
          radius: 36,
          angle: 0.9,
          speed: 3.1,
          direction: 1,
          teeth: 6,
          style: "turbine",
          pulsePhase: 2.4,
          linkedNodes: ["q4", "q5"],
          inSync: true,
        },
      ];
    }

    state.board.nodes = nodes;
    state.board.pathways = pathways;
    state.board.rotors = rotors;
    state.board.currentParticles = [];
    state.board.currentSpawnTimer = 0;
    state.board.patternIndex = 0;
    state.board.matchesCompleted = 0;
    state.board.refundCount = 0;
    state.board.shardWarning = false;
    state.board.maxMoves = state.level >= 2 ? 6 : 8;
    state.board.movesRemaining = state.board.maxMoves;
    state.board.cycleHoldTime = 0;
    state.board.requiredCycleTime = state.level >= 2 ? 4.0 : 3.0;
    state.board.requiredMatches = state.level >= 2 ? 2 : 1;
    state.lossReason = "";
    setTargetPattern(0);
    updateCircuitState();
  }

  function buildGeodeHollowEnvironment() {
    const w = viewport.width;
    const h = viewport.height;
    state.environment.poolY = h * 0.72;

    // Rocky cave wall perimeter (organic jagged ring around viewport edges)
    const wallPoints = [];
    const steps = 44;
    for (let i = 0; i < steps; i++) {
      const t = (Math.PI * 2 * i) / steps;
      const rx = w * 0.48;
      const ry = h * 0.46;
      const jitter = 18 + Math.sin(i * 3.7) * 14 + Math.cos(i * 2.3) * 10;
      wallPoints.push({
        x: w / 2 + Math.cos(t) * (rx - jitter),
        y: h / 2 + Math.sin(t) * (ry - jitter * 0.8),
      });
    }
    state.environment.wallPoints = wallPoints;

    // Purple and blue crystal formations along the cave walls (more complex in Level 2+)
    const clusters = [];
    const clusterCount = state.level >= 2 ? 22 : 14;
    for (let i = 0; i < clusterCount; i++) {
      const idx = Math.floor((i / clusterCount) * wallPoints.length);
      const anchor = wallPoints[idx];
      const inwardAngle = Math.atan2(h / 2 - anchor.y, w / 2 - anchor.x);
      const isPurple = i % 2 === 0;
      const shards = [];
      const shardCount = (state.level >= 2 ? 4 : 3) + (i % 3);
      for (let s = 0; s < shardCount; s++) {
        shards.push({
          angleOffset: (s - (shardCount - 1) / 2) * 0.28 + (Math.random() - 0.5) * 0.1,
          length: 28 + Math.random() * 44,
          width: 8 + Math.random() * 8,
          phase: Math.random() * Math.PI * 2,
        });
      }
      clusters.push({
        x: anchor.x,
        y: anchor.y,
        angle: inwardAngle,
        palette: isPurple
          ? { base: "#581c87", mid: "#9333ea", tip: "#e9d5ff", glow: "rgba(168, 85, 247, 0.35)" }
          : { base: "#1e3a8a", mid: "#2563eb", tip: "#bae6fd", glow: "rgba(56, 189, 248, 0.35)" },
        shards,
      });
    }
    state.environment.crystalClusters = clusters;

    // Ambient luminescent spores
    const spores = [];
    for (let i = 0; i < 36; i++) {
      spores.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1 + Math.random() * 2,
        vy: -8 - Math.random() * 14,
        vx: (Math.random() - 0.5) * 10,
        phase: Math.random() * Math.PI * 2,
        color: i % 2 === 0 ? "#c084fc" : "#38bdf8",
      });
    }
    state.environment.ambientSpores = spores;
  }

  function spawnElectricalArc(x1, y1, x2, y2, color, life = 0.18) {
    const segments = 7;
    const points = [{ x: x1, y: y1 }];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const offset = (Math.random() - 0.5) * Math.min(34, len * 0.18);
      points.push({
        x: x1 + dx * t + nx * offset,
        y: y1 + dy * t + ny * offset,
      });
    }
    points.push({ x: x2, y: y2 });

    state.arcs.push({ points, color, life, maxLife: life });
  }

  function spawnInitialGeodes(count) {
    const nodes = [];
    const margin = 90;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const dist = Math.min(viewport.width, viewport.height) * 0.28;
      const bx = Math.max(margin, Math.min(viewport.width - margin, viewport.width / 2 + Math.cos(angle) * dist));
      const by = Math.max(margin, Math.min(viewport.height - margin, viewport.height / 2 + Math.sin(angle) * dist));
      const r = 16 + (i % 3) * 4;
      nodes.push({
        x: bx,
        y: by,
        baseX: bx,
        baseY: by,
        radius: r,
        dangerRadius: r + 14,
        orbitRadius: 28 + (i % 3) * 14,
        orbitSpeed: (0.9 + (i % 3) * 0.35) * (i % 2 === 0 ? 1 : -1),
        phase: angle,
        polarity: i % 2 === 0 ? 1 : -1,
        charge: 0.5,
        rotation: angle,
      });
    }
    return nodes;
  }

  function triggerCommutatorPulse() {
    state.polarity *= -1;
    state.player.pulseTimer = 0.25;
    state.player.angularSpeed = -state.player.angularSpeed;

    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14;
      const speed = 90 + Math.random() * 120;
      state.particles.push({
        x: state.player.x,
        y: state.player.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: 0.45,
        maxLife: 0.45,
        color: state.polarity > 0 ? "#c084fc" : "#fbbf24",
      });
    }
  }

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    input.keys.add(key);

    if (key === " " || key === "enter") {
      if (state.current === GAME_STATES.MENU) {
        resetSimulation();
        state.current = GAME_STATES.PLAYING;
      } else if (state.current === GAME_STATES.PLAYING && key === " ") {
        triggerCommutatorPulse();
      }
    } else if (key === "f") {
      if (state.current === GAME_STATES.PLAYING) {
        const sel = state.board.nodes.find((n) => n.id === state.board.selectedNodeId);
        if (sel) flipNode(sel);
        else flipNearestNode();
      }
    } else if (key === "tab") {
      e.preventDefault();
      if (state.current === GAME_STATES.PLAYING) {
        const qNodes = state.board.nodes.filter((n) => n.type === "node");
        if (qNodes.length) {
          const idx = qNodes.findIndex((n) => n.id === state.board.selectedNodeId);
          state.board.selectedNodeId = qNodes[(idx + 1) % qNodes.length].id;
        }
      }
    } else if (key >= "1" && key <= "7") {
      if (state.current === GAME_STATES.PLAYING) {
        const targetId = `q${key}`;
        if (state.board.nodes.some((n) => n.id === targetId)) {
          state.board.selectedNodeId = targetId;
        }
      }
    } else if (key === "p" || key === "escape") {
      if (state.current === GAME_STATES.PLAYING) {
        state.current = GAME_STATES.PAUSED;
      } else if (state.current === GAME_STATES.PAUSED) {
        state.current = GAME_STATES.PLAYING;
      }
    } else if (key === "r" && state.current !== GAME_STATES.MENU) {
      resetSimulation();
      state.current = GAME_STATES.PLAYING;
    }
  });

  window.addEventListener("keyup", (e) => {
    input.keys.delete(e.key.toLowerCase());
  });

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = e.clientX - rect.left;
    input.mouse.y = e.clientY - rect.top;
    const hovered = findNodeAt(input.mouse.x, input.mouse.y, 24);
    state.board.hoveredNodeId = hovered ? hovered.id : null;
  });

  canvas.addEventListener("mousedown", (e) => {
    input.mouse.down = true;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (state.current === GAME_STATES.MENU) {
      const cx = viewport.width / 2;
      const cy = viewport.height / 2;
      const playBtn = { x: cx - 90, y: cy + 10, w: 180, h: 40 };
      const instBtn = { x: cx - 90, y: cy + 60, w: 180, h: 40 };
      const exitBtn = { x: cx - 90, y: cy + 110, w: 180, h: 40 };

      if (mx >= playBtn.x && mx <= playBtn.x + playBtn.w && my >= playBtn.y && my <= playBtn.y + playBtn.h) {
        resetSimulation();
        state.current = GAME_STATES.PLAYING;
      } else if (mx >= instBtn.x && mx <= instBtn.x + instBtn.w && my >= instBtn.y && my <= instBtn.y + instBtn.h) {
        state.current = GAME_STATES.INSTRUCTIONS;
      } else if (mx >= exitBtn.x && mx <= exitBtn.x + exitBtn.w && my >= exitBtn.y && my <= exitBtn.y + exitBtn.h) {
        state.current = GAME_STATES.EXITED;
      }
    } else if (state.current === GAME_STATES.INSTRUCTIONS) {
      const cx = viewport.width / 2;
      const cy = viewport.height / 2;
      const backBtn = { x: cx - 75, y: cy + 110, w: 150, h: 38 };
      if (mx >= backBtn.x && mx <= backBtn.x + backBtn.w && my >= backBtn.y && my <= backBtn.y + backBtn.h) {
        state.current = GAME_STATES.MENU;
      }
    } else if (state.current === GAME_STATES.PAUSED) {
      const cx = viewport.width / 2;
      const cy = viewport.height / 2;
      const resumeBtn = { x: cx - 95, y: cy + 10, w: 190, h: 38 };
      const restartBtn = { x: cx - 95, y: cy + 56, w: 190, h: 38 };
      const resetLvlBtn = { x: cx - 95, y: cy + 102, w: 190, h: 38 };

      if (mx >= resumeBtn.x && mx <= resumeBtn.x + resumeBtn.w && my >= resumeBtn.y && my <= resumeBtn.y + resumeBtn.h) {
        state.current = GAME_STATES.PLAYING;
      } else if (mx >= restartBtn.x && mx <= restartBtn.x + restartBtn.w && my >= restartBtn.y && my <= restartBtn.y + restartBtn.h) {
        resetSimulation();
        state.current = GAME_STATES.PLAYING;
      } else if (mx >= resetLvlBtn.x && mx <= resetLvlBtn.x + resetLvlBtn.w && my >= resetLvlBtn.y && my <= resetLvlBtn.y + resetLvlBtn.h) {
        state.level = 1;
        resetSimulation();
        state.current = GAME_STATES.PLAYING;
      }
    } else if (state.current === GAME_STATES.EXITED) {
      state.level = 1;
      resetSimulation();
      state.current = GAME_STATES.MENU;
    } else if (state.current === GAME_STATES.WON || state.current === GAME_STATES.LOST) {
      const btnY = viewport.height / 2 + 54;
      const retryRect = { x: viewport.width / 2 - 145, y: btnY, w: 130, h: 40 };
      const nextRect = { x: viewport.width / 2 + 15, y: btnY, w: 130, h: 40 };
      if (mx >= retryRect.x && mx <= retryRect.x + retryRect.w && my >= retryRect.y && my <= retryRect.y + retryRect.h) {
        resetSimulation();
        state.current = GAME_STATES.PLAYING;
      } else if (
        state.current === GAME_STATES.WON &&
        mx >= nextRect.x &&
        mx <= nextRect.x + nextRect.w &&
        my >= nextRect.y &&
        my <= nextRect.y + nextRect.h
      ) {
        state.level = 2;
        resetSimulation();
        state.current = GAME_STATES.PLAYING;
      }
    } else if (state.current === GAME_STATES.PLAYING) {
      const clickedNode = findNodeAt(mx, my, 24);
      if (clickedNode) {
        state.board.selectedNodeId = clickedNode.id;
        flipNode(clickedNode);
      } else {
        triggerCommutatorPulse();
      }
    }
  });

  window.addEventListener("mouseup", () => {
    input.mouse.down = false;
  });

  function findNodeAt(x, y, hitRadius = 24) {
    for (const n of state.board.nodes) {
      if (n.type === "node" && Math.hypot(x - n.x, y - n.y) <= hitRadius) {
        return n;
      }
    }
    return null;
  }

  function flipNearestNode() {
    const p = state.player;
    let best = null;
    let bestDist = p.radius + 36;
    for (const n of state.board.nodes) {
      if (n.type !== "node") continue;
      const d = Math.hypot(p.x - n.x, p.y - n.y);
      if (d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    if (best) {
      flipNode(best);
    }
  }

  const LEVEL_1_PATTERNS = [
    { q1: true, q2: true },
  ];

  const TARGET_PATTERNS = [
    { q1: true, q2: false, q3: true, q4: true, q5: false, q6: true, q7: false },
    { q1: false, q2: true, q3: false, q4: true, q5: true, q6: false, q7: true },
    { q1: true, q2: true, q3: true, q4: false, q5: true, q6: true, q7: true },
  ];

  function setTargetPattern(index) {
    const list = state.level === 1 ? LEVEL_1_PATTERNS : TARGET_PATTERNS;
    state.board.patternIndex = index % list.length;
    state.board.targetPattern = { ...list[state.board.patternIndex] };
  }

  function checkExactPatternMatch() {
    const b = state.board;
    const target = b.targetPattern;
    if (!target) return false;

    for (const n of b.nodes) {
      if (n.type === "node" && n.active !== Boolean(target[n.id])) {
        return false;
      }
    }

    // Exact match achieved: reward player, refund moves, and advance to next pattern
    state.fluxScore += 250;
    state.resonance = Math.min(100, state.resonance + 20);
    b.matchesCompleted += 1;
    b.refundCount += 1;
    const refund = state.level >= 2 ? 2 : 3;
    b.movesRemaining = Math.min(b.maxMoves, b.movesRemaining + refund);

    for (let i = 0; i < 18; i++) {
      const a = (Math.PI * 2 * i) / 18;
      const speed = 110 + Math.random() * 110;
      state.particles.push({
        x: b.cx,
        y: b.cy,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: 0.55,
        maxLife: 0.55,
        color: "#34d399",
      });
    }

    setTargetPattern(b.patternIndex + 1);
    return true;
  }

  function flipNode(n) {
    if (!n || n.type !== "node" || n.cooldown > 0) return false;
    if (state.board.movesRemaining <= 0) return false;
    state.board.movesRemaining -= 1;
    n.cooldown = 0.25;
    n.active = !n.active;
    n.polarity = state.polarity;
    state.fluxScore += n.active ? 20 : 5;
    spawnElectricalArc(
      state.player.x,
      state.player.y,
      n.x,
      n.y,
      n.active ? (state.polarity > 0 ? "#c084fc" : "#38bdf8") : "#64748b",
      0.18
    );
    updateCircuitState();
    checkExactPatternMatch();
    return true;
  }

  function updateCircuitState() {
    const b = state.board;
    if (!b.nodes.length) return;
    const nodeMap = new Map(b.nodes.map((n) => [n.id, n]));

    // BFS from active inputs through active quartz nodes to determine powered outputs
    const powered = new Set();
    const poweredPaths = new Set();
    const queue = [];
    for (const n of b.nodes) {
      if (n.type === "input" && n.active) {
        powered.add(n.id);
        queue.push(n.id);
      }
    }

    while (queue.length > 0) {
      const curr = queue.shift();
      for (const path of b.pathways) {
        if (path.from === curr) {
          const nextNode = nodeMap.get(path.to);
          if (nextNode && (nextNode.type === "output" || nextNode.active)) {
            poweredPaths.add(`${path.from}->${path.to}`);
            if (!powered.has(nextNode.id)) {
              powered.add(nextNode.id);
              queue.push(nextNode.id);
            }
          }
        }
      }
    }

    b.poweredPaths = poweredPaths;
    for (const n of b.nodes) {
      if (n.type === "output") {
        n.active = powered.has(n.id);
      }
    }
  }

  function resolveCirclePushback(p, ox, oy, obstacleRadius, bounce = 0.35) {
    const dx = p.x - ox;
    const dy = p.y - oy;
    const dist = Math.hypot(dx, dy);
    const minDist = p.radius + obstacleRadius;

    if (dist > 0 && dist < minDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;
      p.x += nx * overlap;
      p.y += ny * overlap;

      const vn = p.vx * nx + p.vy * ny;
      if (vn < 0) {
        p.vx -= (1 + bounce) * vn * nx;
        p.vy -= (1 + bounce) * vn * ny;
      }
      return true;
    }
    return false;
  }

  function resolveCollisions(dt) {
    const p = state.player;

    // 1. Environmental cave wall boundary (elliptical hollow)
    const cx = viewport.width / 2;
    const cy = viewport.height / 2;
    const maxRx = viewport.width * 0.44 - p.radius;
    const maxRy = viewport.height * 0.42 - p.radius;
    const ex = (p.x - cx) / maxRx;
    const ey = (p.y - cy) / maxRy;
    const eDist = Math.hypot(ex, ey);
    if (eDist > 1) {
      p.x = cx + (ex / eDist) * maxRx;
      p.y = cy + (ey / eDist) * maxRy;
      p.vx *= 0.6;
      p.vy *= 0.6;
    }

    // 2. Environmental geode crystal obstacles (solid inner core)
    for (const g of state.geodes) {
      resolveCirclePushback(p, g.x, g.y, g.radius, 0.3);
    }

    // 3. Spinning rotor obstacles inside the commutator board
    for (const rotor of state.board.rotors) {
      if (resolveCirclePushback(p, rotor.x, rotor.y, rotor.radius * 0.65, 0.5)) {
        state.particles.push({
          x: p.x,
          y: p.y,
          vx: (Math.random() - 0.5) * 140,
          vy: (Math.random() - 0.5) * 140,
          life: 0.25,
          maxLife: 0.25,
          color: "#f87171",
        });
      }
    }

    // 4. Commutator board node contact detection (valid quartz nodes only)
    for (const n of state.board.nodes) {
      n.glowPhase += dt * 4;
      if (n.cooldown > 0) {
        n.cooldown = Math.max(0, n.cooldown - dt);
      }
      const nodeRadius = n.type === "node" ? 13 : 11;
      const dist = Math.hypot(p.x - n.x, p.y - n.y);
      if (dist < p.radius + nodeRadius) {
        if (n.type === "node" && n.cooldown <= 0) {
          flipNode(n);
        } else if (n.type !== "node") {
          // Prevent invalid interaction with fixed input/output terminals
          resolveCirclePushback(p, n.x, n.y, nodeRadius, 0.25);
        }
      }
    }
  }

  // --- Update Loop ---
  function update(dt) {
    if (state.current !== GAME_STATES.PLAYING) return;

    state.elapsedTime += dt;
    state.tickCount += 1;

    const p = state.player;

    // Movement input (WASD / Arrow keys)
    let moveX = 0;
    let moveY = 0;
    if (input.keys.has("w") || input.keys.has("arrowup")) moveY -= 1;
    if (input.keys.has("s") || input.keys.has("arrowdown")) moveY += 1;
    if (input.keys.has("a") || input.keys.has("arrowleft")) moveX -= 1;
    if (input.keys.has("d") || input.keys.has("arrowright")) moveX += 1;

    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY);
      moveX /= len;
      moveY /= len;
    }

    p.vx += moveX * p.accel * dt;
    p.vy += moveY * p.accel * dt;

    const frameDamping = Math.pow(p.damping, dt * 60);
    p.vx *= frameDamping;
    p.vy *= frameDamping;

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    resolveCollisions(dt);

    p.angle += p.angularSpeed * dt;
    if (p.pulseTimer > 0) {
      p.pulseTimer = Math.max(0, p.pulseTimer - dt);
    }

    // Update moving resonant crystal shards & check dangerous shard zones
    state.arcTimer -= dt;
    state.board.shardWarning = false;
    for (const g of state.geodes) {
      g.phase += g.orbitSpeed * dt;
      g.x = g.baseX + Math.cos(g.phase) * g.orbitRadius;
      g.y = g.baseY + Math.sin(g.phase * 1.5) * g.orbitRadius * 0.65;
      g.rotation += 0.4 * g.polarity * dt;

      const dist = Math.hypot(p.x - g.x, p.y - g.y);
      if (dist < p.radius + g.dangerRadius + 16) {
        state.board.shardWarning = true;
      }
      if (dist < p.radius + g.dangerRadius) {
        state.resonance = Math.max(0, state.resonance - 12 * dt);
        if (Math.random() < 8 * dt) {
          spawnElectricalArc(p.x, p.y, g.x, g.y, "#f87171", 0.14);
        }
      }

      // Check if shard danger zone shorts out any active quartz node
      for (const n of state.board.nodes) {
        if (n.type === "node" && n.active && Math.hypot(n.x - g.x, n.y - g.y) < g.dangerRadius + 13) {
          n.active = false;
          updateCircuitState();
        }
      }
    }

    // Ambient electrical discharges between crystal clusters
    if (state.arcTimer <= 0 && state.environment.crystalClusters.length > 1) {
      state.arcTimer = 0.45 + Math.random() * 0.7;
      const clusters = state.environment.crystalClusters;
      const c1 = clusters[Math.floor(Math.random() * clusters.length)];
      const c2 = clusters[(clusters.indexOf(c1) + 1) % clusters.length];
      spawnElectricalArc(c1.x, c1.y, c2.x, c2.y, Math.random() > 0.5 ? "#a855f7" : "#38bdf8", 0.22);
    }

    for (let i = state.arcs.length - 1; i >= 0; i--) {
      state.arcs[i].life -= dt;
      if (state.arcs[i].life <= 0) state.arcs.splice(i, 1);
    }

    // Update ambient spores
    for (const sp of state.environment.ambientSpores) {
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.phase += 2 * dt;
      if (sp.y < 0) sp.y = viewport.height;
      if (sp.x < 0) sp.x = viewport.width;
      if (sp.x > viewport.width) sp.x = 0;
    }

    // Advance circuit current flow animation
    state.board.flowOffset = (state.board.flowOffset + dt * 55) % 24;

    // Continuously spin mechanical rotors & enforce synchronization with commutator contacts
    const b = state.board;
    const nodeMap = new Map(b.nodes.map((n) => [n.id, n]));
    let circuitDirty = false;

    for (const rotor of b.rotors) {
      rotor.angle += rotor.speed * rotor.direction * dt;
      rotor.pulsePhase += dt * 3;

      const wasInSync = rotor.inSync;
      rotor.inSync = Math.cos(rotor.angle) > -0.35;

      // When a rotor leaves its sync window, it trips its linked quartz contacts OFF
      if (wasInSync && !rotor.inSync && rotor.linkedNodes) {
        for (const nodeId of rotor.linkedNodes) {
          const linked = nodeMap.get(nodeId);
          if (linked && linked.active) {
            linked.active = false;
            circuitDirty = true;
          }
        }
      }
    }

    if (circuitDirty) {
      updateCircuitState();
    }

    // Update resonance & rotor cycle hold time based on active output current flow
    const totalOutputs = b.nodes.filter((n) => n.type === "output").length;
    const activeOutputs = b.nodes.filter((n) => n.type === "output" && n.active).length;
    if (activeOutputs > 0) {
      state.resonance = Math.min(100, state.resonance + activeOutputs * 2.5 * dt);
      state.fluxScore += activeOutputs * 8 * dt;
    } else {
      state.resonance = Math.max(0, state.resonance - 4 * dt);
    }

    if (activeOutputs === totalOutputs && totalOutputs > 0) {
      b.cycleHoldTime = Math.min(b.requiredCycleTime, b.cycleHoldTime + dt);
    } else {
      b.cycleHoldTime = Math.max(0, b.cycleHoldTime - dt * 0.5);
    }

    // Level win / lose condition checks
    const reqMatches = b.requiredMatches || 1;
    if (b.matchesCompleted >= reqMatches && b.cycleHoldTime >= b.requiredCycleTime) {
      state.current = GAME_STATES.WON;
      return;
    }
    if (state.resonance <= 0) {
      state.lossReason = "Current flow objective failed (Resonance depleted)";
      state.current = GAME_STATES.LOST;
      return;
    }
    if (b.movesRemaining <= 0 && b.matchesCompleted < 1) {
      state.lossReason = "Move budget exhausted (0 moves remaining)";
      state.current = GAME_STATES.LOST;
      return;
    }

    // Direct current (DC) particle simulation along connected pathways
    b.currentSpawnTimer -= dt;
    if (b.currentSpawnTimer <= 0) {
      b.currentSpawnTimer = 0.14;
      const nodeMap = new Map(b.nodes.map((n) => [n.id, n]));
      for (const path of b.pathways) {
        const key = `${path.from}->${path.to}`;
        if (b.poweredPaths.has(key)) {
          const src = nodeMap.get(path.from);
          b.currentParticles.push({
            from: path.from,
            to: path.to,
            key,
            progress: 0,
            speed: 1.4,
            color: src && src.polarity > 0 ? "#e879f9" : "#38bdf8",
          });
        }
      }
    }

    for (let i = b.currentParticles.length - 1; i >= 0; i--) {
      const cp = b.currentParticles[i];
      if (!b.poweredPaths.has(cp.key)) {
        b.currentParticles.splice(i, 1);
        continue;
      }
      cp.progress += cp.speed * dt;
      if (cp.progress >= 1) {
        b.currentParticles.splice(i, 1);
      }
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
      pt.life -= dt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
      }
    }
  }

  // --- Rendering System ---
  function drawBackground() {
    // Deep cavern radial gradient
    const bgGrad = ctx.createRadialGradient(
      viewport.width / 2,
      viewport.height / 2,
      40,
      viewport.width / 2,
      viewport.height / 2,
      Math.max(viewport.width, viewport.height) * 0.75
    );
    bgGrad.addColorStop(0, "#13172b");
    bgGrad.addColorStop(0.6, "#0b0e1a");
    bgGrad.addColorStop(1, "#05060b");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, viewport.width, viewport.height);

    // Subtle subterranean grid
    const gridSize = 48;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.05)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < viewport.width; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, viewport.height);
    }
    for (let y = 0; y < viewport.height; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(viewport.width, y);
    }
    ctx.stroke();

    // Reflective mineral pool surface in lower hollow
    const poolY = state.environment.poolY;
    const poolGrad = ctx.createLinearGradient(0, poolY, 0, viewport.height);
    poolGrad.addColorStop(0, "rgba(30, 41, 82, 0.38)");
    poolGrad.addColorStop(0.5, "rgba(15, 23, 42, 0.65)");
    poolGrad.addColorStop(1, "rgba(9, 11, 18, 0.9)");
    ctx.fillStyle = poolGrad;
    ctx.fillRect(0, poolY, viewport.width, viewport.height - poolY);

    // Animated shimmer lines on reflective surface
    ctx.strokeStyle = "rgba(125, 211, 252, 0.14)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const y = poolY + 12 + i * 22;
      if (y > viewport.height) break;
      const wave = Math.sin(state.elapsedTime * 1.4 + i) * 24;
      ctx.beginPath();
      ctx.moveTo(viewport.width * 0.15 + wave, y);
      ctx.lineTo(viewport.width * 0.85 - wave, y);
      ctx.stroke();
    }
  }

  function drawCaveWallsAndCrystals() {
    const pts = state.environment.wallPoints;
    if (pts.length > 2) {
      // Outer rocky cave wall mask
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, viewport.width, viewport.height);
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.closePath();
      ctx.fillStyle = "#0b0d14";
      ctx.fill("evenodd");

      // Rocky rim highlight
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.closePath();
      ctx.strokeStyle = "rgba(100, 116, 139, 0.35)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    // Purple and blue glowing quartz crystal formations
    for (const cluster of state.environment.crystalClusters) {
      for (const shard of cluster.shards) {
        const pulse = 0.75 + 0.25 * Math.sin(state.elapsedTime * 2 + shard.phase);
        ctx.save();
        ctx.translate(cluster.x, cluster.y);
        ctx.rotate(cluster.angle + shard.angleOffset);

        ctx.shadowColor = cluster.palette.glow;
        ctx.shadowBlur = 14 * pulse;

        const grad = ctx.createLinearGradient(0, 0, shard.length, 0);
        grad.addColorStop(0, cluster.palette.base);
        grad.addColorStop(0.6, cluster.palette.mid);
        grad.addColorStop(1, cluster.palette.tip);

        ctx.beginPath();
        ctx.moveTo(0, -shard.width / 2);
        ctx.lineTo(shard.length * 0.75, -shard.width * 0.35);
        ctx.lineTo(shard.length, 0);
        ctx.lineTo(shard.length * 0.75, shard.width * 0.35);
        ctx.lineTo(0, shard.width / 2);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        // Facet highlight
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(shard.length, 0);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  function drawElectricalArcs() {
    for (const arc of state.arcs) {
      const alpha = Math.max(0, arc.life / arc.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = arc.color;
      ctx.shadowColor = arc.color;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < arc.points.length; i++) {
        const pt = arc.points[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawAmbientSpores() {
    for (const sp of state.environment.ambientSpores) {
      const alpha = 0.25 + 0.35 * Math.sin(sp.phase);
      ctx.globalAlpha = Math.max(0.05, alpha);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawGeodes() {
    for (const g of state.geodes) {
      const color = g.polarity > 0 ? "#a855f7" : "#f59e0b";
      const glow = g.polarity > 0 ? "rgba(168, 85, 247, 0.18)" : "rgba(245, 158, 11, 0.18)";

      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rotation);

      // Dangerous shard zone boundary
      ctx.beginPath();
      ctx.arc(0, 0, g.dangerRadius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(248, 113, 113, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Resonance aura
      ctx.beginPath();
      ctx.arc(0, 0, g.radius + 10 + g.charge * 8, 0, Math.PI * 2);
      ctx.fillStyle = glow;
      ctx.fill();

      // Hexagonal crystal body
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        const px = Math.cos(a) * g.radius;
        const py = Math.sin(a) * g.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = "#161b2e";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = color;
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawPlayerCommutator() {
    const p = state.player;
    const coreColor = state.polarity > 0 ? "#c084fc" : "#fbbf24";

    ctx.save();
    ctx.translate(p.x, p.y);

    // Pulse ring
    if (p.pulseTimer > 0) {
      const progress = 1 - p.pulseTimer / 0.25;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + progress * 38, 0, Math.PI * 2);
      ctx.strokeStyle = coreColor;
      ctx.globalAlpha = 1 - progress;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Outer commutator ring
    ctx.rotate(p.angle);
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Core diamond
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(11, 0);
    ctx.lineTo(0, 11);
    ctx.lineTo(-11, 0);
    ctx.closePath();
    ctx.fillStyle = coreColor;
    ctx.fill();

    // Node & connection inspector bar at bottom of board
    const inspectId = b.hoveredNodeId || b.selectedNodeId;
    if (inspectId) {
      const insp = nodeMap.get(inspectId);
      if (insp) {
        const links = b.pathways
          .filter((pt) => pt.from === insp.id || pt.to === insp.id)
          .map((pt) => `${pt.from.toUpperCase()}→${pt.to.toUpperCase()}`)
          .join(", ");
        ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
        ctx.fillRect(x0, y0 + b.height + 8, b.width, 24);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x0, y0 + b.height + 8, b.width, 24);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "11px 'Segoe UI', sans-serif";
        ctx.fillText(
          `Selected: ${insp.label} [${insp.active ? "ON" : "OFF"}]  |  Links: ${links}`,
          x0 + 10,
          y0 + b.height + 24
        );
      }
    }

    ctx.restore();
  }

  function drawParticles() {
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHUD() {
    const b = state.board;
    const lowMoves = b.movesRemaining <= 2;
    const warnPulse = lowMoves || b.shardWarning ? 0.5 + 0.5 * Math.sin(state.elapsedTime * 8) : 0;

    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.fillRect(16, 16, 330, 148);
    ctx.strokeStyle = lowMoves || b.shardWarning
      ? `rgba(248, 113, 113, ${0.5 + 0.5 * warnPulse})`
      : "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = lowMoves || b.shardWarning ? 2 : 1;
    ctx.strokeRect(16, 16, 330, 148);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "600 14px 'Segoe UI', sans-serif";
    ctx.fillText(`GEODE COMMUTATOR  —  LEVEL ${state.level}`, 28, 36);

    if (lowMoves) {
      ctx.fillStyle = `rgba(248, 113, 113, ${0.7 + 0.3 * warnPulse})`;
      ctx.font = "700 11px 'Segoe UI', sans-serif";
      ctx.fillText("LOW MOVES!", 262, 36);
    }

    const totalOutputs = b.nodes.filter((n) => n.type === "output").length;
    const activeOutputs = b.nodes.filter((n) => n.type === "output" && n.active).length;
    const totalContacts = b.nodes.filter((n) => n.type === "node").length;
    const activeContacts = b.nodes.filter((n) => n.type === "node" && n.active).length;
    const allSynced = b.rotors.every((r) => r.inSync);
    const circuitStatus = activeOutputs === totalOutputs && totalOutputs > 0 ? "CONNECTED" : "OPEN";
    const reqMatches = b.requiredMatches || 1;

    ctx.font = "12px 'Segoe UI', sans-serif";
    ctx.fillStyle = circuitStatus === "CONNECTED" ? "#34d399" : "#94a3b8";
    ctx.fillText(`DC Flow: ${circuitStatus} (${activeOutputs}/${totalOutputs})   Score: ${Math.floor(state.fluxScore)} Flux`, 28, 56);

    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`Active Contacts: ${activeContacts}/${totalContacts}   Matches: ${b.matchesCompleted}/${reqMatches}`, 28, 74);

    ctx.fillStyle = lowMoves ? "#f87171" : "#cbd5e1";
    ctx.fillText(`Moves: ${b.movesRemaining}/${b.maxMoves}   Exact Refunds: ${b.refundCount}`, 28, 92);

    ctx.fillStyle = allSynced ? "#34d399" : "#f87171";
    ctx.fillText(`Rotors: ${b.rotors.length} Spinning   Sync: ${allSynced ? "OK" : "LOST"}`, 28, 110);

    // Circuit synchronization progress bar
    const syncPct = Math.min(1, b.cycleHoldTime / (b.requiredCycleTime || 3));
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(`Sync Progress: ${b.cycleHoldTime.toFixed(1)}/${b.requiredCycleTime.toFixed(1)}s`, 28, 128);
    ctx.fillStyle = "rgba(30, 41, 59, 0.9)";
    ctx.fillRect(195, 118, 136, 10);
    ctx.fillStyle = syncPct >= 1 ? "#34d399" : "#38bdf8";
    ctx.fillRect(195, 118, 136 * syncPct, 10);

    // Crystal shard warning indicator
    ctx.fillStyle = b.shardWarning ? `rgba(248, 113, 113, ${0.75 + 0.25 * warnPulse})` : "#64748b";
    ctx.fillText(
      `Shard Hazard: ${b.shardWarning ? "DANGER — AVOID SHARD!" : state.level === 1 ? "INACTIVE (LVL 1)" : "CLEAR"}`,
      28,
      148
    );

    // Target circuit pattern display
    const target = state.board.targetPattern;
    if (target) {
      const keys = Object.keys(target);
      const boxW = Math.max(234, 24 + keys.length * 42);
      const startX = viewport.width - boxW - 16;
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.fillRect(startX, 16, boxW, 52);
      ctx.strokeStyle = "rgba(52, 211, 153, 0.35)";
      ctx.strokeRect(startX, 16, boxW, 52);

      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 11px 'Segoe UI', sans-serif";
      ctx.fillText("TARGET CIRCUIT PATTERN", startX + 12, 34);

      keys.forEach((k, idx) => {
        const isOn = Boolean(target[k]);
        const px = startX + 14 + idx * 42;
        ctx.fillStyle = isOn ? "#34d399" : "#475569";
        ctx.font = "600 11px 'Segoe UI', sans-serif";
        ctx.fillText(`${k.toUpperCase()}:${isOn ? "1" : "0"}`, px, 54);
      });
    }

    // Controls hint
    ctx.fillStyle = "rgba(148, 163, 184, 0.7)";
    ctx.font = "12px 'Segoe UI', sans-serif";
    ctx.fillText("WASD/Arrows: Move  |  1-7/Tab: Select Node  |  F/Click Node: Flip  |  Space: Pulse  |  P: Pause  |  R: Reset", 16, viewport.height - 16);
  }

  function drawOverlay(title, subtitle) {
    ctx.fillStyle = "rgba(9, 11, 18, 0.72)";
    ctx.fillRect(0, 0, viewport.width, viewport.height);

    ctx.textAlign = "center";
    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 36px 'Segoe UI', sans-serif";
    ctx.fillText(title, viewport.width / 2, viewport.height / 2 - 16);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "16px 'Segoe UI', sans-serif";
    ctx.fillText(subtitle, viewport.width / 2, viewport.height / 2 + 22);
    ctx.textAlign = "left";
  }

  function drawCommutatorBoard() {
    const b = state.board;
    if (!b.nodes.length) return;

    const x0 = b.cx - b.width / 2;
    const y0 = b.cy - b.height / 2;

    // Central circuit board housing
    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x0, y0, b.width, b.height, 14);
    ctx.fill();
    ctx.stroke();

    // Spinning mechanical rotors inside the commutator board
    for (const rotor of b.rotors) {
      ctx.save();
      ctx.translate(rotor.x, rotor.y);
      ctx.rotate(rotor.angle);

      const pulse = 0.55 + 0.45 * Math.sin(rotor.pulsePhase);

      // Outer mechanical ring / gear teeth
      ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
      ctx.fillStyle = "rgba(30, 41, 59, 0.65)";
      ctx.lineWidth = 2;

      if (rotor.style === "gear") {
        ctx.beginPath();
        for (let i = 0; i < rotor.teeth * 2; i++) {
          const a = (Math.PI * 2 * i) / (rotor.teeth * 2);
          const rad = i % 2 === 0 ? rotor.radius : rotor.radius - 6;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (rotor.style === "turbine") {
        ctx.beginPath();
        ctx.arc(0, 0, rotor.radius, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < rotor.teeth; i++) {
          const a = (Math.PI * 2 * i) / rotor.teeth;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(
            Math.cos(a + 0.35) * rotor.radius * 0.6,
            Math.sin(a + 0.35) * rotor.radius * 0.6,
            Math.cos(a) * (rotor.radius - 3),
            Math.sin(a) * (rotor.radius - 3)
          );
          ctx.strokeStyle = `rgba(56, 189, 248, ${0.35 + 0.3 * pulse})`;
          ctx.stroke();
        }
      } else {
        // Commutator split-ring rotor
        ctx.beginPath();
        ctx.arc(0, 0, rotor.radius, 0, Math.PI * 2);
        ctx.setLineDash([12, 6]);
        ctx.strokeStyle = `rgba(192, 132, 252, ${0.45 + 0.35 * pulse})`;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.setLineDash([]);

        for (let i = 0; i < 4; i++) {
          const a = (Math.PI * 2 * i) / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
          ctx.lineTo(Math.cos(a) * (rotor.radius - 6), Math.sin(a) * (rotor.radius - 6));
          ctx.strokeStyle = "rgba(148, 163, 184, 0.5)";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Inner rotor hub (color-coded by synchronization state)
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fillStyle = "#0f172a";
      ctx.fill();
      ctx.strokeStyle = rotor.inSync ? "#34d399" : "#f87171";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Synchronization notch marker on rotor
      ctx.beginPath();
      ctx.arc(rotor.radius - 4, 0, 3, 0, Math.PI * 2);
      ctx.fillStyle = rotor.inSync ? "#34d399" : "#f87171";
      ctx.fill();

      ctx.restore();
    }

    const nodeMap = new Map(b.nodes.map((n) => [n.id, n]));

    // Connecting electrical pathways & visible current flow direction
    for (const path of b.pathways) {
      const a = nodeMap.get(path.from);
      const c = nodeMap.get(path.to);
      if (!a || !c) continue;

      const isActive = b.poweredPaths.has(`${path.from}->${path.to}`);
      const traceColor = isActive
        ? a.polarity > 0
          ? "#c084fc"
          : "#38bdf8"
        : "rgba(100, 116, 139, 0.35)";

      // Base trace
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.strokeStyle = "rgba(30, 41, 59, 0.9)";
      ctx.lineWidth = 5;
      ctx.stroke();

      // Animated current flow dashes (from -> to) only when pathway is ON
      if (isActive) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(c.x, c.y);
        ctx.strokeStyle = traceColor;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 16]);
        ctx.lineDashOffset = -b.flowOffset;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Directional arrowhead at midpoint
      const mx = (a.x + c.x) / 2;
      const my = (a.y + c.y) / 2;
      const ang = Math.atan2(c.y - a.y, c.x - a.x);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.fillStyle = traceColor;
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(-4, -3.5);
      ctx.lineTo(-4, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Animated DC electrical particles traveling from input to output
    for (const cp of b.currentParticles) {
      const a = nodeMap.get(cp.from);
      const c = nodeMap.get(cp.to);
      if (!a || !c) continue;
      const px = a.x + (c.x - a.x) * cp.progress;
      const py = a.y + (c.y - a.y) * cp.progress;

      ctx.save();
      ctx.shadowColor = cp.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Quartz-facet contact nodes, input contacts, and output contacts
    for (const n of b.nodes) {
      const onColor = n.type === "input" ? "#38bdf8" : n.type === "output" ? "#fbbf24" : n.polarity > 0 ? "#c084fc" : "#38bdf8";
      const color = n.active ? onColor : "#475569";
      const r = n.type === "node" ? 13 : 11;
      const glowPulse = 0.65 + 0.35 * Math.sin(n.glowPhase || 0);

      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.shadowColor = color;
      ctx.shadowBlur = n.active ? 14 * glowPulse : 0;

      // Faceted quartz/contact shape
      ctx.beginPath();
      if (n.type === "node") {
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI * 2 * i) / 6;
          const px = Math.cos(ang) * r;
          const py = Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else {
        ctx.arc(0, 0, r, 0, Math.PI * 2);
      }

      ctx.fillStyle = n.active ? "#1e1b4b" : "#0f172a";
      ctx.fill();
      ctx.lineWidth = n.active ? 2.5 : 1.5;
      ctx.strokeStyle = color;
      ctx.stroke();

      // Inner ON/OFF indicator dot
      ctx.beginPath();
      ctx.arc(0, 0, n.active ? 4 : 2.5, 0, Math.PI * 2);
      ctx.fillStyle = n.active ? onColor : "#334155";
      ctx.fill();

      // Selection / hover ring
      const isInspected = n.id === b.selectedNodeId || n.id === b.hoveredNodeId;
      if (isInspected) {
        ctx.beginPath();
        ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
        ctx.strokeStyle = "#f8fafc";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Label + ON/OFF state tag for quartz nodes
      ctx.shadowBlur = 0;
      ctx.fillStyle = n.active ? "#f8fafc" : "#64748b";
      ctx.font = "600 10px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      const tag = n.type === "node" ? `${n.label} [${n.active ? "ON" : "OFF"}]` : n.label;
      ctx.fillText(tag, 0, r + 13);
      ctx.restore();
    }

    // Node & connection inspector bar at bottom of board
    const inspectId = b.hoveredNodeId || b.selectedNodeId;
    if (inspectId) {
      const insp = nodeMap.get(inspectId);
      if (insp) {
        const links = b.pathways
          .filter((pt) => pt.from === insp.id || pt.to === insp.id)
          .map((pt) => `${pt.from.toUpperCase()}→${pt.to.toUpperCase()}`)
          .join(", ");
        ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
        ctx.fillRect(x0, y0 + b.height + 8, b.width, 24);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x0, y0 + b.height + 8, b.width, 24);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "11px 'Segoe UI', sans-serif";
        ctx.fillText(
          `Selected: ${insp.label} [${insp.active ? "ON" : "OFF"}]  |  Links: ${links}`,
          x0 + 10,
          y0 + b.height + 24
        );
      }
    }

    ctx.restore();
  }

  function drawButton(x, y, w, h, label, borderColor = "#38bdf8", fillColor = "#1e293b") {
    ctx.fillStyle = fillColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "600 14px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, x + w / 2, y + h / 2 + 5);
    ctx.textAlign = "left";
  }

  function drawEndOverlay(title, subtitle, isWin) {
    drawOverlay(title, subtitle);
    const btnY = viewport.height / 2 + 54;
    const retryX = isWin ? viewport.width / 2 - 145 : viewport.width / 2 - 65;

    // Retry button
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(retryX, btnY, 130, 40, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "600 14px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Retry (R)", retryX + 65, btnY + 25);

    // Level 2 button on win
    if (isWin) {
      const nextX = viewport.width / 2 + 15;
      ctx.fillStyle = "#064e3b";
      ctx.strokeStyle = "#34d399";
      ctx.beginPath();
      ctx.roundRect(nextX, btnY, 130, 40, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ecfdf5";
      ctx.fillText("Level 2", nextX + 65, btnY + 25);
    }
    ctx.textAlign = "left";
  }

  function render() {
    drawBackground();
    drawCaveWallsAndCrystals();
    drawAmbientSpores();
    drawCommutatorBoard();
    drawGeodes();
    drawElectricalArcs();
    drawParticles();
    drawPlayerCommutator();
    drawHUD();

    if (state.current === GAME_STATES.MENU) {
      drawOverlay("GEODE COMMUTATOR", "Crystalline Electrical Circuit & Rotor Simulation");
      const cx = viewport.width / 2;
      const cy = viewport.height / 2;
      drawButton(cx - 90, cy + 10, 180, 40, "Play", "#34d399", "#064e3b");
      drawButton(cx - 90, cy + 60, 180, 40, "Instructions", "#38bdf8", "#1e293b");
      drawButton(cx - 90, cy + 110, 180, 40, "Exit", "#f87171", "#450a0a");
    } else if (state.current === GAME_STATES.INSTRUCTIONS) {
      drawOverlay("HOW TO PLAY", "");
      const cx = viewport.width / 2;
      const cy = viewport.height / 2;
      ctx.textAlign = "center";
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "13px 'Segoe UI', sans-serif";
      ctx.fillText("1. Move Brush: WASD / Arrow Keys  |  Select Node: 1-7 or Tab", cx, cy - 10);
      ctx.fillText("2. Flip Contact: F or Click Node (consumes 1 move)", cx, cy + 16);
      ctx.fillText("3. Match TARGET CIRCUIT PATTERN exactly to refund moves", cx, cy + 42);
      ctx.fillText("4. Keep Rotors in Sync & avoid Moving Crystal Shards (Lvl 2)", cx, cy + 68);
      ctx.textAlign = "left";
      drawButton(cx - 75, cy + 110, 150, 38, "Back", "#38bdf8", "#1e293b");
    } else if (state.current === GAME_STATES.PAUSED) {
      drawOverlay("SIMULATION PAUSED", "Press P or ESC to resume");
      const cx = viewport.width / 2;
      const cy = viewport.height / 2;
      drawButton(cx - 95, cy + 10, 190, 38, "Resume", "#34d399", "#064e3b");
      drawButton(cx - 95, cy + 56, 190, 38, "Restart Level (R)", "#38bdf8", "#1e293b");
      drawButton(cx - 95, cy + 102, 190, 38, "Reset to Level 1", "#fbbf24", "#451a03");
    } else if (state.current === GAME_STATES.EXITED) {
      drawOverlay("SIMULATION EXITED", "Click anywhere to return to Main Menu");
    } else if (state.current === GAME_STATES.WON) {
      drawEndOverlay(`LEVEL ${state.level} COMPLETE`, `Flux: ${Math.floor(state.fluxScore)}  |  Cycle Synchronized!`, true);
    } else if (state.current === GAME_STATES.LOST) {
      drawEndOverlay("SIMULATION FAILED", state.lossReason || "Try again!", false);
    }
  }

  // --- Main Game Loop ---
  let lastTime = performance.now();

  function gameLoop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  resetSimulation();
  requestAnimationFrame(gameLoop);
})();
