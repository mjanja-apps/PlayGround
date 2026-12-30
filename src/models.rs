use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameState {
    pub player_name: String,
    pub level: u32,
    pub xp: u32,
    pub xp_to_next: u32,
    pub resources: Resources,
    pub storage_cap: Resources,
    pub production: Resources,
    pub buildings: HashMap<String, Building>,
    pub army: Army,
    pub marching: TroopCounts,
    pub heroes: Vec<Hero>,
    pub research: HashMap<String, Research>,
    pub quests: Vec<Quest>,
    pub marches: Vec<March>,
    pub build_queue: Vec<BuildQueueItem>,
    pub notifications: Vec<Notification>,
    pub map_resources: Vec<MapResource>,
    pub map_players: Vec<MapPlayer>,
    pub raids_completed: u32,
    pub pvp_wins: u32,
    pub pvp_losses: u32,
    pub night: bool,
    pub shield_until: u64,
    pub last_save: u64,
    pub last_tick: u64,
    #[serde(skip)]
    pub save_flag: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Resources {
    pub food: u64,
    pub wood: u64,
    pub stone: u64,
    pub gold: u64,
}

impl Resources {
    pub fn get(&self, key: &str) -> u64 {
        match key {
            "food" => self.food,
            "wood" => self.wood,
            "stone" => self.stone,
            "gold" => self.gold,
            _ => 0,
        }
    }
    pub fn set(&mut self, key: &str, val: u64) {
        match key {
            "food" => self.food = val,
            "wood" => self.wood = val,
            "stone" => self.stone = val,
            "gold" => self.gold = val,
            _ => {}
        }
    }
    pub fn add(&mut self, key: &str, val: u64) {
        let cur = self.get(key);
        self.set(key, cur.saturating_add(val));
    }
    pub fn sub(&mut self, key: &str, val: u64) {
        let cur = self.get(key);
        self.set(key, cur.saturating_sub(val));
    }
    pub fn can_afford(&self, cost: &Resources) -> bool {
        self.food >= cost.food && self.wood >= cost.wood && self.stone >= cost.stone && self.gold >= cost.gold
    }
    pub fn spend(&mut self, cost: &Resources) {
        self.food = self.food.saturating_sub(cost.food);
        self.wood = self.wood.saturating_sub(cost.wood);
        self.stone = self.stone.saturating_sub(cost.stone);
        self.gold = self.gold.saturating_sub(cost.gold);
    }
    pub fn gain(&mut self, gain: &Resources) {
        self.food = self.food.saturating_add(gain.food);
        self.wood = self.wood.saturating_add(gain.wood);
        self.stone = self.stone.saturating_add(gain.stone);
        self.gold = self.gold.saturating_add(gain.gold);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Building {
    pub level: u32,
    pub finish: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Army {
    pub infantry: u64,
    pub archers: u64,
    pub cavalry: u64,
    pub wounded_infantry: u64,
    pub wounded_archers: u64,
    pub wounded_cavalry: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TroopCounts {
    pub infantry: u64,
    pub archers: u64,
    pub cavalry: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Hero {
    pub id: String,
    pub level: u32,
    pub unlocked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Research {
    pub level: u32,
    pub max_level: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Quest {
    pub id: String,
    pub progress: u32,
    pub claimed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct March {
    pub id: String,
    pub r#type: String,
    pub target_id: String,
    pub target_name: String,
    pub target_x: f64,
    pub target_y: f64,
    pub troops: TroopCounts,
    pub depart: u64,
    pub arrive: u64,
    pub status: String,
    pub power: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildQueueItem {
    pub id: String,
    pub building: String,
    pub level: u32,
    pub finish: u64,
    pub time: u32,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Notification {
    pub id: u64,
    pub text: String,
    pub time: u64,
    pub r#type: String,
    pub read: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MapResource {
    pub id: String,
    pub kind: String,
    pub x: f64,
    pub y: f64,
    pub amount: u64,
    pub level: u32,
    pub icon: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MapPlayer {
    pub id: String,
    pub name: String,
    pub x: f64,
    pub y: f64,
    pub power: u64,
    pub shield_until: u64,
}

#[derive(Debug, Deserialize)]
pub struct UpgradeRequest { pub building: String }
#[derive(Debug, Deserialize)]
pub struct TrainRequest { pub troop_type: String }
#[derive(Debug, Deserialize)]
pub struct MarchRequest {
    pub r#type: String,
    pub target_id: String,
    pub target_name: String,
    pub infantry: u64,
    pub archers: u64,
    pub cavalry: u64,
}
#[derive(Debug, Deserialize)]
pub struct RaidRequest { pub target_id: String }
#[derive(Debug, Deserialize)]
pub struct ClaimQuestRequest { pub quest_id: String }
#[derive(Debug, Deserialize)]
pub struct ShieldRequest { pub hours: u64 }
#[derive(Debug, Deserialize)]
pub struct HeroLevelUpRequest { pub hero_id: String }
#[derive(Debug, Deserialize)]
pub struct ResearchRequest { pub research_id: String }
#[derive(Debug, Deserialize)]
pub struct RecallRequest { pub march_id: String }

#[derive(Debug, Serialize)]
pub struct ApiResponse<T> {
    pub ok: bool,
    pub msg: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<T>,
}

impl<T> ApiResponse<T> {
    pub fn ok(msg: &str, data: Option<T>) -> Self {
        Self { ok: true, msg: msg.to_string(), data }
    }
    pub fn err(msg: &str) -> Self {
        Self { ok: false, msg: msg.to_string(), data: None }
    }
}

pub const BUILDING_DATA: &[(&str, &str, &str, &str, f64, u32, f64, u32, u32, u64)] = &[
    ("keep",   "Royal Keep",   "🏰", "null",   1.6,  90,  1.55, 30, 1, 0),
    ("farm",   "Farm",         "🌾", "food",   1.55, 60,  1.5,  25, 1, 480),
    ("lumber", "Lumber Yard",  "🪵", "wood",   1.55, 60,  1.5,  25, 1, 390),
    ("quarry", "Stone Quarry", "⛏️", "stone",  1.55, 60,  1.5,  22, 1, 240),
    ("market", "Market",       "🏪", "null",   1.6,  100, 1.5,  18, 4, 0),
    ("range",  "Archery Range","🏹", "null",   1.6,  110, 1.5,  20, 5, 0),
    ("infirm", "Infirmary",    "🏥", "null",   1.6,  80,  1.5,  16, 3, 0),
    ("barracks","Barracks",    "🛡️", "null",   1.6,  100, 1.5,  18, 6, 0),
    ("wall",   "City Wall",    "🧱", "null",   1.65, 140, 1.6,  20, 8, 0),
];

pub const TROOP_DATA: &[(&str, &str, &str, u64, f64, u64, u32, u32)] = &[
    ("infantry", "Infantry", "🛡️", 8000, 1.0, 100, 1, 45),
    ("archers",  "Archers",  "🏹", 11000, 1.3, 70,  5, 55),
    ("cavalry",  "Cavalry",  "🐎", 7000, 2.1, 150, 8, 75),
];

pub const RAID_TARGETS: &[(&str, &str, &str, u32, u64, &str, u32, u32)] = &[
    ("eldwood",      "Eldwood",      "🌲", 18, 600,  "food:25000,wood:20000,gold:5000",   12, 60),
    ("goblinFort",   "Goblin Fort",  "🏰", 20, 1400, "food:30000,stone:25000,gold:6000",   16, 110),
    ("stonePeaks",   "Stone Peaks",  "⛰️", 24, 2600, "food:45000,wood:35000,stone:18000,gold:9000", 24, 180),
];

pub const HERO_DATA: &[(&str, &str, &str, &str, &str)] = &[
    ("merlin",  "Merlin",  "🧙", "Support", "Gathering bonus"),
    ("aldric",  "Aldric",  "🗡️", "Infantry", "Attack bonus"),
    ("sylva",   "Sylva",   "🏹", "Ranged", "Attack bonus"),
];

pub const QUEST_TEMPLATES: &[(&str, &str, &str, &str, u32, u64, u64, u32, bool)] = &[
    ("dailyOrders", "Daily Orders", "collect", "food", 3, 5000, 0, 8, true),
    ("defeatRaiders", "Defeat Raiders", "raid", "null", 25, 15000, 10000, 15, true),
    ("royalUpgrade", "Royal Upgrade", "build", "keep", 1, 10000, 8000, 20, false),
    ("trainTroops", "Train Army", "train", "null", 1000, 8000, 0, 10, true),
];

pub const RESOURCE_KEYS: &[&str] = &["food", "wood", "stone", "gold"];
pub const RESOURCE_ICONS: &[(&str, &str)] = &[("food", "🌾"), ("wood", "🪵"), ("stone", "⛏️"), ("gold", "💰")];

pub const RESEARCH_DATA: &[(&str, &str, &str, &str, u64, u64, u64, u64, u32, u32)] = &[
    ("logistics", "Logistics", "📦", "+10% march capacity", 50000, 40000, 0, 0, 300, 5),
    ("metallurgy", "Metallurgy", "⚒️", "+10% cavalry power", 0, 0, 60000, 30000, 400, 5),
    ("archery", "Advanced Archery", "🏹", "+10% archer power", 70000, 30000, 0, 0, 350, 5),
];

/* ==================== GameData — all constants served to frontend ==================== */

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildingDef {
    pub key: String,
    pub name: String,
    pub icon: String,
    pub produces: String,
    pub cost_mul: f64,
    pub base_time: u32,
    pub time_mul: f64,
    pub max_level: u32,
    pub unlock_level: u32,
    pub prod_per_level: u64,
    pub base_cost: Resources,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TroopDef {
    pub key: String,
    pub name: String,
    pub icon: String,
    pub cost: u64,
    pub cost_resource: String,
    pub power: f64,
    pub hp: u64,
    pub unlock_level: u32,
    pub train_time: u32,
    pub count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RaidDef {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub level: u32,
    pub min_power: u64,
    pub rewards: Resources,
    pub xp: u32,
    pub travel: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HeroDef {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub role: String,
    pub skill: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuestDef {
    pub id: String,
    pub name: String,
    pub r#type: String,
    pub target: String,
    pub need: u32,
    pub reward_food: u64,
    pub reward_wood: u64,
    pub reward_xp: u32,
    pub repeatable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResearchDef {
    pub key: String,
    pub name: String,
    pub icon: String,
    pub desc: String,
    pub cost_food: u64,
    pub cost_wood: u64,
    pub cost_stone: u64,
    pub cost_gold: u64,
    pub time: u32,
    pub max_level: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameData {
    pub buildings: Vec<BuildingDef>,
    pub troops: Vec<TroopDef>,
    pub raids: Vec<RaidDef>,
    pub heroes: Vec<HeroDef>,
    pub quests: Vec<QuestDef>,
    pub research: Vec<ResearchDef>,
    pub resource_keys: Vec<String>,
    pub resource_icons: Vec<[String; 2]>,
}

pub fn game_data() -> GameData {
    let base_costs: &[(&str, Resources)] = &[
        ("keep", Resources { wood: 20000, stone: 12000, ..Default::default() }),
        ("farm", Resources { wood: 5000, stone: 2000, ..Default::default() }),
        ("lumber", Resources { wood: 4000, stone: 1500, ..Default::default() }),
        ("quarry", Resources { wood: 6000, stone: 3000, ..Default::default() }),
        ("market", Resources { wood: 9000, gold: 5000, ..Default::default() }),
        ("range", Resources { wood: 11000, stone: 6000, ..Default::default() }),
        ("infirm", Resources { wood: 3500, stone: 2500, ..Default::default() }),
        ("barracks", Resources { wood: 7000, food: 6000, ..Default::default() }),
        ("wall", Resources { stone: 15000, wood: 8000, ..Default::default() }),
    ];

    let buildings: Vec<BuildingDef> = BUILDING_DATA.iter().map(|(key, name, icon, produces, cost_mul, base_time, time_mul, max_level, unlock_level, prod)| {
        let base_cost = base_costs.iter().find(|(k, _)| *k == *key).map(|(_, c)| c.clone()).unwrap_or_default();
        BuildingDef {
            key: key.to_string(),
            name: name.to_string(),
            icon: icon.to_string(),
            produces: produces.to_string(),
            cost_mul: *cost_mul,
            base_time: *base_time,
            time_mul: *time_mul,
            max_level: *max_level,
            unlock_level: *unlock_level,
            prod_per_level: *prod,
            base_cost,
        }
    }).collect();

    let troops: Vec<TroopDef> = TROOP_DATA.iter().map(|(key, name, icon, cost, power, hp, unlock, train)| {
        let cost_resource = match *key {
            "infantry" => "food",
            "archers" => "wood",
            "cavalry" => "gold",
            _ => "food",
        };
        TroopDef {
            key: key.to_string(),
            name: name.to_string(),
            icon: icon.to_string(),
            cost: *cost,
            cost_resource: cost_resource.to_string(),
            power: *power,
            hp: *hp,
            unlock_level: *unlock,
            train_time: *train,
            count: match *key { "infantry" => 500, "archers" => 400, "cavalry" => 100, _ => 100 },
        }
    }).collect();

    let raids: Vec<RaidDef> = RAID_TARGETS.iter().map(|(id, name, icon, level, min_power, rewards_str, xp, travel)| {
        RaidDef {
            id: id.to_string(),
            name: name.to_string(),
            icon: icon.to_string(),
            level: *level,
            min_power: *min_power,
            rewards: parse_rewards_static(rewards_str),
            xp: *xp,
            travel: *travel,
        }
    }).collect();

    let heroes: Vec<HeroDef> = HERO_DATA.iter().map(|(id, name, icon, role, skill)| {
        HeroDef {
            id: id.to_string(),
            name: name.to_string(),
            icon: icon.to_string(),
            role: role.to_string(),
            skill: skill.to_string(),
        }
    }).collect();

    let quests: Vec<QuestDef> = QUEST_TEMPLATES.iter().map(|(id, name, typ, target, need, reward_food, reward_wood, xp, repeatable)| {
        QuestDef {
            id: id.to_string(),
            name: name.to_string(),
            r#type: typ.to_string(),
            target: target.to_string(),
            need: *need,
            reward_food: *reward_food,
            reward_wood: *reward_wood,
            reward_xp: *xp,
            repeatable: *repeatable,
        }
    }).collect();

    let research: Vec<ResearchDef> = RESEARCH_DATA.iter().map(|(key, name, icon, desc, cf, cw, cs, cg, time, max)| {
        ResearchDef {
            key: key.to_string(),
            name: name.to_string(),
            icon: icon.to_string(),
            desc: desc.to_string(),
            cost_food: *cf,
            cost_wood: *cw,
            cost_stone: *cs,
            cost_gold: *cg,
            time: *time,
            max_level: *max,
        }
    }).collect();

    GameData {
        buildings,
        troops,
        raids,
        heroes,
        quests,
        research,
        resource_keys: RESOURCE_KEYS.iter().map(|s| s.to_string()).collect(),
        resource_icons: RESOURCE_ICONS.iter().map(|(k, v)| vec![k.to_string(), v.to_string()].try_into().unwrap_or(["".to_string(), "".to_string()])).collect(),
    }
}

fn parse_rewards_static(s: &str) -> Resources {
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
