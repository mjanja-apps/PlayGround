/* Realm of Eldoria — Production Game Engine
   Systems: state/save, resources, buildings w/ timers, army/marches,
   world map, gathering, combat, quests, heroes, shields, notifications, UI, audio, particles */

const STORAGE_KEY = 'eldoria_save_v3';
const SAVE_VERSION = 3;
const TICK_MS = 1000;

const RESOURCE_KEYS = ['food', 'wood', 'stone', 'gold'];
const RESOURCE_ICONS = { food: '🌾', wood: '🪵', stone: '⛏️', gold: '💰' };
const RESOURCE_NAMES = { food: 'Food', wood: 'Wood', stone: 'Stone', gold: 'Gold' };

/* ---------- Building data ---------- */
const BUILDING_DATA = {
  keep: { name: 'Royal Keep', icon: '🏰', produces: null, baseCost: { wood: 20000, stone: 12000 }, costMul: 1.6, baseTime: 90, timeMul: 1.5, maxLevel: 25, unlockLevel: 1 },
  farm: { name: 'Farm', icon: '🌾', produces: 'food', baseCost: { wood: 5000, stone: 2000 }, costMul: 1.55, baseTime: 60, timeMul: 1.5, maxLevel: 20, unlockLevel: 1, prodPerLevel: 480 },
  lumberYard: { name: 'Lumber Yard', icon: '🪵', produces: 'wood', baseCost: { wood: 4000, stone: 1500 }, costMul: 1.55, baseTime: 60, timeMul: 1.5, maxLevel: 20, unlockLevel: 1, prodPerLevel: 390 },
  stoneQuarry: { name: 'Stone Quarry', icon: '⛏️', produces: 'stone', baseCost: { wood: 6000, stone: 3000 }, costMul: 1.55, baseTime: 60, timeMul: 1.5, maxLevel: 18, unlockLevel: 1, prodPerLevel: 240 },
  market: { name: 'Market', icon: '🏪', produces: null, baseCost: { wood: 9000, gold: 5000 }, costMul: 1.6, baseTime: 100, timeMul: 1.5, maxLevel: 15, unlockLevel: 4 },
  archeryRange: { name: 'Archery Range', icon: '🏹', produces: null, baseCost: { wood: 11000, stone: 6000 }, costMul: 1.6, baseTime: 110, timeMul: 1.5, maxLevel: 16, unlockLevel: 5 },
  infirmary: { name: 'Infirmary', icon: '🏥', produces: null, baseCost: { wood: 3500, stone: 2500 }, costMul: 1.6, baseTime: 80, timeMul: 1.5, maxLevel: 14, unlockLevel: 3 },
  barracks: { name: 'Barracks', icon: '🛡️', produces: null, baseCost: { wood: 7000, food: 6000 }, costMul: 1.6, baseTime: 100, timeMul: 1.5, maxLevel: 15, unlockLevel: 6 },
};

const TROOP_DATA = {
  infantry: { name: 'Infantry', icon: '🛡️', cost: { food: 8000 }, count: 500, power: 1.0, unlockLevel: 1, trainTime: 45 },
  archers:  { name: 'Archers',  icon: '🏹', cost: { wood: 11000 }, count: 400, power: 1.3, unlockLevel: 5, trainTime: 55 },
  cavalry:  { name: 'Cavalry',  icon: '🐎', cost: { gold: 7000 }, count: 100, power: 2.1, unlockLevel: 8, trainTime: 75 },
};

const RAID_TARGETS = [
  { id: 'eldwood', name: 'Eldwood', icon: '🌲', level: 18, minPower: 600, rewards: { food: 25000, wood: 20000, gold: 5000 }, xp: 12, time: 60 },
  { id: 'goblinFort', name: 'Goblin Fort', icon: '🏰', level: 20, minPower: 1400, rewards: { food: 30000, stone: 25000, gold: 6000 }, xp: 16, time: 110 },
  { id: 'stonePeaks', name: 'Stone Peaks', icon: '⛰️', level: 24, minPower: 2600, rewards: { food: 45000, wood: 35000, stone: 18000, gold: 9000 }, xp: 24, time: 180 },
];

const HERO_DATA = [
  { id: 'merlin', name: 'Merlin', icon: '🧙', role: 'Support', level: 24, bonus: { food: 0.12, wood: 0.12, stone: 0.12, gold: 0.12 } },
  { id: 'aldric', name: 'Aldric', icon: '🗡️', role: 'Infantry', level: 21, bonus: { infantryPower: 0.18 } },
  { id: 'sylva', name: 'Sylva', icon: '🏹', role: 'Ranged', level: 19, bonus: { archersPower: 0.15 } },
];

const QUEST_TEMPLATES = [
  { id: 'dailyOrders', name: 'Daily Orders', type: 'collect', target: 'food', need: 3, reward: { gold: 5000, xp: 8 }, repeatable: true },
  { id: 'defeatRaiders', name: 'Defeat Raiders', type: 'raid', target: null, need: 25, reward: { food: 15000, wood: 10000, xp: 15 }, repeatable: true },
  { id: 'royalUpgrade', name: 'Royal Upgrade', type: 'build', target: 'keep', need: 1, reward: { food: 10000, wood: 8000, xp: 20 }, repeatable: false },
];

function defaultState() {
  return {
    version: SAVE_VERSION,
    playerName: 'Lady Rowan',
    level: 12,
    xp: 680,
    xpToNext: 1000,
    resources: { food: 1820000, wood: 860000, stone: 428000, gold: 96400 },
    storageCap: { food: 2000000, wood: 1500000, stone: 1000000, gold: 500000 },
    production: { food: 1200, wood: 800, stone: 300, gold: 250 },
    buildings: {
      keep: { level: 12 }, farm: { level: 12 }, lumberYard: { level: 10 },
      stoneQuarry: { level: 9 }, market: { level: 4 }, archeryRange: { level: 5 },
      infirmary: { level: 3 }, barracks: { level: 1 },
    },
    army: { infantry: 12450, archers: 8200, cavalry: 3180 },
    marching: {},          // troopType -> amount currently marching
    heroes: HERO_DATA.map(h => ({ id: h.id, unlocked: true })),
    quests: QUEST_TEMPLATES.map(q => ({ id: q.id, progress: 0, claimed: false })),
    raidsCompleted: 0,
    night: false,
    shieldUntil: 0,
    buildQueue: [],        // [{id, building, finish, troops}]
    marches: [],           // [{id, type, targetId, targetName, troops, depart, arrive, status}]
    mapResources: [],      // [{id, kind, x, y, amount, level}]
    mapPlayers: [],        // [{id, name, x, y, power, shieldUntil}]
    notifications: [],     // [{id, text, time, type}]
    lastSave: Date.now(),
  };
}

