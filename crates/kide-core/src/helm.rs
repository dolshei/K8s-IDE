//! Helm release management via the `helm` binary.

use std::path::Path;

use serde::Deserialize;
use thiserror::Error;
use tokio::process::Command;

// ── Error ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Error)]
pub enum HelmError {
    #[error("helm binary not found in PATH")]
    NotFound,
    #[error("helm command failed: {0}")]
    CommandFailed(String),
    #[error("failed to parse helm output: {0}")]
    Parse(String),
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
}

// ── Public release data ───────────────────────────────────────────────────────

pub struct ReleaseInfo {
    pub name: String,
    pub namespace: String,
    pub chart: String,
    pub chart_version: String,
    pub app_version: String,
    pub status: String,
    pub revision: u32,
    pub updated: String,
}

// ── JSON shapes from helm ─────────────────────────────────────────────────────

#[derive(Deserialize)]
struct ListEntry {
    name: String,
    namespace: String,
    revision: String,
    updated: String,
    status: String,
    chart: String,
    app_version: String,
}

#[derive(Deserialize)]
struct ReleaseOutput {
    name: String,
    namespace: String,
    version: u32,
    info: InfoOutput,
    chart: ChartOutput,
}

#[derive(Deserialize)]
struct InfoOutput {
    status: String,
    last_deployed: String,
}

#[derive(Deserialize)]
struct ChartOutput {
    metadata: ChartMeta,
}

#[derive(Deserialize)]
struct ChartMeta {
    name: String,
    version: String,
    #[serde(rename = "appVersion", default)]
    app_version: String,
}

// ── Helpers ───────────────────────────────────────────────────────────────────

fn base_cmd(kubeconfig: &Path, context: &str) -> Command {
    let mut cmd = Command::new("helm");
    cmd.arg("--kubeconfig").arg(kubeconfig);
    cmd.arg("--kube-context").arg(context);
    cmd
}

async fn run(cmd: &mut Command) -> Result<String, HelmError> {
    let output = cmd.output().await.map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            HelmError::NotFound
        } else {
            HelmError::Io(e)
        }
    })?;
    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).into_owned())
    } else {
        Err(HelmError::CommandFailed(
            String::from_utf8_lossy(&output.stderr).into_owned(),
        ))
    }
}

/// Split helm list `chart` field (e.g. `"my-chart-1.2.3"`) into `(name, version)`.
fn split_chart_field(field: &str) -> (String, String) {
    if let Some(pos) = field.rfind('-') {
        let (name, ver) = field.split_at(pos);
        let ver = &ver[1..]; // drop leading '-'
        if ver.starts_with(|c: char| c.is_ascii_digit()) {
            return (name.to_owned(), ver.to_owned());
        }
    }
    (field.to_owned(), String::new())
}

fn from_list_entry(e: ListEntry) -> ReleaseInfo {
    let (chart, chart_version) = split_chart_field(&e.chart);
    ReleaseInfo {
        name: e.name,
        namespace: e.namespace,
        chart,
        chart_version,
        app_version: e.app_version,
        status: e.status,
        revision: e.revision.trim().parse().unwrap_or(0),
        updated: e.updated,
    }
}

fn from_release_output(r: ReleaseOutput) -> ReleaseInfo {
    ReleaseInfo {
        name: r.name,
        namespace: r.namespace,
        chart: r.chart.metadata.name,
        chart_version: r.chart.metadata.version,
        app_version: r.chart.metadata.app_version,
        status: r.info.status,
        revision: r.version,
        updated: r.info.last_deployed,
    }
}

// ── Public API ────────────────────────────────────────────────────────────────

