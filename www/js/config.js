/* SHERU BHAI: FROM BEGGAR TO BILLIONAIRE — config.js
   Static game data: levels, item spawn table, modes, powerups, daily rewards.
   Vanilla JS IIFE, attaches to window.SB. No modules / build / CDN. */
(function () {
  'use strict';
  var SB = (window.SB = window.SB || {});

  /* ------------------------------------------------------------------ *
   * Levels. threshold = lifetimeCoins needed to REACH the level.
   * reward = bonus coins granted once when the level is reached.
   * outfit = short description of what SB.character draws at that level.
   * ------------------------------------------------------------------ */
  var levels = [
    { level: 1,  name: 'Poor Sheru',        threshold: 0,      reward: 0,      outfit: 'Torn brown shirt, patched shorts, barefoot' },
    { level: 2,  name: 'Hard Worker',       threshold: 500,    reward: 200,    outfit: 'Blue shirt, jeans, sandals, wristband' },
    { level: 3,  name: 'Small Shop Owner',  threshold: 2000,   reward: 500,    outfit: 'Clean shirt, trousers, sneakers, watch' },
    { level: 4,  name: 'Businessman',       threshold: 5000,   reward: 1000,   outfit: 'Blazer, formal trousers, leather shoes, watch' },
    { level: 5,  name: 'Millionaire',       threshold: 15000,  reward: 2500,   outfit: 'Black 3-piece suit, gold chain, sunglasses' },
    { level: 6,  name: 'Multi-Millionaire', threshold: 35000,  reward: 5000,   outfit: 'Designer navy/purple suit, diamond accessories' },
    { level: 7,  name: 'Billionaire',       threshold: 75000,  reward: 10000,  outfit: 'Black and gold outfit, heavy gold chain, diamond watch, sunglasses' },
    { level: 8,  name: 'Corporate Tycoon',  threshold: 150000, reward: 20000,  outfit: 'Charcoal designer suit, gold accessories' },
    { level: 9,  name: 'Royal King',        threshold: 300000, reward: 40000,  outfit: 'Royal golden outfit, crown' },
    { level: 10, name: 'Ultimate Emperor',  threshold: 750000, reward: 100000, outfit: 'Golden armor-style suit, diamond crown, glow' }
  ];

  /* ------------------------------------------------------------------ *
   * Item spawn table (weighted). Weights sum to 100.
   *   banknotes 67% · gold 11% · rare 8% · tax 14%
   * kind: 'money' | 'gold' | 'rare' | 'tax' | 'powerup'
   * size = drawn diameter in px at reference scale (engine scales it).
   * speedMul multiplies the base fall speed.
   * Mystery bag value is rolled at catch time (100–1500); value:0 here.
   * Powerups are NOT in this table: the engine spawns one every 12–18s.
   * ------------------------------------------------------------------ */
  var items = [
    // Banknotes — common
    { type: 'bill1',    label: '$1',        value: 1,    weight: 22,  speedMul: 1.00, size: 44, kind: 'money' },
    { type: 'bill5',    label: '$5',        value: 5,    weight: 18,  speedMul: 1.00, size: 44, kind: 'money' },
    { type: 'bill10',   label: '$10',       value: 10,   weight: 14,  speedMul: 1.05, size: 46, kind: 'money' },
    { type: 'bill50',   label: '$50',       value: 50,   weight: 8,   speedMul: 1.10, size: 48, kind: 'money' },
    { type: 'bill100',  label: '$100',      value: 100,  weight: 5,   speedMul: 1.15, size: 50, kind: 'money' },
    // Gold — uncommon
    { type: 'goldcoin', label: 'Gold Coin', value: 200,  weight: 7,   speedMul: 1.15, size: 40, kind: 'gold' },
    { type: 'goldbar',  label: 'Gold Bar',  value: 500,  weight: 4,   speedMul: 1.25, size: 52, kind: 'gold' },
    // Rare — jackpot items
    { type: 'diamond',  label: 'Diamond',   value: 1000, weight: 2.5, speedMul: 1.30, size: 42, kind: 'rare' },
    { type: 'chest',    label: 'Treasure Chest', value: 2000, weight: 1.2, speedMul: 1.20, size: 56, kind: 'rare' },
    { type: 'mystery',  label: 'Mystery Bag', value: 0,  weight: 4.3, speedMul: 1.10, size: 48, kind: 'rare' },
    // Tax — avoid! value is the penalty amount.
    { type: 'tax50',    label: 'TAX $50',   value: 50,   weight: 6,   speedMul: 1.00, size: 46, kind: 'tax' },
    { type: 'tax100',   label: 'TAX $100',  value: 100,  weight: 4,   speedMul: 1.05, size: 48, kind: 'tax' },
    { type: 'tax250',   label: 'TAX $250',  value: 250,  weight: 2.5, speedMul: 1.10, size: 50, kind: 'tax' },
    { type: 'tax500',   label: 'TAX $500',  value: 500,  weight: 1.5, speedMul: 1.15, size: 54, kind: 'tax' }
  ];

  /* ------------------------------------------------------------------ *
   * Modes. hearts:null = no hearts (tax only costs coins).
   * duration:null = endless until hearts run out.
   * taxMul multiplies tax weights; goldMul multiplies gold/rare weights.
   * ------------------------------------------------------------------ */
  var modes = {
    classic: {
      id: 'classic', name: 'Classic', label: 'Classic', icon: '🦁',
      description: 'Catch money, dodge tax. 3 hearts — a tax hit costs one heart.',
      hearts: 3, duration: null, taxMul: 1, goldMul: 1, speedMul: 1, spawnMul: 1
    },
    time: {
      id: 'time', name: 'Time Attack', label: 'Time Attack', icon: '⏱️',
      description: '60 seconds on the clock. Grab as much as you can!',
      hearts: null, duration: 60, taxMul: 1, goldMul: 1, speedMul: 1.05, spawnMul: 1.15
    },
    goldrush: {
      id: 'goldrush', name: 'Gold Rush', label: 'Gold Rush', icon: '🪙',
      description: '45 seconds of raining gold and gems. Fast and rich!',
      hearts: null, duration: 45, taxMul: 0.8, goldMul: 4, speedMul: 1.25, spawnMul: 1.35
    },
    survival: {
      id: 'survival', name: 'Survival', label: 'Survival', icon: '🔥',
      description: 'Tax gets heavier and heavier. How long can Sheru survive?',
      hearts: 3, duration: null, taxMul: 1.4, goldMul: 1.2, speedMul: 1.1, spawnMul: 1.1
    }
  };

  /* ------------------------------------------------------------------ *
   * Powerups. Spawned by the engine every 12–18s (not in weighted table).
   * shield has duration 0 = stays until it blocks one tax hit.
   * ------------------------------------------------------------------ */
  var powerups = {
    magnet:     { name: 'magnet',     label: 'Money Magnet', icon: '🧲', duration: 8,  description: 'Pulls banknotes toward Sheru' },
    shield:     { name: 'shield',     label: 'Tax Shield',   icon: '🛡️', duration: 0,  description: 'Blocks one tax hit completely' },
    double:     { name: 'double',     label: 'Double Coins', icon: '✖2', duration: 10, description: 'Everything is worth double' },
    slow:       { name: 'slow',       label: 'Slow Motion',  icon: '🐌', duration: 6,  description: 'Items fall slowly for a while' },
    goldmagnet: { name: 'goldmagnet', label: 'Gold Magnet',  icon: '🪙', duration: 8,  description: 'Pulls gold and gems toward Sheru' },
    lucky:      { name: 'lucky',      label: 'Lucky Sheru',  icon: '🍀', duration: 12, description: 'Rare items appear much more often' }
  };

  var dailyRewards = [100, 200, 300, 500, 750, 1000, 1500];

  /* Highest level whose threshold <= lifetimeCoins. Returns 1..10. */
  function levelForLifetime(n) {
    var v = Math.max(0, Number(n) || 0);
    var lvl = 1;
    for (var i = 0; i < levels.length; i++) {
      if (v >= levels[i].threshold) lvl = levels[i].level;
    }
    return lvl;
  }

  /* The next level object above the given lifetime total, or null at max. */
  function nextLevel(n) {
    var v = Math.max(0, Number(n) || 0);
    for (var i = 0; i < levels.length; i++) {
      if (v < levels[i].threshold) return levels[i];
    }
    return null;
  }

  /* Level object by number (clamped 1..10). Convenience for UI/engine. */
  function levelByNumber(num) {
    var i = Math.min(levels.length, Math.max(1, Math.floor(Number(num) || 1))) - 1;
    return levels[i];
  }

  SB.config = {
    levels: levels,
    items: items,
    modes: modes,
    powerups: powerups,
    dailyRewards: dailyRewards,
    levelForLifetime: levelForLifetime,
    nextLevel: nextLevel,
    levelByNumber: levelByNumber
  };
})();
