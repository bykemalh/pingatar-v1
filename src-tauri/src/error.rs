use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("database error: {0}")]
    Database(#[from] rusqlite::Error),
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("json error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("csv error: {0}")]
    Csv(#[from] csv::Error),
    #[error("task join error: {0}")]
    Join(#[from] tokio::task::JoinError),
    #[error("tauri error: {0}")]
    Tauri(#[from] tauri::Error),
    #[error("host not found")]
    HostNotFound,
    #[error("host limit reached (max 500)")]
    HostLimitReached,
    #[error("invalid host address: {0}")]
    InvalidHostAddress(String),
    #[error("database lock poisoned")]
    DatabaseLockPoisoned,
}

pub type AppResult<T> = Result<T, AppError>;
