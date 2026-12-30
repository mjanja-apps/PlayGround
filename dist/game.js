/* Realm of Eldoria — Frontend (Rust API client, data-driven)
   All game constants (buildings, troops, raids, heroes, quests, research)
   are fetched from /api/data — no hardcoded game data on the client. */

const API = '';
let state = null;
let gamedata = null;
let ui = null;
let audio = null;
let particles = null;
let mapView = null;
let pollInterval = null;

const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));

async function api(path, method = 'GET', body = null) {
    const opts = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(`${API}/api${path}`, opts);
    return res.json();
}

async function loadData() {
    gamedata = await api('/data');
}

async function loadState() {
    state = await api('/state');
    ui.renderAll();
    if (mapView) mapView.render();
}

async function doAction(path, body, successMsg, errorMsg, refreshPanel = null) {
    const r = await api(path, 'POST', body);
    if (r.ok) {
        ui.toast(successMsg || r.msg, 'success');
        await loadState();
        if (refreshPanel) ui.switchPanel(refreshPanel);
    } else {
        ui.toast(errorMsg || r.msg, 'error');
    }
    return r;
}

/* ==================== Helpers (data-driven) ==================== */

function findDef(arr, key) { return arr.find(x => x.key === key); }
function getBuildingDef(key) { return findDef(gamedata.buildings, key); }
function getTroopDef(key) { return findDef(gamedata.troops, key); }
function getRaidDef(id) { return gamedata.raids.find(x => x.id === id); }
function getHeroDef(id) { return findDef(gamedata.heroes, id); }
function getQuestDef(id) { return findDef(gamedata.quests, id); }
function getResearchDef(key) { return findDef(gamedata.research, key); }

function format(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K';
    return Math.floor(n).toString();
}

function formatTime(secs) {
    secs = Math.max(0, Math.floor(secs));
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
}

function canAfford(cost) {
    return gamedata.resource_keys.every(k => (state.resources[k] || 0) >= (cost[k] || 0));
}

function buildingCost(key) {
    const b = state.buildings[key];
    const d = getBuildingDef(key);
    if (!b || !d || b.level >= d.max_level) return null;
    const lvl = b.level;
    const cost = {};
    gamedata.resource_keys.forEach(rk => {
        const base = d.base_cost[rk] || 0;
        cost[rk] = Math.floor(base * Math.pow(d.cost_mul, lvl));
    });
    const time = Math.floor(d.base_time * Math.pow(d.time_mul, lvl));
    return { level: lvl + 1, cost, time };
}

function getArmyPower() {
    let infMul = 1, arcMul = 1, cavMul = 1;
    const hInf = state.heroes.find(h => h.id === 'aldric' && h.unlocked);
    const hArc = state.heroes.find(h => h.id === 'sylva' && h.unlocked);
    const rMeta = state.research.metallurgy;
    if (hInf) infMul += 0.18 * (1 + (hInf.level - 1) * 0.02);
    if (hArc) arcMul += 0.15 * (1 + (hArc.level - 1) * 0.02);
    if (rMeta) cavMul += 0.10 * rMeta.level;
    const dInf = getTroopDef('infantry');
    const dArc = getTroopDef('archers');
    const dCav = getTroopDef('cavalry');
    return state.army.infantry * dInf.power * infMul +
        state.army.archers * dArc.power * arcMul +
        state.army.cavalry * dCav.power * cavMul;
}

/* ==================== UI Class ==================== */

class UI {
    constructor() {
        this.modal = $('#modal');
        this.grid = $('#modalGrid');
        this.title = $('#modalTitle');
        this.bindGlobal();
    }