/* ---------- Core Game ---------- */
class Game {
  constructor() {
    this.state = defaultState();
    this.ui = null;
    this.audio = null;
    this.particles = null;
    this.map = null;
    this.lastTick = Date.now();
    this.activePanel = null;
    this.selectedRaid = null;
    this.marchIdCounter = Date.now();
    this.init();
  }

  init() {
    this.load();
    this.startLoop();
    this.generateMap();
  }

  start() {
    this.recomputeProduction();
    this.ui.renderAll();
    this.ui.switchPanel('castle');
    this.map.render();
  }

  /* --- Save / Load --- */
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || data.version !== SAVE_VERSION) return;
      this.state = { ...defaultState(), ...data };
      this.state.buildings = { ...defaultState().buildings, ...data.buildings };
      this.state.army = { ...defaultState().army, ...data.army };
      this.state.marching = { ...defaultState().marching, ...data.marching };
      this.state.resources = { ...defaultState().resources, ...data.resources };
      this.state.production = { ...defaultState().production, ...data.production };
      this.state.buildQueue = data.buildQueue || [];
      this.state.marches = data.marches || [];
      this.state.notifications = data.notifications || [];
      this.state.mapResources = data.mapResources || [];
      this.state.mapPlayers = data.mapPlayers || [];
      this.state.quests = data.quests || defaultState().quests;
      this.state.heroes = data.heroes || defaultState().heroes;
    } catch (e) { console.error('Load failed', e); }
  }

  save() {
    this.state.lastSave = Date.now();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state)); } catch (e) { console.error('Save failed', e); }
  }

  reset() {
    if (!confirm('Reset your kingdom? This cannot be undone.')) return;
    this.state = defaultState();
    this.save();
    this.ui.renderAll();
    this.map.render();
    this.ui.toast('Kingdom reset');
  }

  exportSave() {
    const blob = new Blob([JSON.stringify(this.state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'eldoria_save.json'; a.click();
    URL.revokeObjectURL(url);
    this.ui.toast('Save exported');
  }

  importSave(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (!data || data.version !== SAVE_VERSION) throw new Error('bad version');
        this.state = { ...defaultState(), ...data };
        this.state.buildings = { ...defaultState().buildings, ...data.buildings };
        this.state.army = { ...defaultState().army, ...data.army };
        this.state.resources = { ...defaultState().resources, ...data.resources };
        this.state.buildQueue = data.buildQueue || [];
        this.state.marches = data.marches || [];
        this.save();
        this.ui.renderAll();
        this.map.render();
        this.ui.toast('Save imported');
      } catch (err) { this.ui.toast('Invalid save file', 'error'); }
    };
    reader.readAsText(file);
  }

  /* --- Economy --- */
  recomputeProduction() {
    const s = this.state;
    const b = s.buildings;
    let p = { food: 1200, wood: 800, stone: 300, gold: 250 };
    p.food += (b.farm.level || 0) * 40;
    p.wood += (b.lumberYard.level || 0) * 35;
    p.stone += (b.stoneQuarry.level || 0) * 22;
    p.gold += (b.market.level || 0) * 18;
    const h = s.heroes.find(x => x.id === 'merlin');
    if (h && h.unlocked) {
      const bn = HERO_DATA.find(x => x.id === 'merlin').bonus;
      p.food *= 1 + bn.food; p.wood *= 1 + bn.wood;
      p.stone *= 1 + bn.stone; p.gold *= 1 + bn.gold;
    }
    s.production = p;
    if (this.ui) this.ui.updateResources();
  }

  tick() {
    const now = Date.now();
    const elapsed = (now - this.lastTick) / 1000;
    this.lastTick = now;
    if (elapsed > 30) return;
    const s = this.state;
    const perSec = {};
    RESOURCE_KEYS.forEach(k => { perSec[k] = s.production[k] / 3600; });
    let changed = false;
    RESOURCE_KEYS.forEach(k => {
      const gain = perSec[k] * elapsed;
      const cap = s.storageCap[k];
      s.resources[k] = Math.min(cap, s.resources[k] + gain);
      changed = true;
    });
    this.processBuildQueue();
    this.processMarches();
    if (changed && this.ui) this.ui.updateResources();
    if (this.ui) this.ui.updateTimers();
  }

  startLoop() {
    setInterval(() => this.tick(), TICK_MS);
    setInterval(() => this.save(), 30000);
  }

  format(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K';
    return Math.floor(n).toString();
  }

  formatTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  }

  canAfford(cost) {
    for (const [k, v] of Object.entries(cost)) if ((this.state.resources[k] || 0) < v) return false;
    return true;
  }

  spend(cost) { for (const [k, v] of Object.entries(cost)) this.state.resources[k] -= v; }
  gain(resources) {
    const s = this.state;
    for (const [k, v] of Object.entries(resources)) s.resources[k] = Math.min(s.storageCap[k], (s.resources[k] || 0) + v);
  }

  addXP(amount) {
    const s = this.state;
    s.xp += amount;
    while (s.xp >= s.xpToNext && s.level < 60) {
      s.xp -= s.xpToNext; s.level += 1;
      s.xpToNext = Math.floor(1000 * Math.pow(1.15, s.level - 1));
      if (this.ui) this.ui.toast('Level up! LV ' + s.level, 'success');
    }
    if (this.ui) this.ui.updateXP();
  }

  notify(text, type = 'info') {
    const s = this.state;
    s.notifications.unshift({ id: Date.now() + Math.random(), text, time: Date.now(), type });
    if (s.notifications.length > 200) s.notifications = s.notifications.slice(0, 200);
    if (this.ui) this.ui.renderNotifications();
  }

  /* --- Build queue --- */
  buildingCost(key) {
    const b = this.state.buildings[key];
    const d = BUILDING_DATA[key];
    if (!b || !d) return null;
    const lvl = b.level;
    if (lvl >= d.maxLevel) return null;
    const next = lvl + 1;
    const cost = {};
    for (const [rk, rv] of Object.entries(d.baseCost)) cost[rk] = Math.floor(rv * Math.pow(d.costMul, lvl));
    const time = Math.floor(d.baseTime * Math.pow(d.timeMul, lvl));
    return { level: next, cost, time, data: d };
  }

  isBuildingBusy(key) {
    return this.state.buildQueue.some(q => q.building === key && q.status === 'building');
  }

  startUpgrade(key) {
    const s = this.state;
    const d = BUILDING_DATA[key];
    if (!d) return { ok: false, msg: 'Unknown building' };
    const b = s.buildings[key];
    if (!b || b.level >= d.maxLevel) return { ok: false, msg: 'Max level' };
    if (s.level < d.unlockLevel) return { ok: false, msg: 'Keep LV ' + d.unlockLevel + ' required' };
    if (this.isBuildingBusy(key)) return { ok: false, msg: 'Already upgrading' };
    const calc = this.buildingCost(key);
    if (!calc) return { ok: false, msg: 'Max level' };
    if (!this.canAfford(calc.cost)) return { ok: false, msg: 'Not enough resources' };
    this.spend(calc.cost);
    const entry = {
      id: Date.now() + Math.random(),
      building: key,
      level: calc.level,
      finish: Date.now() + calc.time * 1000,
      time: calc.time,
      status: 'building',
    };
    s.buildQueue.push(entry);
    this.addXP(5);
    this.save();
    this.ui.renderAll();
    this.notify(d.name + ' upgrade started · ' + this.formatTime(calc.time), 'build');
    this.particles.burst(this.ui.buildingRect(key), 16);
    this.audio.play('build');
    return { ok: true, msg: d.name + ' upgrading · ' + this.formatTime(calc.time) };
  }

  processBuildQueue() {
    const s = this.state;
    const now = Date.now();
    let changed = false;
    for (const q of s.buildQueue) {
      if (q.status === 'building' && now >= q.finish) {
        q.status = 'done';
        s.buildings[q.building].level = q.level;
        this.recomputeProduction();
        this.addXP(15);
        this.notify(q.building === 'keep' ? 'Royal Keep → Lv ' + q.level : BUILDING_DATA[q.building].name + ' → Lv ' + q.level, 'success');
        this.audio.play('build');
        changed = true;
      }
    }
    if (changed) { this.save(); if (this.ui) { this.ui.renderAll(); this.ui.updateTimers(); } }
  }

  claimBuild(q) {
    q.status = 'claimed';
    this.save();
    this.ui.renderAll();
    this.ui.toast('Upgrade complete', 'success');
  }

  /* --- Army power --- */
  getArmyPower() {
    const a = this.state.army;
    const hInf = this.state.heroes.find(h => h.id === 'aldric');
    const hArc = this.state.heroes.find(h => h.id === 'sylva');
    let infMul = 1, arcMul = 1;
    if (hInf && hInf.unlocked) infMul += HERO_DATA.find(h => h.id === 'aldric').bonus.infantryPower;
    if (hArc && hArc.unlocked) arcMul += HERO_DATA.find(h => h.id === 'sylva').bonus.archersPower;
    return a.infantry * TROOP_DATA.infantry.power * infMul +
           a.archers * TROOP_DATA.archers.power * arcMul +
           a.cavalry * TROOP_DATA.cavalry.power;
  }

  troopsAvailable() {
    const m = this.state.marching;
    return {
      infantry: Math.max(0, this.state.army.infantry - (m.infantry || 0)),
      archers: Math.max(0, this.state.army.archers - (m.archers || 0)),
      cavalry: Math.max(0, this.state.army.cavalry - (m.cavalry || 0)),
    };
  }

  trainTroop(type) {
    const s = this.state;
    const d = TROOP_DATA[type];
    const b = s.buildings.barracks;
    if (!b || b.level < 1) return { ok: false, msg: 'Build Barracks first' };
    if (s.level < d.unlockLevel) return { ok: false, msg: 'Keep LV ' + d.unlockLevel + ' required' };
    if (!this.canAfford(d.cost)) return { ok: false, msg: 'Not enough resources' };
    this.spend(d.cost);
    s.army[type] += d.count;
    this.addXP(5);
    this.save();
    this.ui.renderAll();
    this.particles.burst(document.getElementById('army-' + type)?.getBoundingClientRect(), 10);
    this.audio.play('coin');
    return { ok: true, msg: 'Trained ' + d.count + ' ' + d.name };
  }

  /* --- Map generation --- */
  generateMap() {
    const s = this.state;
    if (s.mapResources.length > 0) return;
    const kinds = ['food', 'wood', 'stone', 'gold'];
    const icons = { food: '🌾', wood: '🪵', stone: '⛏️', gold: '💰' };
    for (let i = 0; i < 40; i++) {
      const kind = kinds[i % kinds.length];
      s.mapResources.push({
        id: 'res_' + i,
        kind,
        x: 10 + Math.random() * 80,
        y: 10 + Math.random() * 80,
        amount: 50000 + Math.random() * 200000,
        level: 1 + Math.floor(Math.random() * 15),
        icon: icons[kind],
      });
    }
    const names = ['Ironfang', 'Redclaw', 'Ashen', 'Dreadmoor', 'Grimhold'];
    for (let i = 0; i < 8; i++) {
      s.mapPlayers.push({
        id: 'p_' + i, name: names[i] + ' ' + (i + 1),
        x: 10 + Math.random() * 80, y: 10 + Math.random() * 80,
        power: 500 + Math.random() * 5000, shieldUntil: 0,
      });
    }
  }

  /* --- Map / March --- */
  distance(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }

  marchTime(dist) { return Math.floor(20 + dist * 1.5); }

  sendMarch(type, targetId, targetName, troops) {
    const s = this.state;
    const avail = this.troopsAvailable();
    const needed = { infantry: troops.infantry || 0, archers: troops.archers || 0, cavalry: troops.cavalry || 0 };
    if (needed.infantry > avail.infantry || needed.archers > avail.archers || needed.cavalry > avail.cavalry)
      return { ok: false, msg: 'Not enough troops available' };
    let totalPower = 0;
    for (const [t, n] of Object.entries(needed)) totalPower += n * TROOP_DATA[t].power;
    if (totalPower === 0) return { ok: false, msg: 'Select troops' };

    // find target
    let tx = 50, ty = 50, tLabel = targetName;
    const res = s.mapResources.find(r => r.id === targetId);
    const plr = s.mapPlayers.find(p => p.id === targetId);
    if (res) { tx = res.x; ty = res.y; tLabel = res.icon + ' ' + res.kind + ' node'; }
    else if (plr) { tx = plr.x; ty = plr.y; tLabel = plr.name; }

    const dist = this.distance(50, 50, tx, ty); // kingdom center approx
    const travel = this.marchTime(dist);
    const march = {
      id: 'm_' + (++this.marchIdCounter),
      type, targetId, targetName: tLabel, targetX: tx, targetY: ty,
      troops: { ...needed }, depart: Date.now(), arrive: Date.now() + travel * 1000,
      status: 'marching', power: totalPower,
    };
    // deduct marching troops
    s.marching.infantry = (s.marching.infantry || 0) + needed.infantry;
    s.marching.archers = (s.marching.archers || 0) + needed.archers;
    s.marching.cavalry = (s.marching.cavalry || 0) + needed.cavalry;
    s.marches.push(march);
    this.save();
    this.ui.renderAll();
    this.ui.updateTimers();
    this.notify(tLabel + ' march departing · ' + this.formatTime(travel), 'march');
    this.audio.play('click');
    return { ok: true, msg: 'March sent to ' + tLabel };
  }

  processMarches() {
    const s = this.state;
    const now = Date.now();
    let changed = false;
    for (const m of s.marches) {
      if (m.status === 'marching' && now >= m.arrive) {
        m.status = 'at_target';
        changed = true;
        if (m.type === 'gather') this.notify('Arrived at ' + m.targetName + ' — gathering', 'march');
        else if (m.type === 'attack') this.notify('Arrived at ' + m.targetName, 'march');
      }
      else if (m.status === 'at_target' && now >= m.arrive + 60000) {
        // auto return after 1 min at target
        m.status = 'returning';
        m.arrive = now + (m.arrive - m.depart); // same travel back
        changed = true;
        this.notify(m.targetName + ' march returning', 'march');
      }
      else if (m.status === 'returning' && now >= m.arrive) {
        // return troops
        for (const [t, n] of Object.entries(m.troops)) {
          s.army[t] = (s.army[t] || 0) + n;
          s.marching[t] = Math.max(0, (s.marching[t] || 0) - n);
        }
        if (m.type === 'gather') {
          const res = s.mapResources.find(r => r.id === m.targetId);
          if (res) {
            const loot = Math.min(res.amount, m.power * 40);
            res.amount -= loot;
            this.gain({ food: loot * 0.4, wood: loot * 0.3, stone: loot * 0.2, gold: loot * 0.1 });
            this.notify('Gathered ' + this.format(Math.floor(loot)) + ' resources', 'success');
          }
        } else if (m.type === 'attack') {
          const won = Math.random() < 0.6;
          if (won) {
            const loot = { food: 15000, wood: 10000, stone: 8000, gold: 4000 };
            this.gain(loot);
            this.addXP(10);
            this.raidsCompleted = (this.raidsCompleted || 0) + 1;
            this.notify('Victory! Looted ' + m.targetName, 'success');
            this.audio.play('win');
          } else {
            this.notify('Defeat at ' + m.targetName, 'error');
            this.audio.play('lose');
          }
        }
        m.status = 'done';
        changed = true;
      }
    }
    if (changed) { this.save(); if (this.ui) { this.ui.renderAll(); this.ui.updateTimers(); } }
  }

  recallMarch(id) {
    const m = this.state.marches.find(x => x.id === id);
    if (!m || m.status !== 'marching' && m.status !== 'at_target') return;
    m.status = 'returning';
    m.arrive = Date.now() + (m.arrive - m.depart) * 0.5;
    this.save();
    this.ui.renderAll();
    this.ui.updateTimers();
    this.notify('March recalled', 'march');
  }

  /* --- Raid (instant, for quick play) --- */
  raid(targetId) {
    const target = RAID_TARGETS.find(t => t.id === targetId);
    if (!target) return;
    const power = this.getArmyPower();
    if (power < target.minPower) { this.ui.toast('Army too weak — need ' + this.format(target.minPower) + ' power', 'error'); return; }
    const ratio = Math.min(power / target.minPower, 4);
    const winChance = 0.45 + (ratio - 1) * 0.12;
    const won = Math.random() < winChance;
    this.state.raidsCompleted = (this.state.raidsCompleted || 0) + 1;
    if (won) {
      this.gain(target.rewards);
      this.addXP(target.xp);
      this.ui.toast('Victory at ' + target.name, 'success');
      this.audio.play('win');
    } else {
      this.ui.toast('Defeat — regroup and train', 'error');
      this.audio.play('lose');
    }
    this.progressQuest('defeatRaiders', 1);
    this.save();
    this.ui.renderAll();
    this.ui.showRaid(target, won);
  }

  /* --- Quests --- */
  progressQuest(id, amount) {
    const q = this.state.quests.find(x => x.id === id);
    const t = QUEST_TEMPLATES.find(x => x.id === id);
    if (!q || !t) return;
    if (q.claimed && !t.repeatable) return;
    q.progress = Math.min(t.need, q.progress + amount);
    if (this.ui) this.ui.renderQuests();
  }

  claimQuest(id) {
    const q = this.state.quests.find(x => x.id === id);
    const t = QUEST_TEMPLATES.find(x => x.id === id);
    if (!q || !t) return;
    if (q.claimed && !t.repeatable) return;
    if (q.progress < t.need) return { ok: false, msg: 'Not complete' };
    this.gain(t.reward);
    if (!t.repeatable) q.claimed = true;
    else q.progress = 0;
    this.addXP(t.reward.xp || 0);
    this.save();
    this.ui.renderAll();
    this.ui.toast('Quest complete: ' + t.name, 'success');
    return { ok: true };
  }

  /* --- Shield --- */
  toggleNight() {
    this.state.night = !this.state.night;
    document.getElementById('game').classList.toggle('night', this.state.night);
    this.save();
  }

  activateShield(hours) {
    const s = this.state;
    const cost = hours * 500;
    if (s.resources.gold < cost) return { ok: false, msg: 'Need ' + cost + ' gold' };
    s.resources.gold -= cost;
    s.shieldUntil = Date.now() + hours * 3600 * 1000;
    this.save();
    this.ui.renderAll();
    this.ui.toast('Peace shield: ' + hours + 'h', 'success');
    return { ok: true };
  }

  hasShield() { return this.state.shieldUntil > Date.now(); }
}

