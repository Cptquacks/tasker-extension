import * as vscode from "vscode";
import { TaskStore } from "./tasks/taskStore";
import { TaskTreeProvider } from "./tasks/taskTreeProvider";

function showError(context: string, error: unknown): void {
  const detail = error instanceof Error ? error.message : String(error);
  void vscode.window.showErrorMessage(`${context}: ${detail}`);
}

export function activate(context: vscode.ExtensionContext): void {
  const stores = new Map<string, TaskStore>();
  let store: TaskStore | undefined;
  let storePath: string | undefined;

  const updateStore = (): void => {
    const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (workspacePath && !stores.has(workspacePath)) {
      stores.set(workspacePath, new TaskStore(workspacePath));
    }
    store = workspacePath ? stores.get(workspacePath) : undefined;
    storePath = workspacePath;
    treeView.message = workspacePath
      ? undefined
      : "Abre un proyecto para guardar tus tareas en 'tasker.tasks.json'";
    provider.refresh();
  };

  const provider = new TaskTreeProvider(() => store);
  const treeView = vscode.window.createTreeView("tasker.tasks", {
    treeDataProvider: provider,
  });
  updateStore();

  const createTask = vscode.commands.registerCommand(
    "tasker-extension.createTask",
    async () => {
      const title = await vscode.window.showInputBox({
        prompt: "Título de la tarea",
        placeHolder: "Ej. Preparar la presentación",
        validateInput: (value) =>
          value.trim().length > 0
            ? undefined
            : "El título no puede estar vacío.",
      });
      if (title === undefined) {
        return;
      }
      if (!title.trim()) {
        void vscode.window.showErrorMessage("El título no puede estar vacío.");
        return;
      }

      const activeWorkspacePath =
        vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      if (!activeWorkspacePath) {
        void vscode.window.showErrorMessage(
          "Abre una carpeta de workspace antes de crear una tarea.",
        );
        return;
      }
      if (activeWorkspacePath !== storePath) {
        updateStore();
      }
      if (!store) {
        void vscode.window.showErrorMessage(
          "No hay una carpeta disponible para guardar las tareas.",
        );
        return;
      }

      try {
        await store.create(title.trim());
        provider.refresh();
      } catch (error) {
        showError("No se pudo crear la tarea", error);
      }
    },
  );

  const checkboxListener = treeView.onDidChangeCheckboxState(
    async ({ items }) => {
      if (!store) {
        void vscode.window.showErrorMessage(
          "Abre una carpeta de workspace para actualizar tareas.",
        );
        return;
      }
      const currentStore = store;
      try {
        for (const [task, state] of items) {
          await currentStore.setCompleted(
            task.id,
            state === vscode.TreeItemCheckboxState.Checked,
          );
        }
        provider.refresh();
      } catch (error) {
        provider.refresh();
        showError("No se pudo actualizar el estado de la tarea", error);
      }
    },
  );

  const workspaceListener = vscode.workspace.onDidChangeWorkspaceFolders(() => {
    updateStore();
  });

  context.subscriptions.push(
    createTask,
    checkboxListener,
    workspaceListener,
    treeView,
    provider,
  );
}

export function deactivate(): void {}
