/**
 * dsh-workspace-file-export — Client (browser) module.
 *
 * The Download action reads through the same session-scoped workspaceFiles
 * service as the document preview. The Host resolves the session and applies
 * its file-read policy; this plugin adds no workspace-registry containment
 * check of its own. Byte ranges keep large files below the RPC whole-file cap.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { createElement, useEffect, useRef, useState } from 'react'

export const inject = ['slots', 'remote', 'remote.workspaceFiles']

const INITIAL_CHUNK_BYTES = 2 * 1024 * 1024

interface DownloadLinkProps {
  absolutePath: string
  /** Session scope injected by dsh's session slot runtime. */
  sessionId: string
}

interface WorkspaceFileChunk {
  readonly absolutePath: string
  readonly data: Uint8Array
  readonly eof: boolean
}

interface RpcFailure {
  readonly code: string
  readonly message: string
  readonly details?: { readonly limit?: number }
}

type RpcResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: RpcFailure }

interface WorkspaceFilesRemote {
  readBytes(
    sessionId: string,
    path: string,
    options: { readonly range: { readonly offset: number; readonly length: number } },
    signal: AbortSignal,
  ): Promise<RpcResult<WorkspaceFileChunk>>
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function basename(path: string): string {
  return path.split(/[\\/]/).pop() || 'download'
}

async function readAllBytes(
  workspaceFiles: WorkspaceFilesRemote,
  sessionId: string,
  absolutePath: string,
  signal: AbortSignal,
): Promise<{ blob: Blob; filename: string }> {
  const parts: Uint8Array[] = []
  let offset = 0
  let chunkBytes = INITIAL_CHUNK_BYTES
  let resolvedPath = absolutePath

  for (;;) {
    const result = await workspaceFiles.readBytes(
      sessionId,
      absolutePath,
      { range: { offset, length: chunkBytes } },
      signal,
    )

    if (!result.ok) {
      const { code, message, details } = result.error
      // maxBytes is deployment-configurable and not exposed to the client.
      // Adopt the reported cap when available, otherwise halve and retry.
      if (code === 'workspace-file/too-large') {
        const limit = details?.limit
        const next = typeof limit === 'number' && Number.isInteger(limit) && limit > 0 && limit < chunkBytes
          ? limit
          : Math.floor(chunkBytes / 2)
        if (next > 0 && next < chunkBytes) {
          chunkBytes = next
          continue
        }
      }
      throw new Error(`${code}: ${message}`)
    }

    const file = result.value
    resolvedPath = file.absolutePath || resolvedPath
    const bytes = new Uint8Array(file.data)
    if (bytes.byteLength > 0) {
      parts.push(bytes)
      offset += bytes.byteLength
    }

    if (file.eof) break
    if (bytes.byteLength === 0) {
      throw new Error('workspace-file/empty-read: file has more data but returned no bytes')
    }
  }

  return {
    blob: new Blob(parts, { type: 'application/octet-stream' }),
    filename: basename(resolvedPath),
  }
}

function createDownloadLink(workspaceFiles: WorkspaceFilesRemote) {
  return function DownloadLink(props: DownloadLinkProps) {
    const [state, setState] = useState<'idle' | 'downloading' | 'failed'>('idle')
    const [failure, setFailure] = useState<string>()
    const abortRef = useRef<AbortController | null>(null)

    useEffect(() => () => abortRef.current?.abort(), [])

    const downloading = state === 'downloading'

    async function download() {
      if (downloading) return
      const controller = new AbortController()
      abortRef.current = controller
      setState('downloading')
      setFailure(undefined)

      try {
        const { blob, filename } = await readAllBytes(
          workspaceFiles,
          props.sessionId,
          props.absolutePath,
          controller.signal,
        )
        if (controller.signal.aborted) return

        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = filename
        anchor.style.display = 'none'
        document.body.append(anchor)
        anchor.click()
        anchor.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        setState('idle')
      } catch (error) {
        if (controller.signal.aborted) return
        setFailure(errorText(error))
        setState('failed')
      } finally {
        if (abortRef.current === controller) abortRef.current = null
      }
    }

    const label = state === 'downloading'
      ? 'Downloading…'
      : state === 'failed'
        ? 'Retry download'
        : 'Download'

    return createElement('button', {
      type: 'button',
      onClick: download,
      disabled: downloading,
      title: failure ?? 'Download this file',
      'aria-busy': downloading,
      style: {
        padding: 0,
        border: 0,
        background: 'none',
        fontFamily: 'inherit',
        fontSize: '12px',
        color: 'inherit',
        cursor: downloading ? 'wait' : 'pointer',
        opacity: downloading ? 0.6 : 1,
      },
    }, label)
  }
}

export function apply(ctx: ClientContext): void {
  const workspaceFiles = (ctx as unknown as {
    remote: { workspaceFiles: WorkspaceFilesRemote }
  }).remote.workspaceFiles
  const DownloadLink = createDownloadLink(workspaceFiles)

  ctx.slots.inject('sidebar.right.tab.document.actions', () => ctx.slots.register(
    { name: 'sidebar.right.tab.document.actions', id: 'workspace-file-export' },
    DownloadLink,
  ))
}
