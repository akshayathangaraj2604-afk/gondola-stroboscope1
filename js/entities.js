(function (global) {
  "use strict";

  class Gondola {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.width = 26;
      this.height = 76;
      this.tilt = 0;
      this.oarPhase = 0;
      this.invulnTimer = 0;
    }

    update(dt, input, bounds) {
      const accelX = 1480;
      const accelY = 980;
      const maxVx = 340;
      const maxVy = 230;
      const damping = Math.pow(0.0018, dt);

      if (input.left) this.vx -= accelX * dt;
      if (input.right) this.vx += accelX * dt;
      if (input.up) this.vy -= accelY * dt;
      if (input.down) this.vy += accelY * dt;

      if (!input.left && !input.right) {
        this.vx *= damping;
      }
      if (!input.up && !input.down) {
        this.vy *= damping;
      }

      this.vx = Math.max(-maxVx, Math.min(maxVx, this.vx));
      this.vy = Math.max(-maxVy, Math.min(maxVy, this.vy));

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      const marginX = bounds.canalLeft + 24;
      const maxX = bounds.canalRight - 24;
      if (this.x < marginX) {
        this.x = marginX;
        this.vx = Math.max(0, this.vx);
      } else if (this.x > maxX) {
        this.x = maxX;
        this.vx = Math.min(0, this.vx);
      }

      const minY = bounds.height * 0.22;
      const maxY = bounds.height - 58;
      if (this.y < minY) {
        this.y = minY;
        this.vy = Math.max(0, this.vy);
      } else if (this.y > maxY) {
        this.y = maxY;
        this.vy = Math.min(0, this.vy);
      }

      const targetTilt = (this.vx / maxVx) * 0.24;
      this.tilt += (targetTilt - this.tilt) * Math.min(1, dt * 12);
      this.oarPhase += dt * (4.5 + Math.abs(this.vy) * 0.015);

      if (this.invulnTimer > 0) {
        this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      }
    }

    getHitbox() {
      return {
        x: this.x,
        y: this.y,
        rx: 11,
        ry: 28
      };
    }

    draw(ctx, strobeLight) {
      if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 16) % 2 === 0) {
        return;
      }

      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.tilt);

      // Oars
      const oarSwing = Math.sin(this.oarPhase) * 0.35;
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";

      ctx.save();
      ctx.translate(-11, 6);
      ctx.rotate(-0.45 + oarSwing);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-22, 12);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(11, 6);
      ctx.rotate(0.45 - oarSwing);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(22, 12);
      ctx.stroke();
      ctx.restore();

      // Gondola hull
      ctx.beginPath();
      ctx.moveTo(0, -38);
      ctx.quadraticCurveTo(15, -14, 12, 18);
      ctx.quadraticCurveTo(7, 36, 0, 40);
      ctx.quadraticCurveTo(-7, 36, -12, 18);
      ctx.quadraticCurveTo(-15, -14, 0, -38);
      ctx.closePath();

      const hullGrad = ctx.createLinearGradient(-12, 0, 12, 0);
      hullGrad.addColorStop(0, "#0f172a");
      hullGrad.addColorStop(0.5, "#1e293b");
      hullGrad.addColorStop(1, "#0b1120");
      ctx.fillStyle = hullGrad;
      ctx.fill();

      ctx.lineWidth = 1.6;
      ctx.strokeStyle = strobeLight > 0.45 ? "#7dd3fc" : "#475569";
      ctx.stroke();

      // Cabin / Felze accent
      ctx.fillStyle = "#be123c";
      ctx.beginPath();
      ctx.roundRect(-7, -4, 14, 18, 4);
      ctx.fill();

      // Prow ferro (metallic ornament)
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -38);
      ctx.lineTo(0, -45);
      ctx.stroke();

      // Warm bow lantern glow
      const glow = ctx.createRadialGradient(0, -33, 1, 0, -33, 20);
      glow.addColorStop(0, "rgba(251, 191, 36, 0.95)");
      glow.addColorStop(0.4, "rgba(251, 191, 36, 0.35)");
      glow.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -33, 20, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(0, -33, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  class Hazard {
    constructor(type, x, y, speed, canalBounds) {
      this.type = type; // 'rock' | 'buoy' | 'wheel' | 'rival'
      this.x = x;
      this.baseX = x;
      this.y = y;
      this.speed = speed;
      this.canalBounds = canalBounds;
      this.phase = Math.random() * Math.PI * 2;
      this.angle = 0;
      this.frozen = false;

      if (type === "rock") {
        this.radius = 18 + Math.random() * 9;
      } else if (type === "buoy") {
        this.radius = 15;
        this.swingAmp = 42 + Math.random() * 34;
        this.swingSpeed = 2.1 + Math.random() * 1.1;
      } else if (type === "wheel") {
        this.radius = 30;
        this.spinSpeed = (Math.random() < 0.5 ? 1 : -1) * (2.6 + Math.random() * 1.4);
      } else {
        this.radius = 17;
        this.extraSpeed = 75 + Math.random() * 45;
      }
    }

    update(dt, scrollSpeed, isFrozen) {
      this.frozen = isFrozen;
      const effectiveScroll = isFrozen ? scrollSpeed * 0.45 : scrollSpeed;
      this.y += effectiveScroll * dt;

      if (!isFrozen) {
        if (this.type === "buoy") {
          this.phase += dt * this.swingSpeed;
          const nextX = this.baseX + Math.sin(this.phase) * this.swingAmp;
          this.x = Math.max(
            this.canalBounds.left + this.radius + 8,
            Math.min(this.canalBounds.right - this.radius - 8, nextX)
          );
        } else if (this.type === "wheel") {
          this.angle += dt * this.spinSpeed;
        } else if (this.type === "rival") {
          this.y += this.extraSpeed * dt;
        }
      }
    }

    draw(ctx, strobeLight) {
      // Visibility depends on strobe light or freeze state
      const visibility = this.frozen ? 0.95 : 0.22 + strobeLight * 0.78;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.globalAlpha = visibility;

      if (this.type === "rock") {
        ctx.fillStyle = "#334155";
        ctx.strokeStyle = strobeLight > 0.5 ? "#94a3b8" : "#1e293b";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const r = this.radius * (0.8 + ((i * 37) % 10) * 0.03);
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r * 0.85;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (this.type === "buoy") {
        ctx.fillStyle = this.frozen ? "#38bdf8" : "#f43f5e";
        ctx.beginPath();
        ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fef2f2";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = "#fef08a";
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === "wheel") {
        ctx.rotate(this.angle);
        ctx.strokeStyle = this.frozen ? "#38bdf8" : "#fb7185";
        ctx.lineWidth = 4;
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * -this.radius, Math.sin(a) * -this.radius);
          ctx.lineTo(Math.cos(a) * this.radius, Math.sin(a) * this.radius);
          ctx.stroke();
        }
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (this.type === "rival") {
        ctx.fillStyle = "#1e1b4b";
        ctx.strokeStyle = this.frozen ? "#38bdf8" : "#c084fc";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 28);
        ctx.quadraticCurveTo(12, 0, 0, -28);
        ctx.quadraticCurveTo(-12, 0, 0, 28);
        ctx.fill();
        ctx.stroke();
      }

      if (this.frozen) {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.7)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, this.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  class Collectible {
    constructor(type, x, y) {
      this.type = type; // 'lantern' | 'prism'
      this.x = x;
      this.y = y;
      this.radius = type === "prism" ? 14 : 12;
      this.bobPhase = Math.random() * Math.PI * 2;
      this.collected = false;
    }

    update(dt, scrollSpeed) {
      this.y += scrollSpeed * dt;
      this.bobPhase += dt * 4;
    }

    draw(ctx) {
      const bob = Math.sin(this.bobPhase) * 3;
      ctx.save();
      ctx.translate(this.x, this.y + bob);

      if (this.type === "lantern") {
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
        g.addColorStop(0, "rgba(251, 191, 36, 0.95)");
        g.addColorStop(0.5, "rgba(245, 158, 11, 0.3)");
        g.addColorStop(1, "rgba(245, 158, 11, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#fbbf24";
        ctx.strokeStyle = "#fef3c7";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-7, -9, 14, 18, 4);
        ctx.fill();
        ctx.stroke();
      } else {
        // Strobe Prism
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
        g.addColorStop(0, "rgba(56, 189, 248, 0.95)");
        g.addColorStop(0.5, "rgba(168, 85, 247, 0.35)");
        g.addColorStop(1, "rgba(56, 189, 248, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(this.bobPhase * 0.4);
        ctx.fillStyle = "#38bdf8";
        ctx.strokeStyle = "#e0f2fe";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(10, 0);
        ctx.lineTo(0, 12);
        ctx.lineTo(-10, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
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
      this.size = size || 3;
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
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class Ripple {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.rx = 6;
      this.ry = 3;
      this.life = 0.7;
      this.maxLife = 0.7;
    }

    update(dt, scrollSpeed) {
      this.y += scrollSpeed * 0.55 * dt;
      this.rx += 26 * dt;
      this.ry += 12 * dt;
      this.life -= dt;
    }

    draw(ctx) {
      const alpha = Math.max(0, (this.life / this.maxLife) * 0.35);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "#7dd3fc";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y, this.rx, this.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  global.GondolaNS = global.GondolaNS || {};
  global.GondolaNS.Gondola = Gondola;
  global.GondolaNS.Hazard = Hazard;
  global.GondolaNS.Collectible = Collectible;
  global.GondolaNS.Particle = Particle;
  global.GondolaNS.Ripple = Ripple;
})(window);
