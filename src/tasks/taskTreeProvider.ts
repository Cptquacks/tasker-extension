import * as vscode from "vscode";
import { Task } from "./task";
import { TaskStore } from "./taskStore";

export class TaskTreeProvider implements vscode.TreeDataProvider<Task> {
  private readonly changeEmitter = new vscode.EventEmitter<
    Task | undefined | void
  >();
  readonly onDidChangeTreeData = this.changeEmitter.event;

  constructor(private readonly getStore: () => TaskStore | undefined) {}

  refresh(): void {
    this.changeEmitter.fire();
  }

  async getChildren(): Promise<Task[]> {
    const store = this.getStore();
    if (!store) {
      return [];
    }

    try {
      await store.load();
      return [...store.getTasks()];
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      void vscode.window.showErrorMessage(
        `No se pudieron cargar las tareas: ${detail}`
      );
      return [];
    }
  }

  getTreeItem(task: Task): vscode.TreeItem {
    const item = new vscode.TreeItem(task.title);
    item.id = task.id;
    item.checkboxState = task.completed
      ? vscode.TreeItemCheckboxState.Checked
      : vscode.TreeItemCheckboxState.Unchecked;
    return item;
  }

  dispose(): void {
    this.changeEmitter.dispose();
  }
}
