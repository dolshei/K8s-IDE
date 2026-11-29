//! KUBECONFIG discovery, parsing, and file watching.

pub mod discovery;
pub mod parser;
pub mod path;
pub mod watcher;

pub use discovery::{discover_existing, discover_paths};
pub use parser::{import_from_path, import_from_yaml, ClusterId, ImportEntry, KubeContext, KubeconfigError};
pub use path::{normalize_input_path, store_inline_kubeconfig};
pub use watcher::{ChangeEvent, KubeconfigWatcher};
