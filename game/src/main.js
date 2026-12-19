// Barito Courier game loop: menu, sorties, scoring, upgrades, end screens,
// deterministic screenshot scenes and the autopilot balance self-test.
(function () {
  'use strict';
  var BC = window.BC;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  BC.input.bindCanvas(canvas);

  var params = new URLSearchParams(window.location.search);
  var seed = parseInt(params.get('seed') || '7', 10) || 7;

  var game = {
    state: 'menu', time: 0, sortieIndex: 0, diffKey: 'steady',
    world: null, plane: null, score: 0, streak: 0, bestStreak: 0,
    floaters: [], particles: [], objectiveText: '', crashReason: '',
    result: null, upgradeChoices: null, upgrades: {}, unlocked: 0,
    stars: {}, ringR: BC.DIFFICULTY.steady.ringR, lightning: 0,
    stallBeepAt: 0, shotMode: params.get('shot') || ''
  };

  try {
    var saved = JSON.parse(window.localStorage.getItem('barito-courier') || '{}');
    if (saved.unlocked) game.unlocked = Math.min(5, saved.unlocked);
    if (saved.stars) game.stars = saved.stars;
    if (saved.upgrades) game.upgrades = saved.upgrades;
  } catch (e) { /* private mode: fly without saving */ }

  function save() {
    try {
      window.localStorage.setItem('barito-courier', JSON.stringify({
        unlocked: game.unlocked, stars: game.stars, upgrades: game.upgrades
      }));
    } catch (e) { /* ignore */ }
  }

  function startSortie(index) {
    game.sortieIndex = BC.clamp(index, 0, BC.SORTIES.length - 1);
    game.world = BC.buildSortie(game.sortieIndex, seed);
    game.plane = BC.newPlane(game.diffKey, game.upgrades);
    game.ringR = BC.DIFFICULTY[game.diffKey].ringR;
    game.score = 0; game.streak = 0; game.bestStreak = 0;
    game.floaters = []; game.particles = [];
    game.result = null; game.upgradeChoices = null;
    game.state = 'flying';
    updateObjective();
  }

  function updateObjective() {
    var t = BC.nextTarget(game.plane, game.world);
    var obj = BC.objectivesDone(game.world);
    if (t.kind === 'ring') game.objectiveText = 'Fly through the gold ring  -  ' + obj.done + '/' + obj.total + ' objectives';
    else if (t.kind === 'drop') game.objectiveText = 'Drop a parcel on the red village target (SPACE)';
    else if (t.kind === 'rescue') game.objectiveText = 'Rescue pass: low and slow over the raft';
    else game.objectiveText = 'Land gentle between the orange runway buoys';
  }

  function floater(text, color, size) {
    game.floaters.push({ text: text, x: 640 + (Math.random() - 0.5) * 120, y: 248, life: 1.6, color: color || '#ffe9a8', size: size || 28 });
  }
  function burst(color, n) {
    for (var i = 0; i < (n || 22); i++) {
      var a = Math.random() * 6.28, v = 60 + Math.random() * 190;
      game.particles.push({ x: 640, y: 360, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, r: 2.5 + Math.random() * 4, life: 0.9, color: color });
    }
  }

  function finishSortie(sink, speed, align) {
    var obj = BC.objectivesDone(game.world);
    var grade = sink < 3 && align < 34 && speed < 42 ? 'Silk' : sink < 5.5 && align < 58 ? 'Smooth' : 'Splashy';
    var bonus = grade === 'Silk' ? 700 : grade === 'Smooth' ? 420 : 180;
    game.score += bonus + Math.round(game.plane.fuel * 4);
    var frac = obj.done / Math.max(1, obj.total);
    var stars = frac >= 0.92 && grade !== 'Splashy' ? 3 : frac >= 0.65 ? 2 : 1;
    game.result = {
      stars: stars, grade: grade,
      objectives: obj.done + '/' + obj.total,
      fuel: Math.round(game.plane.fuel / game.plane.fuelMax * 100),
      hull: Math.round(game.plane.hull / game.plane.hullMax * 100)
    };
    if (!game.stars[game.sortieIndex] || stars > game.stars[game.sortieIndex]) game.stars[game.sortieIndex] = stars;
    game.unlocked = Math.min(5, Math.max(game.unlocked, game.sortieIndex + 1));
    var pool = BC.UPGRADES.filter(function (u) { return !game.upgrades[u.id]; });
    game.upgradeChoices = pool.length && game.sortieIndex < 5 ? pool.slice(0, 3) : null;
    game.state = 'complete';
    BC.audio.win(); burst('#ffc93c', 42); save();
  }

  function crash(reason) {
    game.crashReason = reason;
    game.state = 'crashed';
    BC.audio.splash(true); BC.audio.lose(); burst('#ff9da6', 34);
  }

  function handleEvents(events) {
    events.forEach(function (e) {
      var parts = e.split(':');
      if (parts[0] === 'ring') {
        game.streak++; game.bestStreak = Math.max(game.bestStreak, game.streak);
        var pts = Math.round(parseInt(parts[1], 10) * BC.DIFFICULTY[game.diffKey].scoreMul * (1 + game.streak * 0.12));
        game.score += pts;
        floater('RING +' + pts + (game.streak > 1 ? '  streak x' + game.streak : ''), '#ffc93c', 30);
        BC.audio.ring(game.streak); burst('#ffc93c', 24);
      } else if (parts[0] === 'ring-missed') {
        game.streak = 0; floater('Ring missed', '#ffb3ba', 22); BC.audio.miss();
      } else if (parts[0] === 'parcel-away') {
        floater('Parcel away', '#ffffff', 20); BC.audio.drop();
      } else if (parts[0] === 'parcel-hit') {
        var pp = parseInt(parts[1], 10) * BC.DIFFICULTY[game.diffKey].scoreMul;
        game.score += pp; floater('DELIVERED +' + pp, '#8ef0b3', 30); BC.audio.ring(2); burst('#8ef0b3', 20);
      } else if (parts[0] === 'parcel-miss') {
        floater('Parcel in the mud', '#ffb3ba', 20); BC.audio.splash(false);
      } else if (parts[0] === 'rescue') {
        game.score += 650 * BC.DIFFICULTY[game.diffKey].scoreMul;
        floater('RESCUE PICKUP +1300', '#8ef0b3', 30); BC.audio.ring(4); burst('#8ef0b3', 28);
      } else if (parts[0] === 'impact') {
        floater('HULL -' + parts[1], '#ff9da6', 26);
        BC.audio.thud(); BC.audio.splash(true); burst('#ffffff', 26);
      } else if (parts[0] === 'touchdown') {
        if (parts[4] === 'runway') {
          var obj = BC.objectivesDone(game.world);
          if (obj.done >= Math.ceil(obj.total * 0.55)) finishSortie(parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3]));
          else { floater('Too many objectives left - go around', '#ffe9a8', 22); game.plane.y += 26; game.plane.vy = 8; }
        } else { floater('Splashdown - back up', '#bfe3f7', 20); BC.audio.splash(false); }
      } else if (parts[0] === 'crashed') {
        crash(parts.slice(1).join(':'));
      } else if (parts[0] === 'fuel-empty') {
        floater('TANK DRY - glide her in', '#ff9da6', 24);
      }
    });
    if (events.length) updateObjective();
  }

  function stepGame(dt) {
    var p = game.plane, prevZ = p.z;
    var input = BC.input.read();
    var env = {
      windBase: game.world.def.wind * BC.DIFFICULTY[game.diffKey].wind,
      upgrades: game.upgrades, diffKey: game.diffKey
    };
    var events = BC.stepFlight(p, input, dt, env, game.world);
    events = events.concat(BC.checkObjectives(p, game.world, prevZ, game.ringR));
    handleEvents(events);
    if (game.state === 'flying') {
      if (p.z > game.world.length + 520) crash('Flew clean past the runway reach.');
      else if (p.fuel <= 0 && p.speed < 17 && p.y < 18) crash('Out of fuel, ditched short of home.');
      if (p.stalling && game.time > game.stallBeepAt) { BC.audio.stall(); game.stallBeepAt = game.time + 0.55; }
    }
    BC.audio.engine(p.throttle, p.speed, game.state === 'flying');
  }

  function menuKeys() {
    if (BC.input.wasPressed('arrowup') && game.sortieIndex > 0) { game.sortieIndex--; preview(); }
    if (BC.input.wasPressed('arrowdown') && game.sortieIndex < Math.min(5, game.unlocked)) { game.sortieIndex++; preview(); }
    ['1', '2', '3'].forEach(function (k, i) {
      if (BC.input.wasPressed(k)) game.diffKey = ['cozy', 'steady', 'stormy'][i];
    });
    if (BC.input.wasPressed('enter')) { BC.audio.click(); startSortie(game.sortieIndex); }
    if (BC.input.mouse.clicked) {
      var m = BC.input.mouse;
      BC.SORTIES.forEach(function (s, i) {
        var y = 232 + i * 44;
        if (m.x > 360 && m.x < 920 && m.y > y - 18 && m.y < y + 20 && i <= game.unlocked) { game.sortieIndex = i; preview(); }
      });
      ['cozy', 'steady', 'stormy'].forEach(function (k, i) {
        if (m.x > 400 + i * 168 && m.x < 550 + i * 168 && m.y > 512 && m.y < 554) game.diffKey = k;
      });
      if (m.x > 520 && m.x < 760 && m.y > 564 && m.y < 610) startSortie(game.sortieIndex);
    }
  }

  function preview() {
    game.world = BC.buildSortie(game.sortieIndex, seed);
    game.plane = BC.newPlane(game.diffKey, game.upgrades);
    game.plane.z = 1500; game.plane.y = 92; game.plane.speed = 46; game.plane.throttle = 0.72;
    game.plane.x = BC.riverX(1500);
    game.objectiveText = game.world.def.brief;
    game.ringR = BC.DIFFICULTY[game.diffKey].ringR;
  }

  function completeKeys() {
    if (game.upgradeChoices) {
      ['1', '2', '3'].forEach(function (k, i) {
        if (BC.input.wasPressed(k) && game.upgradeChoices[i]) pickUpgrade(i);
      });
      if (BC.input.mouse.clicked) {
        var m = BC.input.mouse;
        game.upgradeChoices.forEach(function (u, i) {
          var x = 372 + i * 196;
          if (m.x > x && m.x < x + 182 && m.y > 478 && m.y < 564) pickUpgrade(i);
        });
      }
    } else if (BC.input.wasPressed('enter') || BC.input.mouse.clicked) {
      if (game.sortieIndex >= 5) { game.state = 'menu'; preview(); }
      else startSortie(game.sortieIndex + 1);
    }
  }
  function pickUpgrade(i) {
    game.upgrades[game.upgradeChoices[i].id] = true;
    floater(game.upgradeChoices[i].title + ' fitted', '#8ef0b3', 24);
    game.upgradeChoices = null; save(); BC.audio.ring(3);
  }

  // Deterministic scenes for the four dossier screenshots.
  function setupShot(name) {
    game.upgrades = { engine: true };
    if (name === 'cover') {
      startSortie(1);
      var r = game.world.rings[1];
      game.plane.z = r.z - 215; game.plane.x = r.x - 30; game.plane.y = r.y - 10;
      game.plane.speed = 49; game.plane.throttle = 0.78; game.plane.bank = 0.34; game.plane.pitchVis = 0.18;
      game.score = 2840; game.streak = 3; game.bestStreak = 3;
      game.world.rings[0].done = true;
      floater('RING +812  streak x3', '#ffc93c', 30);
      updateObjective();
    } else if (name === 'rings') {
      startSortie(1);
      var d = game.world.drops[0];
      game.plane.z = d.z - 400; game.plane.x = d.x - 46; game.plane.y = 92;
      game.plane.speed = 44; game.plane.throttle = 0.68; game.plane.bank = -0.42;
      game.score = 3960; game.streak = 4;
      game.world.rings.forEach(function (r2) { if (r2.z < d.z) r2.done = true; });
      game.plane.parcels.push({ x: d.x - 26, y: 52, z: d.z - 150, vx: 0, vy: -8, vz: 30, landed: false });
      floater('Parcel away', '#ffffff', 22);
      game.objectiveText = 'Drop a parcel on the red village target (SPACE)';
    } else if (name === 'storm') {
      startSortie(5);
      var g = game.world.rings[game.world.rings.length - 1];
      game.plane.z = g.z - 315; game.plane.x = g.x + 16; game.plane.y = g.y - 16;
      game.plane.speed = 52; game.plane.throttle = 0.88; game.plane.bank = 0.5;
      game.plane.hull = 46; game.plane.smoke = 0.9; game.plane.fuel = 38;
      game.score = 7240; game.streak = 6; game.lightning = 0.32;
      game.world.rings.forEach(function (r2, i) { if (i < 6) r2.done = true; });
      floater('THE STORM GATE', '#ffb35c', 32);
      game.objectiveText = 'Through the great gate - hold her steady';
    } else if (name === 'win') {
      startSortie(1);
      game.score = 6480; game.bestStreak = 5; game.streak = 5;
      game.world.rings.forEach(function (r2) { r2.done = true; });
      game.world.drops.forEach(function (d2) { d2.done = true; });
      game.plane.z = game.world.runwayZ + 240; game.plane.y = 14;
      game.plane.x = BC.riverX(game.plane.z); game.plane.splashing = 0.8;
      game.plane.fuel = 44; game.plane.hull = 88;
      finishSortie(2.4, 38, 18);
      game.score = 6480;
      game.objectiveText = 'Sortie complete - pick an upgrade';
    } else {
      preview();
    }
    game.state = name === 'win' ? 'complete' : 'flying';
    if (name === 'win') game.state = 'complete';
  }

  function runSelftest() {
    var lines = [];
    [0, 1, 3, 5].forEach(function (idx) {
      [7, 21].forEach(function (sd) {
        var good = BC.simulate(idx, sd, 'good', 'steady');
        var sloppy = BC.simulate(idx, sd, 'sloppy', 'steady');
        lines.push('sortie' + (idx + 1) + ' seed' + sd +
          ' good=' + good.outcome + ' obj=' + good.objectives + ' hull=' + good.hull +
          ' | sloppy=' + sloppy.outcome + ' obj=' + sloppy.objectives + ' hull=' + sloppy.hull);
      });
    });
    document.getElementById('selftest').textContent = 'SELFTEST\n' + lines.join('\n');
    document.title = 'SELFTEST DONE';
  }

  preview();
  if (params.get('selftest')) runSelftest();
  if (game.shotMode) setupShot(game.shotMode);

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!game.shotMode) {
      game.time += dt;
      game.lightning = Math.max(0, game.lightning - dt * 2.2);
      if ((game.world.def.sky === 'storm' || game.world.def.sky === 'squall') && Math.random() < dt * 0.22) {
        game.lightning = 0.9; BC.audio.thunder();
      }
      if (BC.input.wasPressed('m')) BC.audio.setMuted(!BC.audio.isMuted());
      if (game.state === 'menu') menuKeys();
      else if (game.state === 'flying') {
        if (BC.input.wasPressed('p')) game.state = 'paused';
        else if (BC.input.wasPressed('h')) game.state = 'help';
        else if (BC.input.wasPressed('escape')) { game.state = 'menu'; preview(); }
        else stepGame(dt);
      } else if (game.state === 'paused') {
        if (BC.input.wasPressed('p') || BC.input.wasPressed('enter')) game.state = 'flying';
      } else if (game.state === 'help') {
        if (BC.input.wasPressed('h') || BC.input.wasPressed('escape') || BC.input.mouse.clicked) game.state = 'flying';
      } else if (game.state === 'complete') completeKeys();
      else if (game.state === 'crashed') {
        if (BC.input.wasPressed('enter') || (BC.input.mouse.clicked && BC.input.mouse.y > 398 && BC.input.mouse.y < 446)) startSortie(game.sortieIndex);
        else if (BC.input.wasPressed('escape')) { game.state = 'menu'; preview(); }
      }
      game.floaters.forEach(function (f) { f.y -= dt * 42; f.life -= dt; });
      game.floaters = game.floaters.filter(function (f) { return f.life > 0; });
      game.particles.forEach(function (pt) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 130 * dt; pt.life -= dt; });
      game.particles = game.particles.filter(function (pt) { return pt.life > 0; });
    } else {
      game.time = 12.4; // frozen, deterministic screenshot frame
    }
    BC.render(ctx, game);
    BC.input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.BC.game = game;
})();
