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

  window.addEventListener("resize", initCanvasDimensions);
  initCanvasDimensions();

  // --- Game State Machine ---
  const GAME_STATES = Object.freeze({
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
  });

  // --- Custom Simulation State Variables ---
  const state = {
    current: GAME_STATES.MENU,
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

    state.geodes = spawnInitialGeodes(6);
    state.particles = [];
  }

  function spawnInitialGeodes(count) {
    const nodes = [];
    const margin = 90;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const dist = Math.min(viewport.width, viewport.height) * 0.28;
      nodes.push({
        x: Math.max(margin, Math.min(viewport.width - margin, viewport.width / 2 + Math.cos(angle) * dist)),
        y: Math.max(margin, Math.min(viewport.height - margin, viewport.height / 2 + Math.sin(angle) * dist)),
        radius: 16 + (i % 3) * 4,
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
  });

  canvas.addEventListener("mousedown", () => {
    input.mouse.down = true;
    if (state.current === GAME_STATES.MENU) {
      resetSimulation();
      state.current = GAME_STATES.PLAYING;
    } else if (state.current === GAME_STATES.PLAYING) {
      triggerCommutatorPulse();
    }
  });

  window.addEventListener("mouseup", () => {
    input.mouse.down = false;
  });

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

    // Keep player inside canvas bounds
    const pad = p.radius + 8;
    p.x = Math.max(pad, Math.min(viewport.width - pad, p.x));
    p.y = Math.max(pad, Math.min(viewport.height - pad, p.y));

    p.angle += p.angularSpeed * dt;
    if (p.pulseTimer > 0) {
      p.pulseTimer = Math.max(0, p.pulseTimer - dt);
    }

    // Update geode nodes
    for (const g of state.geodes) {
      g.rotation += 0.4 * g.polarity * dt;
      const dist = Math.hypot(p.x - g.x, p.y - g.y);
      if (dist < p.radius + g.radius + 36) {
        if (g.polarity === state.polarity) {
          g.charge = Math.min(1, g.charge + 0.35 * dt);
          state.fluxScore += 25 * dt;
        } else {
          g.charge = Math.max(0.1, g.charge - 0.25 * dt);
        }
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
    ctx.fillStyle = "#090b12";
    ctx.fillRect(0, 0, viewport.width, viewport.height);

    // Subtle subterranean grid
    const gridSize = 48;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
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
  }

  function drawGeodes() {
    for (const g of state.geodes) {
      const color = g.polarity > 0 ? "#a855f7" : "#f59e0b";
      const glow = g.polarity > 0 ? "rgba(168, 85, 247, 0.18)" : "rgba(245, 158, 11, 0.18)";

      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rotation);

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
    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
    ctx.fillRect(16, 16, 270, 96);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(16, 16, 270, 96);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "600 14px 'Segoe UI', sans-serif";
    ctx.fillText("GEODE COMMUTATOR", 28, 38);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "12px 'Segoe UI', sans-serif";
    const polarityLabel = state.polarity > 0 ? "AMETHYST (+)" : "CITRINE (-)";
    ctx.fillText(`State: ${state.current}`, 28, 58);
    ctx.fillText(`Polarity: ${polarityLabel}`, 28, 76);
    ctx.fillText(`Flux: ${Math.floor(state.fluxScore)}   Time: ${state.elapsedTime.toFixed(1)}s`, 28, 94);

    // Controls hint
    ctx.fillStyle = "rgba(148, 163, 184, 0.7)";
    ctx.font = "12px 'Segoe UI', sans-serif";
    ctx.fillText("WASD/Arrows: Move  |  Space/Click: Commute Polarity  |  P: Pause  |  R: Reset", 16, viewport.height - 16);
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

  function render() {
    drawBackground();
    drawGeodes();
    drawParticles();
    drawPlayerCommutator();
    drawHUD();

    if (state.current === GAME_STATES.MENU) {
      drawOverlay("GEODE COMMUTATOR", "Press SPACE, ENTER, or Click to initialize simulation");
    } else if (state.current === GAME_STATES.PAUSED) {
      drawOverlay("SIMULATION PAUSED", "Press P or ESC to resume");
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