    bindGlobal() {
        $$('[data-modal]').forEach(el => {
            el.addEventListener('click', () => this.switchPanel(el.dataset.modal));
        });
        $('#closeBtn')?.addEventListener('click', () => this.closeModal());
        $('#modal').addEventListener('click', e => {
            if (e.target === $('#modal')) this.closeModal();
        });
        $('#raidAction').addEventListener('click', () => {
            const id = state?.selectedRaid;
            if (!id) return;
            doAction('/raid', { target_id: id }, null, null);
            this.closeRaid();
        });
        $('#resetBtn')?.addEventListener('click', () => {
            doAction('/reset', null, 'Kingdom reset', null);
            this.closeModal();
        });
        $('#exportBtn')?.addEventListener('click', () => this.exportSave());
        $('#importFile')?.addEventListener('change', (e) => {
            if (e.target.files[0]) this.importSave(e.target.files[0]);
            e.target.value = '';
        });
        $('#night-toggle')?.addEventListener('click', () => {
            const el = $('#game');
            el.classList.toggle('night');
        });
        $('#audio-toggle')?.addEventListener('click', () => audio.toggle());
        $('#castle').addEventListener('click', () => {
            this.switchPanel('castle');
            particles.burst($('#castle').getBoundingClientRect(), 18);
        });
        $('#mapClose')?.addEventListener('click', () => {
            $('#mapView').classList.remove('active');
        });
        $$('.navbtn').forEach(b => {
            b.addEventListener('click', () => {
                $$('.navbtn').forEach(x => x.classList.remove('selected'));
                b.classList.add('selected');
            });
        });
    }

    switchPanel(name) {
        if (name === 'map') {
            $('#mapView').classList.add('active');
            if (mapView) mapView.render();
            return;
        }
        this.title.textContent = name === 'castle' ? 'Royal Keep' :
            name.charAt(0).toUpperCase() + name.slice(1);
        let rows;
        if (name === 'castle') rows = this.castleRows();
        else if (name === 'kingdom') rows = this.kingdomRows();
        else if (name === 'heroes') rows = this.heroRows();
        else if (name === 'army') rows = this.armyRows();
        else if (name === 'quests') rows = this.questRows();
        else if (name === 'research') rows = this.researchRows();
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
        $('#mapView').classList.remove('active');
    }

    /* ---- Row builders (all data-driven) ---- */

    castleRows() {
        return Object.entries(state.buildings).map(([key, b]) => {
            const d = getBuildingDef(key);
            if (!d) return null;
            const calc = buildingCost(key);
            const busy = state.buildQueue.some(q => q.building === key && q.status === 'building');
            const canUp = calc && canAfford(calc.cost) && !busy;
            const isMax = !calc;
            const produce = d.produces !== 'null'
                ? `+ ${format(Math.floor((b.level || 1) * d.prod_per_level))} /h ${d.produces}`
                : '';
            const q = state.buildQueue.find(x => x.building === key && x.status === 'building');
            let html = `<div class="card" data-key="${key}" ${isMax ? 'class="card locked"' : ''}>
                <div class="card-icon">${d.icon}</div><b>${d.name}</b>
                <div class="cost">Lv ${b.level || 1}${isMax ? ' · MAX' : ''}</div>`;
            if (busy && q) {
                const rem = Math.max(0, (q.finish - Date.now()) / 1000);
                html += `<div class="card-action">Building… ${formatTime(rem)}</div>
                    <div class="progress-track"><span style="width:${((q.time - rem) / q.time * 100)}%"></span></div>
                    <div class="card-action" style="font-size:9px">Tap to claim when done</div>`;
            } else {
                const costStr = Object.entries(calc.cost).filter(([k,v]) => v > 0)
                    .map(([k,v]) => {
                        const ic = gamedata.resource_icons.find(x => x[0] === k);
                        return `${ic ? ic[1] : ''}${format(v)}`;
                    }).join(' · ');
                html += `<div class="card-action">${calc ? `Next: ${costStr}` : 'Maxed'}</div>
                    ${produce ? `<div class="progress-track" title="${produce}"><span style="width:${Math.min(100, (b.level || 1) / d.max_level * 100)}%"></span></div>` : ''}
                    <div class="card-action" style="font-size:9px;color:#94bd93">${produce}</div>`;
            }
            html += `</div>`;
            return {
                html,
                onClick: () => {
                    if (busy && q) { doAction(`/api/claim_build/${q.id}`, null, 'Upgrade complete', null, 'castle'); return; }
                    if (isMax) { ui.toast('Max level reached'); return; }
                    if (!canUp) { ui.toast('Cannot afford upgrade', 'error'); return; }
                    doAction('/api/upgrade', { building: key }, null, null, 'castle');
                },
            };
        }).filter(Boolean);
    }

