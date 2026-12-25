/*
 * The offline page's script: a scoop of cookie dough that jumps over rolling pins, and the check whether the internet
 * is back. route.ts puts this file inside the page, together with PAGE (the texts and drawings).
 */
(() => {
  const { dough, chips, en, nl } = window.PAGE;
  let texts = en;
  let best = 0;
  try {
    if (localStorage.getItem("sd-lang") === "nl") {
      texts = nl;
      document.documentElement.lang = "nl";
    }
    best = Number(localStorage.getItem("sd-offline-best")) || 0;
  } catch {
    // No storage: English, and the best score only lasts as long as the page
  }

  const $ = (id) => document.getElementById(id);
  const canvas = $("game");
  const ctx = canvas.getContext("2d");
  const button = $("button");
  const doughPath = new Path2D(dough);
  const chipPaths = chips.map((d) => new Path2D(d));

  // ---- The game. Distances are in its own units: the counter is at 0, up is positive, 1 second is 1.
  const HEIGHT = 230;
  const COUNTER = 34;
  const SCOOP_X = 74;
  const SCOOP_SCALE = 0.31;
  const GRAVITY = 2500;
  const JUMP = 800;
  /** Letting go early makes a jump lower. */
  const SHORT_JUMP = 380;
  const FIRST_SPEED = 300;

  let width = 700;
  let scale = 1;
  const game = {
    mode: "ready", // "ready", "running" or "over"
    y: 0,
    vy: 0,
    holding: false,
    squish: 0,
    vSquish: 0,
    speed: FIRST_SPEED,
    distance: 0,
    pins: [],
    nextPin: 0,
    overFor: 0,
    crumbs: [],
  };

  const score = () => Math.floor(game.distance / 40);
  const topSpeed = () => (width < 560 ? 540 : 700);

  const start = () => {
    Object.assign(game, { mode: "running", y: 0, vy: 0, speed: FIRST_SPEED, distance: 0, pins: [], crumbs: [] });
    game.nextPin = Math.max(240, width * 0.45);
    say();
  };

  const jump = () => {
    if (game.y > 0) return;
    game.vy = JUMP;
    game.y = 0.01;
    game.vSquish = -3;
  };

  const press = () => {
    game.holding = true;
    if (game.mode === "running") jump();
    // A short wait, so a jump that came too late doesn't start the next run
    else if (game.mode === "ready" || game.overFor > 0.5) {
      start();
      jump();
    }
  };

  const crash = () => {
    game.mode = "over";
    game.overFor = 0;
    game.crumbs = Array.from({ length: 14 }, () => ({
      x: SCOOP_X + (Math.random() - 0.5) * 40,
      y: 10 + Math.random() * 30,
      vx: (Math.random() - 0.4) * 320,
      vy: 120 + Math.random() * 320,
      r: 1.5 + Math.random() * 3,
    }));
    if (score() > best) {
      best = score();
      try {
        localStorage.setItem("sd-offline-best", String(best));
      } catch {
        // Then it's forgotten when the page closes
      }
    }
    say();
    leaveSoon();
  };

  /** A rolling pin standing up, one lying down, or two next to each other. */
  const newPin = () => {
    const kind = Math.random();
    if (kind < 0.45) return { x: width + 20, w: 19, h: 56 + Math.random() * 18, count: 1 };
    if (kind < 0.75 || game.speed < 380) return { x: width + 20, w: 92, h: 21, count: 1, lying: true };
    return { x: width + 20, w: 19, h: 54, count: 2 };
  };

  const pinWidth = (pin) => pin.w * pin.count + (pin.count - 1) * 5;

  const step = (dt) => {
    game.vSquish += (-300 * game.squish - 14 * game.vSquish) * dt;
    game.squish = Math.max(-0.25, Math.min(0.3, game.squish + game.vSquish * dt));

    if (game.y > 0) {
      game.vy -= GRAVITY * dt;
      if (!game.holding && game.vy > SHORT_JUMP) game.vy = SHORT_JUMP;
      game.y += game.vy * dt;
      if (game.y <= 0) {
        game.y = 0;
        game.vSquish = game.mode === "running" ? 4 : 0;
        for (let i = 0; i < 4 && game.mode === "running"; i++)
          game.crumbs.push({
            x: SCOOP_X + (Math.random() - 0.5) * 50,
            y: 2,
            vx: -game.speed * 0.4 + (Math.random() - 0.5) * 120,
            vy: 60 + Math.random() * 90,
            r: 1 + Math.random() * 1.8,
          });
      }
    }
    for (const c of game.crumbs) {
      c.vy -= 1100 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
    }
    game.crumbs = game.crumbs.filter((c) => c.y > -COUNTER);

    if (game.mode === "over") game.overFor += dt;
    if (game.mode !== "running") return;

    game.speed = Math.min(topSpeed(), game.speed + 7 * dt);
    const moved = game.speed * dt;
    game.distance += moved;
    for (const pin of game.pins) pin.x -= moved;
    game.pins = game.pins.filter((pin) => pin.x > -120);
    game.nextPin -= moved;
    if (game.nextPin <= 0) {
      const pin = newPin();
      game.pins.push(pin);
      // Always enough room to land and jump again
      game.nextPin = pinWidth(pin) + game.speed * 0.72 + 110 + Math.random() ** 1.5 * 320;
    }

    // A bit smaller than it looks, so a near miss is a miss. The scoop is round: narrower at the top.
    const hit = game.pins.some((pin) => {
      const left = pin.x + 4;
      const right = pin.x + pinWidth(pin) - 4;
      return left < SCOOP_X + 24 && right > SCOOP_X - 24 && game.y < pin.h - 7;
    });
    if (hit) crash();
  };

  // ---- Drawing
  const color = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  const roundedBox = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };

  /** Drawn standing up, from its bottom left corner; lying down is the same thing on its side. */
  const drawPin = (long, thick) => {
    const handle = Math.max(9, long * 0.17);
    ctx.fillStyle = "#c4523f";
    roundedBox(thick * 0.28, -long, thick * 0.44, long, thick * 0.22);
    ctx.fillStyle = "#e6bd8c";
    roundedBox(0, -long + handle, thick, long - handle * 2, 5);
    ctx.fillStyle = "#cf9f6a";
    roundedBox(thick * 0.68, -long + handle, thick * 0.32, long - handle * 2, 5);
  };

  const drawScoop = () => {
    const flat = game.mode === "over";
    const steps = game.mode === "running" && game.y === 0 ? Math.sin(game.distance / 17) : 0;
    const wide = flat ? 1.35 : 1 + game.squish;
    const high = flat ? 0.34 : 1 - game.squish;
    ctx.save();
    ctx.translate(SCOOP_X, -game.y - Math.abs(steps) * 3);
    ctx.rotate(steps * 0.07 + (game.y > 0 && !flat ? Math.max(-0.22, Math.min(0.22, -game.vy / 3200)) : 0));
    ctx.scale(SCOOP_SCALE * wide, SCOOP_SCALE * high);
    ctx.translate(0, -94);
    ctx.fillStyle = "#d49f6b";
    ctx.fill(doughPath);
    ctx.fillStyle = "#331f16";
    for (const chip of chipPaths) ctx.fill(chip);
    ctx.restore();
  };

  const draw = () => {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, HEIGHT);
    ctx.translate(0, HEIGHT - COUNTER);

    // The counter, with specks of flour going by
    ctx.fillStyle = color("--muted");
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, 1, width, 2);
    ctx.globalAlpha = 0.4;
    for (let i = 0; i < width / 46 + 1; i++) {
      const spot = i * 46 - (game.distance % 46);
      const which = Math.floor(game.distance / 46) + i;
      roundedBox(spot, 9 + ((which * 7) % 17), 3 + ((which * 5) % 9), 2, 1);
    }
    ctx.globalAlpha = game.mode === "over" ? 0.08 : 0.13 / (1 + game.y / 60);
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(SCOOP_X, 3, 31, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    for (const pin of game.pins)
      for (let i = 0; i < pin.count; i++) {
        ctx.save();
        ctx.translate(pin.x + i * (pin.w + 5), 1);
        if (pin.lying) {
          ctx.rotate(Math.PI / 2);
          ctx.translate(-pin.h, 0);
          drawPin(pin.w, pin.h);
        } else drawPin(pin.h, pin.w);
        ctx.restore();
      }

    drawScoop();
    ctx.fillStyle = "#d49f6b";
    for (const c of game.crumbs) {
      ctx.beginPath();
      ctx.arc(c.x, -c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (game.mode !== "ready" || best) {
      ctx.textAlign = "right";
      ctx.font = `600 15px ${getComputedStyle(document.body).fontFamily}`;
      ctx.fillStyle = color("--text");
      const now = String(score());
      ctx.fillText(now, width - 8, -HEIGHT + COUNTER + 20);
      if (best) {
        ctx.fillStyle = color("--muted");
        ctx.fillText(`${texts.best} ${best}`, width - 22 - ctx.measureText(now).width, -HEIGHT + COUNTER + 20);
      }
    }
  };

  const resize = () => {
    const box = canvas.getBoundingClientRect();
    // On a phone everything is drawn a bit smaller, to see the pins coming
    width = Math.max(480, box.width);
    const dots = window.devicePixelRatio || 1;
    canvas.width = Math.round(box.width * dots);
    canvas.height = Math.round(((box.width * HEIGHT) / width) * dots);
    canvas.style.height = `${(box.width * HEIGHT) / width}px`;
    scale = canvas.width / width;
    draw();
  };

  let last = performance.now();
  const tick = (now) => {
    const elapsed = Math.min((now - last) / 1000, 0.05);
    last = now;
    const steps = Math.max(1, Math.round(elapsed * 240));
    for (let i = 0; i < steps; i++) step(elapsed / steps);
    draw();
    requestAnimationFrame(tick);
  };

  // ---- Controls: space, arrow up, or a tap anywhere
  const isJump = (e) => e.code === "Space" || e.code === "ArrowUp";
  addEventListener("keydown", (e) => {
    if (!isJump(e) || e.target === button) return;
    e.preventDefault();
    if (!e.repeat) press();
  });
  addEventListener("pointerdown", (e) => {
    if (e.target === button || e.button !== 0) return;
    // So space jumps again after the button was used
    button.blur();
    press();
  });
  const release = () => (game.holding = false);
  addEventListener("keyup", (e) => isJump(e) && release());
  addEventListener("pointerup", release);
  addEventListener("pointercancel", release);
  addEventListener("resize", resize);

  // ---- Is the internet back?
  let back = false;
  let checking = false;
  let leaving = 0;

  // The page you wanted is still in the address bar, so loading again goes there.
  const leave = () => {
    if (location.pathname === "/offline") location.replace("/");
    else location.reload();
  };
  /** Opens your page, but never in the middle of a run. */
  const leaveSoon = () => {
    clearTimeout(leaving);
    if (back) leaving = setTimeout(() => game.mode !== "running" && leave(), 2500);
  };

  const say = () => {
    const running = game.mode === "running";
    $("title").textContent = back ? texts.online : texts.offline;
    $("text").textContent = back
      ? running
        ? texts.finish
        : texts.opening
      : game.mode === "over"
        ? texts.over
        : texts.how;
    $("note").textContent = back ? "" : texts.checks;
    button.textContent = back ? texts.open : texts.retry;
  };

  const online = () => {
    if (back) return;
    back = true;
    say();
    if (game.mode !== "running") leaveSoon();
  };
  const check = async (asked) => {
    if (back || checking) return;
    checking = true;
    try {
      // Any answer from the site means there is internet
      await fetch(`/sw.js?check=${Date.now()}`, { method: "HEAD", cache: "no-store" });
      online();
    } catch {
      if (asked) {
        button.textContent = texts.still;
        setTimeout(say, 1600);
      }
    }
    checking = false;
  };
  addEventListener("online", () => check());
  document.addEventListener("visibilitychange", () => !document.hidden && check());
  setInterval(() => !document.hidden && check(), 5000);
  button.addEventListener("click", () => (back ? leave() : check(true)));

  canvas.setAttribute("aria-label", texts.how);
  say();
  resize();
  requestAnimationFrame(tick);
  check();
})();
