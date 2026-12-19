// Flight model: throttle, pitch, bank, stall, fuel, hull and landings.
// Deliberately forgiving - a river courier, not a fighter - but throttle
// and turn discipline decide whether a sortie ends in stars or in the mud.
(function () {
  'use strict';
  var BC = window.BC;
  var STALL_SPEED = 23;

  function newPlane(diffKey, upgrades) {
    var diff = BC.DIFFICULTY[diffKey];
    return {
      x: BC.riverX(0), y: 46, z: 0, speed: 34, vy: 0, vx: 0,
      bank: 0, pitchVis: 0, throttle: 0.62, heading: 35,
      fuel: 100 * diff.fuel * (upgrades.tank ? 1.45 : 1),
      fuelMax: 100 * diff.fuel * (upgrades.tank ? 1.45 : 1),
      hull: diff.hull + (upgrades.hull ? 40 : 0),
      hullMax: diff.hull + (upgrades.hull ? 40 : 0),
      stalling: false, shake: 0, splashing: 0, smoke: 0,
      parcels: [], dropCooldown: 0, time: 0, distance: 0
    };
  }
  BC.newPlane = newPlane;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  BC.clamp = clamp;

  // input: {pitch:-1..1, roll:-1..1, throttleDelta, drop:bool}
  // env: {windBase, upgrades, diffKey, storm}
  function step(p, input, dt, env, world) {
    var events = [];
    var up = env.upgrades;
    p.time += dt;
    p.throttle = clamp(p.throttle + (input.throttleDelta || 0) * dt, 0, 1);
    if (p.fuel <= 0) { p.throttle = 0; if (!p._dry) { p._dry = true; events.push('fuel-empty'); } }

    var maxSpeed = 64 * (up.engine ? 1.18 : 1);
    var target = p.throttle * maxSpeed;
    // Climbing bleeds speed, diving buys it back: the core discipline.
    target -= clamp(input.pitch, -1, 1) * 13;
    p.speed += (target - p.speed) * Math.min(1, dt * (p.speed < target ? 0.55 : 0.9));
    p.speed = clamp(p.speed, 6, 86);

    p.stalling = p.speed < STALL_SPEED && input.pitch > 0.15;
    var lift = clamp((p.speed - 16) / 26, 0, 1.25);
    var wantVy = input.pitch * 17 * lift;
    if (p.stalling) { wantVy = -13; p.shake = Math.min(1, p.shake + dt * 3); }
    else p.shake = Math.max(0, p.shake - dt * 2.5);
    p.vy += (wantVy - p.vy) * Math.min(1, dt * 2.6);

    var turnRate = (up.rudder ? 30 : 22) * clamp(p.speed / 40, 0.45, 1.35);
    var wantBank = clamp(input.roll, -1, 1);
    p.bank += (wantBank - p.bank) * Math.min(1, dt * (up.rudder ? 4.2 : 3.1));
    var gust = Math.sin(p.time * 0.9 + p.z * 0.0016) + Math.sin(p.time * 2.7) * 0.45;
    var windPush = gust * env.windBase * 4.4;
    p.vx = p.bank * turnRate + windPush;
    p.heading = 35 + Math.atan2(p.vx, Math.max(10, p.speed)) * 57.3;

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.speed * dt;
    p.distance += p.speed * dt;
    p.pitchVis += ((p.stalling ? -0.55 : input.pitch * 0.6 + p.vy * 0.012) - p.pitchVis) * Math.min(1, dt * 4);
    p.x = clamp(p.x, -950, 950);
    p.y = Math.min(p.y, 330);

    if (p.fuel > 0) p.fuel = Math.max(0, p.fuel - Math.pow(p.throttle, 1.5) * dt * 0.58);
    p.dropCooldown = Math.max(0, p.dropCooldown - dt);
    if (input.drop && p.dropCooldown <= 0) {
      p.dropCooldown = 1.1;
      p.parcels.push({ x: p.x, y: p.y - 3, z: p.z, vx: p.vx * 0.7, vy: -2, vz: p.speed * 0.82, landed: false, score: 0 });
      events.push('parcel-away');
    }
    for (var i = 0; i < p.parcels.length; i++) {
      var q = p.parcels[i];
      if (q.landed) continue;
      q.vy -= 26 * dt;
      q.x += (q.vx + windPush * 0.5) * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.vz *= (1 - dt * 0.55); q.vx *= (1 - dt * 0.4);
      var gh = BC.groundH(q.x, q.z);
      if (q.y <= gh + 1) {
        q.y = gh + 1; q.landed = true;
        var best = 1e9;
        world.drops.forEach(function (d) {
          if (d.done) return;
          var dist = Math.hypot(q.x - d.x, q.z - d.z);
          if (dist < best) { best = dist; q.target = d; }
        });
        if (q.target && best < 150) {
          q.target.done = true;
          q.score = Math.max(60, Math.round(520 - best * 3.1));
          events.push('parcel-hit:' + q.score);
        } else events.push('parcel-miss');
      }
    }

    // Water / ground contact.
    var ground = BC.groundH(p.x, p.z);
    var overWater = Math.abs(p.x - BC.riverX(p.z)) < 95;
    if (p.y <= ground + 3.2) {
      var sink = -p.vy;
      var align = Math.abs(p.x - BC.riverX(p.z));
      if (overWater && sink < 9 && p.speed < 58 && Math.abs(p.bank) < 0.62) {
        p.y = ground + 3.2; p.splashing = 1;
        var inRunway = p.z > world.runwayZ - 120 && p.z < world.length + 260;
        events.push('touchdown:' + sink.toFixed(1) + ':' + p.speed.toFixed(0) + ':' + align.toFixed(0) + (inRunway ? ':runway' : ':river'));
        p.vy = Math.max(0, p.vy);
        if (!inRunway) { p.speed *= 0.82; p.y += 2.5; } // bounce back into the air
      } else {
        var dmg = 26 + Math.max(0, sink - 6) * 5 + Math.max(0, p.speed - 55) * 0.9 + (overWater ? 0 : 22);
        p.hull -= dmg; p.shake = 1; p.smoke = 1;
        events.push('impact:' + Math.round(dmg) + (overWater ? ':water' : ':bank'));
        p.y = ground + 14; p.vy = 7; p.speed *= 0.62;
        if (p.hull <= 0) events.push('crashed:' + (overWater ? 'Came down too hard on the river.' : 'Clipped the jungle bank.'));
      }
    }
    p.splashing = Math.max(0, p.splashing - dt * 1.4);
    if (p.hull < p.hullMax * 0.45) p.smoke = Math.min(1, p.smoke + dt * 0.4);
    else p.smoke = Math.max(0, p.smoke - dt * 0.25);
    return events;
  }
  BC.stepFlight = step;

  // Objective bookkeeping shared by the game and the autopilot self-test.
  function checkObjectives(p, world, prevZ, ringR) {
    var events = [];
    world.rings.forEach(function (r) {
      if (r.done || r.missed) return;
      if (prevZ < r.z && p.z >= r.z) {
        var rad = r.r || ringR;
        var dist = Math.hypot(p.x - r.x, p.y - r.y);
        if (dist <= rad) { r.done = true; events.push('ring:' + Math.round(300 + (1 - dist / rad) * 320)); }
        else { r.missed = true; events.push('ring-missed'); }
      }
    });
    if (world.rescue && !world.rescue.done) {
      var d = Math.hypot(p.x - world.rescue.x, p.z - world.rescue.z);
      if (d < 85 && p.y < 42 && p.speed < 46) { world.rescue.done = true; events.push('rescue:650'); }
    }
    return events;
  }
  BC.checkObjectives = checkObjectives;

  function objectivesDone(world) {
    var rings = world.rings.filter(function (r) { return r.done; }).length;
    var drops = world.drops.filter(function (d) { return d.done; }).length;
    var rescue = world.rescue ? (world.rescue.done ? 1 : 0) : 0;
    var total = world.rings.length + world.drops.length + (world.rescue ? 1 : 0);
    return { rings: rings, drops: drops, rescue: rescue, done: rings + drops + rescue, total: total };
  }
  BC.objectivesDone = objectivesDone;

  function nextTarget(p, world) {
    var best = null;
    world.rings.forEach(function (r) { if (!r.done && !r.missed && r.z > p.z - 40 && (!best || r.z < best.z)) best = { x: r.x, y: r.y, z: r.z, kind: 'ring' }; });
    world.drops.forEach(function (d) { if (!d.done && d.z > p.z - 40 && (!best || d.z < best.z)) best = { x: d.x, y: 74, z: d.z, kind: 'drop' }; });
    if (world.rescue && !world.rescue.done && world.rescue.z > p.z - 40 && (!best || world.rescue.z < best.z)) {
      best = { x: world.rescue.x, y: 30, z: world.rescue.z, kind: 'rescue' };
    }
    if (!best) best = { x: BC.riverX(Math.max(world.runwayZ, p.z + 260)), y: 2, z: world.runwayZ + 220, kind: 'runway' };
    return best;
  }
  BC.nextTarget = nextTarget;

  // Autopilots for the balance self-test. Good pilot: aims at the next
  // objective, manages throttle against stall, flares for the runway.
  // Sloppy pilot: firewall throttle, hauls the nose up, wrenches the bank.
  function pilotInput(p, world, mode) {
    if (mode === 'sloppy') {
      return { pitch: 1, roll: Math.sin(p.time * 1.7) > 0 ? 1 : -1, throttleDelta: -0.35, drop: false };
    }
    var t = nextTarget(p, world);
    var dz = Math.max(60, t.z - p.z);
    var wantVx = clamp((t.x - p.x) * 0.8, -30, 30);
    var roll = clamp((wantVx - p.vx) * 0.12, -1, 1);
    var wantVy = clamp((t.y - p.y) * 0.55, -12, 12);
    if (t.kind === 'runway' && dz < 1100) wantVy = clamp((2 - p.y) * 0.42, -7.5, 4);
    var pitch = clamp((wantVy - p.vy) * 0.14, -1, 1);
    var wantSpeed = t.kind === 'rescue' ? 38 : t.kind === 'runway' && dz < 800 ? 36 : 47;
    if (p.y < 34 && t.kind !== 'runway') wantSpeed = 50;
    var throttleDelta = clamp((wantSpeed - p.speed) * 0.05, -1.4, 1.4);
    if (p.speed < 30) { pitch = Math.min(pitch, -0.15); throttleDelta = 1.6; }
    var drop = false;
    if (t.kind === 'drop' && dz < p.speed * 2.5 && dz > p.speed * 1.7 && Math.abs(t.x - p.x) < 70) drop = true;
    return { pitch: pitch, roll: roll, throttleDelta: throttleDelta, drop: drop };
  }
  BC.pilotInput = pilotInput;

  function simulate(sortieIndex, seed, mode, diffKey) {
    var world = BC.buildSortie(sortieIndex, seed);
    var p = BC.newPlane(diffKey || 'steady', {});
    var diff = BC.DIFFICULTY[diffKey || 'steady'];
    var env = { windBase: world.def.wind * diff.wind, upgrades: {}, diffKey: diffKey || 'steady' };
    var dt = 1 / 30, score = 0, outcome = 'timeout', t = 0;
    while (t < 420) {
      var prevZ = p.z;
      var ev = step(p, pilotInput(p, world, mode), dt, env, world);
      ev = ev.concat(checkObjectives(p, world, prevZ, diff.ringR));
      for (var i = 0; i < ev.length; i++) {
        var e = ev[i];
        if (e.indexOf('ring:') === 0 || e.indexOf('rescue:') === 0 || e.indexOf('parcel-hit:') === 0) score += parseInt(e.split(':')[1], 10) || 0;
        if (e.indexOf('crashed:') === 0) outcome = 'crashed';
        if (e.indexOf('touchdown:') === 0 && e.indexOf(':runway') > 0) {
          var o = objectivesDone(world);
          outcome = o.done >= Math.ceil(o.total * 0.6) ? 'landed' : 'landed-short';
        }
      }
      if (outcome !== 'timeout') break;
      if (p.z > world.length + 500) { outcome = 'overshot'; break; }
      if (p.fuel <= 0 && p.speed < 18 && p.y < 20) { outcome = 'ditched'; break; }
      t += dt;
    }
    var obj = objectivesDone(world);
    return { outcome: outcome, score: score, rings: obj.rings + '/' + world.rings.length,
             objectives: obj.done + '/' + obj.total, hull: Math.round(p.hull),
             fuel: Math.round(p.fuel), seconds: Math.round(t) };
  }
  BC.simulate = simulate;
})();