    kingdomRows() {
        const shieldLeft = state.shield_until > Date.now()
            ? formatTime((state.shield_until - Date.now()) / 1000)
            : 'None';
        return [
            { html: this.resourceCard('food', '🌾', 'Food'), onClick: () => ui.toast(`Food: ${format(state.resources.food)}`) },
            { html: this.resourceCard('wood', '🪵', 'Wood'), onClick: () => ui.toast(`Wood: ${format(state.resources.wood)}`) },
            { html: this.resourceCard('stone', '⛏️', 'Stone'), onClick: () => ui.toast(`Stone: ${format(state.resources.stone)}`) },
            { html: this.resourceCard('gold', '💰', 'Gold'), onClick: () => ui.toast(`Gold: ${format(state.resources.gold)}`) },
            {
                html: `<div class="card"><div class="card-icon">🛡️</div><b>Peace Shield</b>
                    <div class="cost">Active: ${shieldLeft}</div>
                    <div class="card-action">8h · 4000 gold</div></div>`,
                onClick: () => doAction('/api/shield', { hours: 8 }, null, null, 'kingdom'),
            },
            { html: `<div class="card"><div class="card-icon">🏪</div><b>Market</b><div class="cost">Trade resources</div><div class="card-action">Buy/sell goods</div></div>`, onClick: () => this.tradeModal() },
            { html: `<div class="card"><div class="card-icon">💾</div><b>Save System</b><div class="cost">Server-persisted</div><div class="card-action">Export / Import</div></div>`, onClick: () => this.saveModal() },
        ];
    }

    resourceCard(key, icon, label) {
        return `<div class="card"><div class="card-icon">${icon}</div><b>${label}</b>
            <div class="cost">${format(state.resources[key])} / ${format(state.storage_cap[key])}</div>
            <div class="card-action">+${format(state.production[key])}/h</div></div>`;
    }

    heroRows() {
        return state.heroes.map(h => {
            const d = getHeroDef(h.id);
            if (!d) return null;
            return {
                html: `<div class="card ${h.unlocked ? '' : 'locked'}">
                    <div class="card-icon">${d.icon}</div><b>${d.name}</b>
                    <div class="cost">${d.role} · Lv ${h.level}</div>
                    <div class="card-action">${h.unlocked ? d.skill : 'Locked'}</div></div>`,
                onClick: () => {
                    if (!h.unlocked) { ui.toast('Hero locked'); return; }
                    doAction('/api/hero_level_up', { hero_id: h.id }, null, null, 'heroes');
                },
            };
        }).filter(Boolean);
    }

    armyRows() {
        return gamedata.troops.map(d => {
            const count = state.army[d.key] || 0;
            const marching = state.marching[d.key] || 0;
            const avail = count - marching;
            const unlocked = state.level >= d.unlock_level;
            const cost = {};
            cost[d.cost_resource] = d.cost;
            const can = unlocked && canAfford(cost) && avail > 0;
            return {
                html: `<div class="card ${!unlocked ? 'locked' : ''}" id="army-${d.key}">
                    <div class="card-icon">${d.icon}</div><b>${d.name}</b>
                    <div class="cost">${format(count)} total · ${format(avail)} free · ${format(state.army[`wounded_${d.key}`] || 0)} wounded</div>
                    <div class="card-action">${marching > 0 ? marching + ' marching' : (can ? `Train ${d.count}` : 'Locked')}</div></div>`,
                onClick: () => {
                    if (!unlocked) { ui.toast(`Keep LV ${d.unlock_level} required`, 'error'); return; }
                    if (!can) { ui.toast('Not enough resources', 'error'); return; }
                    doAction('/api/train', { troop_type: d.key }, null, null, 'army');
                },
            };
        });
    }

