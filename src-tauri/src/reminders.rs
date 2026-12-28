use std::time::Duration;

use sqlx::{Row, SqlitePool};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_sql::{DbInstances, DbPool};

const POLL: Duration = Duration::from_secs(1);
const EXCERPT_LENGTH: usize = 120;
const BATCH: i64 = 8;
pub const EVENT: &str = "reminders-delivered";

pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(POLL).await;
            run_once(&app).await;
        }
    });
}

async fn run_once(app: &AppHandle) {
    let Some(pool) = pool(app).await else {
        return;
    };
    let fallback = fallback(&pool).await;
    let now = now_iso();
    let delivered = deliver(&pool, &now, &fallback, |title, body| {
        if let Err(error) = app.notification().builder().title(title).body(body).show() {
            log::warn!("reminders: notification failed: {error}");
        }
    })
    .await;
    match delivered {
        Ok(0) => {}
        Ok(count) => {
            log::info!("reminders: delivered {count}");
            let _ = app.emit(EVENT, count);
        }
        Err(error) => log::warn!("reminders: delivery query failed: {error}"),
    }
}

async fn pool(app: &AppHandle) -> Option<SqlitePool> {
    let instances = app.state::<DbInstances>();
    let guard = instances.0.read().await;
    match guard.get(crate::active_db_url()) {
        Some(DbPool::Sqlite(pool)) => Some(pool.clone()),
        _ => None,
    }
}

async fn fallback(pool: &SqlitePool) -> String {
    sqlx::query_scalar::<_, String>("SELECT value FROM settings WHERE key = 'reminderFallback'")
        .fetch_optional(pool)
        .await
        .ok()
        .flatten()
        .unwrap_or_default()
}

fn now_iso() -> String {
    chrono::Utc::now()
        .format("%Y-%m-%dT%H:%M:%S%.3fZ")
        .to_string()
}

pub async fn deliver<F: FnMut(String, String)>(
    pool: &SqlitePool,
    now: &str,
    fallback: &str,
    mut notify: F,
) -> Result<usize, sqlx::Error> {
    let rows = sqlx::query(
        "SELECT r.clipping_id, b.title AS book_title, \
         COALESCE(c.content_edited, c.content) AS content \
         FROM reminders r \
         JOIN clippings c ON c.id = r.clipping_id \
         JOIN books b ON b.id = c.book_id \
         WHERE r.notified_at IS NULL AND r.remind_at <= ? \
         ORDER BY r.remind_at LIMIT ?",
    )
    .bind(now)
    .bind(BATCH)
    .fetch_all(pool)
    .await?;

    let count = rows.len();
    for row in rows {
        let clipping_id: i64 = row.get("clipping_id");
        sqlx::query("UPDATE reminders SET notified_at = ? WHERE clipping_id = ?")
            .bind(now)
            .bind(clipping_id)
            .execute(pool)
            .await?;
        let title: String = row.get("book_title");
        let content: Option<String> = row.get("content");
        notify(title, excerpt(content.as_deref(), fallback));
    }
    Ok(count)
}

pub fn excerpt(content: Option<&str>, fallback: &str) -> String {
    let text = content
        .unwrap_or("")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if text.is_empty() {
        return fallback.to_string();
    }
    if text.chars().count() <= EXCERPT_LENGTH {
        return text;
    }
    let trimmed: String = text.chars().take(EXCERPT_LENGTH).collect();
    format!("{}…", trimmed.trim_end())
}

#[cfg(test)]
mod tests {
    use sqlx::sqlite::SqlitePoolOptions;
    use sqlx::SqlitePool;

    use super::*;

    async fn test_pool() -> SqlitePool {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        sqlx::query("CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT NOT NULL)")
            .execute(&pool)
            .await
            .unwrap();
        sqlx::query(
            "CREATE TABLE clippings (id INTEGER PRIMARY KEY, book_id INTEGER NOT NULL, \
             content TEXT, content_edited TEXT)",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query(
            "CREATE TABLE reminders (clipping_id INTEGER PRIMARY KEY, remind_at TEXT NOT NULL, \
             created_at TEXT NOT NULL, notified_at TEXT)",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
            .execute(&pool)
            .await
            .unwrap();
        sqlx::query("INSERT INTO books (id, title) VALUES (1, 'Alpha')")
            .execute(&pool)
            .await
            .unwrap();
        sqlx::query(
            "INSERT INTO clippings (id, book_id, content, content_edited) \
             VALUES (1, 1, 'Original', 'Edited'), (2, 1, 'Future', NULL)",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query(
            "INSERT INTO reminders (clipping_id, remind_at, created_at, notified_at) VALUES \
             (1, '2026-01-01T09:00:00.000Z', '2026-01-01T08:00:00.000Z', NULL), \
             (2, '2026-01-01T11:00:00.000Z', '2026-01-01T08:00:00.000Z', NULL)",
        )
        .execute(&pool)
        .await
        .unwrap();
        pool
    }

    #[tokio::test]
    async fn delivers_due_rows_with_the_edited_text() {
        let pool = test_pool().await;
        let mut sent: Vec<(String, String)> = Vec::new();

        let count = deliver(
            &pool,
            "2026-01-01T10:00:00.000Z",
            "Reminder",
            |title, body| {
                sent.push((title, body));
            },
        )
        .await
        .unwrap();

        assert_eq!(count, 1);
        assert_eq!(sent, vec![("Alpha".to_string(), "Edited".to_string())]);

        let notified: Option<String> =
            sqlx::query_scalar("SELECT notified_at FROM reminders WHERE clipping_id = 1")
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(notified.as_deref(), Some("2026-01-01T10:00:00.000Z"));
    }

    #[tokio::test]
    async fn a_delivered_row_never_sends_twice() {
        let pool = test_pool().await;
        let mut count = 0;
        for _ in 0..2 {
            count += deliver(&pool, "2026-01-01T10:00:00.000Z", "Reminder", |_, _| {})
                .await
                .unwrap();
        }
        assert_eq!(count, 1);
    }

    #[tokio::test]
    async fn future_rows_stay_pending() {
        let pool = test_pool().await;
        let count = deliver(&pool, "2026-01-01T10:00:00.000Z", "Reminder", |_, _| {})
            .await
            .unwrap();
        assert_eq!(count, 1);

        let pending: i64 =
            sqlx::query_scalar("SELECT COUNT(*) FROM reminders WHERE notified_at IS NULL")
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(pending, 1);
    }

    #[tokio::test]
    async fn a_closed_pool_never_notifies() {
        let pool = test_pool().await;
        pool.close().await;
        let mut sent = 0;
        let result = deliver(&pool, "2026-01-01T10:00:00.000Z", "Reminder", |_, _| {
            sent += 1
        })
        .await;
        assert!(result.is_err());
        assert_eq!(sent, 0);
    }

    #[test]
    fn polls_every_second() {
        assert_eq!(POLL, Duration::from_secs(1));
    }

    #[test]
    fn excerpt_collapses_whitespace_and_truncates() {
        assert_eq!(
            excerpt(Some("  one   two\nthree "), "Reminder"),
            "one two three"
        );
        assert_eq!(excerpt(Some(""), "Reminder"), "Reminder");
        assert_eq!(excerpt(None, "Reminder"), "Reminder");

        let long = "á".repeat(EXCERPT_LENGTH + 10);
        let result = excerpt(Some(&long), "Reminder");
        assert_eq!(result.chars().count(), EXCERPT_LENGTH + 1);
        assert!(result.ends_with('…'));
    }
}
