(function (global) {
  "use strict";

  const STORAGE_KEY = "gondola_stroboscope_best_v1";

  class GondolaStroboscopeGame {
    constructor(canvas, ui) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.ui = ui;

      const NS = global.GondolaNS;
      this.audio = new NS.StrobeAudio();
      this.Gondola = NS.Gondola;
      this.Hazard = NS.Hazard;
      this.Collectible = NS.Collectible;
      this.Particle = NS.Particle;
      this.Ripple = NS.Ripple;

      this.state = "start"; // 'start' | 'playing' | 'paused' | 'gameover'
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

      const bounds = this.getCanalBounds();
      if (this.player) {
        this.player.x = Math.max(bounds.left + 24, Math.min(bounds.right - 24, this.player.x));
        this.player.y = Math.min(this.height - 58, this.player.y);
      }
    }

    getCanalBounds() {
      const bankWidth = Math.max(28, Math.min(92, this.width * 0.11));
      return {
        left: bankWidth,
        right: this.width - bankWidth,
        canalLeft: bankWidth,
        canalRight: this.width - bankWidth,
        width: this.width,
        height: this.height
      };
    }

    resetWorld() {
      const bounds = this.getCanalBounds();
      this.player = new this.Gondola(this.width * 0.5, this.height * 0.76);
      this.hazards = [];
      this.collectibles = [];
      this.particles = [];
      this.ripples = [];

      this.score = 0;
      this.hull = 3;
      this.combo = 1;
      this.maxCombo = 1;
      this.comboTimer = 0;
      this.lanternsCollected = 0;

      this.strobeEnergy = 100;
      this.freezeTimer = 0;
      this.strobePhase = 0;
      this.strobeLight = 1;
      this.prevStrobeBeat = 0;
      this.flashBannerTimer = 0;
      this.flashBannerText = "";

      this.scrollSpeed = 165;
      this.hazardSpawnTimer = 0.9;
      this.collectibleSpawnTimer = 0.6;
      this.rippleTimer = 0;
      this.waterOffset = 0;
      this.screenShake = 0;

      this.syncHud();
    }

    start() {
      this.audio.ensureContext();
      this.resetWorld();
      this.state = "playing";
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

      // Perfect sync bonus if triggered on a strobe flash
      if (this.strobeLight >= 0.55) {
        this.combo = Math.min(8, this.combo + 1);
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.comboTimer = 5.0;
        this.score += 150 * this.combo;
        this.showBanner("PERFECT STROBE SYNC!");
      } else {
        this.showBanner("STROBE FREEZE");
      }

      this.spawnBurst(this.player.x, this.player.y, "#38bdf8", 18);
      this.syncHud();
    }

    showBanner(text) {
      this.flashBannerText = text;
      this.flashBannerTimer = 1.1;
    }

    updateOverlays() {
      const { hud, startScreen, pauseScreen, gameOverScreen, pauseBtn } = this.ui;
      hud.classList.toggle("hidden", this.state === "start");
      startScreen.classList.toggle("hidden", this.state !== "start");
      pauseScreen.classList.toggle("hidden", this.state !== "paused");
      gameOverScreen.classList.toggle("hidden", this.state !== "gameover");
      pauseBtn.textContent = this.state === "paused" ? "Resume" : "Pause";
    }

    syncHud() {
      this.ui.hudScore.textContent = Math.floor(this.score).toLocaleString();
      this.ui.hudBest.textContent = Math.floor(this.bestScore).toLocaleString();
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
        } else if (this.state === "start") {
          this.updateIdleBackground(dt);
        }

        this.render();
        this.rafId = global.requestAnimationFrame(loop);
      };
      this.rafId = global.requestAnimationFrame(loop);
    }

    updateIdleBackground(dt) {
      this.waterOffset = (this.waterOffset + 70 * dt) % 80;
      this.strobePhase += dt * 1.1;
      const wave = Math.sin(this.strobePhase * Math.PI * 2);
      this.strobeLight = wave > 0.2 ? 0.95 : 0.28;
    }

    update(dt) {
      const bounds = this.getCanalBounds();

      // Difficulty scaling
      this.scrollSpeed = Math.min(340, 165 + this.score * 0.018);
      this.waterOffset = (this.waterOffset + this.scrollSpeed * dt) % 80;
      this.score += dt * 22 * this.combo;

      if (this.score > this.bestScore) {
        this.bestScore = Math.floor(this.score);
      }

      // Strobe oscillator
      const strobeHz = Math.min(1.85, 1.15 + this.score * 0.00004);
      this.strobePhase += dt * strobeHz;
      const beatIndex = Math.floor(this.strobePhase);
      const frac = this.strobePhase - beatIndex;
      // Sharp flash on beat, gradual decay into twilight
      this.strobeLight = frac < 0.28 ? 1.0 : Math.max(0.16, 1.0 - (frac - 0.28) * 1.7);

      if (beatIndex > this.prevStrobeBeat) {
        this.prevStrobeBeat = beatIndex;
        this.audio.playStrobeTick(beatIndex % 4 === 0);
      }

      if (this.freezeTimer > 0) {
        this.freezeTimer = Math.max(0, this.freezeTimer - dt);
        this.strobeLight = 0.92;
      } else {
        this.strobeEnergy = Math.min(100, this.strobeEnergy + dt * 9.5);
      }

      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.combo = 1;
        }
      }

      if (this.flashBannerTimer > 0) {
        this.flashBannerTimer = Math.max(0, this.flashBannerTimer - dt);
      }
      if (this.screenShake > 0) {
        this.screenShake = Math.max(0, this.screenShake - dt * 28);
      }

      this.player.update(dt, this.input, bounds);

      // Wake ripples
      this.rippleTimer -= dt;
      if (this.rippleTimer <= 0) {
        this.rippleTimer = 0.14;
        this.ripples.push(new this.Ripple(this.player.x, this.player.y + 34));
      }

      // Spawn hazards
      this.hazardSpawnTimer -= dt;
      if (this.hazardSpawnTimer <= 0) {
        this.spawnHazard(bounds);
        const minGap = Math.max(0.42, 1.15 - this.score * 0.00012);
        this.hazardSpawnTimer = minGap + Math.random() * 0.45;
      }

      // Spawn collectibles
      this.collectibleSpawnTimer -= dt;
      if (this.collectibleSpawnTimer <= 0) {
        this.spawnCollectible(bounds);
        this.collectibleSpawnTimer = 0.85 + Math.random() * 0.65;
      }

      const isFrozen = this.freezeTimer > 0;

      // Update hazards & check collisions
      const pHit = this.player.getHitbox();
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        h.update(dt, this.scrollSpeed, isFrozen);

        if (h.y > this.height + 80) {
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

        if (c.y > this.height + 60) {
          this.collectibles.splice(i, 1);
          continue;
        }

        if (this.circleEllipseCollide(c.x, c.y, c.radius + 8, pHit)) {
          this.collectItem(c);
          this.collectibles.splice(i, 1);
        }
      }

      // Update ripples & particles
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        this.ripples[i].update(dt, this.scrollSpeed);
        if (this.ripples[i].life <= 0) this.ripples.splice(i, 1);
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        this.particles[i].update(dt);
        if (this.particles[i].life <= 0) this.particles.splice(i, 1);
      }

      this.syncHud();
    }

    spawnHazard(bounds) {
      const types = ["rock", "buoy", "wheel", "rival"];
      const roll = Math.random();
      let type = types[0];
      if (roll > 0.78) type = "rival";
      else if (roll > 0.52) type = "wheel";
      else if (roll > 0.28) type = "buoy";

      const margin = 36;
      const span = Math.max(40, bounds.right - bounds.left - margin * 2);
      const x = bounds.left + margin + Math.random() * span;
      this.hazards.push(new this.Hazard(type, x, -50, this.scrollSpeed, bounds));
    }

    spawnCollectible(bounds) {
      const margin = 34;
      const span = Math.max(40, bounds.right - bounds.left - margin * 2);
      const x = bounds.left + margin + Math.random() * span;
      const type = Math.random() < 0.18 ? "prism" : "lantern";
      this.collectibles.push(new this.Collectible(type, x, -30));
    }

    circleEllipseCollide(cx, cy, cr, rect) {
      const dx = (cx - rect.x) / (rect.rx + cr);
      const dy = (cy - rect.y) / (rect.ry + cr);
      return dx * dx + dy * dy <= 1;
    }

    collectItem(item) {
      if (item.type === "lantern") {
        this.lanternsCollected += 1;
        this.combo = Math.min(8, this.combo + 1);
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.comboTimer = 4.2;
        this.score += 100 * this.combo;
        this.strobeEnergy = Math.min(100, this.strobeEnergy + 14);
        this.audio.playLantern(this.combo);
        this.spawnBurst(item.x, item.y, "#fbbf24", 12);
      } else {
        this.lanternsCollected += 1;
        this.score += 250 * this.combo;
        this.strobeEnergy = Math.min(100, this.strobeEnergy + 40);
        this.audio.playPrism();
        this.spawnBurst(item.x, item.y, "#38bdf8", 18);
        this.showBanner("STROBE PRISM +40%");
      }
    }

    handlePlayerHit() {
      this.hull -= 1;
      this.combo = 1;
      this.comboTimer = 0;
      this.player.invulnTimer = 1.6;
      this.screenShake = 10;
      this.spawnBurst(this.player.x, this.player.y, "#fb7185", 20);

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
        this.ui.finalLanterns.textContent = String(this.lanternsCollected);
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
        const speed = 45 + Math.random() * 140;
        this.particles.push(
          new this.Particle(
            x,
            y,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed,
            color,
            0.45 + Math.random() * 0.35,
            2.5 + Math.random() * 2.5
          )
        );
      }
    }

    render() {
      const ctx = this.ctx;
      const bounds = this.getCanalBounds();

      ctx.save();
      if (this.screenShake > 0) {
        const sx = (Math.random() - 0.5) * this.screenShake;
        const sy = (Math.random() - 0.5) * this.screenShake;
        ctx.translate(sx, sy);
      }

      // Canal water background
      const waterGrad = ctx.createLinearGradient(0, 0, 0, this.height);
      waterGrad.addColorStop(0, "#050b1a");
      waterGrad.addColorStop(0.5, "#09162e");
      waterGrad.addColorStop(1, "#060d1f");
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, 0, this.width, this.height);

      // Strobe ambient illumination wash
      if (this.freezeTimer > 0) {
        ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
        ctx.fillRect(bounds.left, 0, bounds.right - bounds.left, this.height);
      } else {
        const lightAlpha = this.strobeLight * 0.11;
        ctx.fillStyle = `rgba(186, 230, 253, ${lightAlpha.toFixed(3)})`;
        ctx.fillRect(bounds.left, 0, bounds.right - bounds.left, this.height);
      }

      // Sweeping strobe lighthouse beam from top center
      ctx.save();
      const beamSweep = Math.sin(this.strobePhase * Math.PI) * (this.width * 0.24);
      const beamGrad = ctx.createLinearGradient(this.width * 0.5, 0, this.width * 0.5 + beamSweep, this.height);
      beamGrad.addColorStop(0, `rgba(125, 211, 252, ${(this.strobeLight * 0.22).toFixed(3)})`);
      beamGrad.addColorStop(1, "rgba(125, 211, 252, 0)");
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(this.width * 0.5 - 16, 0);
      ctx.lineTo(this.width * 0.5 + 16, 0);
      ctx.lineTo(this.width * 0.5 + beamSweep + 160, this.height);
      ctx.lineTo(this.width * 0.5 + beamSweep - 160, this.height);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Scrolling water shimmer lines
      ctx.strokeStyle = `rgba(125, 211, 252, ${(0.06 + this.strobeLight * 0.08).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      for (let y = this.waterOffset - 80; y < this.height; y += 80) {
        for (let x = bounds.left + 32; x < bounds.right - 32; x += 95) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + 24);
          ctx.stroke();
        }
      }

      // Ripples
      for (let i = 0; i < this.ripples.length; i++) {
        this.ripples[i].draw(ctx);
      }

      // Collectibles & Hazards
      for (let i = 0; i < this.collectibles.length; i++) {
        this.collectibles[i].draw(ctx);
      }
      for (let i = 0; i < this.hazards.length; i++) {
        this.hazards[i].draw(ctx, this.strobeLight);
      }

      // Player Gondola
      this.player.draw(ctx, this.strobeLight);

      // Particles
      for (let i = 0; i < this.particles.length; i++) {
        this.particles[i].draw(ctx);
      }

      // Venetian Canal Banks (left & right stone quays)
      this.drawCanalBanks(ctx, bounds);

      // Strobe Freeze / Sync floating banner
      if (this.flashBannerTimer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.flashBannerTimer * 1.4);
        ctx.font = "700 18px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#e0f2fe";
        ctx.shadowColor = "#38bdf8";
        ctx.shadowBlur = 12;
        ctx.fillText(this.flashBannerText, this.width * 0.5, 92);
        ctx.restore();
      }

      ctx.restore();
    }

    drawCanalBanks(ctx, bounds) {
      ctx.fillStyle = "#0b1222";
      ctx.fillRect(0, 0, bounds.left, this.height);
      ctx.fillRect(bounds.right, 0, this.width - bounds.right, this.height);

      // Quay edge highlight
      ctx.strokeStyle = this.strobeLight > 0.5 ? "#38bdf8" : "#1e293b";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bounds.left, 0);
      ctx.lineTo(bounds.left, this.height);
      ctx.moveTo(bounds.right, 0);
      ctx.lineTo(bounds.right, this.height);
      ctx.stroke();

      // Mooring posts along the banks
      for (let y = this.waterOffset - 80; y < this.height; y += 80) {
        ctx.fillStyle = "#be123c";
        ctx.beginPath();
        ctx.arc(bounds.left - 10, y + 20, 4.5, 0, Math.PI * 2);
        ctx.arc(bounds.right + 10, y + 55, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  global.GondolaNS = global.GondolaNS || {};
  global.GondolaNS.GondolaStroboscopeGame = GondolaStroboscopeGame;
})(window);
