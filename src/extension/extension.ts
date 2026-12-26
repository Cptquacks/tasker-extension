import { promises as fs } from "fs";
import * as path from "path";
import * as vscode from "vscode";
import { TaskStore } from "./tasks/taskStore";
import { TaskWebviewProvider } from "./tasks/taskWebviewProvider";

const taskFileName = "tasker.tasks.json";

export function activate(context: vscode.ExtensionContext): void {
  const stores = new Map<string, TaskStore>();
  let store: TaskStore | undefined;

  const updateStore = (): void => {
    const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (workspacePath && !stores.has(workspacePath)) {
      stores.set(workspacePath, new TaskStore(workspacePath));
      void addTaskFileToGitignore(workspacePath).catch((error: unknown) => {
        const detail = error instanceof Error ? error.message : String(error);
        void vscode.window.showErrorMessage(
          `No se pudo actualizar .gitignore para ${taskFileName}: ${detail}`,
        );
      });
    }
    store = workspacePath ? stores.get(workspacePath) : undefined;
    void provider.refresh();
  };

  const provider = new TaskWebviewProvider(context.extensionUri, () => store);
  const viewRegistration = vscode.window.registerWebviewViewProvider(
    "tasker.tasks",
    provider,
    { webviewOptions: { retainContextWhenHidden: true } },
  );
  updateStore();

  const createTask = vscode.commands.registerCommand(
    "tasker-extension.createTask",
    () => provider.createTask(),
  );

  const workspaceListener = vscode.workspace.onDidChangeWorkspaceFolders(() => {
    updateStore();
  });

  context.subscriptions.push(
    createTask,
    workspaceListener,
    viewRegistration,
    provider,
  );
}

export function deactivate(): void {}

async function addTaskFileToGitignore(workspacePath: string): Promise<void> {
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

  if (contents.split(/\r?\n/).some((line) => line.trim() === taskFileName)) {
    return;
  }

  const separator = contents.length > 0 && !contents.endsWith("\n") ? "\n" : "";
  await fs.appendFile(gitignorePath, `${separator}${taskFileName}\n`, "utf8");
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}
