(function (global) {
  "use strict";

  document.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("game-canvas");
    if (!canvas) return;

    const ui = {
      hud: document.getElementById("hud"),
      hudScore: document.getElementById("hud-score"),
      hudBest: document.getElementById("hud-best"),
      hudLevel: document.getElementById("hud-level"),
      comboPill: document.getElementById("combo-pill"),
      hudCombo: document.getElementById("hud-combo"),
      hudStrobeBar: document.getElementById("hud-strobe-bar"),
      hudHull: document.getElementById("hud-hull"),
      startScreen: document.getElementById("screen-start"),
      instructionsScreen: document.getElementById("screen-instructions"),
      levelsScreen: document.getElementById("screen-levels"),
      startSelectedLevel: document.getElementById("start-selected-level"),
      pauseScreen: document.getElementById("screen-pause"),
      gameOverScreen: document.getElementById("screen-gameover"),
      finalScore: document.getElementById("final-score"),
      finalBest: document.getElementById("final-best"),
      finalLanterns: document.getElementById("final-lanterns"),
      finalCombo: document.getElementById("final-combo"),
      pauseBtn: document.getElementById("btn-pause"),
      muteIcon: document.getElementById("mute-icon")
    };

    const { GondolaStroboscopeGame } = global.GondolaNS;
    const game = new GondolaStroboscopeGame(canvas, ui);

    // Start screen & modal buttons
    document.getElementById("btn-start").addEventListener("click", () => game.start());
    document.getElementById("btn-instructions").addEventListener("click", () => game.showScreen("instructions"));
    document.getElementById("btn-levels").addEventListener("click", () => game.showScreen("levels"));

    document.getElementById("btn-back-instructions").addEventListener("click", () => game.showScreen("start"));
    document.getElementById("btn-play-instructions").addEventListener("click", () => game.start());

    document.getElementById("btn-back-levels").addEventListener("click", () => game.showScreen("start"));
    document.getElementById("btn-play-levels").addEventListener("click", () => game.start());

    // Level selection cards
    const levelCards = document.querySelectorAll(".level-card[data-level]");
    levelCards.forEach((card) => {
      card.addEventListener("click", () => {
        levelCards.forEach((c) => c.classList.remove("selected"));
        card.classList.add("selected");
        game.setLevel(card.dataset.level);
      });
    });

    // Pause, Game Over, and Top Bar buttons
    document.getElementById("btn-resume").addEventListener("click", () => game.togglePause());
    document.getElementById("btn-restart-pause").addEventListener("click", () => game.start());
    document.getElementById("btn-menu-pause").addEventListener("click", () => game.showScreen("start"));
    document.getElementById("btn-restart").addEventListener("click", () => game.start());
    document.getElementById("btn-menu-gameover").addEventListener("click", () => game.showScreen("start"));
    document.getElementById("btn-pause").addEventListener("click", () => game.togglePause());
    document.getElementById("btn-mute").addEventListener("click", () => game.toggleMute());

    const setKey = (code, pressed) => {
      switch (code) {
        case "ArrowLeft":
        case "KeyA":
          game.input.left = pressed;
          return true;
        case "ArrowRight":
        case "KeyD":
          game.input.right = pressed;
          return true;
        case "ArrowUp":
        case "KeyW":
          game.input.up = pressed;
          return true;
        case "ArrowDown":
        case "KeyS":
          game.input.down = pressed;
          return true;
        default:
          return false;
      }
    };

    global.addEventListener("keydown", (e) => {
      if (setKey(e.code, true)) {
        e.preventDefault();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        if (game.state === "playing") {
          game.triggerStrobeFreeze();
        } else if (game.state === "start" || game.state === "gameover") {
          game.start();
        }
      } else if (e.code === "KeyP" || e.code === "Escape") {
        if (game.state === "instructions" || game.state === "levels") {
          game.showScreen("start");
        } else {
          game.togglePause();
        }
      } else if (e.code === "KeyM") {
        game.toggleMute();
      }
    });

    global.addEventListener("keyup", (e) => {
      setKey(e.code, false);
    });

    const bindHoldButton = (el, key) => {
      if (!el) return;
      const onDown = (e) => {
        e.preventDefault();
        game.input[key] = true;
      };
      const onUp = (e) => {
        e.preventDefault();
        game.input[key] = false;
      };
      el.addEventListener("pointerdown", onDown);
      el.addEventListener("pointerup", onUp);
      el.addEventListener("pointercancel", onUp);
      el.addEventListener("pointerleave", onUp);
    };

    bindHoldButton(document.getElementById("touch-up"), "up");
    bindHoldButton(document.getElementById("touch-down"), "down");
    bindHoldButton(document.getElementById("touch-left"), "left");
    bindHoldButton(document.getElementById("touch-right"), "right");

    const touchPulse = document.getElementById("touch-pulse");
    if (touchPulse) {
      touchPulse.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        game.triggerStrobeFreeze();
      });
    }

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => game.resize());
      ro.observe(canvas.parentElement);
    } else {
      global.addEventListener("resize", () => game.resize());
    }

    game.run();
  });
})(window);
