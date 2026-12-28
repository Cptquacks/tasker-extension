import { TextDecoder } from "util";
import * as vscode from "vscode";
import { CategoryStore } from "./categoryStore";
import { parseTaskMarkers, TaskMarker } from "./taskMarkerParser";
import { TaskStore } from "./taskStore";

interface WorkspaceStores {
  root: vscode.Uri;
  taskStore: TaskStore;
  categoryStore: CategoryStore;
  refresh: () => Promise<void>;
}

interface CachedFileMarkers {
  mtime: number;
  size: number;
  open: TaskMarker[];
  done: TaskMarker[];
}

const excludedDirectories = new Set([".git", "node_modules"]);
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
const utf16leDecoder = new TextDecoder("utf-16le", { fatal: true });
const utf16beDecoder = new TextDecoder("utf-16be", { fatal: true });

export class TaskMarkerScanner implements vscode.Disposable {
  private readonly cache = new Map<string, CachedFileMarkers>();
  private watcher: vscode.FileSystemWatcher | undefined;
  private watcherDisposables: vscode.Disposable[] = [];
  private watchedRoot: string | undefined;
  private interval: ReturnType<typeof setInterval> | undefined;
  private scanInProgress = false;
  private scanRequested = false;
  private lastError: string | undefined;
  private disposed = false;

  constructor(
    private readonly getWorkspaceStores: () => WorkspaceStores | undefined,
    private readonly reportError: (message: string) => void,
  ) {}

  start(): void {
    if (this.interval || this.disposed) {
      return;
    }
    void this.scanNow();
    this.interval = setInterval(() => void this.scanNow(), 1000);
  }

  scanNow(): Promise<void> {
    if (this.disposed) {
      return Promise.resolve();
    }
    if (this.scanInProgress) {
      this.scanRequested = true;
      return Promise.resolve();
    }

    this.scanInProgress = true;
    return this.scan().catch((error: unknown) => {
      if (this.disposed) {
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      if (message !== this.lastError) {
        this.lastError = message;
        this.reportError(`No se pudieron buscar marcadores de tareas: ${message}`);
      }
    }).finally(() => {
      this.scanInProgress = false;
      if (this.scanRequested && !this.disposed) {
        this.scanRequested = false;
        void this.scanNow();
      }
    });
  }

  dispose(): void {
    this.disposed = true;
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = undefined;
    }
    this.disposeWatcher();
    this.cache.clear();
  }

  private async scan(): Promise<void> {
    const workspace = this.getWorkspaceStores();
    if (!workspace) {
      this.setWatcher(undefined);
      this.cache.clear();
      this.lastError = undefined;
      return;
    }

    this.setWatcher(workspace.root);
    const files = await vscode.workspace.findFiles(
      new vscode.RelativePattern(workspace.root, "**/*"),
      "**/{.git,node_modules}/**",
    );
    const presentFiles = new Set<string>();
    const open: TaskMarker[] = [];
    const done: TaskMarker[] = [];

    for (const file of files) {
      if (isExcludedFile(workspace.root, file)) {
        continue;
      }
      const key = file.toString();

      let stat: vscode.FileStat;
      try {
        stat = await vscode.workspace.fs.stat(file);
      } catch (error) {
        if (isFileNotFound(error)) {
          continue;
        }
        throw error;
      }
      presentFiles.add(key);

      let markers = this.cache.get(key);
      if (!markers || markers.mtime !== stat.mtime || markers.size !== stat.size) {
        try {
          const bytes = await vscode.workspace.fs.readFile(file);
          markers = parseFile(bytes, stat);
        } catch (error) {
          if (isFileNotFound(error)) {
            presentFiles.delete(key);
            continue;
          }
          throw error;
        }
        this.cache.set(key, markers);
      }
      open.push(...markers.open);
      done.push(...markers.done);
    }

    for (const key of this.cache.keys()) {
      if (!presentFiles.has(key)) {
        this.cache.delete(key);
      }
    }

    if (!this.isCurrentWorkspace(workspace)) {
      return;
    }

    let categoriesChanged = false;
    for (const category of uniqueCategories([...open, ...done])) {
      if (!this.isCurrentWorkspace(workspace)) {
        return;
      }
      categoriesChanged =
        (await workspace.categoryStore.create(category)) || categoriesChanged;
    }

    if (!this.isCurrentWorkspace(workspace)) {
      return;
    }
    const tasksChanged = await workspace.taskStore.syncTaskMarkers(open, done);
    if (tasksChanged || categoriesChanged) {
      await workspace.refresh();
    }
    this.lastError = undefined;
  }

  private isCurrentWorkspace(workspace: WorkspaceStores): boolean {
    if (this.disposed) {
      return false;
    }
    const current = this.getWorkspaceStores();
    return (
      current?.root.toString() === workspace.root.toString() &&
      current?.taskStore === workspace.taskStore &&
      current?.categoryStore === workspace.categoryStore
    );
  }

  private setWatcher(root: vscode.Uri | undefined): void {
    const rootKey = root?.toString();
    if (rootKey === this.watchedRoot) {
      return;
    }

    this.disposeWatcher();
    this.cache.clear();
    this.watchedRoot = rootKey;
    if (!root) {
      return;
    }

    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(root, "**/*"),
      false,
      false,
      false,
    );
    const invalidate = (uri: vscode.Uri): void => {
      this.cache.delete(uri.toString());
    };
    this.watcherDisposables = [
      watcher.onDidCreate(invalidate),
      watcher.onDidChange(invalidate),
      watcher.onDidDelete(invalidate),
    ];
    this.watcher = watcher;
  }

  private disposeWatcher(): void {
    for (const disposable of this.watcherDisposables.splice(0)) {
      disposable.dispose();
    }
    this.watcher?.dispose();
    this.watcher = undefined;
    this.watchedRoot = undefined;
  }
}

function parseFile(bytes: Uint8Array, stat: vscode.FileStat): CachedFileMarkers {
  let text: string;
  try {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      text = utf16leDecoder.decode(bytes.subarray(2));
    } else if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      text = utf16beDecoder.decode(bytes.subarray(2));
    } else {
      if (bytes.includes(0)) {
        return { mtime: stat.mtime, size: stat.size, open: [], done: [] };
      }
      text = utf8Decoder.decode(bytes);
    }
  } catch {
    return { mtime: stat.mtime, size: stat.size, open: [], done: [] };
  }
  const markers = parseTaskMarkers(text);
  return {
    mtime: stat.mtime,
    size: stat.size,
    open: markers.open,
    done: markers.done,
  };
}

function uniqueCategories(markers: readonly TaskMarker[]): string[] {
  const categories = new Map<string, string>();
  for (const marker of markers) {
    const category = marker.category?.trim();
    if (category) {
      const normalized = category.toLowerCase();
      if (!categories.has(normalized)) {
        categories.set(normalized, category);
      }
    }
  }
  return [...categories.values()];
}

function isExcludedFile(root: vscode.Uri, file: vscode.Uri): boolean {
  const rootPath = root.path.endsWith("/") ? root.path : `${root.path}/`;
  if (!file.path.startsWith(rootPath)) {
    return true;
  }
  return file.path
    .slice(rootPath.length)
    .split("/")
    .some((segment) => excludedDirectories.has(segment));
}

function isFileNotFound(error: unknown): boolean {
  if (error instanceof vscode.FileSystemError) {
    return error.code === "FileNotFound";
  }
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "FileNotFound")
  );
}
