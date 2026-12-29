(function (global) {
  "use strict";

  const OUTLINE = "#1e293b";

  /**
   * Draws a clean cartoon cogwheel / gear at (x, y).
   */
  function drawCartoonGear(ctx, x, y, outerR, innerR, teeth, angle, fillColor, hubColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.beginPath();
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.34;
      const a3 = a0 + step * 0.66;
      const a4 = a0 + step * 0.78;

      if (i === 0) {
        ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      } else {
        ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      }
      ctx.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
      ctx.lineTo(Math.cos(a4) * innerR, Math.sin(a4) * innerR);
    }
    ctx.closePath();

    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Inner spoke cutouts / ring
    ctx.fillStyle = hubColor || "#f8fafc";
    ctx.beginPath();
    ctx.arc(0, 0, innerR * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Spokes
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.2;
    for (let s = 0; s < 4; s++) {
      const sa = (s * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(sa) * innerR * 0.56, Math.sin(sa) * innerR * 0.56);
      ctx.stroke();
    }

    // Center rivet
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, innerR * 0.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draws a cartoon aerial tramway gondola cabin suspended from a cable grip.
   */
  function drawCartoonCabin(ctx, x, y, sway, bodyColor, roofColor, scale, hasBeacon, strobeLight) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Cable grip / trolley wheel at top (y = -42)
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-10, -47, 20, 8, 4);
    ctx.fill();
    ctx.stroke();

    // Little pulley wheels on the grip
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(-5, -43, 3, 0, Math.PI * 2);
    ctx.arc(5, -43, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Swaying hanger + cabin
    ctx.rotate(sway);

    // Hanger arm
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, -39);
    ctx.lineTo(0, -20);
    ctx.stroke();

    // Strobe beacon on roof (for player gondola)
    if (hasBeacon) {
      if (strobeLight > 0.5) {
        const glow = ctx.createRadialGradient(0, -24, 1, 0, -24, 22);
        glow.addColorStop(0, "rgba(250, 204, 21, 0.95)");
        glow.addColorStop(1, "rgba(250, 204, 21, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -24, 22, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = strobeLight > 0.5 ? "#fde047" : "#38bdf8";
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -24, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Cabin body
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-24, -20, 48, 38, 10);
    ctx.fill();
    ctx.stroke();

    // Roof cap
    ctx.fillStyle = roofColor;
    ctx.beginPath();
    ctx.roundRect(-26, -22, 52, 10, 6);
    ctx.fill();
    ctx.stroke();

    // Cream stripe
    ctx.fillStyle = "#fef3c7";
    ctx.fillRect(-22, 7, 44, 5);

    // Panoramic windows
    ctx.fillStyle = "#bae6fd";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-18, -9, 15, 14, 4);
    ctx.roundRect(3, -9, 15, 14, 4);
    ctx.fill();
    ctx.stroke();

    // Window cartoon shine
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-15, -5);
    ctx.lineTo(-10, -5);
    ctx.moveTo(6, -5);
    ctx.lineTo(11, -5);
    ctx.stroke();

    ctx.restore();
  }

  class Gondola {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.sway = 0;
      this.invulnTimer = 0;
    }

    update(dt, input, bounds) {
      const accelX = 1150;
      const accelY = 1250;
      const maxVx = 280;
      const maxVy = 310;
      const damping = Math.pow(0.002, dt);

      if (input.left) this.vx -= accelX * dt;
      if (input.right) this.vx += accelX * dt;
      if (input.up) this.vy -= accelY * dt;
      if (input.down) this.vy += accelY * dt;

      if (!input.left && !input.right) this.vx *= damping;
      if (!input.up && !input.down) this.vy *= damping;

      this.vx = Math.max(-maxVx, Math.min(maxVx, this.vx));
      this.vy = Math.max(-maxVy, Math.min(maxVy, this.vy));

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      const minX = 68;
      const maxX = Math.max(minX + 40, bounds.width * 0.65);
      if (this.x < minX) {
        this.x = minX;
        this.vx = Math.max(0, this.vx);
      } else if (this.x > maxX) {
        this.x = maxX;
        this.vx = Math.min(0, this.vx);
      }

      const minY = bounds.skyTop + 48;
      const maxY = bounds.cableBottom;
      if (this.y < minY) {
        this.y = minY;
        this.vy = Math.max(0, this.vy);
      } else if (this.y > maxY) {
        this.y = maxY;
        this.vy = Math.min(0, this.vy);
      }

      const targetSway = (-this.vx / maxVx) * 0.16;
      this.sway += (targetSway - this.sway) * Math.min(1, dt * 10);

      if (this.invulnTimer > 0) {
        this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      }
    }

    getHitbox() {
      return {
        x: this.x,
        y: this.y - 2,
        rx: 22,
        ry: 20
      };
    }

    draw(ctx, strobeLight) {
      if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 16) % 2 === 0) {
        return;
      }
      drawCartoonCabin(ctx, this.x, this.y, this.sway, "#ef4444", "#fbbf24", 1.0, true, strobeLight);
    }
  }

  class Hazard {
    constructor(type, x, y) {
      this.type = type; // 'gear' | 'cab' | 'bird'
      this.x = x;
      this.y = y;
      this.baseY = y;
      this.phase = Math.random() * Math.PI * 2;
      this.angle = 0;
      this.frozen = false;

      if (type === "gear") {
        this.radius = 25;
        this.spinSpeed = (Math.random() < 0.5 ? 1 : -1) * (3.2 + Math.random() * 1.8);
      } else if (type === "cab") {
        this.radius = 22;
        this.extraSpeed = 75 + Math.random() * 55;
        const palette = [
          ["#3b82f6", "#1d4ed8"],
          ["#10b981", "#047857"],
          ["#a855f7", "#7e22ce"]
        ];
        this.colors = palette[Math.floor(Math.random() * palette.length)];
      } else {
        this.radius = 16;
        this.wingPhase = Math.random() * Math.PI * 2;
        this.bobAmp = 24 + Math.random() * 22;
        this.extraSpeed = 55;
      }
    }

    update(dt, scrollSpeed, isFrozen) {
      this.frozen = isFrozen;
      const moveX = isFrozen ? scrollSpeed * 0.42 : scrollSpeed;
      this.x -= moveX * dt;

      if (!isFrozen) {
        if (this.type === "gear") {
          this.angle += dt * this.spinSpeed;
        } else if (this.type === "cab") {
          this.x -= this.extraSpeed * dt;
          this.phase += dt * 3;
        } else if (this.type === "bird") {
          this.x -= this.extraSpeed * dt;
          this.wingPhase += dt * 11;
          this.phase += dt * 2.6;
          this.y = this.baseY + Math.sin(this.phase) * this.bobAmp;
        }
      }
    }

    draw(ctx) {
      ctx.save();
      if (this.type === "gear") {
        drawCartoonGear(
          ctx,
          this.x,
          this.y,
          this.radius,
          this.radius * 0.72,
          10,
          this.angle,
          this.frozen ? "#38bdf8" : "#fb923c",
          "#fef3c7"
        );
      } else if (this.type === "cab") {
        const sway = this.frozen ? 0 : Math.sin(this.phase) * 0.08;
        drawCartoonCabin(ctx, this.x, this.y, sway, this.colors[0], this.colors[1], 0.88, false, 0);
      } else {
        // Cartoon Alpine Bird
        ctx.translate(this.x, this.y);
        const flap = Math.sin(this.wingPhase) * 10;

        // Wings
        ctx.strokeStyle = OUTLINE;
        ctx.fillStyle = this.frozen ? "#38bdf8" : "#78350f";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(8, -14 - flap, 18, -6 - flap);
        ctx.quadraticCurveTo(8, 2, 0, 2);
        ctx.fill();
        ctx.stroke();

        // Body
        ctx.fillStyle = this.frozen ? "#7dd3fc" : "#92400e";
        ctx.beginPath();
        ctx.ellipse(0, 2, 13, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Beak
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(-20, 3);
        ctx.lineTo(-12, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Eye
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(-6, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = OUTLINE;
        ctx.beginPath();
        ctx.arc(-6.5, 0, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (this.frozen) {
        ctx.strokeStyle = "#0ea5e9";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  class Collectible {
    constructor(type, x, y) {
      this.type = type; // 'token' | 'prism'
      this.x = x;
      this.y = y;
      this.radius = type === "prism" ? 15 : 13;
      this.phase = Math.random() * Math.PI * 2;
    }

    update(dt, scrollSpeed) {
      this.x -= scrollSpeed * dt;
      this.phase += dt * 4;
    }

    draw(ctx) {
      const bob = Math.sin(this.phase) * 4;
      ctx.save();
      ctx.translate(this.x, this.y + bob);

      if (this.type === "token") {
        drawCartoonGear(ctx, 0, 0, 14, 10, 8, this.phase * 0.6, "#fbbf24", "#fef9c3");
      } else {
        ctx.rotate(this.phase * 0.5);
        ctx.fillStyle = "#38bdf8";
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(11, 0);
        ctx.lineTo(0, 14);
        ctx.lineTo(-11, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#e0f2fe";
        ctx.beginPath();
        ctx.arc(0, -3, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  class Particle {
    constructor(x, y, vx, vy, color, life, size) {
      this.x = x;
      this.y = y;
      this.vx = vx;
      this.vy = vy;
      this.color = color;
      this.life = life;
      this.maxLife = life;
      this.size = size || 4;
    }

    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= dt;
    }

    draw(ctx) {
      const alpha = Math.max(0, this.life / this.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = this.color;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  class Cloud {
    constructor(x, y, scale, speed) {
      this.x = x;
      this.y = y;
      this.scale = scale;
      this.speed = speed;
    }

    update(dt, width) {
      this.x -= this.speed * dt;
      if (this.x < -140) {
        this.x = width + 140;
      }
    }

    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.scale(this.scale, this.scale);
      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-22, 6, 16, 0, Math.PI * 2);
      ctx.arc(0, -4, 22, 0, Math.PI * 2);
      ctx.arc(24, 6, 16, 0, Math.PI * 2);
      ctx.roundRect(-26, 4, 54, 18, 9);
      ctx.fill();
      ctx.restore();
    }
  }

  global.GondolaNS = global.GondolaNS || {};
  global.GondolaNS.drawCartoonGear = drawCartoonGear;
  global.GondolaNS.drawCartoonCabin = drawCartoonCabin;
  global.GondolaNS.Gondola = Gondola;
  global.GondolaNS.Hazard = Hazard;
  global.GondolaNS.Collectible = Collectible;
  global.GondolaNS.Particle = Particle;
  global.GondolaNS.Cloud = Cloud;
})(window);
