use crate::models::*;
use std::collections::HashMap;

/* ==================== Default state ==================== */

pub fn default_state() -> GameState {
    let now = now_ms();
    let mut buildings = HashMap::new();
    for (key, _name, _icon, _produces, _cost_mul, _base_time, _time_mul, _max_level, _unlock, _prod) in BUILDING_DATA {
        buildings.insert(key.to_string(), Building { level: 1, finish: 0 });
    }
    let start_levels: &[(&str, u32)] = &[
        ("keep", 12), ("farm", 12), ("lumber", 10), ("quarry", 9),
        ("market", 4), ("range", 5), ("infirm", 3), ("barracks", 1), ("wall", 1),
    ];
    for (key, lvl) in start_levels {
        if let Some(b) = buildings.get_mut(*key) {
            b.level = *lvl;
        }
    }

    let mut heroes = Vec::new();
    for (id, _name, _icon, _role, _skill) in HERO_DATA {
        heroes.push(Hero {
            id: id.to_string(),
            level: 1,
            unlocked: *id == "merlin",
        });
    }

    let mut research = HashMap::new();
    for (key, _name, _icon, _desc, _f, _w, _s, _g, _time, max_level) in RESEARCH_DATA {
        research.insert(key.to_string(), Research { level: 0, max_level: *max_level });
    }

    let mut quests = Vec::new();
    for (id, _name, _typ, _target, _need, _rf, _rw, _xp, _rep) in QUEST_TEMPLATES {
        quests.push(Quest { id: id.to_string(), progress: 0, claimed: false });
    }

    GameState {
        player_name: "Lady Rowan".to_string(),
        level: 12,
        xp: 680,
        xp_to_next: 1000,
        resources: Resources { food: 1_820_000, wood: 860_000, stone: 428_000, gold: 96_400 },
        storage_cap: Resources { food: 2_000_000, wood: 1_500_000, stone: 1_000_000, gold: 500_000 },
        production: Resources { food: 1200, wood: 800, stone: 300, gold: 250 },
        buildings,
        army: Army { infantry: 12450, archers: 8200, cavalry: 3180, wounded_infantry: 0, wounded_archers: 0, wounded_cavalry: 0 },
        marching: TroopCounts::default(),
        heroes,
        research,
        quests,
        marches: Vec::new(),
        build_queue: Vec::new(),
        notifications: Vec::new(),
        map_resources: Vec::new(),
        map_players: Vec::new(),
        raids_completed: 0,
        pvp_wins: 0,
        pvp_losses: 0,
        night: false,
        shield_until: 0,
        last_save: now,
        last_tick: now,
        save_flag: false,
    }
}

pub fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis() as u64
}

/* ==================== Economy ==================== */

pub fn recompute_production(state: &mut GameState) {
    let b = &state.buildings;
    let mut p = Resources { food: 1200, wood: 800, stone: 300, gold: 250 };

    let get_lvl = |key: &str| b.get(key).map(|bl| bl.level).unwrap_or(1);

    p.food += (get_lvl("farm") as u64) * 40;
    p.wood += (get_lvl("lumber") as u64) * 35;
    p.stone += (get_lvl("quarry") as u64) * 22;
    p.gold += (get_lvl("market") as u64) * 18;

    if let Some(h) = state.heroes.iter().find(|h| h.id == "merlin" && h.unlocked) {
        let lvl_mult = 1.0 + (h.level as f64 - 1.0) * 0.02;
        p.food = (p.food as f64 * (1.0 + 0.12 * lvl_mult)) as u64;
        p.wood = (p.wood as f64 * (1.0 + 0.12 * lvl_mult)) as u64;
        p.stone = (p.stone as f64 * (1.0 + 0.12 * lvl_mult)) as u64;
        p.gold = (p.gold as f64 * (1.0 + 0.12 * lvl_mult)) as u64;
    }

    state.production = p;
}

