use axum::{
    extract::{State, Path},
    response::Json,
    routing::{get, post},
    Router,
};
use std::net::SocketAddr;
use std::sync::Arc;
use tokio::sync::RwLock;
use tower_http::cors::CorsLayer;

mod game;
mod models;

use game::*;
use models::*;

type AppState = Arc<RwLock<GameState>>;

#[derive(Clone)]
struct ServerState {
    inner: AppState,
}

async fn get_data() -> Json<GameData> {
    Json(game_data())
}

async fn get_state(State(server): State<ServerState>) -> Json<GameState> {
    let state = server.inner.read().await;
    Json(state.clone())
}

async fn post_upgrade(
    State(server): State<ServerState>,
    Json(req): Json<UpgradeRequest>,
) -> Json<ApiResponse<String>> {
    let mut state = server.inner.write().await;
    let resp = start_upgrade(&mut state, &req.building);
    if resp.ok {
        state.save_flag = true;
    }
    Json(resp)
}

async fn post_claim_build(
    State(server): State<ServerState>,
    Path(id): Path<String>,
) -> Json<ApiResponse<String>> {
    let mut state = server.inner.write().await;
    Json(claim_build(&mut state, &id))
}

async fn post_train(
    State(server): State<ServerState>,
    Json(req): Json<TrainRequest>,
) -> Json<ApiResponse<String>> {
    let mut state = server.inner.write().await;
    let resp = train_troop(&mut state, &req.troop_type);
    if resp.ok {
        state.save_flag = true;
    }
    Json(resp)
}

async fn post_raid(
    State(server): State<ServerState>,
    Json(req): Json<RaidRequest>,
) -> Json<ApiResponse<String>> {
    let mut state = server.inner.write().await;
    let resp = raid(&mut state, &req.target_id);
    if resp.ok {
        state.save_flag = true;
    }
    Json(resp)
}

async fn post_claim_quest(
    State(server): State<ServerState>,
    Json(req): Json<ClaimQuestRequest>,
) -> Json<ApiResponse<String>> {
    let mut state = server.inner.write().await;
    let resp = claim_quest(&mut state, &req.quest_id);
    if resp.ok {
        state.save_flag = true;
    }
    Json(resp)
}

async fn post_hero_level_up(
    State(server): State<ServerState>,
    Json(req): Json<HeroLevelUpRequest>,
) -> Json<ApiResponse<String>> {
    let mut state = server.inner.write().await;
    let resp = hero_level_up(&mut state, &req.hero_id);
    if resp.ok {
        state.save_flag = true;
    }
    Json(resp)
}

async fn post_shield(
    State(server): State<ServerState>,
    Json(req): Json<ShieldRequest>,
) -> Json<ApiResponse<String>> {
    let mut state = server.inner.write().await;
    let resp = activate_shield(&mut state, req.hours);
    if resp.ok {
        state.save_flag = true;
    }
    Json(resp)
}

async fn post_research(
    State(server): State<ServerState>,
    Json(req): Json<ResearchRequest>,
) -> Json<ApiResponse<String>> {
    let mut state = server.inner.write().await;
    let resp = start_research(&mut state, &req.research_id);
    if resp.ok {
        state.save_flag = true;
    }
    Json(resp)
}

async fn post_send_march(
    State(server): State<ServerState>,
    Json(req): Json<MarchRequest>,
) -> Json<ApiResponse<String>> {
    let mut state = server.inner.write().await;
    let resp = send_march(&mut state, &req);
    if resp.ok {
        state.save_flag = true;
    }
    Json(resp)
}

async fn post_recall_march(
    State(server): State<ServerState>,
    Path(id): Path<String>,
) -> Json<ApiResponse<String>> {
    let mut state = server.inner.write().await;
    Json(recall_march(&mut state, &id))
}

async fn post_notifications_read(
    State(server): State<ServerState>,
) -> Json<ApiResponse<String>> {
    let mut state = server.inner.write().await;
    for n in state.notifications.iter_mut() {
        n.read = true;
    }
    Json(ApiResponse::ok("Notifications marked read", None))
}

async fn post_reset(
    State(server): State<ServerState>,
) -> Json<ApiResponse<String>> {
    let mut state = server.inner.write().await;
    *state = default_state();
    generate_map(&mut *state);
    state.save_flag = true;
    Json(ApiResponse::ok("Kingdom reset", None))
}

async fn game_loop(server: ServerState) {
    let mut interval = tokio::time::interval(tokio::time::Duration::from_millis(1000));
    loop {
        interval.tick().await;
        let needs_save = {
            let mut state = server.inner.write().await;
            tick(&mut state);
            state.save_flag
        };
        if needs_save {
            let to_save = {
                let state = server.inner.read().await;
                state.clone()
            };
            if let Err(e) = save_game(&to_save) {
                eprintln!("Save error: {}", e);
            }
            let mut state = server.inner.write().await;
            state.save_flag = false;
            state.last_save = now_ms();
        }
    }
}

fn save_game(state: &GameState) -> Result<(), Box<dyn std::error::Error>> {
    let mut s = state.clone();
    s.save_flag = false;
    let json = serde_json::to_string_pretty(&s)?;
    std::fs::write("savegame.json", json)?;
    Ok(())
}

fn load_game() -> GameState {
    match std::fs::read_to_string("savegame.json") {
        Ok(content) => {
            let mut state: GameState = serde_json::from_str(&content).unwrap_or_else(|_| default_state());
            state.save_flag = false;
            state
        }
        Err(_) => default_state(),
    }
}

#[tokio::main]
async fn main() {
    let mut state = load_game();
    generate_map(&mut state);
    let server = ServerState {
        inner: Arc::new(RwLock::new(state)),
    };

    let loop_server = server.clone();
    tokio::spawn(async move {
        game_loop(loop_server).await;
    });

    let app = Router::new()
        .route("/", get(serve_index))
        .route("/style.css", get(serve_css))
        .route("/game.js", get(serve_js))
        .route("/api/data", get(get_data))
        .route("/api/state", get(get_state))
        .route("/api/upgrade", post(post_upgrade))
        .route("/api/claim_build/:id", post(post_claim_build))
        .route("/api/train", post(post_train))
        .route("/api/raid", post(post_raid))
        .route("/api/claim_quest", post(post_claim_quest))
        .route("/api/hero_level_up", post(post_hero_level_up))
        .route("/api/shield", post(post_shield))
        .route("/api/research", post(post_research))
        .route("/api/send_march", post(post_send_march))
        .route("/api/recall_march/:id", post(post_recall_march))
        .route("/api/notifications_read", post(post_notifications_read))
        .route("/api/reset", post(post_reset))
        .layer(CorsLayer::permissive())
        .with_state(server);

    let port = std::env::var("PORT")
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(3002);
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    println!("Realm of Eldoria server listening on http://{}", addr);
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

async fn serve_index() -> String {
    std::fs::read_to_string("index.html").unwrap_or_else(|_| "<h1>index.html not found</h1>".to_string())
}

async fn serve_css() -> (axum::http::HeaderMap, String) {
    let mut headers = axum::http::HeaderMap::new();
    headers.insert("content-type", "text/css".parse().unwrap());
    (
        headers,
        std::fs::read_to_string("style.css").unwrap_or_else(|_| "/* not found */".to_string()),
    )
}

async fn serve_js() -> (axum::http::HeaderMap, String) {
    let mut headers = axum::http::HeaderMap::new();
    headers.insert("content-type", "application/javascript".parse().unwrap());
    (
        headers,
        std::fs::read_to_string("game.js").unwrap_or_else(|_| "// not found".to_string()),
    )
}
