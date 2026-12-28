import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import * as path from "path";
import { Task } from "../../shared/task";
import { TaskMarker } from "./taskMarkerParser";

export class TaskStore {
  private tasks: Task[] = [];
  private loaded = false;
  private queue: Promise<void> = Promise.resolve();
  private readonly filePath: string;

  constructor(private readonly workspacePath: string) {
    this.filePath = path.join(workspacePath, "tasker.tasks.json");
  }

  getTasks(): readonly Task[] {
    return this.tasks;
  }

  load(): Promise<void> {
    return this.enqueue(async () => this.loadIfNeeded());
  }

  create(title: string, category?: string): Promise<void> {
    return this.enqueue(async () => {
      await this.loadIfNeeded();
      const ids = new Set(this.tasks.map((task) => task.id));
      let id = randomUUID();
      while (ids.has(id)) {
        id = randomUUID();
      }
      const nextTasks = [
        ...this.tasks,
        { id, title, ...(category ? { category } : {}), completed: false },
      ];
      await this.save(nextTasks);
      this.tasks = nextTasks;
    });
  }

  setCompleted(id: string, completed: boolean): Promise<void> {
    return this.enqueue(async () => {
      await this.loadIfNeeded();
      const taskIndex = this.tasks.findIndex((task) => task.id === id);
      if (taskIndex < 0 || this.tasks[taskIndex].completed === completed) {
        return;
      }

      const nextTasks = this.tasks.map((task) =>
        task.id === id ? { ...task, completed } : task,
      );
      await this.save(nextTasks);
      this.tasks = nextTasks;
    });
  }

  delete(id: string): Promise<void> {
    return this.enqueue(async () => {
      await this.loadIfNeeded();
      const taskIndex = this.tasks.findIndex((task) => task.id === id);
      if (taskIndex < 0) {
        return;
      }

      const nextTasks = this.tasks.filter((task) => task.id !== id);
      await this.save(nextTasks);
      this.tasks = nextTasks;
    });
  }

