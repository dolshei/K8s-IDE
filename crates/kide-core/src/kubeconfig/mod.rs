//! KUBECONFIG discovery, parsing, and file watching.

pub mod discovery;
pub mod parser;
pub mod watcher;

pub use parser::{ClusterId, KubeContext, KubeconfigError};
pub use watcher::{ChangeEvent, KubeconfigWatcher};
