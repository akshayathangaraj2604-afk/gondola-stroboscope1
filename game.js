(function (global) {
  "use strict";

  const STORAGE_KEY = "gondola_stroboscope_best_v2";
  const OUTLINE = "#1e293b";

  const LEVELS = {
    sunny: {
      name: "Sunny Valley",
      baseSpeed: 165,
      maxSpeed: 320,
      strobeHz: 1.05,
      minSpawnGap: 0.56,
      scoreMult: 1.0
    },
    alpine: {
      name: "Alpine Ridge",
      baseSpeed: 200,
      maxSpeed: 365,
      strobeHz: 1.25,
      minSpawnGap: 0.46,
      scoreMult: 1.25
    },
    summit: {
      name: "Summit Storm",
      baseSpeed: 245,
      maxSpeed: 410,
      strobeHz: 1.48,
      minSpawnGap: 0.38,
      scoreMult: 1.5
    }
  };

  class GondolaStroboscopeGame {
    constructor(canvas, ui) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.ui = ui;

      const NS = global.GondolaNS;
      this.audio = new NS.StrobeAudio();
      this.drawCartoonGear = NS.drawCartoonGear;
      this.drawCartoonCabin = NS.drawCartoonCabin;
      this.Gondola = NS.Gondola;
      this.Hazard = NS.Hazard;
      this.Collectible = NS.Collectible;
      this.Particle = NS.Particle;
      this.Cloud = NS.Cloud;

      this.state = "start"; // 'start' | 'instructions' | 'levels' | 'playing' | 'paused' | 'gameover'
      this.currentLevelKey = "sunny";
      this.width = 800;
      this.height = 600;
      this.dpr = 1;

      this.input = {
        left: false,
        right: false,
        up: false,
        down: false
      };

      this.bestScore = this.loadBestScore();
      this.rafId = null;
      this.lastTime = 0;

      this.clouds = [
        new this.Cloud(120, 82, 0.9, 14),
        new this.Cloud(390, 60, 1.1, 18),
        new this.Cloud(670, 96, 0.8, 12)
      ];

      this.resetWorld();
      this.resize();
    }

    loadBestScore() {
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        const parsed = Number.parseInt(raw, 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      } catch (_err) {
        return 0;
      }
    }

    saveBestScore(val) {
      try {
        global.localStorage.setItem(STORAGE_KEY, String(val));
      } catch (_err) {
        // Ignore storage errors in restricted contexts
      }
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.width = Math.max(320, Math.floor(rect.width));
      this.height = Math.max(320, Math.floor(rect.height));
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);

      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      const bounds = this.getTramBounds();
      if (this.player) {
        this.player.x = Math.max(68, Math.min(bounds.width * 0.65, this.player.x));
        this.player.y = Math.max(bounds.skyTop + 48, Math.min(bounds.cableBottom, this.player.y));
      }
    }

    getTramBounds() {
      return {
        width: this.width,
        height: this.height,
        skyTop: 62,
        cableBottom: this.height * 0.68
      };
    }

    getCableYPositions() {
      const top = this.height * 0.27;
      const mid = this.height * 0.44;
      const low = this.height * 0.61;
      return [top, mid, low];
    }

    resetWorld() {
      const cables = this.getCableYPositions();
      this.player = new this.Gondola(this.width * 0.22, cables[1] + 43);
      this.hazards = [];
      this.collectibles = [];
      this.particles = [];

      this.score = 0;
      this.hull = 3;
      this.combo = 1;
      this.maxCombo = 1;
      this.comboTimer = 0;
      this.tokensCollected = 0;

      this.strobeEnergy = 100;
      this.freezeTimer = 0;
      this.strobePhase = 0;
      this.strobeLight = 1;
      this.prevStrobeBeat = 0;
      this.flashBannerTimer = 0;
      this.flashBannerText = "";

      const levelCfg = this.getLevelConfig();
      this.scrollSpeed = levelCfg.baseSpeed;
      this.mountainOffset = 0;
      this.pylonOffset = 0;
      this.gearAngle = 0;
      this.scenicGondolaX = this.width * 0.72;
      this.hazardSpawnTimer = 1.0;
      this.collectibleSpawnTimer = 0.7;
      this.screenShake = 0;

      this.syncHud();
    }

    getLevelConfig() {
      return LEVELS[this.currentLevelKey] || LEVELS.sunny;
    }

    setLevel(levelKey) {
      if (!LEVELS[levelKey]) return;
      this.currentLevelKey = levelKey;
      const cfg = this.getLevelConfig();
      if (this.ui.startSelectedLevel) {
        this.ui.startSelectedLevel.textContent = cfg.name;
      }
      if (this.ui.hudLevel) {
        this.ui.hudLevel.textContent = cfg.name;
      }
    }

    showScreen(screenState) {
      this.state = screenState;
      this.updateOverlays();
    }

    start() {
      this.audio.ensureContext();
      this.resetWorld();
      this.state = "playing";
      this.lastTime = performance.now();
      this.updateOverlays();
    }

    togglePause() {
      if (this.state === "playing") {
        this.state = "paused";
        this.updateOverlays();
      } else if (this.state === "paused") {
        this.state = "playing";
        this.lastTime = performance.now();
        this.updateOverlays();
      }
    }

    toggleMute() {
      const muted = this.audio.toggleMute();
      this.ui.muteIcon.textContent = muted ? "Sound: OFF" : "Sound: ON";
    }

    triggerStrobeFreeze() {
      if (this.state !== "playing") return;
      if (this.strobeEnergy < 30 || this.freezeTimer > 0.25) return;

      this.strobeEnergy = Math.max(0, this.strobeEnergy - 35);
      this.freezeTimer = 2.2;
      this.audio.playStrobeFreeze();

      if (this.strobeLight >= 0.55) {
        this.combo = Math.min(8, this.combo + 1);
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.comboTimer = 5.0;
        this.score += 150 * this.combo;
        this.showBanner("PERFECT STROBE SYNC!");
      } else {
        this.showBanner("GEARS FROZEN!");
      }

      this.spawnBurst(this.player.x, this.player.y, "#38bdf8", 16);
      this.syncHud();
    }

    showBanner(text) {
      this.flashBannerText = text;
      this.flashBannerTimer = 1.1;
    }

    updateOverlays() {
      const {
        hud,
        startScreen,
        instructionsScreen,
        levelsScreen,
        pauseScreen,
        gameOverScreen,
        pauseBtn
      } = this.ui;
      const isMenu = this.state === "start" || this.state === "instructions" || this.state === "levels";
      hud.classList.toggle("hidden", isMenu);
      startScreen.classList.toggle("hidden", this.state !== "start");
      if (instructionsScreen) instructionsScreen.classList.toggle("hidden", this.state !== "instructions");
      if (levelsScreen) levelsScreen.classList.toggle("hidden", this.state !== "levels");
      pauseScreen.classList.toggle("hidden", this.state !== "paused");
      gameOverScreen.classList.toggle("hidden", this.state !== "gameover");
      pauseBtn.textContent = this.state === "paused" ? "Resume" : "Pause";
    }

    syncHud() {
      const cfg = this.getLevelConfig();
      this.ui.hudScore.textContent = Math.floor(this.score).toLocaleString();
      this.ui.hudBest.textContent = Math.floor(this.bestScore).toLocaleString();
      if (this.ui.hudLevel) this.ui.hudLevel.textContent = cfg.name;
      this.ui.hudStrobeBar.style.width = `${Math.round(this.strobeEnergy)}%`;

      if (this.combo > 1) {
        this.ui.comboPill.classList.remove("hidden");
        this.ui.hudCombo.textContent = `x${this.combo}`;
      } else {
        this.ui.comboPill.classList.add("hidden");
      }

      let heartsHtml = "";
      for (let i = 0; i < 3; i++) {
        heartsHtml += i < this.hull
          ? '<span class="heart-on">&#9829;</span>'
          : '<span class="heart-off">&#9829;</span>';
      }
      this.ui.hudHull.innerHTML = heartsHtml;
    }

    run() {
      this.updateOverlays();
      this.lastTime = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;

        if (this.state === "playing") {
          this.update(dt);
        } else if (this.state === "start" || this.state === "instructions" || this.state === "levels") {
          this.updateIdleBackground(dt);
        }

        this.render();
        this.rafId = global.requestAnimationFrame(loop);
      };
      this.rafId = global.requestAnimationFrame(loop);
    }

    updateIdleBackground(dt) {
      this.mountainOffset = (this.mountainOffset + 25 * dt) % this.width;
      this.pylonOffset = (this.pylonOffset + 70 * dt) % 420;
      this.gearAngle += dt * 1.4;
      this.scenicGondolaX -= 45 * dt;
      if (this.scenicGondolaX < -80) this.scenicGondolaX = this.width + 80;

      for (let i = 0; i < this.clouds.length; i++) {
        this.clouds[i].update(dt, this.width);
      }

      this.strobePhase += dt * 1.1;
      const wave = Math.sin(this.strobePhase * Math.PI * 2);
      this.strobeLight = wave > 0.2 ? 0.95 : 0.3;
    }

    update(dt) {
      const bounds = this.getTramBounds();
      const levelCfg = this.getLevelConfig();

      this.scrollSpeed = Math.min(levelCfg.maxSpeed, levelCfg.baseSpeed + this.score * 0.016);
      this.mountainOffset = (this.mountainOffset + this.scrollSpeed * 0.16 * dt) % this.width;
      this.pylonOffset = (this.pylonOffset + this.scrollSpeed * 0.55 * dt) % 420;

      const isFrozen = this.freezeTimer > 0;
      if (!isFrozen) {
        this.gearAngle += dt * 2.2;
      }

      this.scenicGondolaX -= 55 * dt;
      if (this.scenicGondolaX < -80) this.scenicGondolaX = this.width + 80;

      for (let i = 0; i < this.clouds.length; i++) {
        this.clouds[i].update(dt, this.width);
      }

      this.score += dt * 24 * this.combo * levelCfg.scoreMult;
      if (this.score > this.bestScore) {
        this.bestScore = Math.floor(this.score);
      }

      // Strobe oscillator
      const strobeHz = Math.min(1.95, levelCfg.strobeHz + this.score * 0.00004);
      this.strobePhase += dt * strobeHz;
      const beatIndex = Math.floor(this.strobePhase);
      const frac = this.strobePhase - beatIndex;
      this.strobeLight = frac < 0.28 ? 1.0 : Math.max(0.2, 1.0 - (frac - 0.28) * 1.6);

      if (beatIndex > this.prevStrobeBeat) {
        this.prevStrobeBeat = beatIndex;
        this.audio.playStrobeTick(beatIndex % 4 === 0);
      }

      if (this.freezeTimer > 0) {
        this.freezeTimer = Math.max(0, this.freezeTimer - dt);
        this.strobeLight = 0.95;
      } else {
        this.strobeEnergy = Math.min(100, this.strobeEnergy + dt * 9.5);
      }

      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 1;
      }

      if (this.flashBannerTimer > 0) {
        this.flashBannerTimer = Math.max(0, this.flashBannerTimer - dt);
      }
      if (this.screenShake > 0) {
        this.screenShake = Math.max(0, this.screenShake - dt * 28);
      }

      this.player.update(dt, this.input, bounds);

      // Spawn hazards
      this.hazardSpawnTimer -= dt;
      if (this.hazardSpawnTimer <= 0) {
        this.spawnHazard();
        const minGap = Math.max(levelCfg.minSpawnGap, 1.2 - this.score * 0.00011);
        this.hazardSpawnTimer = minGap + Math.random() * 0.45;
      }

      // Spawn collectibles
      this.collectibleSpawnTimer -= dt;
      if (this.collectibleSpawnTimer <= 0) {
        this.spawnCollectible();
        this.collectibleSpawnTimer = 0.8 + Math.random() * 0.6;
      }

      // Update hazards & check collisions
      const pHit = this.player.getHitbox();
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        h.update(dt, this.scrollSpeed, isFrozen);

        if (h.x < -90) {
          this.hazards.splice(i, 1);
          continue;
        }

        if (this.player.invulnTimer <= 0 && this.circleEllipseCollide(h.x, h.y, h.radius * 0.82, pHit)) {
          this.handlePlayerHit();
          this.hazards.splice(i, 1);
        }
      }

      // Update collectibles
      for (let i = this.collectibles.length - 1; i >= 0; i--) {
        const c = this.collectibles[i];
        c.update(dt, this.scrollSpeed);

        if (c.x < -60) {
          this.collectibles.splice(i, 1);
          continue;
        }

        if (this.circleEllipseCollide(c.x, c.y, c.radius + 10, pHit)) {
          this.collectItem(c);
          this.collectibles.splice(i, 1);
        }
      }

      // Update particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        this.particles[i].update(dt);
        if (this.particles[i].life <= 0) this.particles.splice(i, 1);
      }

      this.syncHud();
    }

    spawnHazard() {
      const cables = this.getCableYPositions();
      const roll = Math.random();
      let type = "gear";
      let y = cables[Math.floor(Math.random() * cables.length)] + 24;

      if (roll > 0.68) {
        type = "cab";
        y = cables[Math.floor(Math.random() * cables.length)] + 43;
      } else if (roll > 0.42) {
        type = "bird";
        y = this.height * (0.24 + Math.random() * 0.36);
      }

      this.hazards.push(new this.Hazard(type, this.width + 65, y));
    }

    spawnCollectible() {
      const cables = this.getCableYPositions();
      const laneY = cables[Math.floor(Math.random() * cables.length)] + 32;
      const type = Math.random() < 0.2 ? "prism" : "token";
      this.collectibles.push(new this.Collectible(type, this.width + 45, laneY));
    }

    circleEllipseCollide(cx, cy, cr, rect) {
      const dx = (cx - rect.x) / (rect.rx + cr);
      const dy = (cy - rect.y) / (rect.ry + cr);
      return dx * dx + dy * dy <= 1;
    }

    collectItem(item) {
      if (item.type === "token") {
        this.tokensCollected += 1;
        this.combo = Math.min(8, this.combo + 1);
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.comboTimer = 4.2;
        this.score += 100 * this.combo;
        this.strobeEnergy = Math.min(100, this.strobeEnergy + 14);
        this.audio.playLantern(this.combo);
        this.spawnBurst(item.x, item.y, "#fbbf24", 12);
      } else {
        this.tokensCollected += 1;
        this.score += 250 * this.combo;
        this.strobeEnergy = Math.min(100, this.strobeEnergy + 40);
        this.audio.playPrism();
        this.spawnBurst(item.x, item.y, "#38bdf8", 16);
        this.showBanner("STROBE PRISM +40%");
      }
    }

    handlePlayerHit() {
      this.hull -= 1;
      this.combo = 1;
      this.comboTimer = 0;
      this.player.invulnTimer = 1.6;
      this.screenShake = 10;
      this.spawnBurst(this.player.x, this.player.y, "#ef4444", 18);

      if (this.hull <= 0) {
        this.hull = 0;
        this.state = "gameover";
        this.audio.playGameOver();
        if (this.score >= this.bestScore) {
          this.bestScore = Math.floor(this.score);
          this.saveBestScore(this.bestScore);
        }
        this.ui.finalScore.textContent = Math.floor(this.score).toLocaleString();
        this.ui.finalBest.textContent = Math.floor(this.bestScore).toLocaleString();
        this.ui.finalLanterns.textContent = String(this.tokensCollected);
        this.ui.finalCombo.textContent = `x${this.maxCombo}`;
        this.updateOverlays();
      } else {
        this.audio.playHit();
      }
      this.syncHud();
    }

    spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 50 + Math.random() * 140;
        this.particles.push(
          new this.Particle(
            x,
            y,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed,
            color,
            0.45 + Math.random() * 0.35,
            3 + Math.random() * 2.5
          )
        );
      }
    }

    render() {
      const ctx = this.ctx;
      ctx.save();

      if (this.screenShake > 0) {
        const sx = (Math.random() - 0.5) * this.screenShake;
        const sy = (Math.random() - 0.5) * this.screenShake;
        ctx.translate(sx, sy);
      }

      // 1. Bright Cartoon Alpine Sky
      const skyGrad = ctx.createLinearGradient(0, 0, 0, this.height);
      skyGrad.addColorStop(0, "#38bdf8");
      skyGrad.addColorStop(0.55, "#7dd3fc");
      skyGrad.addColorStop(1, "#e0f2fe");
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, this.width, this.height);

      // Cheerful Cartoon Sun
      const sunX = this.width * 0.84;
      const sunY = this.height * 0.16;
      ctx.fillStyle = "rgba(254, 240, 138, 0.35)";
      ctx.beginPath();
      ctx.arc(sunX, sunY, 54, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fde047";
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 2. Drifting Cartoon Clouds
      for (let i = 0; i < this.clouds.length; i++) {
        this.clouds[i].draw(ctx);
      }

      // 3. Layered Cartoon Mountains
      this.drawCartoonMountains(ctx);

      // 4. Background Scenic Cable & Gondola
      const scenicY = this.height * 0.21;
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, scenicY);
      ctx.quadraticCurveTo(this.width * 0.5, scenicY + 18, this.width, scenicY);
      ctx.stroke();
      this.drawCartoonCabin(ctx, this.scenicGondolaX, scenicY + 28, 0.04, "#14b8a6", "#0f766e", 0.55, false, 0);

      // 5. Tramway Support Pylons with Rotating Bullwheel Gears
      this.drawPylonsAndGears(ctx);

      // 6. Main Aerial Tramway Cables
      this.drawMainCables(ctx);

      // 7. Strobe Freeze / Flash Overlay
      if (this.freezeTimer > 0) {
        ctx.fillStyle = "rgba(56, 189, 248, 0.16)";
        ctx.fillRect(0, 0, this.width, this.height);
      } else if (this.strobeLight > 0.85) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        ctx.fillRect(0, 0, this.width, this.height);
      }

      // 8. Collectibles, Hazards & Player Gondola
      for (let i = 0; i < this.collectibles.length; i++) {
        this.collectibles[i].draw(ctx);
      }
      for (let i = 0; i < this.hazards.length; i++) {
        this.hazards[i].draw(ctx);
      }

      // Draw player's overhead cable clamp connection to nearest cable
      this.player.draw(ctx, this.strobeLight);

      // 9. Particles
      for (let i = 0; i < this.particles.length; i++) {
        this.particles[i].draw(ctx);
      }

      // 10. Foreground Alpine Pine Valley & Station Gears
      this.drawForegroundValley(ctx);

      // 11. Floating Strobe Banner
      if (this.flashBannerTimer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.flashBannerTimer * 1.4);
        ctx.font = "900 20px 'Trebuchet MS', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.lineWidth = 5;
        ctx.strokeStyle = OUTLINE;
        ctx.strokeText(this.flashBannerText, this.width * 0.5, 92);
        ctx.fillStyle = "#fde047";
        ctx.fillText(this.flashBannerText, this.width * 0.5, 92);
        ctx.restore();
      }

      ctx.restore();
    }

    drawCartoonMountains(ctx) {
      const baseH = this.height * 0.82;

      // Far snow-capped mountain range
      const farPeaks = [
        { x: -120, w: 340, h: 250 },
        { x: 160, w: 380, h: 310 },
        { x: 480, w: 360, h: 270 },
        { x: 780, w: 400, h: 330 },
        { x: 1120, w: 360, h: 260 }
      ];

      for (let pass = 0; pass < 2; pass++) {
        const shift = -this.mountainOffset + pass * this.width;
        for (let i = 0; i < farPeaks.length; i++) {
          const p = farPeaks[i];
          const px = p.x + shift;
          const peakX = px + p.w * 0.5;
          const peakY = baseH - p.h;

          // Mountain body
          ctx.fillStyle = "#64748b";
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(px, baseH);
          ctx.lineTo(peakX, peakY);
          ctx.lineTo(px + p.w, baseH);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Snow cap
          ctx.fillStyle = "#f8fafc";
          ctx.beginPath();
          ctx.moveTo(peakX, peakY);
          ctx.lineTo(peakX - p.w * 0.16, peakY + p.h * 0.32);
          ctx.lineTo(peakX - p.w * 0.05, peakY + p.h * 0.25);
          ctx.lineTo(peakX + p.w * 0.06, peakY + p.h * 0.34);
          ctx.lineTo(peakX + p.w * 0.16, peakY + p.h * 0.28);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Midground green alpine hills
      const midY = this.height * 0.84;
      ctx.fillStyle = "#22c55e";
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, this.height);
      ctx.lineTo(0, midY - 30);
      ctx.quadraticCurveTo(this.width * 0.25, midY - 95, this.width * 0.5, midY - 35);
      ctx.quadraticCurveTo(this.width * 0.78, midY + 25, this.width, midY - 55);
      ctx.lineTo(this.width, this.height);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    drawPylonsAndGears(ctx) {
      const cables = this.getCableYPositions();
      const topCable = cables[0];
      const groundY = this.height * 0.9;

      for (let px = -this.pylonOffset; px < this.width + 200; px += 420) {
        if (px < -100) continue;

        // Steel lattice pylon tower
        ctx.fillStyle = "#94a3b8";
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(px - 22, groundY);
        ctx.lineTo(px - 8, topCable - 12);
        ctx.lineTo(px + 8, topCable - 12);
        ctx.lineTo(px + 22, groundY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Crossbar
        ctx.fillStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.roundRect(px - 32, topCable - 18, 64, 12, 5);
        ctx.fill();
        ctx.stroke();

        // Rotating bullwheel gears on the pylon!
        this.drawCartoonGear(ctx, px - 22, topCable - 12, 16, 11, 8, this.gearAngle, "#fbbf24", "#ffffff");
        this.drawCartoonGear(ctx, px + 22, topCable - 12, 16, 11, 8, -this.gearAngle, "#fbbf24", "#ffffff");
      }
    }

    drawMainCables(ctx) {
      const cables = this.getCableYPositions();
      for (let i = 0; i < cables.length; i++) {
        const cy = cables[i];
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, cy);
        ctx.lineTo(this.width, cy);
        ctx.stroke();

        // Moving cable markers
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 36]);
        ctx.lineDashOffset = (this.pylonOffset * 2) % 48;
        ctx.beginPath();
        ctx.moveTo(0, cy);
        ctx.lineTo(this.width, cy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    drawForegroundValley(ctx) {
      const y = this.height * 0.87;
      ctx.fillStyle = "#16a34a";
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, this.height);
      ctx.lineTo(0, y);
      ctx.quadraticCurveTo(this.width * 0.35, y - 24, this.width * 0.65, y + 8);
      ctx.quadraticCurveTo(this.width * 0.85, y + 26, this.width, y - 10);
      ctx.lineTo(this.width, this.height);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cute cartoon pine trees
      for (let tx = 40; tx < this.width; tx += 110) {
        const ty = y + ((tx * 17) % 18);
        ctx.fillStyle = "#15803d";
        ctx.beginPath();
        ctx.moveTo(tx, ty - 34);
        ctx.lineTo(tx - 16, ty);
        ctx.lineTo(tx + 16, ty);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Corner Station Bullwheel Gears (left & right decorative rotating gears)
      this.drawCartoonGear(ctx, 28, this.height - 28, 34, 24, 12, this.gearAngle, "#f97316", "#fef3c7");
      this.drawCartoonGear(ctx, this.width - 28, this.height - 28, 34, 24, 12, -this.gearAngle, "#f97316", "#fef3c7");
    }
  }

  global.GondolaNS = global.GondolaNS || {};
  global.GondolaNS.GondolaStroboscopeGame = GondolaStroboscopeGame;
})(window);
