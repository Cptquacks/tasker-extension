<p align="center">
  <img src="media/tasker-icon.png" alt="Tasker icon" width="128" height="128">
</p>

# Tasker

Organize workspace tasks in a dedicated Visual Studio Code view. Create tasks, group them into colored categories, and let Tasker discover task markers in your project files.

## Features

- Create tasks from the Tasker view or the Command Palette.
- Assign an optional category when creating a task.
- Create categories with automatically assigned colors.
- Mark tasks complete or delete them from the task list.
- Group categorized tasks under their category; uncategorized tasks appear under **Other**.
- Discover tasks from `task:` and `done:task:` markers in workspace files.
- Store task and category data as JSON in the workspace.

## Getting started

1. Open a workspace folder in VS Code.
2. Select the **Tasker** icon in the Activity Bar.
3. Use **Create task** to add a task. If categories exist, choose one or select **No category**.
4. Use **New category** at the bottom of the list to create a category.
5. Check a task to mark it complete, or use its trash button to delete it.

You can also run **Tasker: Create Task** or **Tasker: Create Category** from the Command Palette.

## Task markers

Tasker scans text files in the first workspace folder for task markers. It checks the workspace once per second and watches for file changes. The `.git` and `node_modules` directories and files that cannot be decoded as text are skipped.

Use these formats:

```text
task: Fix login
task: Work: Fix login
done:task: Fix login
done:task: Work: Fix login
```

The first two formats add an open task; the second field is an optional category. The `done:task:` forms remove a matching task by title and category. If both open and done markers for the same task are present, the done marker takes precedence.

Removing an open marker does not delete its task. Deleting a task in the Tasker view also does not remove its marker, so the next scan can add it again. Replace the marker with `done:task:` to remove the task through the marker workflow.

## Workspace data

Tasker stores its data in the workspace root:

- `tasker.tasks.json` stores task titles, categories, completion state, and IDs.
- `tasker.categories.json` stores category names and their assigned colors.

If a `.gitignore` already exists, Tasker adds these data files to it. Tasker does not create a `.gitignore` file. In a multi-root workspace, Tasker uses the first workspace folder.

## Requirements and development

- Visual Studio Code 1.85.0 or later.
- Node.js 20.19 or later, or 22.12 or later, to run the Vite build tooling.

To develop the extension:

1. Run `npm install --verbose --prefer-offline`.
2. Open the project folder in VS Code.
3. Press **F5** to compile the extension and launch an Extension Development Host.

Run `npm run compile` to type-check and build the extension and React webview. During development, `npm run watch` watches the extension TypeScript, and `npm run watch:webview` watches the webview build.

The webview uses React, Tailwind CSS, and Codicons. Its assets are bundled locally; no CDN is required.

## License

The extension is distributed under the MIT License. The Activity Bar and Marketplace icon is based on the Tabler Icons `list-check` icon; see [media/THIRD-PARTY-NOTICES.txt](media/THIRD-PARTY-NOTICES.txt).