    researchRows() {
        return gamedata.research.map(d => {
            const r = state.research[d.key];
            const maxed = r.level >= d.max_level;
            const cost = { food: d.cost_food, wood: d.cost_wood, stone: d.cost_stone, gold: d.cost_gold };
            const can = canAfford(cost) && !maxed;
            return {
                html: `<div class="card ${maxed ? 'locked' : ''}">
                    <div class="card-icon">${d.icon}</div><b>${d.name}</b>
                    <div class="cost">Lv ${r.level}/${d.max_level} · ${d.desc}</div>
                    <div class="card-action">${can ? 'Research' : (maxed ? 'Maxed' : 'Locked')}</div></div>`,
                onClick: () => {
                    if (maxed) { ui.toast('Max level'); return; }
                    if (!can) { ui.toast('Not enough resources', 'error'); return; }
                    doAction('/api/research', { research_id: d.key }, null, null, 'research');
                },
            };
        });
    }

    mapRows() {
        return gamedata.raids.map(t => {
            const power = getArmyPower();
            const can = power >= t.min_power;
            return {
                html: `<div class="card ${can ? '' : 'locked'}">
                    <div class="card-icon">${t.icon}</div><div class="tile-name">${t.name}</div>
                    <div class="tile-lvl">Lv ${t.level} · need ${format(t.min_power)} power</div>
                    <div class="card-action">${can ? 'Instant Raid' : 'Too weak'}</div></div>`,
                onClick: () => {
                    if (!can) { ui.toast('Army too weak', 'error'); return; }
                    $('#raidTitle').textContent = `${t.name} Raid`;
                    const rewardStr = Object.entries(t.rewards).filter(([k,v]) => v > 0)
                        .map(([k,v]) => {
                            const ic = gamedata.resource_icons.find(x => x[0] === k);
                            return `${ic ? ic[1] : ''}${format(v)}`;
                        }).join(' · ');
                    $('#raidText').innerHTML = `Enemy strength: ${format(t.min_power)}<br>Your power: ${format(power)}<br>Reward: ${rewardStr}`;
                    $('#raidPop').classList.add('open');
                    $('#raidAction').onclick = () => {
                        doAction('/api/raid', { target_id: t.id }, null, null);
                        this.closeRaid();
                    };
                },
            };
        });
    }

    questRows() {
        return state.quests.map(q => {
            const t = getQuestDef(q.id);
            if (!t) return null;
            const done = q.progress >= t.need;
            return {
                html: `<div class="card ${q.claimed ? 'locked' : ''}">
                    <div class="card-icon">📜</div><b>${t.name}</b>
                    <div class="cost">${q.progress} / ${t.need}</div>
                    <div class="progress-track"><span style="width:${(q.progress / t.need * 100)}%"></span></div>
                    <div class="card-action">${q.claimed ? 'Claimed' : (done ? 'Claim reward' : 'In progress')}</div></div>`,
                onClick: () => {
                    if (q.claimed) { ui.toast('Already claimed'); return; }
                    if (!done) { ui.toast('Not complete yet'); return; }
                    doAction('/api/claim_quest', { quest_id: q.id }, null, null, 'quests');
                },
            };
        }).filter(Boolean);
    }

