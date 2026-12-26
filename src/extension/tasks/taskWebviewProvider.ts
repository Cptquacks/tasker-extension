import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import * as vscode from "vscode";
import { HostMessage, WebviewRequest } from "../../shared/taskProtocol";
import { TaskStore } from "./taskStore";

const noWorkspaceMessage =
  "Abre una carpeta de workspace para guardar tus tareas en tasker.tasks.json.";

export class TaskWebviewProvider implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private readonly viewDisposables: vscode.Disposable[] = [];

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly getStore: () => TaskStore | undefined,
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
        message: noWorkspaceMessage,
      });
      return;
    }

    try {
      await store.load();
      if (this.view !== view || this.getStore() !== store) {
        return;
      }
      this.postMessage({ type: "state", tasks: store.getTasks() });
    } catch (error) {
      this.reportError("No se pudieron cargar las tareas", error);
    }
  }

  async createTask(): Promise<void> {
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
      await store.create(title.trim());
      await this.refresh();
    } catch (error) {
      this.reportError("No se pudo crear la tarea", error);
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