pub fn tick(state: &mut GameState) {
    let now = now_ms();
    let elapsed = (now.saturating_sub(state.last_tick)) as f64 / 1000.0;
    state.last_tick = now;
    if elapsed > 30.0 {
        return;
    }

    let per_sec_food = state.production.food as f64 / 3600.0;
    let per_sec_wood = state.production.wood as f64 / 3600.0;
    let per_sec_stone = state.production.stone as f64 / 3600.0;
    let per_sec_gold = state.production.gold as f64 / 3600.0;

    let mut changed = false;
    for (key, per_sec, cap_key) in [
        ("food", per_sec_food, "food"),
        ("wood", per_sec_wood, "wood"),
        ("stone", per_sec_stone, "stone"),
        ("gold", per_sec_gold, "gold"),
    ] {
        let gain = per_sec * elapsed;
        let cap = state.storage_cap.get(cap_key);
        let cur = state.resources.get(key);
        let new_val = ((cur as f64) + gain).min(cap as f64) as u64;
        if new_val != cur {
            state.resources.set(key, new_val);
            changed = true;
        }
    }

    process_build_queue(state);
    process_research_queue(state);
    process_marches(state);

    if changed {
        state.save_flag = true;
    }
}

/* ==================== Buildings ==================== */

pub struct BuildingCost {
    pub level: u32,
    pub cost: Resources,
    pub time: u32,
}

pub fn building_cost(state: &GameState, key: &str) -> Option<BuildingCost> {
    let b = state.buildings.get(key)?;
    let d = BUILDING_DATA.iter().find(|(k, _, _, _, _, _, _, _, _, _)| *k == key)?;
    if b.level >= d.7 {
        return None;
    }
    let lvl = b.level;
    let base = match key {
        "keep"   => Resources { wood: 20000, stone: 12000, ..Default::default() },
        "farm"   => Resources { wood: 5000,  stone: 2000,  ..Default::default() },
        "lumber" => Resources { wood: 4000,  stone: 1500,  ..Default::default() },
        "quarry" => Resources { wood: 6000,  stone: 3000,  ..Default::default() },
        "market" => Resources { wood: 9000,  gold: 5000,   ..Default::default() },
        "range"  => Resources { wood: 11000, stone: 6000,  ..Default::default() },
        "infirm" => Resources { wood: 3500,  stone: 2500,  ..Default::default() },
        "barracks"=> Resources { wood: 7000,  food: 6000,  ..Default::default() },
        "wall"   => Resources { stone: 15000, wood: 8000,  ..Default::default() },
        _ => return None,
    };
    let mul = d.4;
    let cost = Resources {
        food:  ((base.food  as f64) * mul.powi(lvl as i32)) as u64,
        wood:  ((base.wood  as f64) * mul.powi(lvl as i32)) as u64,
        stone: ((base.stone as f64) * mul.powi(lvl as i32)) as u64,
        gold:  ((base.gold  as f64) * mul.powi(lvl as i32)) as u64,
    };
    let time = ((d.5 as f64) * d.6.powi(lvl as i32)) as u32;
    Some(BuildingCost { level: b.level + 1, cost, time })
}

pub fn is_building_busy(state: &GameState, key: &str) -> bool {
    state.build_queue.iter().any(|q| q.building == key && q.status == "building")
}

pub fn start_upgrade(state: &mut GameState, key: &str) -> ApiResponse<String> {
    let d = match BUILDING_DATA.iter().find(|(k, _, _, _, _, _, _, _, _, _)| *k == key) {
        Some(d) => d,
        None => return ApiResponse::err("Unknown building"),
    };
    let b = match state.buildings.get(key) {
        Some(b) => b,
        None => return ApiResponse::err("Unknown building"),
    };
    if b.level >= d.7 {
        return ApiResponse::err("Max level");
    }
    if state.level < d.8 {
        return ApiResponse::err(&format!("Keep LV {} required", d.8));
    }
    if is_building_busy(state, key) {
        return ApiResponse::err("Already upgrading");
    }
    let calc = match building_cost(state, key) {
        Some(c) => c,
        None => return ApiResponse::err("Max level"),
    };
    if !state.resources.can_afford(&calc.cost) {
        return ApiResponse::err("Not enough resources");
    }
    state.resources.spend(&calc.cost);
    let entry = BuildQueueItem {
        id: uuid::Uuid::new_v4().to_string(),
        building: key.to_string(),
        level: calc.level,
        finish: now_ms() + (calc.time as u64) * 1000,
        time: calc.time,
        status: "building".to_string(),
    };
    state.build_queue.push(entry);
    add_xp(state, 5);
    state.save_flag = true;
    notify(state, format!("{} upgrade started · {}", d.1, format_time(calc.time)), "build".to_string());
    ApiResponse::ok(&format!("{} upgrading · {}", d.1, format_time(calc.time)), None)
}

