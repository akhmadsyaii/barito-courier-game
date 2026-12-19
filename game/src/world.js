// The delta: a winding river, stilt villages, jungle banks and hills.
// Everything is a pure function of z (distance up-river) plus a seed, so a
// sortie is identical every time it is flown and screenshots are stable.
(function () {
  'use strict';
  var BC = window.BC;

  function rng(seed) {
    var s = (seed * 2654435761) >>> 0 || 1;
    return function () {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }
  BC.rng = rng;

  // River centreline wanders; the runway reach at each end is straightened.
  function riverX(z) {
    var bend = Math.sin(z * 0.0011) * 150 + Math.sin(z * 0.00037 + 1.7) * 210;
    var straight = Math.min(1, Math.max(0, (z - 500) / 900));
    return bend * straight;
  }
  BC.riverX = riverX;

  function groundH(x, z) {
    var d = Math.abs(x - riverX(z));
    if (d < 95) return 0;                       // open water
    var bank = Math.min(1, (d - 95) / 260);
    var hills = bank * bank * 130;
    var lumps = Math.sin(x * 0.011 + z * 0.004) * 9 + Math.sin(z * 0.017 - x * 0.006) * 7;
    return Math.max(1.5, hills + lumps * bank + bank * 6);
  }
  BC.groundH = groundH;

  // 0 water, 1 sand, 2 grass, 3 jungle, 4 high hill, 5 rock
  function groundKind(x, z) {
    var d = Math.abs(x - riverX(z));
    if (d < 95) return 0;
    if (d < 125) return 1;
    var h = groundH(x, z);
    if (h > 95) return 5;
    if (h > 55) return 4;
    var n = Math.sin(x * 0.05 + z * 0.021) + Math.sin(z * 0.043 - x * 0.017);
    return n > -0.4 ? 3 : 2;
  }
  BC.groundKind = groundKind;

  var VILLAGE_NAMES = ['Muara', 'Kuala', 'Tanjung', 'Sungai', 'Pulau', 'Rantau', 'Teluk', 'Banyu'];

  function buildSortie(index, seed) {
    var def = BC.SORTIES[index];
    var rand = rng(seed * 977 + index * 131 + 7);
    var rings = [], drops = [], villages = [], trees = [], boats = [];
    var i, z, side;

    for (i = 0; i < def.rings; i++) {
      z = 1100 + (def.length - 2100) * (def.rings === 1 ? 0.5 : i / (def.rings - 1)) + (rand() - 0.5) * 260;
      var gate = def.kind === 'gate' && i === def.rings - 1;
      rings.push({
        z: z,
        x: riverX(z) + (rand() - 0.5) * (gate ? 30 : 190),
        y: gate ? 120 : 62 + rand() * 95,
        r: gate ? 46 : 0, // 0 = difficulty radius
        gate: gate, done: false, missed: false
      });
    }
    for (i = 0; i < def.drops; i++) {
      z = 1500 + (def.length - 3000) * (def.drops === 1 ? 0.5 : i / (def.drops - 1)) + (rand() - 0.5) * 300;
      side = rand() > 0.5 ? 1 : -1;
      drops.push({ z: z, x: riverX(z) + side * (150 + rand() * 60), done: false, score: 0 });
    }
    var rescue = null;
    if (def.kind === 'rescue') {
      z = def.length * 0.52;
      rescue = { z: z, x: riverX(z) + 30, done: false };
    }
    for (z = 700; z < def.length; z += 620 + rand() * 520) {
      side = rand() > 0.5 ? 1 : -1;
      villages.push({
        z: z, x: riverX(z) + side * (150 + rand() * 90), side: side,
        name: VILLAGE_NAMES[Math.floor(rand() * VILLAGE_NAMES.length)],
        houses: 5 + Math.floor(rand() * 6), seed: rand()
      });
    }
    for (i = 0; i < 900; i++) {
      z = rand() * def.length;
      side = rand() > 0.5 ? 1 : -1;
      var tx = riverX(z) + side * (115 + rand() * 520);
      trees.push({ z: z, x: tx, h: 16 + rand() * 26, tone: rand(), palm: rand() > 0.72 });
    }
    trees.sort(function (a, b) { return a.z - b.z; });
    for (i = 0; i < 26; i++) {
      z = 400 + rand() * (def.length - 800);
      boats.push({ z: z, x: riverX(z) + (rand() - 0.5) * 110, tone: rand(), drift: rand() * 6.28 });
    }
    return {
      def: def, index: index, rings: rings, drops: drops, rescue: rescue,
      villages: villages, trees: trees, boats: boats,
      runwayZ: def.length - 650, length: def.length
    };
  }
  BC.buildSortie = buildSortie;
})();