/* ---------- World Map renderer ---------- */
class MapView {
  constructor(game) {
    this.game = game;
    this.layer = document.getElementById('mapView');
    this.canvas = document.getElementById('mapLayer');
    if (!this.canvas) {
      this.canvas = document.createElement('div');
      this.canvas.id = 'mapLayer';
      this.canvas.className = 'map-layer';
      this.layer.appendChild(this.canvas);
    }
    this.offsetX = 0; this.offsetY = 0;
    this.dragging = false;
    this.start = { x: 0, y: 0, ox: 0, oy: 0 };
    this.bind();
  }

  bind() {
    const c = this.canvas;
    c.addEventListener('mousedown', e => { this.dragging = true; this.start = { x: e.clientX, y: e.clientY, ox: this.offsetX, oy: this.offsetY }; c.style.cursor = 'grabbing'; });
    window.addEventListener('mousemove', e => {
      if (!this.dragging) return;
      this.offsetX = this.start.ox + (e.clientX - this.start.x);
      this.offsetY = this.start.oy + (e.clientY - this.start.y);
      this.render();
    });
    window.addEventListener('mouseup', () => { this.dragging = false; this.canvas.style.cursor = 'grab'; });
    c.addEventListener('wheel', e => { e.preventDefault(); }, { passive: false });
  }

