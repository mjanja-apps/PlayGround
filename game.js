/* Realm of Eldoria — Game Engine (production build)
   Systems: state/save, resources, buildings, army, combat, quests, heroes, UI, audio, particles */

const STORAGE_KEY = 'eldoria_save_v2';
const SAVE_VERSION = 2;
const TICK_MS = 1000; // production heartbeat

/* ---------- Data ---------- */
const RESOURCE_KEYS = ['food', 'wood', 'stone', 'gold'];
const RESOURCE_ICONS = { food: '🌾', wood: '🪵', stone: '⛏️', gold: '💰' };
const RESOURCE_NAMES = { food: 'Food', wood: 'Wood', stone: 'Stone', gold: 'Gold' };

const BUILDING_DATA = {
  keep: {
    name: 'Royal Keep', icon: '🏰', produces: null,
    baseCost: { wood: 20000, stone: 12000 }, costMul: 1.6,
    maxLevel: 25, unlockLevel: 1,
  },
  farm: {
    name: 'Farm', icon: '🌾', produces: 'food',
    baseCost: { wood: 5000, stone: 2000 }, costMul: 1.55,
    productionPerLevel: 480, maxLevel: 20, unlockLevel: 1,
  },
  lumberYard: {
    name: 'Lumber Yard', icon: '🪵', produces: 'wood',
    baseCost: { wood: 4000, stone: 1500 }, costMul: 1.55,
    productionPerLevel: 390, maxLevel: 20, unlockLevel: 1,
  },
  stoneQuarry: {
    name: 'Stone Quarry', icon: '⛏️', produces: 'stone',
    baseCost: { wood: 6000, stone: 3000 }, costMul: 1.55,
    productionPerLevel: 240, maxLevel: 18, unlockLevel: 1,
  },
  market: {
    name: 'Market', icon: '🏪', produces: null,
    baseCost: { wood: 9000, gold: 5000 }, costMul: 1.6,
    productionPerLevel: 0, maxLevel: 15, unlockLevel: 4,
  },
  archeryRange: {
    name: 'Archery Range', icon: '🏹', produces: null,
    baseCost: { wood: 11000, stone: 6000 }, costMul: 1.6,
    maxLevel: 16, unlockLevel: 5,
  },
  infirmary: {
    name: 'Infirmary', icon: '🏥', produces: null,
    baseCost: { wood: 3500, stone: 2500 }, costMul: 1.6,
    maxLevel: 14, unlockLevel: 3,
  },
  barracks: {
    name: 'Barracks', icon: '🛡️', produces: null,
    baseCost: { wood: 7000, food: 6000 }, costMul: 1.6,
    maxLevel: 15, unlockLevel: 6,
  },
};

const TROOP_DATA = {
  infantry: { name: 'Infantry', icon: '🛡️', cost: { food: 8000 }, count: 500, power: 1.0, unlockLevel: 1 },
  archers:  { name: 'Archers',  icon: '🏹', cost: { wood: 11000 }, count: 400, power: 1.3, unlockLevel: 5 },
  cavalry:  { name: 'Cavalry',  icon: '🐎', cost: { gold: 7000 }, count: 100, power: 2.1, unlockLevel: 8 },
};

const RAID_TARGETS = [
  { id: 'eldwood', name: 'Eldwood', icon: '🌲', level: 18, minPower: 600,
    rewards: { food: 25000, wood: 20000, gold: 5000 }, xp: 12 },
  { id: 'goblinFort', name: 'Goblin Fort', icon: '🏰', level: 20, minPower: 1400,
    rewards: { food: 30000, stone: 25000, gold: 6000 }, xp: 16 },
  { id: 'stonePeaks', name: 'Stone Peaks', icon: '⛰️', level: 24, minPower: 2600,
    rewards: { food: 45000, wood: 35000, stone: 18000, gold: 9000 }, xp: 24 },
];

const HERO_DATA = [
  { id: 'merlin', name: 'Merlin', icon: '🧙', role: 'Support', level: 24,
    bonus: { food: 0.12, wood: 0.12, stone: 0.12, gold: 0.12 } },
  { id: 'aldric', name: 'Aldric', icon: '🗡️', role: 'Infantry', level: 21,
    bonus: { infantryPower: 0.18 } },
  { id: 'sylva', name: 'Sylva', icon: '🏹', role: 'Ranged', level: 19,
    bonus: { archersPower: 0.15 } },
];

