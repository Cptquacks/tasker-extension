import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import * as vscode from "vscode";
import { HostMessage, WebviewRequest } from "../../shared/taskProtocol";
import { CategoryStore } from "./categoryStore";
import { TaskStore } from "./taskStore";

const noWorkspaceMessage =
  "Abre una carpeta de workspace para guardar tus tareas en tasker.tasks.json.";

export class TaskWebviewProvider implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private readonly viewDisposables: vscode.Disposable[] = [];

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly getStore: () => TaskStore | undefined,
    private readonly getCategoryStore: () => CategoryStore | undefined,
  ) {}

  async resolveWebviewView(view: vscode.WebviewView): Promise<void> {
    this.disposeViewListeners();
    this.view = view;
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.extensionUri, "webview-dist"),
      ],
    };
    view.webview.html = await this.getHtml(view.webview);
    this.viewDisposables.push(
      view.webview.onDidReceiveMessage((message: unknown) => {
        void this.handleMessage(message);
      }),
      view.onDidDispose(() => {
        if (this.view === view) {
          this.view = undefined;
          this.disposeViewListeners();
        }
      }),
    );
    await this.refresh();
  }

  async refresh(): Promise<void> {
    const view = this.view;
    if (!view) {
      return;
    }

    const store = this.getStore();
    if (!store) {
      this.postMessage({
        type: "state",
        tasks: [],
        categories: [],
        message: noWorkspaceMessage,
      });
      return;
    }

    try {
      await store.load();
      const categoryStore = this.getCategoryStore();
      if (!categoryStore) {
        this.postMessage({ type: "state", tasks: store.getTasks(), categories: [] });
        return;
      }
      await categoryStore.load();
      if (
        this.view !== view ||
        this.getStore() !== store ||
        this.getCategoryStore() !== categoryStore
      ) {
        return;
      }
      this.postMessage({
        type: "state",
        tasks: store.getTasks(),
        categories: categoryStore.getCategories(),
      });
    } catch (error) {
      this.reportError("No se pudieron cargar las tareas y categorías", error);
    }
  }

  async createTask(): Promise<void> {
    const title = await vscode.window.showInputBox({
      prompt: "Enter a task title",
      placeHolder: "e.g. Prepare the presentation",
      validateInput: (value) =>
        value.trim().length > 0
          ? undefined
          : "Task title cannot be empty.",
    });
    if (title === undefined) {
      return;
    }
    if (!title.trim()) {
      this.reportError("No se pudo crear la tarea", "El título no puede estar vacío.");
      return;
    }

    const store = this.getStore();
    if (!store) {
      this.reportError(
        "No se pudo crear la tarea",
        "Abre una carpeta de workspace antes de crear una tarea.",
      );
      await this.refresh();
      return;
    }

    try {
      const categoryStore = this.getCategoryStore();
      if (!categoryStore) {
        this.reportError(
          "No se pudo crear la tarea",
          "No hay un catálogo de categorías disponible para este workspace.",
        );
        return;
      }
      await categoryStore.load();
      const categories = categoryStore.getCategories();
      let category: string | undefined;
      if (categories.length > 0) {
        const choices: (vscode.QuickPickItem & { value?: string })[] = [
          { label: "No category", value: undefined },
          ...categories.map(({ name }) => ({ label: name, value: name })),
        ];
        const selected = await vscode.window.showQuickPick(choices, {
          title: "Choose a category",
          placeHolder: "Select a category for this task",
          ignoreFocusOut: true,
        });
        if (!selected) {
          return;
        }
        category = selected.value;
      }
      if (
        this.getStore() !== store ||
        this.getCategoryStore() !== categoryStore
      ) {
        return;
      }
      await store.create(title.trim(), category);
      await this.refresh();
    } catch (error) {
      this.reportError("No se pudo crear la tarea", error);
    }
  }

  async createCategory(): Promise<void> {
    const categoryStore = this.getCategoryStore();
    if (!categoryStore) {
      this.reportError(
        "No se pudo crear la categoría",
        "Abre una carpeta de workspace antes de crear una categoría.",
      );
      await this.refresh();
      return;
    }

    const category = await vscode.window.showInputBox({
      title: "Create Category",
      prompt: "Enter a category name",
      placeHolder: "e.g. Work",
      ignoreFocusOut: true,
      validateInput: (value) =>
        value.trim().length > 0
          ? undefined
          : "Category name cannot be empty.",
    });
    if (category === undefined) {
      return;
    }

    try {
      if (this.getCategoryStore() !== categoryStore) {
        return;
      }
      const created = await categoryStore.create(category);
      if (!created) {
        void vscode.window.showInformationMessage(
          `The category "${category.trim()}" already exists.`,
        );
      }
      await this.refresh();
    } catch (error) {
      this.reportError("No se pudo crear la categoría", error);
    }
  }

  dispose(): void {
    this.disposeViewListeners();
    this.view = undefined;
  }

  private async handleMessage(message: unknown): Promise<void> {
    if (!isWebviewRequest(message)) {
      this.reportError(
        "Se recibió una solicitud no válida desde la vista Tasker",
        "El mensaje no coincide con el protocolo esperado.",
      );
      return;
    }

    if (message.type === "createTask") {
      await this.createTask();
      return;
    }
    if (message.type === "createCategory") {
      await this.createCategory();
      return;
    }

    if (message.type === "deleteTask") {
      const store = this.getStore();
      if (!store) {
        this.reportError(
          "No se pudo borrar la tarea",
          "Abre una carpeta de workspace antes de borrar una tarea.",
        );
        await this.refresh();
        return;
      }

      try {
        await store.load();
        if (this.getStore() !== store) {
          throw new Error("El workspace cambió antes de borrar la tarea.");
        }
        if (!store.getTasks().some(({ id }) => id === message.id)) {
          throw new Error("La tarea indicada ya no existe.");
        }
        await store.delete(message.id);
        await this.refresh();
      } catch (error) {
        this.reportError("No se pudo borrar la tarea", error);
      }
      return;
    }

    const store = this.getStore();
    if (!store) {
      this.reportError(
        "No se pudo actualizar la tarea",
        "Abre una carpeta de workspace antes de actualizar tareas.",
      );
      await this.refresh();
      return;
    }

    try {
      await store.load();
      const task = store.getTasks().find(({ id }) => id === message.id);
      if (!task) {
        throw new Error("La tarea indicada ya no existe.");
      }
      await store.setCompleted(message.id, message.completed);
      await this.refresh();
    } catch (error) {
      this.reportError("No se pudo actualizar la tarea", error);
    }
  }

  private async getHtml(webview: vscode.Webview): Promise<string> {
    const nonce = randomBytes(32).toString("base64");
    const outputPath = vscode.Uri.joinPath(
      this.extensionUri,
      "webview-dist",
      "index.html",
    );
    let html = await fs.readFile(outputPath.fsPath, "utf8");

    html = html.replace(
      /\b(src|href)="([^"]+)"/g,
      (_match, attribute: string, assetPath: string) => {
        if (!assetPath.startsWith("./assets/")) {
          throw new Error(`Recurso Webview no permitido: ${assetPath}`);
        }
        const assetUri = webview.asWebviewUri(
          vscode.Uri.joinPath(
            this.extensionUri,
            "webview-dist",
            assetPath.slice(2),
          ),
        );
        return `${attribute}="${escapeAttribute(assetUri.toString())}"`;
      },
    );
    html = html.replace(/<script\b(?![^>]*\bnonce=)/g, `<script nonce="${nonce}"`);
    const csp = [
      "default-src 'none'",
      `img-src ${webview.cspSource} data:`,
      `font-src ${webview.cspSource}`,
      `style-src ${webview.cspSource}`,
      `script-src 'nonce-${nonce}' ${webview.cspSource}`,
    ].join("; ");
    return html.replace(
      /<head>/i,
      `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`,
    );
  }

  private postMessage(message: HostMessage): void {
    if (this.view) {
      void this.view.webview.postMessage(message);
    }
  }

  private reportError(context: string, error: unknown): void {
    const detail = error instanceof Error ? error.message : String(error);
    void vscode.window.showErrorMessage(`${context}: ${detail}`);
    this.postMessage({ type: "error", message: `${context}: ${detail}` });
  }

  private disposeViewListeners(): void {
    for (const disposable of this.viewDisposables.splice(0)) {
      disposable.dispose();
    }
  }
}

function isWebviewRequest(value: unknown): value is WebviewRequest {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const message = value as Record<string, unknown>;
  if (message.type === "createTask") {
    return Object.keys(message).length === 1;
  }
  if (message.type === "createCategory") {
    return Object.keys(message).length === 1;
  }
  if (message.type === "deleteTask") {
    return (
      Object.keys(message).length === 2 &&
      typeof message.id === "string" &&
      message.id.trim().length > 0
    );
  }
  return (
    message.type === "setCompleted" &&
    Object.keys(message).length === 3 &&
    typeof message.id === "string" &&
    message.id.trim().length > 0 &&
    typeof message.completed === "boolean"
  );
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}