  syncTaskMarkers(
    openMarkers: readonly TaskMarker[],
    doneMarkers: readonly TaskMarker[],
  ): Promise<boolean> {
    return this.enqueue(async () => {
      await this.loadIfNeeded();
      const doneIdentities = new Set(
        doneMarkers.map((marker) => markerIdentity(marker)),
      );
      const nextTasks = this.tasks.filter(
        (task) => !doneIdentities.has(taskIdentity(task)),
      );
      let changed = nextTasks.length !== this.tasks.length;
      const existingIdentities = new Set(nextTasks.map(taskIdentity));
      const ids = new Set(nextTasks.map((task) => task.id));

      for (const marker of openMarkers) {
        const normalized = normalizeMarker(marker);
        if (!normalized || doneIdentities.has(markerIdentity(normalized))) {
          continue;
        }
        const identity = markerIdentity(normalized);
        if (existingIdentities.has(identity)) {
          continue;
        }

        let id = randomUUID();
        while (ids.has(id)) {
          id = randomUUID();
        }
        ids.add(id);
        existingIdentities.add(identity);
        nextTasks.push({
          id,
          title: normalized.title,
          ...(normalized.category ? { category: normalized.category } : {}),
          completed: false,
        });
        changed = true;
      }

      if (!changed) {
        return false;
      }
      await this.save(nextTasks);
      this.tasks = nextTasks;
      return true;
    });
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private async loadIfNeeded(): Promise<void> {
    if (this.loaded) {
      return;
    }

    let contents: string;
    try {
      contents = await fs.readFile(this.filePath, "utf8");
    } catch (error) {
      if (isNodeError(error) && error.code === "ENOENT") {
        this.tasks = [];
        this.loaded = true;
        return;
      }
      throw error;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(contents);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(
        `El archivo ${this.filePath} contiene JSON inválido: ${reason}`,
      );
    }

    this.tasks = validateTaskFile(parsed, this.filePath);
    this.loaded = true;
  }

  private async save(tasks: Task[]): Promise<void> {
    const directory = path.dirname(this.filePath);
    await fs.mkdir(directory, { recursive: true });

    const temporaryPath = `${this.filePath}.${randomUUID()}.tmp`;
    const contents = `${JSON.stringify({ version: 1, tasks }, null, 2)}\n`;
    try {
      await fs.writeFile(temporaryPath, contents, "utf8");
      await fs.rename(temporaryPath, this.filePath);
    } catch (error) {
      try {
        await fs.unlink(temporaryPath);
      } catch (cleanupError) {
        if (!isNodeError(cleanupError) || cleanupError.code !== "ENOENT") {
          throw new AggregateError(
            [error, cleanupError],
            `No se pudo guardar ${this.filePath} ni limpiar el archivo temporal.`,
          );
        }
      }
      throw error;
    }
  }
}

function normalizeMarker(marker: TaskMarker): TaskMarker | undefined {
  const title = marker.title.trim();
  const category = marker.category?.trim() || undefined;
  return title ? { title, ...(category ? { category } : {}) } : undefined;
}

function markerIdentity(marker: TaskMarker): string {
  const normalized = normalizeMarker(marker);
  return JSON.stringify([
    normalized?.category,
    normalized?.title ?? "",
  ]);
}

function taskIdentity(task: Task): string {
  return JSON.stringify([
    task.category?.trim() || undefined,
    task.title.trim(),
  ]);
}

function validateTaskFile(value: unknown, filePath: string): Task[] {
  if (!isRecord(value) || !hasExactKeys(value, ["version", "tasks"])) {
    throw new Error(
      `Formato inválido en ${filePath}: se esperaba un objeto con solo "version" y "tasks".`,
    );
  }
  if (value.version !== 1 || !Array.isArray(value.tasks)) {
    throw new Error(
      `Formato inválido en ${filePath}: "version" debe ser 1 y "tasks" debe ser una lista.`,
    );
  }

  const ids = new Set<string>();
  const tasks: Task[] = [];
  for (const [index, task] of value.tasks.entries()) {
    if (
      !isRecord(task) ||
      !hasRequiredAndAllowedKeys(
        task,
        ["id", "title", "completed"],
        ["id", "title", "completed", "category"],
      ) ||
      typeof task.id !== "string" ||
      task.id.trim().length === 0 ||
      typeof task.title !== "string" ||
      task.title.trim().length === 0 ||
      typeof task.completed !== "boolean" ||
      (task.category !== undefined && typeof task.category !== "string")
    ) {
      throw new Error(
        `Formato inválido en ${filePath}: la tarea ${index + 1} debe tener id y título no vacíos, completed booleano y category opcional de tipo string.`,
      );
    }
    if (ids.has(task.id)) {
      throw new Error(
        `Formato inválido en ${filePath}: el id "${task.id}" está duplicado.`,
      );
    }

    ids.add(task.id);
    tasks.push({
      id: task.id,
      title: task.title,
      ...(typeof task.category === "string" ? { category: task.category } : {}),
      completed: task.completed,
    });
  }
  return tasks;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(
  value: Record<string, unknown>,
  expectedKeys: string[],
): boolean {
  const actualKeys = Object.keys(value).sort();
  const sortedExpectedKeys = [...expectedKeys].sort();
  return (
    actualKeys.length === sortedExpectedKeys.length &&
    actualKeys.every((key, index) => key === sortedExpectedKeys[index])
  );
}

function hasRequiredAndAllowedKeys(
  value: Record<string, unknown>,
  requiredKeys: string[],
  allowedKeys: string[],
): boolean {
  const actualKeys = Object.keys(value);
  return (
    requiredKeys.every((key) => actualKeys.includes(key)) &&
    actualKeys.every((key) => allowedKeys.includes(key))
  );
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}