/// List Helm v3 releases.
pub async fn list_releases(
    kubeconfig: &Path,
    context: &str,
    namespace: Option<&str>,
) -> Result<Vec<ReleaseInfo>, HelmError> {
    let mut cmd = base_cmd(kubeconfig, context);
    cmd.args(["list", "--output", "json"]);
    if let Some(ns) = namespace {
        cmd.args(["--namespace", ns]);
    } else {
        cmd.arg("--all-namespaces");
    }
    let stdout = run(&mut cmd).await?;
    let entries: Vec<ListEntry> = serde_json::from_str(&stdout).map_err(|e| HelmError::Parse(e.to_string()))?;
    Ok(entries.into_iter().map(from_list_entry).collect())
}

pub struct InstallParams<'a> {
    pub namespace: &'a str,
    pub release_name: &'a str,
    pub chart: &'a str,
    pub values_yaml: Option<&'a str>,
    pub create_namespace: bool,
}

/// Install a Helm chart. Returns the installed release.
pub async fn install_release(
    kubeconfig: &Path,
    context: &str,
    p: &InstallParams<'_>,
) -> Result<ReleaseInfo, HelmError> {
    let values_file = write_values_tempfile(p.values_yaml).await?;

    let mut cmd = base_cmd(kubeconfig, context);
    cmd.args(["install", p.release_name, p.chart]);
    cmd.args(["--namespace", p.namespace, "--output", "json"]);
    if p.create_namespace {
        cmd.arg("--create-namespace");
    }
    if let Some(ref path) = values_file {
        cmd.args(["--values", path]);
    }

    let stdout = run(&mut cmd).await?;
    cleanup_tempfile(values_file).await;

    let release: ReleaseOutput = serde_json::from_str(&stdout).map_err(|e| HelmError::Parse(e.to_string()))?;
    Ok(from_release_output(release))
}

pub struct UpgradeParams<'a> {
    pub namespace: &'a str,
    pub release_name: &'a str,
    pub chart: &'a str,
    pub values_yaml: Option<&'a str>,
    pub install: bool,
}

/// Upgrade (or install) a Helm release. Returns the resulting release.
pub async fn upgrade_release(
    kubeconfig: &Path,
    context: &str,
    p: &UpgradeParams<'_>,
) -> Result<ReleaseInfo, HelmError> {
    let values_file = write_values_tempfile(p.values_yaml).await?;

    let mut cmd = base_cmd(kubeconfig, context);
    cmd.args(["upgrade", p.release_name, p.chart]);
    cmd.args(["--namespace", p.namespace, "--output", "json"]);
    if p.install {
        cmd.arg("--install");
    }
    if let Some(ref path) = values_file {
        cmd.args(["--values", path]);
    }

    let stdout = run(&mut cmd).await?;
    cleanup_tempfile(values_file).await;

    let release: ReleaseOutput = serde_json::from_str(&stdout).map_err(|e| HelmError::Parse(e.to_string()))?;
    Ok(from_release_output(release))
}

/// Uninstall a Helm release.
pub async fn uninstall_release(
    kubeconfig: &Path,
    context: &str,
    namespace: &str,
    release_name: &str,
) -> Result<(), HelmError> {
    let mut cmd = base_cmd(kubeconfig, context);
    cmd.args(["uninstall", release_name, "--namespace", namespace]);
    run(&mut cmd).await?;
    Ok(())
}

// ── Temp-file helpers ─────────────────────────────────────────────────────────

async fn write_values_tempfile(values_yaml: Option<&str>) -> Result<Option<String>, HelmError> {
    let yaml = match values_yaml {
        Some(y) if !y.is_empty() => y,
        _ => return Ok(None),
    };
    let path = std::env::temp_dir().join(format!("kide-helm-values-{}.yaml", uuid_simple()));
    tokio::fs::write(&path, yaml).await?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

async fn cleanup_tempfile(path: Option<String>) {
    if let Some(p) = path {
        let _ = tokio::fs::remove_file(p).await;
    }
}

fn uuid_simple() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| format!("{}", d.as_nanos()))
        .unwrap_or_else(|_| "0".to_owned())
}
