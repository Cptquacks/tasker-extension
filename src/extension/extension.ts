import { promises as fs } from "fs";
import * as path from "path";
import * as vscode from "vscode";
import { CategoryStore } from "./tasks/categoryStore";
import { TaskStore } from "./tasks/taskStore";
import { TaskMarkerScanner } from "./tasks/taskMarkerScanner";
import { TaskWebviewProvider } from "./tasks/taskWebviewProvider";

const workspaceDataFiles = ["tasker.tasks.json", "tasker.categories.json"];

export function activate(context: vscode.ExtensionContext): void {
  const stores = new Map<string, TaskStore>();
  const categoryStores = new Map<string, CategoryStore>();
  let store: TaskStore | undefined;
  let categoryStore: CategoryStore | undefined;
  let markerScanner: TaskMarkerScanner | undefined;

  const updateStore = (): void => {
    const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (workspacePath && !stores.has(workspacePath)) {
      stores.set(workspacePath, new TaskStore(workspacePath));
      categoryStores.set(workspacePath, new CategoryStore(workspacePath));
      void ensureGitignoreEntries(workspacePath, workspaceDataFiles).catch((error: unknown) => {
        const detail = error instanceof Error ? error.message : String(error);
        void vscode.window.showErrorMessage(
          `No se pudo actualizar .gitignore para los archivos de Tasker: ${detail}`,
        );
      });
    }
    store = workspacePath ? stores.get(workspacePath) : undefined;
    categoryStore = workspacePath ? categoryStores.get(workspacePath) : undefined;
    void provider.refresh();
    void markerScanner?.scanNow();
  };

  const provider = new TaskWebviewProvider(
    context.extensionUri,
    () => store,
    () => categoryStore,
  );
  const viewRegistration = vscode.window.registerWebviewViewProvider(
    "tasker.tasks",
    provider,
    { webviewOptions: { retainContextWhenHidden: true } },
  );
  updateStore();
  markerScanner = new TaskMarkerScanner(
    () => {
      const root = vscode.workspace.workspaceFolders?.[0]?.uri;
      if (!root || !store || !categoryStore) {
        return undefined;
      }
      return {
        root,
        taskStore: store,
        categoryStore,
        refresh: () => provider.refresh(),
      };
    },
    (message) => void vscode.window.showErrorMessage(message),
  );
  markerScanner.start();

  const createTask = vscode.commands.registerCommand(
    "tasker-extension.createTask",
    () => provider.createTask(),
  );

  const createCategory = vscode.commands.registerCommand(
    "tasker-extension.createCategory",
    () => provider.createCategory(),
  );

  const workspaceListener = vscode.workspace.onDidChangeWorkspaceFolders(() => {
    updateStore();
  });

  context.subscriptions.push(
    createTask,
    createCategory,
    workspaceListener,
    viewRegistration,
    provider,
    markerScanner,
  );
}

export function deactivate(): void {}

async function ensureGitignoreEntries(
  workspacePath: string,
  entries: readonly string[],
): Promise<void> {
  const gitignorePath = path.join(workspacePath, ".gitignore");
  let contents: string;
  try {
    contents = await fs.readFile(gitignorePath, "utf8");
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      return;
    }
    throw error;
  }

  const existing = new Set(contents.split(/\r?\n/).map((line) => line.trim()));
  const missing = entries.filter((entry) => !existing.has(entry));
  if (missing.length === 0) {
    return;
  }

  const separator = contents.length > 0 && !contents.endsWith("\n") ? "\n" : "";
  await fs.appendFile(gitignorePath, `${separator}${missing.join("\n")}\n`, "utf8");
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}
