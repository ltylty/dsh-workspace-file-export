window.__ModuleLoader__.load({ id: "dsh-workspace-file-export", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
let react = require("react");

// src/client/index.tsx
const inject = [
	"slots",
	"remote",
	"remote.workspaceFiles"
];
const INITIAL_CHUNK_BYTES = 2097152;
function errorText(error) {
	return error instanceof Error ? error.message : String(error);
}
function basename(path) {
	return path.split(/[\\/]/).pop() || "download";
}
async function readAllBytes(workspaceFiles, sessionId, absolutePath, signal) {
	const parts = [];
	let offset = 0;
	let chunkBytes = INITIAL_CHUNK_BYTES;
	let resolvedPath = absolutePath;
	for (;;) {
		const result = await workspaceFiles.readBytes(sessionId, absolutePath, { range: {
			offset,
			length: chunkBytes
		} }, signal);
		if (!result.ok) {
			const { code, message, details } = result.error;
			if (code === "workspace-file/too-large") {
				const limit = details?.limit;
				const next = typeof limit === "number" && Number.isInteger(limit) && limit > 0 && limit < chunkBytes ? limit : Math.floor(chunkBytes / 2);
				if (next > 0 && next < chunkBytes) {
					chunkBytes = next;
					continue;
				}
			}
			throw new Error(`${code}: ${message}`);
		}
		const file = result.value;
		resolvedPath = file.absolutePath || resolvedPath;
		const bytes = new Uint8Array(file.data);
		if (bytes.byteLength > 0) {
			parts.push(bytes);
			offset += bytes.byteLength;
		}
		if (file.eof) break;
		if (bytes.byteLength === 0) throw new Error("workspace-file/empty-read: file has more data but returned no bytes");
	}
	return {
		blob: new Blob(parts, { type: "application/octet-stream" }),
		filename: basename(resolvedPath)
	};
}
function createDownloadLink(workspaceFiles) {
	return function DownloadLink(props) {
		const [state, setState] = (0, react.useState)("idle");
		const [failure, setFailure] = (0, react.useState)();
		const abortRef = (0, react.useRef)(null);
		(0, react.useEffect)(() => () => abortRef.current?.abort(), []);
		const downloading = state === "downloading";
		async function download() {
			if (downloading) return;
			const controller = new AbortController();
			abortRef.current = controller;
			setState("downloading");
			setFailure(void 0);
			try {
				const { blob, filename } = await readAllBytes(workspaceFiles, props.sessionId, props.absolutePath, controller.signal);
				if (controller.signal.aborted) return;
				const url = URL.createObjectURL(blob);
				const anchor = document.createElement("a");
				anchor.href = url;
				anchor.download = filename;
				anchor.style.display = "none";
				document.body.append(anchor);
				anchor.click();
				anchor.remove();
				window.setTimeout(() => URL.revokeObjectURL(url), 1e3);
				setState("idle");
			} catch (error) {
				if (controller.signal.aborted) return;
				setFailure(errorText(error));
				setState("failed");
			} finally {
				if (abortRef.current === controller) abortRef.current = null;
			}
		}
		return (0, react.createElement)("button", {
			type: "button",
			onClick: download,
			disabled: downloading,
			title: failure ?? "Download this file",
			"aria-busy": downloading,
			style: {
				padding: 0,
				border: 0,
				background: "none",
				fontFamily: "inherit",
				fontSize: "12px",
				color: "inherit",
				cursor: downloading ? "wait" : "pointer",
				opacity: downloading ? .6 : 1
			}
		}, state === "downloading" ? "Downloading…" : state === "failed" ? "Retry download" : "Download");
	};
}
function apply(ctx) {
	const workspaceFiles = ctx.remote.workspaceFiles;
	const DownloadLink = createDownloadLink(workspaceFiles);
	ctx.slots.inject("sidebar.right.tab.document.actions", () => ctx.slots.register({
		name: "sidebar.right.tab.document.actions",
		id: "workspace-file-export"
	}, DownloadLink));
}

exports.apply = apply;
exports.inject = inject;
return module.exports; } });