const QUEST_TEMPLATES = [
  { id: 'dailyOrders', name: 'Daily Orders', type: 'collect', target: 'food', need: 3, reward: { gold: 5000, xp: 8 }, repeatable: true },
  { id: 'defeatRaiders', name: 'Defeat Raiders', type: 'raid', target: null, need: 25, reward: { food: 15000, wood: 10000, xp: 15 }, repeatable: true },
  { id: 'royalUpgrade', name: 'Royal Upgrade', type: 'build', target: 'keep', need: 1, reward: { food: 10000, wood: 8000, xp: 20 }, repeatable: false },
];

/* ---------- Default state ---------- */
function defaultState() {
  return {
    version: SAVE_VERSION,
    playerName: 'Lady Rowan',
    level: 12,
    xp: 680,
    xpToNext: 1000,
    resources: { food: 1820000, wood: 860000, stone: 428000, gold: 96400 },
    storageCap: { food: 2000000, wood: 1500000, stone: 1000000, gold: 500000 },
    production: { food: 12400, wood: 8200, stone: 3100, gold: 2600 }, // per hour
    buildings: {
      keep: { level: 12 }, farm: { level: 12 }, lumberYard: { level: 10 },
      stoneQuarry: { level: 9 }, market: { level: 4 }, archeryRange: { level: 5 },
      infirmary: { level: 3 }, barracks: { level: 1 },
    },
    army: { infantry: 12450, archers: 8200, cavalry: 3180 },
    heroes: HERO_DATA.map(h => ({ id: h.id, unlocked: true })),
    quests: QUEST_TEMPLATES.map(q => ({ id: q.id, progress: 0, claimed: false })),
    raidsCompleted: 0,
    night: false,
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
    this.lastTick = Date.now();
    this.activePanel = null;
    this.selectedRaid = null;
    this.raidPopup = document.getElementById('raidPop');
    this.raidBtn = document.getElementById('raidAction');
    this.init();
  }

  init() {
    this.load();
    this.startLoop();
  }

  start() {
    // Called once UI/Audio/Particles are attached
    this.recomputeProduction();
    this.ui.renderAll();
    this.ui.switchPanel('castle');
  }

  /* --- Save / Load --- */
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || data.version !== SAVE_VERSION) {
        console.warn('Save version mismatch, resetting');
        return;
      }
      this.state = { ...defaultState(), ...data };
      // deep merge buildings/army/quests
      this.state.buildings = { ...defaultState().buildings, ...data.buildings };
      this.state.army = { ...defaultState().army, ...data.army };
      this.state.quests = data.quests || defaultState().quests;
      this.state.heroes = data.heroes || defaultState().heroes;
      this.state.resources = { ...defaultState().resources, ...data.resources };
      this.state.production = { ...defaultState().production, ...data.production };
    } catch (e) {
      console.error('Load failed', e);
    }
  }

  save() {
    this.state.lastSave = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (e) {
      console.error('Save failed', e);
    }
  }

  reset() {
    if (!confirm('Reset your kingdom? This cannot be undone.')) return;
    this.state = defaultState();
    this.save();
    this.ui.renderAll();
    this.ui.toast('Kingdom reset');
  }

  exportSave() {
    const data = JSON.stringify(this.state, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'eldoria_save.json';
    a.click();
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
        this.save();
        this.ui.renderAll();
        this.ui.toast('Save imported');
      } catch (err) {
        this.ui.toast('Invalid save file', 'error');
      }
    };
    reader.readAsText(file);
  }

  /* --- Economy --- */
  recomputeProduction() {
    const s = this.state;
    const base = { food: 1200, wood: 800, stone: 300, gold: 250 }; // per tick-ish scaled
    const b = s.buildings;
    let p = { food: base.food, wood: base.wood, stone: base.stone, gold: base.gold };

    // farm/lumber/quarry add per level
    p.food += (b.farm.level || 0) * 40;
    p.wood += (b.lumberYard.level || 0) * 35;
    p.stone += (b.stoneQuarry.level || 0) * 22;
    p.gold += (b.market.level || 0) * 18;

    // hero bonuses
    const h = s.heroes.find(x => x.id === 'merlin');
    if (h && h.unlocked) {
      const bn = HERO_DATA.find(x => x.id === 'merlin').bonus;
      p.food *= 1 + bn.food;
      p.wood *= 1 + bn.wood;
      p.stone *= 1 + bn.stone;
      p.gold *= 1 + bn.gold;
    }

    // scale to per-hour-ish for display; actual per-tick is divided below
    s.production = p;
    this.ui.updateResources();
  }

  tick() {
    const now = Date.now();
    const elapsed = (now - this.lastTick) / 1000; // seconds
    this.lastTick = now;
    if (elapsed > 30) return; // tab was backgrounded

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

    if (changed && this.ui) this.ui.updateResources();
  }

  startLoop() {
    setInterval(() => this.tick(), TICK_MS);
    // save periodically
    setInterval(() => this.save(), 30000);
  }

  /* --- Helpers --- */
  format(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K';
    return Math.floor(n).toString();
  }

  canAfford(cost) {
    for (const [k, v] of Object.entries(cost)) {
      if ((this.state.resources[k] || 0) < v) return false;
    }
    return true;
  }

  spend(cost) {
    for (const [k, v] of Object.entries(cost)) {
      this.state.resources[k] -= v;
    }
  }

  gain(resources) {
    for (const [k, v] of Object.entries(resources)) {
      this.state.resources[k] = Math.min(this.state.storageCap[k], (this.state.resources[k] || 0) + v);
    }
  }

  addXP(amount) {
    const s = this.state;
    s.xp += amount;
    while (s.xp >= s.xpToNext && s.level < 60) {
      s.xp -= s.xpToNext;
      s.level += 1;
      s.xpToNext = Math.floor(1000 * Math.pow(1.15, s.level - 1));
      this.ui.toast('Level up! You are now LV ' + s.level, 'success');
      this.unlockForLevel(s.level);
    }
    this.ui.updateXP();
  }

  unlockForLevel(level) {
    // nothing strict yet; building costs/gates handle it
  }

  /* --- Buildings --- */
  buildingCost(key) {
    const b = this.state.buildings[key];
    const d = BUILDING_DATA[key];
    const lvl = b ? b.level : 0;
    if (lvl >= d.maxLevel) return null;
    const next = lvl + 1;
    const cost = {};
    for (const [rk, rv] of Object.entries(d.baseCost)) {
      cost[rk] = Math.floor(rv * Math.pow(d.costMul, lvl));
    }
    return { level: next, cost, data: d };
  }

  upgradeBuilding(key) {
    const b = this.state.buildings[key];
    const d = BUILDING_DATA[key];
    if (!b || !d) return { ok: false, msg: 'Unknown building' };
    if (b.level >= d.maxLevel) return { ok: false, msg: 'Max level' };
    if (this.state.level < d.unlockLevel) return { ok: false, msg: 'Keep too low' };
    const calc = this.buildingCost(key);
    if (!calc) return { ok: false, msg: 'Max level' };
    if (!this.canAfford(calc.cost)) return { ok: false, msg: 'Not enough resources' };

    this.spend(calc.cost);
    b.level = calc.level;
    this.recomputeProduction();
    this.addXP(15);
    this.save();
    this.ui.renderAll();
    this.particles.burst(this.ui.buildingRect(key), 16);
    return { ok: true, msg: d.name + ' → Lv ' + calc.level };
  }

  collectBuilding(key) {
    const b = this.state.buildings[key];
    const d = BUILDING_DATA[key];
    if (!d.produces) return { ok: false, msg: 'Nothing to collect' };
    const gain = Math.floor((b.level || 0) * d.productionPerLevel * (1 + 0.1));
    if (gain <= 0) return { ok: false, msg: 'Upgrade first' };
    this.gain({ [d.produces]: gain });
    this.save();
    this.ui.renderAll();
    this.particles.burst(this.ui.buildingRect(key), 12);
    return { ok: true, msg: 'Collected ' + this.format(gain) + ' ' + RESOURCE_NAMES[d.produces] };
  }

  /* --- Army --- */
  getArmyPower() {
    const a = this.state.army;
    const hInf = this.state.heroes.find(h => h.id === 'aldric');
    const hArc = this.state.heroes.find(h => h.id === 'sylva');
    let infMul = 1, arcMul = 1;
    if (hInf && hInf.unlocked) infMul += HERO_DATA.find(h => h.id === 'aldric').bonus.infantryPower;
    if (hArc && hArc.unlocked) arcMul += HERO_DATA.find(h => h.id === 'sylva').bonus.archersPower;
    return a.infantry * TROOP_DATA.infantry.power * infMul +
           a.archers  * TROOP_DATA.archers.power  * arcMul +
           a.cavalry  * TROOP_DATA.cavalry.power;
  }

  trainTroop(type) {
    const d = TROOP_DATA[type];
    const b = this.state.buildings.barracks;
    const needBuilding = type === 'infantry' ? (b && b.level >= 1) : true;
    if (!needBuilding) return { ok: false, msg: 'Build Barracks first' };
    const heroReq = HERO_DATA.find(h => h.id === (type === 'infantry' ? 'aldric' : type === 'archers' ? 'sylva' : null));
    if (this.state.level < d.unlockLevel) return { ok: false, msg: 'Keep LV ' + d.unlockLevel + ' required' };
    if (!this.canAfford(d.cost)) return { ok: false, msg: 'Not enough resources' };
    this.spend(d.cost);
    this.state.army[type] += d.count;
    this.addXP(5);
    this.save();
    this.ui.renderAll();
    this.particles.burst(document.getElementById('army-' + type)?.getBoundingClientRect(), 10);
    return { ok: true, msg: 'Trained ' + d.count + ' ' + d.name };
  }

  /* --- Combat / Raids --- */
  raid(targetId) {
    const target = RAID_TARGETS.find(t => t.id === targetId);
    if (!target) return;
    const power = this.getArmyPower();
    if (power < target.minPower) {
      this.ui.toast('Army too weak — need ' + this.format(target.minPower) + ' power', 'error');
      return;
    }
    // win chance scales with power vs requirement
    const ratio = Math.min(power / target.minPower, 4);
    const winChance = 0.45 + (ratio - 1) * 0.12;
    const won = Math.random() < winChance;

    this.state.raidsCompleted += 1;
    if (won) {
      this.gain(target.rewards);
      this.addXP(target.xp);
      this.ui.toast('Victory at ' + target.name, 'success');
      this.progressQuest('defeatRaiders', 1);
    } else {
      this.ui.toast('Defeat — regroup and train', 'error');
    }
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
    this.ui.renderQuests();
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

  /* --- Night toggle --- */
  toggleNight() {
    this.state.night = !this.state.night;
    document.getElementById('game').classList.toggle('night', this.state.night);
    this.save();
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
    document.getElementById('castle').addEventListener('click', () => {
      this.switchPanel('castle');
      this.game.particles.burst(document.getElementById('castle').getBoundingClientRect(), 18);
    });
    // bottom nav select styling
    document.querySelectorAll('.navbtn').forEach(b => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.navbtn').forEach(x => x.classList.remove('selected'));
        b.classList.add('selected');
      });
    });
  }

  switchPanel(name) {
    this.activePanel = name;
    this.title.textContent = name === 'castle' ? 'Royal Keep' :
      name.charAt(0).toUpperCase() + name.slice(1);
    let rows;

    if (name === 'castle') {
      rows = this.castleRows();
    } else if (name === 'kingdom') {
      rows = this.kingdomRows();
    } else if (name === 'heroes') {
      rows = this.heroRows();
    } else if (name === 'army') {
      rows = this.armyRows();
    } else if (name === 'map') {
      rows = this.mapRows();
    } else if (name === 'quests') {
      rows = this.questRows();
    } else if (name === 'shop') {
      rows = this.shopRows();
    } else if (name === 'mail') {
      rows = this.mailRows();
    } else {
      rows = this.castleRows();
    }

    this.grid.innerHTML = rows.map(r => r.html).join('');
    this.wireRowClicks(rows);
    this.modal.classList.add('open');
  }

  closeModal() { this.modal.classList.remove('open'); }

  /* Row builders return {html, onClick} */
  castleRows() {
    const g = this.game;
    const rows = ['keep', 'farm', 'lumberYard', 'stoneQuarry', 'market', 'archeryRange', 'infirmary', 'barracks'];
    return rows.map(key => {
      const b = g.state.buildings[key];
      const d = BUILDING_DATA[key];
      const calc = g.buildingCost(key);
      const canUp = calc && g.canAfford(calc.cost);
      const isMax = !calc;
      const produce = d.produces ? ('+ ' + g.format(Math.floor((b.level || 0) * d.productionPerLevel)) + '/h ' + RESOURCE_NAMES[d.produces]) : '';
      let html = `
        <div class="card" data-key="${key}" ${isMax ? 'class="card locked"' : ''}>
          <div class="card-icon">${d.icon}</div>
          <b>${d.name}</b>
          <div class="cost">Lv ${b.level || 1}${isMax ? ' · MAX' : ''}</div>
          <div class="card-action">${calc ? 'Next: ' + Object.entries(calc.cost).map(([k,v])=>RESOURCE_ICONS[k]+g.format(v)).join(' · ') : 'Maxed'}</div>
          ${produce ? `<div class="progress-track" title="${produce}"><span style="width:${Math.min(100,(b.level||0)/d.maxLevel*100)}%"></span></div>` : ''}
          <div class="card-action" style="font-size:9px;color:#94bd93">${produce}</div>
        </div>`;
      return { html, onClick: () => {
        if (isMax) { g.ui.toast('Max level reached'); return; }
        if (!canUp) { g.ui.toast('Cannot afford upgrade', 'error'); return; }
        const r = g.upgradeBuilding(key);
        g.ui.toast(r.msg, r.ok ? 'success' : 'error');
        if (r.ok) g.ui.switchPanel('castle');
      }};
    });
  }

  kingdomRows() {
    const g = this.game;
    return [
      { html: this.resourceCard('food', '🌾', 'Food storage'), onClick: () => g.ui.toast('Food: ' + g.format(g.state.resources.food)) },
      { html: this.resourceCard('wood', '🪵', 'Wood storage'), onClick: () => g.ui.toast('Wood: ' + g.format(g.state.resources.wood)) },
      { html: this.resourceCard('stone', '⛏️', 'Stone storage'), onClick: () => g.ui.toast('Stone: ' + g.format(g.state.resources.stone)) },
      { html: this.resourceCard('gold', '💰', 'Gold storage'), onClick: () => g.ui.toast('Gold: ' + g.format(g.state.resources.gold)) },
      { html: `<div class="card"><div class="card-icon">🏪</div><b>Market</b><div class="cost">Trade resources</div><div class="card-action">Buy/sell goods</div></div>`, onClick: () => this.tradeModal() },
      { html: `<div class="card"><div class="card-icon">💾</div><b>Save System</b><div class="cost">Auto-saves every 30s</div><div class="card-action">Export / Import</div></div>`, onClick: () => this.saveModal() },
    ];
  }

  resourceCard(key, icon, label) {
    const s = this.game.state;
    return `<div class="card">
      <div class="card-icon">${icon}</div><b>${label}</b>
      <div class="cost">${this.game.format(s.resources[key])} / ${this.game.format(s.storageCap[key])}</div>
      <div class="card-action">+${this.game.format(s.production[key])}/h</div>
    </div>`;
  }

  heroRows() {
    return HERO_DATA.map(h => {
      const hero = this.game.state.heroes.find(x => x.id === h.id);
      const unlocked = hero ? hero.unlocked : false;
      return {
        html: `<div class="card ${unlocked ? '' : 'locked'}">
          <div class="card-icon">${h.icon}</div><b>${h.name}</b>
          <div class="cost">${h.role} · Lv ${h.level}</div>
          <div class="card-action">${unlocked ? 'Active' : 'Locked'}</div>
        </div>`,
        onClick: () => { if (!unlocked) this.game.ui.toast('Hero locked'); },
      };
    });
  }

  armyRows() {
    const g = this.game;
    return Object.entries(TROOP_DATA).map(([type, d]) => {
      const count = g.state.army[type] || 0;
      const unlocked = g.state.level >= d.unlockLevel;
      const can = unlocked && g.canAfford(d.cost);
      return {
        html: `<div class="card ${!unlocked ? 'locked' : ''}" id="army-${type}">
          <div class="card-icon">${d.icon}</div><b>${d.name}</b>
          <div class="cost">${this.game.format(count)} troops · Lv ${d.unlockLevel}+</div>
          <div class="card-action">${can ? 'Train ' + d.count : 'Locked / Expensive'}</div>
        </div>`,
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
        html: `<div class="card map-tile ${can ? '' : 'locked'}">
          <div class="tile-icon">${t.icon}</div>
          <div class="tile-name">${t.name}</div>
          <div class="tile-lvl">Lv ${t.level} · need ${this.game.format(t.minPower)} power</div>
        </div>`,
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
        html: `<div class="card ${claimed ? 'locked' : ''}">
          <div class="card-icon">📜</div><b>${t.name}</b>
          <div class="cost">${q.progress} / ${t.need}</div>
          <div class="progress-track"><span style="width:${(q.progress/t.need*100)}%"></span></div>
          <div class="card-action">${claimed ? 'Claimed' : (done ? 'Claim reward' : 'In progress')}</div>
        </div>`,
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
    this.grid.innerHTML = `
      <div class="card" style="grid-column: span 3; text-align:left;">
        <b>Market Trade</b>
        <div style="margin-top:8px">10K Stone → 8K Gold</div>
        <button class="btn" id="tradeStoneGold">Trade Now</button>
      </div>`;
    document.getElementById('tradeStoneGold')?.addEventListener('click', () => {
      if (g.state.resources.stone >= 10000) {
        g.state.resources.stone -= 10000;
        g.state.resources.gold += 8000;
        g.save();
        g.ui.renderAll();
        g.ui.toast('Trade complete');
        g.closeModal();
      } else g.ui.toast('Need 10K stone', 'error');
    });
    this.modal.classList.add('open');
  }

  saveModal() {
    const g = this.game;
    this.grid.innerHTML = `
      <div class="card" style="grid-column: span 3; text-align:left;">
        <b>Save &amp; Reset</b>
        <div style="margin-top:8px">Last saved: ${new Date(g.state.lastSave).toLocaleTimeString()}</div>
        <div style="margin-top:8px; display:flex; gap:8px;">
          <button class="btn" id="btnExport">Export JSON</button>
          <button class="btn" id="btnImport">Import JSON</button>
          <input type="file" id="importFile" accept=".json" style="display:none"/>
          <button class="btn" id="btnReset" style="background:#6d4038">Reset Kingdom</button>
        </div>
      </div>`;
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

  /* --- UI updates --- */
  renderAll() {
    this.updateResources();
    this.updateXP();
    this.updateBadges();
  }

  updateResources() {
    const g = this.game;
    RESOURCE_KEYS.forEach(k => {
      const el = document.getElementById(k);
      if (el) el.textContent = g.format(g.state.resources[k]);
    });
    // update small labels
    document.querySelectorAll('.res').forEach(res => {
      const key = res.getAttribute('data-res');
      if (!key) return;
      const prod = g.state.production[key];
      const label = res.querySelector('small');
      if (label) label.textContent = '+' + g.format(prod) + '/h';
    });
  }

  updateXP() {
    const g = this.game;
    const bar = document.querySelector('.xp-bar');
    if (bar) bar.style.width = Math.min(100, (g.state.xp / g.state.xpToNext) * 100) + '%';
    document.querySelectorAll('.level').forEach(el => el.textContent = 'LV ' + g.state.level);
    document.querySelectorAll('.playername').forEach(el => {
      el.innerHTML = g.state.playerName + ' <span class="level">LV ' + g.state.level + '</span>';
    });
  }

  updateBadges() {
    const badge = document.querySelector('.badge');
    if (badge) badge.textContent = Math.max(0, 25 - (this.game.state.raidsCompleted || 0));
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
    const c = document.createElement('div');
    c.id = 'toastContainer';
    c.className = 'toast-container';
    document.body.appendChild(c);
    return c;
  }

  /* Modals helpers */
  buildingRect(key) {
    const map = { keep: '#castle', farm: '.h1', lumberYard: '.h2', stoneQuarry: '.h3', market: '.t1', archeryRange: '.t2', infirmary: '.t3', barracks: '.t4' };
    const el = document.querySelector(map[key]);
    return el ? el.getBoundingClientRect() : { left: window.innerWidth/2, top: window.innerHeight/2, width: 0, height: 0 };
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

  closeRaid() {
    document.getElementById('raidPop').classList.remove('open');
  }
}

/* ---------- Audio (Web Audio API) ---------- */
class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.button = document.getElementById('audio-toggle');
    if (this.button) {
      this.button.addEventListener('click', () => this.toggle());
    }
  }

  ensure() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
  }

  toggle() {
    this.ensure();
    this.enabled = !this.enabled;
    this.button.textContent = this.enabled ? '🔊' : '🔇';
    if (this.enabled && this.ctx.state === 'suspended') this.ctx.resume();
  }

  play(type) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    if (type === 'click') { osc.frequency.setValueAtTime(600, t); osc.frequency.exponentialRampToValueAtTime(900, t + 0.08); gain.gain.setValueAtTime(0.1, t); gain.gain.exponentialRampToValueAtTime(0.01, t + 0.1); osc.start(t); osc.stop(t + 0.12); }
    else if (type === 'coin') { osc.frequency.setValueAtTime(800, t); osc.frequency.exponentialRampToValueAtTime(1400, t + 0.1); gain.gain.setValueAtTime(0.12, t); gain.gain.exponentialRampToValueAtTime(0.01, t + 0.2); osc.start(t); osc.stop(t + 0.22); }
    else if (type === 'build') { osc.frequency.setValueAtTime(220, t); osc.frequency.linearRampToValueAtTime(440, t + 0.15); gain.gain.setValueAtTime(0.15, t); gain.gain.linearRampToValueAtTime(0.01, t + 0.3); osc.start(t); osc.stop(t + 0.32); }
    else if (type === 'win') { [440, 554, 659, 880].forEach((f, i) => { const o = this.ctx.createOscillator(); const g = this.ctx.createGain(); o.frequency.value = f; o.connect(g); g.connect(this.ctx.destination); g.gain.setValueAtTime(0.1, t + i*0.06); g.gain.exponentialRampToValueAtTime(0.01, t + i*0.06 + 0.25); o.start(t + i*0.06); o.stop(t + i*0.06 + 0.25); }); }
    else if (type === 'lose') { osc.frequency.setValueAtTime(180, t); osc.frequency.exponentialRampToValueAtTime(90, t + 0.4); gain.gain.setValueAtTime(0.2, t); gain.gain.exponentialRampToValueAtTime(0.01, t + 0.5); osc.start(t); osc.stop(t + 0.55); }
  }
}