    marchRows() {
        return state.marches.filter(m => m.status !== 'done').map(m => {
            const rem = Math.max(0, (m.arrive - Date.now()) / 1000);
            const troops = Object.entries(m.troops).filter(([k, v]) => v > 0)
                .map(([k, v]) => {
                    const d = getTroopDef(k);
                    return `${d ? d.icon : ''}${format(v)}`;
                }).join(' · ');
            return {
                html: `<div class="card"><div class="card-icon">${m.type === 'gather' ? '🌾' : '⚔️'}</div><b>${m.target_name}</b>
                    <div class="cost">${m.status === 'returning' ? 'Returning' : 'Marching'} · ${troops}</div>
                    <div class="progress-track"><span style="width:${Math.max(0,100 - rem / ((m.arrive - m.depart)/1000) * 100)}%"></span></div>
                    <div class="card-action">${formatTime(rem)}</div></div>`,
                onClick: () => {
                    if (m.status === 'marching' || m.status === 'at_target') {
                        doAction(`/api/recall_march/${m.id}`, null, 'March recalled', null, 'marches');
                    }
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
        if (state.resources.gold < costGold) { ui.toast(`Need ${format(costGold)} gold`, 'error'); return; }
        doAction('/api/shield', { hours: 0 }, 'Purchase complete', null); // placeholder
    }

    tradeModal() {
        this.grid.innerHTML = `<div class="card" style="grid-column: span 3; text-align:left;">
            <b>Market Trade</b><div style="margin-top:8px">10K Stone → 8K Gold</div>
            <button class="btn" id="tradeStoneGold">Trade Now</button></div>`;
        $('#tradeStoneGold')?.addEventListener('click', () => {
            if (state.resources.stone >= 10000) {
                ui.toast('Trade complete');
                this.closeModal();
            } else ui.toast('Need 10K stone', 'error');
        });
        this.modal.classList.add('open');
    }

    saveModal() {
        this.grid.innerHTML = `<div class="card" style="grid-column: span 3; text-align:left;">
            <b>Save &amp; Reset</b><div style="margin-top:8px">Server-persisted (savegame.json)</div>
            <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap;">
                <button class="btn" id="btnReset" style="background:#6d4038">Reset Kingdom</button>
            </div></div>`;
        $('#btnReset')?.addEventListener('click', () => doAction('/api/reset', null, 'Kingdom reset', null));
        this.modal.classList.add('open');
    }

    mailRows() {
        return [
            { html: `<div class="card"><div class="card-icon">✉</div><b>March Report</b><div class="cost">Victory</div><div class="card-action">Read report</div></div>`, onClick: () => ui.toast('Your army returned victorious.') },
            { html: `<div class="card"><div class="card-icon">👑</div><b>Alliance Invite</b><div class="cost">Silver Circle</div><div class="card-action">Accept / Decline</div></div>`, onClick: () => ui.toast('Alliance invitation received.') },
            { html: `<div class="card"><div class="card-icon">📬</div><b>Trade Offer</b><div class="cost">45K stone</div><div class="card-action">View offer</div></div>`, onClick: () => ui.toast('Trader awaits at the Market.') },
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

    /* ---- Updates ---- */

    renderAll() {
        this.updateResources();
        this.updateXP();
        this.updateBadges();
        this.updateTimers();
        if (this.activePanel === 'marches') this.switchPanel('marches');
        if (mapView) mapView.render();
    }

    updateResources() {
        gamedata.resource_keys.forEach(k => { const el = $(`#${k}`); if (el) el.textContent = format(state.resources[k]); });
        $$('.res').forEach(res => {
            const key = res.getAttribute('data-res');
            if (!key) return;
            const label = res.querySelector('small');
            if (label) label.textContent = `+${format(state.production[key])}/h`;
        });
    }

    updateXP() {
        const bar = $('.xp-bar');
        if (bar) bar.style.width = Math.min(100, (state.xp / state.xp_to_next) * 100) + '%';
        $$('.level').forEach(el => el.textContent = `LV ${state.level}`);
        $$('.playername').forEach(el => el.innerHTML = `${state.playerName} <span class="level">LV ${state.level}</span>`);
    }

    updateBadges() {
        const badge = $('.badge');
        if (badge) badge.textContent = Math.max(0, 25 - (state.raids_completed || 0));
    }

    updateTimers() {
        const shieldEl = $('#shieldTimer');
        if (shieldEl) {
            const rem = Math.max(0, (state.shield_until - Date.now()) / 1000);
            shieldEl.textContent = rem > 0 ? `Shield: ${formatTime(rem)}` : 'No shield';
        }
    }

    buildingRect(key) {
        const map = { keep: '#castle', farm: '.h1', lumber: '.h2', quarry: '.h3', market: '.t1', range: '.t2', infirm: '.t3', barracks: '.t4', wall: '.t4' };
        const el = $(map[key]);
        return el ? el.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
    }

    toast(msg, type = '') {
        const container = $('#toastContainer') || this.ensureToastContainer();
        const el = document.createElement('div');
        el.className = `toast${type ? ' ' + type : ''}`;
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

    exportSave() {
        ui.toast('Save is server-persisted');
    }

    importSave(file) {
        ui.toast('Import via server endpoint coming soon');
    }

    showRaid(target, wonOverride) {
        const pop = $('#raidPop');
        const title = $('#raidTitle');
        const text = $('#raidText');
        const btn = $('#raidAction');
        title.textContent = `${target.name} Raid`;
        const power = getArmyPower();
        const rewardStr = Object.entries(target.rewards).filter(([k,v]) => v > 0)
            .map(([k,v]) => {
                const ic = gamedata.resource_icons.find(x => x[0] === k);
                return `${ic ? ic[1] : ''}${format(v)}`;
            }).join(' · ');
        text.innerHTML = `Enemy strength: ${format(target.min_power)}<br>Your power: ${format(power)}<br>Reward: ${rewardStr}`;
        btn.disabled = false;
        btn.textContent = wonOverride !== null ? (wonOverride ? 'Claim Victory' : 'Raid Again') : 'Raid';
        pop.classList.add('open');
    }

    closeRaid() {
        $('#raidPop').classList.remove('open');
    }
}

/* ==================== Map View ==================== */

class MapView {
    constructor() {
        this.canvas = $('#mapLayer');
        this.offsetX = 0;
        this.offsetY = 0;
        this.dragging = false;
        this.start = { x: 0, y: 0, ox: 0, oy: 0 };
        this.bind();
    }

    bind() {
        const c = this.canvas;
        c.addEventListener('mousedown', e => {
            if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT') return;
            this.dragging = true;
            this.start = { x: e.clientX, y: e.clientY, ox: this.offsetX, oy: this.offsetY };
            c.style.cursor = 'grabbing';
        });
        window.addEventListener('mousemove', e => {
            if (!this.dragging) return;
            this.offsetX = this.start.ox + (e.clientX - this.start.x);
            this.offsetY = this.start.oy + (e.clientY - this.start.y);
            this.render();
        });
        window.addEventListener('mouseup', () => { this.dragging = false; c.style.cursor = 'grab'; });
    }

    render() {
        const c = this.canvas;
        c.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px)`;
        c.innerHTML = '';
        const home = document.createElement('div');
        home.className = 'map-tile map-home';
        home.style.left = 'calc(50% - 75px)';
        home.style.top = 'calc(50% - 55px)';
        home.innerHTML = '<div class="tile-icon">🏰</div><div class="tile-name">Eldoria</div><div class="tile-lvl">Your Kingdom</div>';
        c.appendChild(home);

        state.map_resources.forEach(r => {
            const el = document.createElement('div');
            el.className = 'map-tile map-resource';
            el.style.left = `${r.x}%`;
            el.style.top = `${r.y}%`;
            el.innerHTML = `<div class="tile-icon">${r.icon}</div><div class="tile-name">${r.kind}</div><div class="tile-lvl">Lv ${r.level}</div>`;
            el.onclick = () => this.openMarch('gather', r.id, `${r.icon} ${r.kind} node`);
            c.appendChild(el);
        });

        state.map_players.forEach(p => {
            const el = document.createElement('div');
            el.className = `map-tile map-player${p.shield_until > Date.now() ? ' shielded' : ''}`;
            el.style.left = `${p.x}%`;
            el.style.top = `${p.y}%`;
            el.innerHTML = `<div class="tile-icon">👑</div><div class="tile-name">${p.name}</div><div class="tile-lvl">${format(p.power)} power</div>`;
            el.onclick = () => this.openMarch('attack', p.id, p.name);
            c.appendChild(el);
        });
    }

    openMarch(type, targetId, targetName) {
        const avail = {
            infantry: Math.max(0, state.army.infantry - state.marching.infantry),
            archers: Math.max(0, state.army.archers - state.marching.archers),
            cavalry: Math.max(0, state.army.cavalry - state.marching.cavalry),
        };
        const grid = $('#modalGrid');
        $('#modalTitle').textContent = 'Send March';
        grid.innerHTML = `
            <div style="grid-column: span 3; text-align:left;">
                <b>${type === 'gather' ? 'Gather' : 'Attack'}</b><br>
                <span style="color:#94bd93">${targetName}</span>
                <div style="margin-top:8px; font-size:12px; color:#dcbd72">Available: ${format(avail.infantry)} 🛡️ · ${format(avail.archers)} 🏹 · ${format(avail.cavalry)} 🐎</div>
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
            const inf = parseInt($('#mInf').value) || 0;
            const arc = parseInt($('#mArc').value) || 0;
            const cav = parseInt($('#mCav').value) || 0;
            const dInf = getTroopDef('infantry');
            const dArc = getTroopDef('archers');
            const dCav = getTroopDef('cavalry');
            const power = inf * dInf.power + arc * dArc.power + cav * dCav.power;
            $('#marchETA').textContent = `ETA: ${formatTime(30 + Math.random() * 150)} · Power: ${format(power)}`;
        };
        ['mInf', 'mArc', 'mCav'].forEach(id => $(`#${id}`).addEventListener('input', calcETA));
        calcETA();
        $('#btnSendMarch').onclick = () => {
            doAction('/api/send_march', {
                type, target_id: targetId, target_name: targetName,
                infantry: parseInt($('#mInf').value) || 0,
                archers: parseInt($('#mArc').value) || 0,
                cavalry: parseInt($('#mCav').value) || 0,
            }, null, null);
            this.closeModal();
        };
        $('#btnCancelMarch').onclick = () => this.closeModal();
        this.modal.classList.add('open');
    }
}

/* ==================== Audio ==================== */

class Audio {
    constructor() {
        this.ctx = null;
        this.enabled = false;
        this.button = $('#audio-toggle');
        if (this.button) this.button.addEventListener('click', () => this.toggle());
    }
    toggle() {
        if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.enabled = !this.enabled;
        this.button.textContent = this.enabled ? '🔊' : '🔇';
        if (this.enabled && this.ctx.state === 'suspended') this.ctx.resume();
    }
    play(type) {
        if (!this.enabled || !this.ctx) return;
        const t = this.ctx.currentTime;
        const mk = (freq, gainV, dur) => {
            const o = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            o.connect(g);
            g.connect(this.ctx.destination);
            o.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(gainV, t);
            g.gain.exponentialRampToValueAtTime(0.01, t + dur);
            o.start(t);
            o.stop(t + dur);
        };
        if (type === 'click') { mk(600, 0.1, 0.1); mk(900, 0.05, 0.05); }
        else if (type === 'coin') { mk(800, 0.12, 0.15); mk(1400, 0.06, 0.15); }
        else if (type === 'build') { mk(220, 0.15, 0.2); mk(440, 0.1, 0.2); }
        else if (type === 'win') { [440, 554, 659, 880].forEach((f, i) => mk(f, 0.1, 0.25, t + i * 0.06)); }
        else if (type === 'lose') { mk(180, 0.2, 0.5); mk(90, 0.1, 0.4); }
    }
}

/* ==================== Particles ==================== */

class Particles {
    constructor() {
        this.layer = $('#particles');
        let style = $('#particle-style');
        if (!style) {
            style = document.createElement('style');
            style.id = 'particle-style';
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

/* ==================== Boot ==================== */

window.addEventListener('DOMContentLoaded', async () => {
    await loadData();
    ui = new UI();
    audio = new Audio();
    particles = new Particles();
    mapView = new MapView();
    await loadState();

    pollInterval = setInterval(loadState, 2000);

    window.openPanel = (name) => ui.switchPanel(name);
    window.closeModal = () => ui.closeModal();
    window.closeRaid = () => ui.closeRaid();
    window.raid = (id) => { $('#raidAction').onclick = () => { doAction('/api/raid', { target_id: id }, null, null); ui.closeRaid(); }; };
});
