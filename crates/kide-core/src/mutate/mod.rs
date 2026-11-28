pub mod apply;
pub mod diff;

pub use apply::{apply_resource, preview_apply, ApplyError, FieldValidationError, PreviewResult, ResourceTarget};
pub use diff::DiffEntry;
