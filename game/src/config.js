// Barito Courier: sortie ladder, difficulty knobs and upgrade cards.
// One chubby blue river seaplane, six delivery sorties up a delta river.
(function () {
  'use strict';

  var DIFFICULTY = {
    cozy:   { label: 'Cozy',   wind: 0.35, fuel: 1.35, hull: 130, ringR: 26, scoreMul: 1 },
    steady: { label: 'Steady', wind: 0.75, fuel: 1.0,  hull: 100, ringR: 21, scoreMul: 2 },
    stormy: { label: 'Stormy', wind: 1.3,  fuel: 0.8,  hull: 80,  ringR: 17, scoreMul: 3 }
  };

  // kind: rings = fly the gold rings, drops = parcel targets on villages,
  // rescue = low slow pass over the raft, gate = the storm-gate finale.
  var SORTIES = [
    { name: 'Sortie 1 - First Parcels', kind: 'rings', rings: 6, drops: 0,
      length: 5200, sky: 'golden', wind: 0.4, brief: 'Thread 6 gold rings, then land on the river runway.' },
    { name: 'Sortie 2 - Village Post', kind: 'drops', rings: 4, drops: 3,
      length: 6400, sky: 'morning', wind: 0.6, brief: 'Drop parcels on 3 stilt villages (SPACE), mind the wind.' },
    { name: 'Sortie 3 - Raft Rescue', kind: 'rescue', rings: 5, drops: 1,
      length: 6800, sky: 'noon', wind: 0.8, brief: 'Low, slow pass over the rescue raft, then bring her home.' },
    { name: 'Sortie 4 - Squall Line', kind: 'rings', rings: 8, drops: 2,
      length: 7600, sky: 'squall', wind: 1.5, brief: 'Gusts shove the nose sideways. Small throttle, steady hands.' },
    { name: 'Sortie 5 - Lantern Night', kind: 'drops', rings: 6, drops: 3,
      length: 8000, sky: 'night', wind: 0.7, brief: 'Follow the lit rings and lantern villages through the dark.' },
    { name: 'Sortie 6 - The Storm Gate', kind: 'gate', rings: 9, drops: 0,
      length: 8800, sky: 'storm', wind: 2.1, brief: 'Nine rings inside the storm, last one is the great gate.' }
  ];

  var UPGRADES = [
    { id: 'engine', title: 'Bigger Engine', text: '+18% top speed, climbs without begging.' },
    { id: 'tank',   title: 'Long-Range Tank', text: '+45% fuel for the long sorties.' },
    { id: 'hull',   title: 'Reinforced Floats', text: '+40 hull, forgiving splashes.' },
    { id: 'rudder', title: 'Feather Rudder', text: 'Turns answer faster at every speed.' }
  ];

  var SKIES = {
    golden:  { top: '#2e6ea8', mid: '#7fb6d9', low: '#f6c177', sun: '#ffe3a3', fog: 'rgba(246,193,119,', dark: 0 },
    morning: { top: '#3a8ac2', mid: '#9fd3e8', low: '#e8f3d8', sun: '#fff3c4', fog: 'rgba(220,240,230,', dark: 0 },
    noon:    { top: '#2f7fc4', mid: '#8fd0f0', low: '#dff2f2', sun: '#ffffff', fog: 'rgba(210,240,245,', dark: 0 },
    squall:  { top: '#33506b', mid: '#6d8aa3', low: '#b8c4b8', sun: '#d8e2d0', fog: 'rgba(150,170,175,', dark: 0.25 },
    night:   { top: '#0a1830', mid: '#16324f', low: '#2c4a63', sun: '#f4ecd2', fog: 'rgba(20,40,70,', dark: 0.55 },
    storm:   { top: '#1d2b3d', mid: '#3d5266', low: '#6d7f7a', sun: '#cfd8ce', fog: 'rgba(90,110,115,', dark: 0.45 }
  };

  window.BC = window.BC || {};
  window.BC.DIFFICULTY = DIFFICULTY;
  window.BC.SORTIES = SORTIES;
  window.BC.UPGRADES = UPGRADES;
  window.BC.SKIES = SKIES;
})();