pub fn process_build_queue(state: &mut GameState) {
    let now = now_ms();
    // Collect done builds first to avoid borrow conflicts
    let done_ids: Vec<String> = state.build_queue
        .iter()
        .filter(|q| q.status == "building" && now >= q.finish)
        .map(|q| q.id.clone())
        .collect();

    for id in done_ids {
        let (building, level, name) = {
            let q = state.build_queue.iter_mut().find(|q| q.id == id).unwrap();
            q.status = "done".to_string();
            let bname = q.building.clone();
            let lvl = q.level;
            let d = BUILDING_DATA.iter().find(|(k, _, _, _, _, _, _, _, _, _)| *k == bname);
            let nm = d.map(|(_, n, _, _, _, _, _, _, _, _)| n.to_string()).unwrap_or_else(|| bname.clone());
            (bname, lvl, nm)
        };
        if let Some(b) = state.buildings.get_mut(&building) {
            b.level = level;
        }
        recompute_production(state);
        add_xp(state, 15);
        notify(state, format!("{} → Lv {}", name, level), "success".to_string());
        state.save_flag = true;
    }
}

pub fn claim_build(state: &mut GameState, id: &str) -> ApiResponse<String> {
    if let Some(q) = state.build_queue.iter_mut().find(|q| q.id == id && q.status == "done") {
        q.status = "claimed".to_string();
        state.save_flag = true;
        ApiResponse::ok("Upgrade complete", None)
    } else {
        ApiResponse::err("No completed build to claim")
    }
}

/* ==================== Army ==================== */

pub fn get_army_power(state: &GameState) -> f64 {
    let a = &state.army;
    let h_inf = state.heroes.iter().find(|h| h.id == "aldric" && h.unlocked);
    let h_arc = state.heroes.iter().find(|h| h.id == "sylva" && h.unlocked);
    let inf_mul = if let Some(h) = h_inf { 1.0 + 0.18 * (1.0 + (h.level as f64 - 1.0) * 0.02) } else { 1.0 };
    let arc_mul = if let Some(h) = h_arc { 1.0 + 0.15 * (1.0 + (h.level as f64 - 1.0) * 0.02) } else { 1.0 };
    let cav_mul = if let Some(r) = state.research.get("metallurgy") { 1.0 + 0.10 * r.level as f64 } else { 1.0 };

    a.infantry as f64 * 1.0 * inf_mul +
    a.archers  as f64 * 1.3 * arc_mul +
    a.cavalry  as f64 * 2.1 * cav_mul
}

pub fn troops_available(state: &GameState) -> TroopCounts {
    let m = &state.marching;
    TroopCounts {
        infantry: state.army.infantry.saturating_sub(m.infantry),
        archers:  state.army.archers.saturating_sub(m.archers),
        cavalry:  state.army.cavalry.saturating_sub(m.cavalry),
    }
}

pub fn train_troop(state: &mut GameState, troop_type: &str) -> ApiResponse<String> {
    let d = match TROOP_DATA.iter().find(|(t, _, _, _, _, _, _, _)| *t == troop_type) {
        Some(d) => d,
        None => return ApiResponse::err("Unknown troop"),
    };
    let b = match state.buildings.get("barracks") {
        Some(b) => b,
        None => return ApiResponse::err("Build Barracks first"),
    };
    if b.level < 1 {
        return ApiResponse::err("Build Barracks first");
    }
    if state.level < d.6 {
        return ApiResponse::err(&format!("Keep LV {} required", d.6));
    }
    let cost = match troop_type {
        "infantry" => Resources { food: d.3, wood: 0, stone: 0, gold: 0 },
        "archers"  => Resources { food: 0, wood: d.3, stone: 0, gold: 0 },
        "cavalry"  => Resources { food: 0, wood: 0, stone: 0, gold: d.3 },
        _ => return ApiResponse::err("Unknown troop"),
    };
    if !state.resources.can_afford(&cost) {
        return ApiResponse::err("Not enough resources");
    }
    state.resources.spend(&cost);
    match troop_type {
        "infantry" => state.army.infantry += d.4 as u64,
        "archers"  => state.army.archers  += d.4 as u64,
        "cavalry"  => state.army.cavalry  += d.4 as u64,
        _ => {}
    }
    add_xp(state, 5);
    progress_quest(state, "trainTroops", d.4 as u32);
    state.save_flag = true;
    ApiResponse::ok(&format!("Trained {} {}", d.4, d.1), None)
}

