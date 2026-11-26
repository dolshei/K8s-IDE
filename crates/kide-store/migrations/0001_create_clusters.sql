CREATE TABLE IF NOT EXISTS clusters (
    id               TEXT NOT NULL PRIMARY KEY,
    name             TEXT NOT NULL,
    server           TEXT NOT NULL,
    auth_kind_json   TEXT NOT NULL DEFAULT '{"type":"Unknown"}',
    color            TEXT,
    favorite         INTEGER NOT NULL DEFAULT 0,
    kubeconfig_path  TEXT NOT NULL,
    context_name     TEXT NOT NULL,
    created_at       TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);
