// dsh-workspace-file-export — Host bundle entry.
//
// Downloads run entirely in the Client through remote.workspaceFiles, using
// the same session-scoped file-read path as document preview. No Host HTTP
// route or workspace-registry containment check is needed here; this module
// remains only as the bundle mount point.

export const name = 'workspace-file-export'

export function apply() {}