/* ==================== Combat ==================== */

pub fn raid(state: &mut GameState, target_id: &str) -> ApiResponse<String> {
    let target = match RAID_TARGETS.iter().find(|(id, _, _, _, _, _, _, _)| *id == target_id) {
        Some(t) => t,
        None => return ApiResponse::err("Unknown target"),
    };
    let power = get_army_power(state);
    if power < target.4 as f64 {
        return ApiResponse::err(&format!("Army too weak — need {} power", format_num(target.4)));
    }
    let ratio = (power / target.4 as f64).min(4.0);
    let win_chance = 0.45 + (ratio - 1.0) * 0.12;
    let won = fastrand::f64() < win_chance;

    for t in ["infantry", "archers", "cavalry"] {
        let rate = if won { 0.03 } else { 0.12 };
        let n = match t {
            "infantry" => state.army.infantry,
            "archers"  => state.army.archers,
            "cavalry"  => state.army.cavalry,
            _ => 0,
        };
        let lost = (n as f64 * rate) as u64;
        match t {
            "infantry" => { state.army.infantry = state.army.infantry.saturating_sub(lost); state.army.wounded_infantry += lost; }
            "archers"  => { state.army.archers  = state.army.archers.saturating_sub(lost); state.army.wounded_archers += lost; }
            "cavalry"  => { state.army.cavalry  = state.army.cavalry.saturating_sub(lost); state.army.wounded_cavalry += lost; }
            _ => {}
        }
    }

    state.raids_completed += 1;
    if won {
        let rewards = parse_rewards(target.5);
        state.resources.gain(&rewards);
        add_xp(state, target.6);
        notify(state, format!("Victory at {}", target.1), "success".to_string());
        progress_quest(state, "defeatRaiders", 1);
        state.save_flag = true;
        ApiResponse::ok("Victory!", None)
    } else {
        notify(state, "Defeat — regroup and train".to_string(), "error".to_string());
        state.save_flag = true;
        ApiResponse::err("Defeat")
    }
}

fn parse_rewards(s: &str) -> Resources {
    let mut r = Resources::default();
    for part in s.split(',') {
        let kv: Vec<&str> = part.split(':').collect();
        if kv.len() == 2 {
            if let Ok(v) = kv[1].parse::<u64>() {
                r.add(kv[0], v);
            }
        }
    }
    r
}

/* ==================== Quests ==================== */

pub fn progress_quest(state: &mut GameState, id: &str, amount: u32) {
    if let Some(q) = state.quests.iter_mut().find(|q| q.id == id) {
        let t = QUEST_TEMPLATES.iter().find(|(qi, _, _, _, _, _, _, _, _)| *qi == id);
        if let Some((_, _, _, _, need, _, _, _, _)) = t {
            q.progress = q.progress.min(*need).saturating_add(amount);
        }
    }
}

pub fn claim_quest(state: &mut GameState, quest_id: &str) -> ApiResponse<String> {
    let q = match state.quests.iter().find(|q| q.id == quest_id) {
        Some(q) => q.clone(),
        None => return ApiResponse::err("Quest not found"),
    };
    let t = match QUEST_TEMPLATES.iter().find(|(qi, _, _, _, _, _, _, _, _)| *qi == quest_id) {
        Some(t) => t,
        None => return ApiResponse::err("Quest not found"),
    };
    if q.claimed && !t.8 {
        return ApiResponse::err("Already claimed");
    }
    if q.progress < t.4 {
        return ApiResponse::err("Not complete");
    }
    let reward = Resources { food: t.5, wood: t.6, stone: 0, gold: 0 };
    state.resources.gain(&reward);
    if !t.8 {
        if let Some(q) = state.quests.iter_mut().find(|q| q.id == quest_id) {
            q.claimed = true;
        }
    } else {
        if let Some(q) = state.quests.iter_mut().find(|q| q.id == quest_id) {
            q.progress = 0;
        }
    }
    add_xp(state, t.7);
    state.save_flag = true;
    ApiResponse::ok(&format!("Quest complete: {}", t.1), None)
}

