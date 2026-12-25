import * as vscode from "vscode";

export function activate(context: vscode.ExtensionContext): void {
  const helloWorld = vscode.commands.registerCommand(
    "tasker-extension.helloWorld",
    () => {
      void vscode.window.showInformationMessage("Hello from Tasker Extension!");
    }
  );

  context.subscriptions.push(helloWorld);
}

export function deactivate(): void {}