/* ---------- Particles ---------- */
class Particles {
  constructor() {
    this.layer = document.getElementById('particles');
    this.style = document.createElement('style');
    this.style.textContent = `
      .spark {
        position: absolute;
        width: 7px; height: 7px;
        background: #ffd78a;
        border-radius: 50%;
        box-shadow: 0 0 12px #ffd78a;
        opacity: 0;
        pointer-events: none;
      }
      .spark.fly {
        transition: transform 0.5s ease-out, opacity 0.5s ease;
      }
    `;
    if (!document.getElementById('particle-style')) {
      this.style.id = 'particle-style';
      document.head.appendChild(this.style);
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
      d.style.left = cx + 'px';
      d.style.top = cy + 'px';
      d.style.setProperty('--tx', tx + 'px');
      d.style.setProperty('--ty', ty + 'px');
      this.layer.appendChild(d);
      requestAnimationFrame(() => {
        d.classList.add('fly');
        d.style.transform = `translate(${tx}px, ${ty}px)`;
        d.style.opacity = 0;
      });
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
  game.start();
  window.game = game;
  // expose for HTML inline handlers
  window.openPanel = (name) => game.ui.switchPanel(name);
  window.closeModal = () => game.ui.closeModal();
  window.closeRaid = () => game.ui.closeRaid();
  window.raid = (id) => game.raid(id);
});