/* ==================== Heroes ==================== */

pub fn hero_level_up(state: &mut GameState, hero_id: &str) -> ApiResponse<String> {
    let d = match HERO_DATA.iter().find(|(id, _, _, _, _)| *id == hero_id) {
        Some(d) => d,
        None => return ApiResponse::err("Hero not found"),
    };
    let h = match state.heroes.iter_mut().find(|h| h.id == hero_id) {
        Some(h) if h.unlocked => h,
        _ => return ApiResponse::err("Hero not available"),
    };
    if h.level >= 50 {
        return ApiResponse::err("Max level");
    }
    let cost = Resources { food: 0, wood: 0, stone: 0, gold: 1000 * h.level as u64 };
    if !state.resources.can_afford(&cost) {
        return ApiResponse::err("Not enough resources");
    }
    state.resources.spend(&cost);
    let new_level = h.level + 1;
    h.level = new_level;
    drop(h); // release borrow before calling state methods
    add_xp(state, 3);
    state.save_flag = true;
    ApiResponse::ok(&format!("{} → Lv {}", d.1, new_level), None)
}

/* ==================== Shield ==================== */

pub fn activate_shield(state: &mut GameState, hours: u64) -> ApiResponse<String> {
    let cost = hours * 500;
    if state.resources.gold < cost {
        return ApiResponse::err(&format!("Need {} gold", cost));
    }
    state.resources.gold -= cost;
    state.shield_until = now_ms() + hours * 3600 * 1000;
    state.save_flag = true;
    ApiResponse::ok(&format!("Peace shield: {}h", hours), None)
}

pub fn has_shield(state: &GameState) -> bool {
    state.shield_until > now_ms()
}

/* ==================== Research ==================== */

pub fn start_research(state: &mut GameState, research_id: &str) -> ApiResponse<String> {
    let r = match state.research.get(research_id) {
        Some(r) => r.clone(),
        None => return ApiResponse::err("Research not found"),
    };
    if r.level >= r.max_level {
        return ApiResponse::err("Max level");
    }
    let cost = match research_id {
        "logistics" => Resources { food: 50000, wood: 40000, stone: 0, gold: 0 },
        "metallurgy" => Resources { food: 0, wood: 0, stone: 60000, gold: 30000 },
        "archery" => Resources { food: 70000, wood: 30000, stone: 0, gold: 0 },
        _ => return ApiResponse::err("Unknown research"),
    };
    if !state.resources.can_afford(&cost) {
        return ApiResponse::err("Not enough resources");
    }
    state.resources.spend(&cost);
    if let Some(r) = state.research.get_mut(research_id) {
        r.level += 1;
    }
    add_xp(state, 10);
    state.save_flag = true;
    ApiResponse::ok("Research complete", None)
}

/* ==================== March ==================== */

pub fn march_time(dist: f64) -> u64 {
    (25.0 + dist * 1.8) as u64
}

pub fn send_march(state: &mut GameState, req: &MarchRequest) -> ApiResponse<String> {
    let avail = troops_available(state);
    let needed = TroopCounts {
        infantry: req.infantry,
        archers:  req.archers,
        cavalry:  req.cavalry,
    };
    if needed.infantry > avail.infantry || needed.archers > avail.archers || needed.cavalry > avail.cavalry {
        return ApiResponse::err("Not enough troops available");
    }
    let total_power = needed.infantry as f64 * 1.0 + needed.archers as f64 * 1.3 + needed.cavalry as f64 * 2.1;
    if total_power == 0.0 {
        return ApiResponse::err("Select troops");
    }

    let (tx, ty, t_label) = find_target(state, &req.target_id, &req.target_name);
    let dist = ((tx - 50.0).powi(2) + (ty - 50.0).powi(2)).sqrt();
    let travel = march_time(dist);

    let march = March {
        id: uuid::Uuid::new_v4().to_string(),
        r#type: req.r#type.clone(),
        target_id: req.target_id.clone(),
        target_name: t_label.clone(),
        target_x: tx,
        target_y: ty,
        troops: needed.clone(),
        depart: now_ms(),
        arrive: now_ms() + travel as u64 * 1000,
        status: "marching".to_string(),
        power: total_power,
    };

    state.marching.infantry += needed.infantry;
    state.marching.archers += needed.archers;
    state.marching.cavalry += needed.cavalry;
    state.marches.push(march);
    state.save_flag = true;
    ApiResponse::ok(&format!("March sent to {}", t_label), None)
}