  render() {
    const s = this.game.state;
    const c = this.canvas;
    c.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px)`;
    c.innerHTML = '';
    // center marker (kingdom)
    const home = document.createElement('div');
    home.className = 'map-tile map-home';
    home.style.left = 'calc(50% - 75px)'; home.style.top = 'calc(50% - 55px)';
    home.innerHTML = '<div class="tile-icon">🏰</div><div class="tile-name">Eldoria</div><div class="tile-lvl">Your Kingdom</div>';
    c.appendChild(home);

    // resource nodes
    s.mapResources.forEach(r => {
      const el = document.createElement('div');
      el.className = 'map-tile map-resource';
      el.style.left = r.x + '%'; el.style.top = r.y + '%';
      el.title = `${r.icon} ${r.kind} node Lv ${r.level} — ${this.game.format(r.amount)}`;
      el.innerHTML = `<div class="tile-icon">${r.icon}</div><div class="tile-name">${r.kind}</div><div class="tile-lvl">Lv ${r.level}</div>`;
      el.onclick = () => this.openMarchMenu('gather', r.id, r.icon + ' ' + r.kind + ' node');
      c.appendChild(el);
    });

    // other players
    s.mapPlayers.forEach(p => {
      const el = document.createElement('div');
      el.className = 'map-tile map-player' + (s.shieldUntil > Date.now() ? ' shielded' : '');
      el.style.left = p.x + '%'; el.style.top = p.y + '%';
      el.title = `${p.name} · Power ${this.game.format(p.power)}`;
      el.innerHTML = `<div class="tile-icon">👑</div><div class="tile-name">${p.name}</div><div class="tile-lvl">${this.game.format(p.power)} power</div>`;
      el.onclick = () => this.openMarchMenu('attack', p.id, p.name);
      c.appendChild(el);
    });
  }

  openMarchMenu(type, targetId, targetName) {
    const g = this.game;
    const avail = g.troopsAvailable();
    const grid = document.getElementById('modalGrid');
    const title = document.getElementById('modalTitle');
    title.textContent = 'Send March';
    grid.innerHTML = `
      <div style="grid-column: span 3; text-align:left;">
        <b>${type === 'gather' ? 'Gather' : 'Attack'}</b><br>
        <span style="color:#94bd93">${targetName}</span>
        <div style="margin-top:8px; font-size:12px; color:#dcbd72">Available: ${g.format(avail.infantry)} 🛡️ · ${g.format(avail.archers)} 🏹 · ${g.format(avail.cavalry)} 🐎</div>
        <div style="margin-top:6px">
          <label style="display:block;margin:4px 0">🛡️ Infantry <input type="number" id="mInf" min="0" max="${avail.infantry}" value="0" style="width:70px"></label>
          <label style="display:block;margin:4px 0">🏹 Archers <input type="number" id="mArc" min="0" max="${avail.archers}" value="0" style="width:70px"></label>
          <label style="display:block;margin:4px 0">🐎 Cavalry <input type="number" id="mCav" min="0" max="${avail.cavalry}" value="0" style="width:70px"></label>
        </div>
        <div id="marchETA" style="margin-top:8px;color:#e8cd82;font-size:11px">ETA: —</div>
      </div>
      <div style="grid-column: span 3; text-align:center; margin-top:10px">
        <button class="btn" id="btnSendMarch">Send March</button>
        <button class="btn" id="btnCancelMarch" style="background:#6d4038;margin-left:8px">Cancel</button>
      </div>`;
    const calcETA = () => {
      const inf = parseInt(document.getElementById('mInf').value) || 0;
      const arc = parseInt(document.getElementById('mArc').value) || 0;
      const cav = parseInt(document.getElementById('mCav').value) || 0;
      const dist = Math.hypot(0, 0); // placeholder
      const power = inf * 1 + arc * 1.3 + cav * 2.1;
      const eta = 30 + Math.random() * 120;
      document.getElementById('marchETA').textContent = `ETA: ${g.formatTime(eta)} · Power: ${g.format(power)}`;
    };
    ['mInf','mArc','mCav'].forEach(id => document.getElementById(id).addEventListener('input', calcETA));
    calcETA();
    document.getElementById('btnSendMarch').onclick = () => {
      const inf = parseInt(document.getElementById('mInf').value) || 0;
      const arc = parseInt(document.getElementById('mArc').value) || 0;
      const cav = parseInt(document.getElementById('mCav').value) || 0;
      const r = g.sendMarch(type, targetId, targetName, { infantry: inf, archers: arc, cavalry: cav });
      g.ui.toast(r.msg, r.ok ? 'success' : 'error');
      if (r.ok) g.ui.closeModal();
    };
    document.getElementById('btnCancelMarch').onclick = () => g.ui.closeModal();
    document.getElementById('modal').classList.add('open');
  }
}

/* ---------- UI ---------- */
class UI {
  constructor(game) {
    this.game = game;
    this.modal = document.getElementById('modal');
    this.grid = document.getElementById('modalGrid');
    this.title = document.getElementById('modalTitle');
    this.bindGlobal();
  }

  bindGlobal() {
    document.querySelectorAll('[data-modal]').forEach(el => {
      el.addEventListener('click', () => this.switchPanel(el.dataset.modal));
    });
    document.getElementById('closeBtn')?.addEventListener('click', () => this.closeModal());
    document.getElementById('modal').addEventListener('click', e => {
      if (e.target === document.getElementById('modal')) this.closeModal();
    });
    document.getElementById('raidAction').addEventListener('click', () => {
      const id = this.game.selectedRaid;
      if (!id) return;
      this.game.raid(id);
      this.closeRaid();
    });
    document.getElementById('resetBtn')?.addEventListener('click', () => this.game.reset());
    document.getElementById('exportBtn')?.addEventListener('click', () => this.game.exportSave());
    const imp = document.getElementById('importFile');
    if (imp) imp.addEventListener('change', (e) => {
      if (e.target.files[0]) this.game.importSave(e.target.files[0]);
      e.target.value = '';
    });
    document.getElementById('night-toggle')?.addEventListener('click', () => this.game.toggleNight());
    document.getElementById('audio-toggle')?.addEventListener('click', () => this.game.audio.toggle());
    document.getElementById('mapClose')?.addEventListener('click', () => {
      document.getElementById('mapView').classList.remove('active');
    });
    document.getElementById('castle').addEventListener('click', () => {
      this.switchPanel('castle');
      this.game.particles.burst(document.getElementById('castle').getBoundingClientRect(), 18);
    });
    document.querySelectorAll('.navbtn').forEach(b => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.navbtn').forEach(x => x.classList.remove('selected'));
        b.classList.add('selected');
      });
    });
  }

  switchPanel(name) {
    if (name === 'map') {
      this.activePanel = 'map';
      document.getElementById('mapView').classList.add('active');
      this.game.map.render();
      return;
    }
    this.activePanel = name;
    this.title.textContent = name === 'castle' ? 'Royal Keep' : name.charAt(0).toUpperCase() + name.slice(1);
    let rows;
    if (name === 'castle') rows = this.castleRows();
    else if (name === 'kingdom') rows = this.kingdomRows();
    else if (name === 'heroes') rows = this.heroRows();
    else if (name === 'army') rows = this.armyRows();
    else if (name === 'quests') rows = this.questRows();
    else if (name === 'shop') rows = this.shopRows();
    else if (name === 'mail') rows = this.mailRows();
    else if (name === 'marches') rows = this.marchRows();
    else rows = this.castleRows();
    this.grid.innerHTML = rows.map(r => r.html).join('');
    this.wireRowClicks(rows);
    this.modal.classList.add('open');
  }

  closeModal() {
    this.modal.classList.remove('open');
    document.getElementById('mapView').classList.remove('active');
  }

  closeModal() { this.modal.classList.remove('open'); }

  castleRows() {
    const g = this.game;
    const rows = ['keep', 'farm', 'lumberYard', 'stoneQuarry', 'market', 'archeryRange', 'infirmary', 'barracks'];
    return rows.map(key => {
      const b = g.state.buildings[key];
      const d = BUILDING_DATA[key];
      const calc = g.buildingCost(key);
      const busy = g.isBuildingBusy(key);
      const canUp = calc && g.canAfford(calc.cost) && !busy;
      const isMax = !calc;
      const produce = d.produces ? ('+ ' + g.format(Math.floor((b.level || 0) * d.productionPerLevel)) + '/h ' + RESOURCE_NAMES[d.produces]) : '';
      const q = g.state.buildQueue.find(x => x.building === key && x.status === 'building');
      let html = `<div class="card" data-key="${key}" ${isMax ? 'class="card locked"' : ''}>
        <div class="card-icon">${d.icon}</div><b>${d.name}</b>
        <div class="cost">Lv ${b.level || 1}${isMax ? ' · MAX' : ''}</div>`;
      if (busy && q) {
        const rem = Math.max(0, (q.finish - Date.now()) / 1000);
        html += `<div class="card-action">Building… ${g.formatTime(rem)}</div>
          <div class="progress-track"><span style="width:${((q.time - rem) / q.time * 100)}%"></span></div>
          <div class="card-action" style="font-size:9px">Tap to claim when done</div>`;
      } else {
        html += `<div class="card-action">${calc ? 'Next: ' + Object.entries(calc.cost).map(([k,v])=>RESOURCE_ICONS[k]+g.format(v)).join(' · ') : 'Maxed'}</div>
          ${produce ? `<div class="progress-track" title="${produce}"><span style="width:${Math.min(100,(b.level||0)/d.maxLevel*100)}%"></span></div>` : ''}
          <div class="card-action" style="font-size:9px;color:#94bd93">${produce}</div>`;
      }
      html += `</div>`;
      return { html, onClick: () => {
        if (busy && q) { g.claimBuild(q); return; }
        if (isMax) { g.ui.toast('Max level reached'); return; }
        if (!canUp) { g.ui.toast('Cannot afford upgrade', 'error'); return; }
        const r = g.startUpgrade(key);
        g.ui.toast(r.msg, r.ok ? 'success' : 'error');
        if (r.ok) g.ui.switchPanel('castle');
      }};
    });
  }

  kingdomRows() {
    const g = this.game;
    const s = g.state;
    const shieldLeft = s.shieldUntil > Date.now() ? g.formatTime((s.shieldUntil - Date.now()) / 1000) : 'None';
    return [
      { html: this.resourceCard('food', '🌾', 'Food'), onClick: () => g.ui.toast('Food: ' + g.format(s.resources.food)) },
      { html: this.resourceCard('wood', '🪵', 'Wood'), onClick: () => g.ui.toast('Wood: ' + g.format(s.resources.wood)) },
      { html: this.resourceCard('stone', '⛏️', 'Stone'), onClick: () => g.ui.toast('Stone: ' + g.format(s.resources.stone)) },
      { html: this.resourceCard('gold', '💰', 'Gold'), onClick: () => g.ui.toast('Gold: ' + g.format(s.resources.gold)) },
      { html: `<div class="card"><div class="card-icon">🛡️</div><b>Peace Shield</b><div class="cost">Active: ${shieldLeft}</div><div class="card-action">8h · 4000 gold</div></div>`, onClick: () => {
        const r = g.activateShield(8);
        g.ui.toast(r.msg, r.ok ? 'success' : 'error');
        if (r.ok) g.ui.switchPanel('kingdom');
      }},
      { html: `<div class="card"><div class="card-icon">🏪</div><b>Market</b><div class="cost">Trade resources</div><div class="card-action">Buy/sell goods</div></div>`, onClick: () => this.tradeModal() },
      { html: `<div class="card"><div class="card-icon">💾</div><b>Save System</b><div class="cost">Auto-saves every 30s</div><div class="card-action">Export / Import</div></div>`, onClick: () => this.saveModal() },
    ];
  }

  resourceCard(key, icon, label) {
    const s = this.game.state;
    return `<div class="card"><div class="card-icon">${icon}</div><b>${label}</b>
      <div class="cost">${this.game.format(s.resources[key])} / ${this.game.format(s.storageCap[key])}</div>
      <div class="card-action">+${this.game.format(s.production[key])}/h</div></div>`;
  }

  heroRows() {
    return HERO_DATA.map(h => {
      const hero = this.game.state.heroes.find(x => x.id === h.id);
      const unlocked = hero ? hero.unlocked : false;
      return {
        html: `<div class="card ${unlocked ? '' : 'locked'}"><div class="card-icon">${h.icon}</div><b>${h.name}</b>
          <div class="cost">${h.role} · Lv ${h.level}</div><div class="card-action">${unlocked ? 'Active' : 'Locked'}</div></div>`,
        onClick: () => { if (!unlocked) this.game.ui.toast('Hero locked'); },
      };
    });
  }

  armyRows() {
    const g = this.game;
    return Object.entries(TROOP_DATA).map(([type, d]) => {
      const count = g.state.army[type] || 0;
      const marching = g.state.marching[type] || 0;
      const avail = count - marching;
      const unlocked = g.state.level >= d.unlockLevel;
      const can = unlocked && g.canAfford(d.cost) && avail > 0;
      return {
        html: `<div class="card ${!unlocked ? 'locked' : ''}" id="army-${type}">
          <div class="card-icon">${d.icon}</div><b>${d.name}</b>
          <div class="cost">${g.format(count)} total · ${g.format(avail)} free</div>
          <div class="card-action">${marching > 0 ? marching + ' marching' : (can ? 'Train ' + d.count : 'Locked')}</div></div>`,
        onClick: () => {
          if (!unlocked) { g.ui.toast('Keep LV ' + d.unlockLevel + ' required', 'error'); return; }
          if (!can) { g.ui.toast('Not enough resources', 'error'); return; }
          const r = g.trainTroop(type);
          g.ui.toast(r.msg, r.ok ? 'success' : 'error');
          if (r.ok) g.ui.switchPanel('army');
        },
      };
    });
  }

  mapRows() {
    return RAID_TARGETS.map(t => {
      const power = this.game.getArmyPower();
      const can = power >= t.minPower;
      return {
        html: `<div class="card ${can ? '' : 'locked'}">
          <div class="card-icon">${t.icon}</div><div class="tile-name">${t.name}</div>
          <div class="tile-lvl">Lv ${t.level} · need ${this.game.format(t.minPower)} power</div>
          <div class="card-action">${can ? 'Instant Raid' : 'Too weak'}</div></div>`,
        onClick: () => {
          if (!can) { this.game.ui.toast('Army too weak', 'error'); return; }
          this.game.selectedRaid = t.id;
          this.game.ui.showRaid(t, null);
        },
      };
    });
  }

  questRows() {
    return this.game.state.quests.map(q => {
      const t = QUEST_TEMPLATES.find(x => x.id === q.id);
      const done = q.progress >= t.need;
      const claimed = q.claimed;
      return {
        html: `<div class="card ${claimed ? 'locked' : ''}"><div class="card-icon">📜</div><b>${t.name}</b>
          <div class="cost">${q.progress} / ${t.need}</div>
          <div class="progress-track"><span style="width:${(q.progress/t.need*100)}%"></span></div>
          <div class="card-action">${claimed ? 'Claimed' : (done ? 'Claim reward' : 'In progress')}</div></div>`,
        onClick: () => {
          if (claimed) { this.game.ui.toast('Already claimed'); return; }
          if (!done) { this.game.ui.toast('Not complete yet'); return; }
          const r = this.game.claimQuest(q.id);
          this.game.ui.toast(r.msg, r.ok ? 'success' : 'error');
          if (r.ok) this.switchPanel('quests');
        },
      };
    });
  }

  marchRows() {
    const g = this.game;
    return g.state.marches.filter(m => m.status !== 'done').map(m => {
      const rem = Math.max(0, (m.arrive - Date.now()) / 1000);
      const troops = Object.entries(m.troops).filter(([k,v]) => v > 0).map(([k,v]) => TROOP_DATA[k].icon + g.format(v)).join(' · ');
      return {
        html: `<div class="card"><div class="card-icon">${m.type === 'gather' ? '🌾' : '⚔️'}</div><b>${m.targetName}</b>
          <div class="cost">${m.status === 'returning' ? 'Returning' : 'Marching'} · ${troops}</div>
          <div class="progress-track"><span style="width:${Math.max(0,100 - rem / ((m.arrive - m.depart)/1000) * 100)}%"></span></div>
          <div class="card-action">${g.formatTime(rem)}</div></div>`,
        onClick: () => {
          if (m.status === 'marching' || m.status === 'at_target') { g.recallMarch(m.id); g.ui.switchPanel('marches'); }
        },
      };
    });
  }

  shopRows() {
    return [
      { html: `<div class="card"><div class="card-icon">💎</div><b>Royal Chest</b><div class="cost">500 gold</div><div class="card-action">Rare items</div></div>`, onClick: () => this.purchase(500, { food: 50000, wood: 40000 }) },
      { html: `<div class="card"><div class="card-icon">⏳</div><b>Speed Boost</b><div class="cost">250 gold</div><div class="card-action">Instant gather</div></div>`, onClick: () => this.purchase(250, { food: 30000, wood: 25000, stone: 15000 }) },
    ];
  }

  purchase(costGold, gain) {
    const g = this.game;
    if (g.state.resources.gold < costGold) { g.ui.toast('Need ' + g.format(costGold) + ' gold', 'error'); return; }
    g.state.resources.gold -= costGold;
    g.gain(gain);
    g.save();
    g.ui.renderAll();
    g.ui.toast('Purchase complete', 'success');
  }

  tradeModal() {
    const g = this.game;
    this.grid.innerHTML = `<div class="card" style="grid-column: span 3; text-align:left;">
      <b>Market Trade</b><div style="margin-top:8px">10K Stone → 8K Gold</div>
      <button class="btn" id="tradeStoneGold">Trade Now</button></div>`;
    document.getElementById('tradeStoneGold')?.addEventListener('click', () => {
      if (g.state.resources.stone >= 10000) {
        g.state.resources.stone -= 10000; g.state.resources.gold += 8000;
        g.save(); g.ui.renderAll(); g.ui.toast('Trade complete'); g.closeModal();
      } else g.ui.toast('Need 10K stone', 'error');
    });
    this.modal.classList.add('open');
  }

  saveModal() {
    const g = this.game;
    this.grid.innerHTML = `<div class="card" style="grid-column: span 3; text-align:left;">
      <b>Save &amp; Reset</b><div style="margin-top:8px">Last saved: ${new Date(g.state.lastSave).toLocaleTimeString()}</div>
      <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn" id="btnExport">Export JSON</button>
        <button class="btn" id="btnImport">Import JSON</button>
        <input type="file" id="importFile" accept=".json" style="display:none"/>
        <button class="btn" id="btnReset" style="background:#6d4038">Reset Kingdom</button>
      </div></div>`;
    document.getElementById('btnExport')?.addEventListener('click', () => g.exportSave());
    document.getElementById('btnImport')?.addEventListener('click', () => document.getElementById('importFile').click());
    document.getElementById('btnReset')?.addEventListener('click', () => g.reset());
    this.modal.classList.add('open');
  }

  mailRows() {
    return [
      { html: `<div class="card"><div class="card-icon">✉</div><b>March Report</b><div class="cost">Victory</div><div class="card-action">Read report</div></div>`, onClick: () => this.game.ui.toast('Your army returned victorious.') },
      { html: `<div class="card"><div class="card-icon">👑</div><b>Alliance Invite</b><div class="cost">Silver Circle</div><div class="card-action">Accept / Decline</div></div>`, onClick: () => this.game.ui.toast('Alliance invitation received.') },
      { html: `<div class="card"><div class="card-icon">📬</div><b>Trade Offer</b><div class="cost">45K stone</div><div class="card-action">View offer</div></div>`, onClick: () => this.game.ui.toast('Trader awaits at the Market.') },
    ];
  }

  wireRowClicks(rows) {
    rows.forEach((row, i) => {
      const el = this.grid.children[i];
      if (!el) return;
      el.addEventListener('click', (e) => {
        if (e.target.closest('button, input')) return;
        row.onClick();
      });
    });
  }

  /* --- updates --- */
  renderAll() {
    this.updateResources();
    this.updateXP();
    this.updateBadges();
    this.updateTimers();
    if (this.activePanel === 'marches') this.switchPanel('marches');
    if (this.game.map) this.game.map.render();
  }

  updateResources() {
    const g = this.game;
    RESOURCE_KEYS.forEach(k => { const el = document.getElementById(k); if (el) el.textContent = g.format(g.state.resources[k]); });
    document.querySelectorAll('.res').forEach(res => {
      const key = res.getAttribute('data-res');
      if (!key) return;
      const label = res.querySelector('small');
      if (label) label.textContent = '+' + g.format(g.state.production[key]) + '/h';
    });
  }

  updateXP() {
    const g = this.game;
    const bar = document.querySelector('.xp-bar');
    if (bar) bar.style.width = Math.min(100, (g.state.xp / g.state.xpToNext) * 100) + '%';
    document.querySelectorAll('.level').forEach(el => el.textContent = 'LV ' + g.state.level);
    document.querySelectorAll('.playername').forEach(el => el.innerHTML = g.state.playerName + ' <span class="level">LV ' + g.state.level + '</span>');
  }

  updateBadges() {
    const badge = document.querySelector('.badge');
    if (badge) badge.textContent = Math.max(0, 25 - (this.game.state.raidsCompleted || 0));
  }

  updateTimers() {
    const g = this.game;
    // build queue timers shown in castle panel; handled by renderAll switch
    const shieldEl = document.getElementById('shieldTimer');
    if (shieldEl) {
      const rem = Math.max(0, (g.state.shieldUntil - Date.now()) / 1000);
      shieldEl.textContent = rem > 0 ? 'Shield: ' + g.formatTime(rem) : 'No shield';
    }
  }

  buildingRect(key) {
    const map = { keep: '#castle', farm: '.h1', lumberYard: '.h2', stoneQuarry: '.h3', market: '.t1', archeryRange: '.t2', infirmary: '.t3', barracks: '.t4' };
    const el = document.querySelector(map[key]);
    return el ? el.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
  }

  toast(msg, type = '') {
    const container = document.getElementById('toastContainer') || this.ensureToastContainer();
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = msg;
    container.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 300);
    }, 1700);
  }

  ensureToastContainer() {
    const c = document.createElement('div'); c.id = 'toastContainer'; c.className = 'toast-container';
    document.body.appendChild(c);
    return c;
  }

  renderNotifications() {
    // rendered in mail/notifications panel
  }

  showRaid(target, wonOverride) {
    const pop = document.getElementById('raidPop');
    const title = document.getElementById('raidTitle');
    const text = document.getElementById('raidText');
    const btn = document.getElementById('raidAction');
    title.textContent = target.name + ' Raid';
    const power = this.game.getArmyPower();
    text.innerHTML = `Enemy strength: ${this.game.format(target.minPower)}<br>Your power: ${this.game.format(power)}<br>Reward: ${Object.entries(target.rewards).map(([k,v])=>RESOURCE_ICONS[k]+this.game.format(v)).join(' · ')}`;
    btn.disabled = false;
    btn.textContent = wonOverride !== null ? (wonOverride ? 'Claim Victory' : 'Raid Again') : 'Raid';
    pop.classList.add('open');
  }

  closeRaid() { document.getElementById('raidPop').classList.remove('open'); }
}

/* ---------- Audio ---------- */
class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.button = document.getElementById('audio-toggle');
    if (this.button) this.button.addEventListener('click', () => this.toggle());
  }
  ensure() { if (this.ctx) return; this.ctx = new (window.AudioContext || window.webkitAudioContext)(); }
  toggle() {
    this.ensure();
    this.enabled = !this.enabled;
    this.button.textContent = this.enabled ? '🔊' : '🔇';
    if (this.enabled && this.ctx.state === 'suspended') this.ctx.resume();
  }
  play(type) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const mk = (freq, gainV, dur) => {
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.connect(g); g.connect(this.ctx.destination);
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(gainV, t); g.gain.exponentialRampToValueAtTime(0.01, t + dur);
      o.start(t); o.stop(t + dur);
    };
    if (type === 'click') { mk(600, 0.1, 0.1); mk(900, 0.05, 0.05); }
    else if (type === 'coin') { mk(800, 0.12, 0.15); mk(1400, 0.06, 0.15); }
    else if (type === 'build') { mk(220, 0.15, 0.2); mk(440, 0.1, 0.2); }
    else if (type === 'win') { [440, 554, 659, 880].forEach((f, i) => mk(f, 0.1, 0.25, t + i * 0.06)); }
    else if (type === 'lose') { mk(180, 0.2, 0.5); mk(90, 0.1, 0.4); }
  }
}

/* ---------- Particles ---------- */
class Particles {
  constructor() {
    this.layer = document.getElementById('particles');
    let style = document.getElementById('particle-style');
    if (!style) {
      style = document.createElement('style'); style.id = 'particle-style';
      style.textContent = `.spark{position:absolute;width:7px;height:7px;background:#ffd78a;border-radius:50%;box-shadow:0 0 12px #ffd78a;opacity:0;pointer-events:none}
        .spark.fly{transition:transform .5s ease-out,opacity .5s ease}`;
      document.head.appendChild(style);
    }
  }
  burst(rect, count = 12) {
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    for (let i = 0; i < count; i++) {
      const d = document.createElement('div');
      d.className = 'spark';
      const angle = Math.random() * Math.PI * 2;
      const vel = 2 + Math.random() * 5;
      const tx = Math.cos(angle) * vel * 22;
      const ty = Math.sin(angle) * vel * 22;
      d.style.left = cx + 'px'; d.style.top = cy + 'px';
      d.style.setProperty('--tx', tx + 'px'); d.style.setProperty('--ty', ty + 'px');
      this.layer.appendChild(d);
      requestAnimationFrame(() => { d.classList.add('fly'); d.style.transform = `translate(${tx}px, ${ty}px)`; d.style.opacity = 0; });
      setTimeout(() => d.remove(), 600);
    }
  }
}

/* ---------- Boot ---------- */
window.addEventListener('DOMContentLoaded', () => {
  const game = new Game();
  game.ui = new UI(game);
  game.audio = new Audio();
  game.particles = new Particles();
  game.map = new MapView(game);
  game.start();
  window.game = game;
  window.openPanel = (name) => game.ui.switchPanel(name);
  window.closeModal = () => game.ui.closeModal();
  window.closeRaid = () => game.ui.closeRaid();
  window.raid = (id) => game.raid(id);
});