fn find_target(state: &GameState, target_id: &str, target_name: &str) -> (f64, f64, String) {
    if let Some(res) = state.map_resources.iter().find(|r| r.id == target_id) {
        return (res.x, res.y, format!("{} {}", res.icon, res.kind));
    }
    if let Some(p) = state.map_players.iter().find(|p| p.id == target_id) {
        return (p.x, p.y, p.name.clone());
    }
    (50.0, 50.0, target_name.to_string())
}

pub fn process_marches(state: &mut GameState) {
    let now = now_ms();
    // Collect marches that need state changes, avoiding borrow conflicts
    let mut to_return: Vec<String> = Vec::new();
    let mut to_done: Vec<String> = Vec::new();
    let mut gather_results: Vec<(String, u64)> = Vec::new();
    let mut attack_results: Vec<(String, bool)> = Vec::new();

    for m in state.marches.iter() {
        if m.status == "marching" && now >= m.arrive {
            to_return.push(m.id.clone()); // will become at_target
        } else if m.status == "at_target" && now >= m.arrive + 45000 {
            to_return.push(m.id.clone()); // will become returning
        } else if m.status == "returning" && now >= m.arrive {
            to_done.push(m.id.clone());
        }
    }

    // Process arrivals
    for id in &to_return {
        let m = state.marches.iter().find(|x| x.id == *id).unwrap();
        if m.status == "marching" && now >= m.arrive {
            if let Some(mm) = state.marches.iter_mut().find(|x| x.id == *id) {
                mm.status = "at_target".to_string();
            }
        } else if m.status == "at_target" && now >= m.arrive + 45000 {
            let arrive = m.arrive;
            let depart = m.depart;
            if let Some(mm) = state.marches.iter_mut().find(|x| x.id == *id) {
                mm.status = "returning".to_string();
                mm.arrive = now + (arrive - depart);
            }
        }
    }

    // Process returns
    for id in &to_done {
        let m = state.marches.iter().find(|x| x.id == *id).unwrap().clone();
        state.army.infantry = state.army.infantry.saturating_add(m.troops.infantry);
        state.army.archers  = state.army.archers.saturating_add(m.troops.archers);
        state.army.cavalry  = state.army.cavalry.saturating_add(m.troops.cavalry);
        state.marching.infantry = state.marching.infantry.saturating_sub(m.troops.infantry);
        state.marching.archers  = state.marching.archers.saturating_sub(m.troops.archers);
        state.marching.cavalry  = state.marching.cavalry.saturating_sub(m.troops.cavalry);

        if m.r#type == "gather" {
            if let Some(res) = state.map_resources.iter_mut().find(|r| r.id == m.target_id) {
                if res.amount > 0 {
                    let loot = ((res.amount as f64) * 0.5).min(m.power * 40.0) as u64;
                    res.amount = res.amount.saturating_sub(loot);
                    state.resources.gain(&Resources {
                        food: loot * 35 / 100,
                        wood: loot * 30 / 100,
                        stone: loot * 20 / 100,
                        gold: loot * 15 / 100,
                    });
                    gather_results.push((m.target_name.clone(), loot));
                }
            }
        } else if m.r#type == "attack" {
            let plr = state.map_players.iter().find(|p| p.id == m.target_id);
            if let Some(p) = plr {
                if !has_shield(state) && p.shield_until <= now {
                    let won = fastrand::f64() < 0.55;
                    attack_results.push((m.target_name.clone(), won));
                }
            } else {
                let won = fastrand::f64() < 0.6;
                attack_results.push((m.target_name.clone(), won));
            }
        }

        if let Some(mm) = state.marches.iter_mut().find(|x| x.id == *id) {
            mm.status = "done".to_string();
        }
        state.save_flag = true;
    }

    // Send notifications (outside borrow conflicts)
    for (name, loot) in gather_results {
        notify(state, format!("Gathered {} resources from {}", format_num(loot), name), "success".to_string());
    }
    for (name, won) in attack_results {
        if won {
            let loot = Resources { food: 20000, wood: 15000, stone: 10000, gold: 6000 };
            state.resources.gain(&loot);
            add_xp(state, 15);
            state.pvp_wins += 1;
            notify(state, format!("Victory! Looted {}", name), "success".to_string());
        } else {
            state.pvp_losses += 1;
            notify(state, format!("Defeat at {}", name), "error".to_string());
        }
    }
}

pub fn recall_march(state: &mut GameState, march_id: &str) -> ApiResponse<String> {
    let m = state.marches.iter_mut().find(|m| m.id == march_id && (m.status == "marching" || m.status == "at_target"));
    if let Some(m) = m {
        m.status = "returning".to_string();
        m.arrive = now_ms() + (m.arrive - now_ms()) / 2;
        state.save_flag = true;
        ApiResponse::ok("March recalled", None)
    } else {
        ApiResponse::err("March not found or cannot recall")
    }
}

/* ==================== Map ==================== */

pub fn generate_map(state: &mut GameState) {
    if !state.map_resources.is_empty() {
        return;
    }
    let kinds = ["food", "wood", "stone", "gold"];
    let icons = ["🌾", "🪵", "⛏️", "💰"];
    for i in 0..48 {
        let kind = kinds[i % 4];
        state.map_resources.push(MapResource {
            id: format!("res_{}", i),
            kind: kind.to_string(),
            x: 8.0 + fastrand::f64() * 84.0,
            y: 8.0 + fastrand::f64() * 84.0,
            amount: 80000 + fastrand::u64(0..320000),
            level: 1 + fastrand::u32(0..20),
            icon: icons[i % 4].to_string(),
        });
    }
    let names = ["Ironfang", "Redclaw", "Ashen", "Dreadmoor", "Grimhold", "Skullcrag", "Bloodmoon", "Thornhide"];
    for i in 0..10 {
        state.map_players.push(MapPlayer {
            id: format!("p_{}", i),
            name: format!("{} {}", names[i % 8], i + 1),
            x: 8.0 + fastrand::f64() * 84.0,
            y: 8.0 + fastrand::f64() * 84.0,
            power: 800 + fastrand::u64(0..8000),
            shield_until: 0,
        });
    }
}

/* ==================== XP / Notifications / Helpers ==================== */

pub fn add_xp(state: &mut GameState, amount: u32) {
    state.xp += amount;
    while state.xp >= state.xp_to_next && state.level < 100 {
        state.xp -= state.xp_to_next;
        state.level += 1;
        state.xp_to_next = (1000.0 * 1.15_f64.powi((state.level - 1) as i32)) as u32;
        notify(state, format!("Level up! LV {}", state.level), "success".to_string());
    }
}

pub fn format_num(n: u64) -> String {
    if n >= 1_000_000 {
        format!("{:.2}M", n as f64 / 1_000_000.0)
    } else if n >= 1_000 {
        format!("{:.1}K", n as f64 / 1_000.0)
    } else {
        n.to_string()
    }
}

pub fn format_time(secs: u32) -> String {
    let secs = secs as u64;
    let h = secs / 3600;
    let m = (secs % 3600) / 60;
    let s = secs % 60;
    if h > 0 { format!("{}h {}m {}s", h, m, s) }
    else if m > 0 { format!("{}m {}s", m, s) }
    else { format!("{}s", s) }
}

pub fn notify(state: &mut GameState, text: String, typ: String) {
    state.notifications.insert(0, Notification {
        id: now_ms(),
        text,
        time: now_ms(),
        r#type: typ,
        read: false,
    });
    if state.notifications.len() > 300 {
        state.notifications.truncate(300);
    }
}

pub fn process_research_queue(state: &mut GameState) {
    // Research applies immediately in this version; queue kept for future async research
    let _ = state;
}
