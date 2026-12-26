import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import * as path from "path";

export class CategoryStore {
  private categories: string[] = [];
  private loaded = false;
  private queue: Promise<void> = Promise.resolve();
  private readonly filePath: string;

  constructor(workspacePath: string) {
    this.filePath = path.join(workspacePath, "tasker.categories.json");
  }

  getCategories(): readonly string[] {
    return this.categories;
  }

  load(): Promise<void> {
    return this.enqueue(async () => this.loadIfNeeded());
  }

  create(category: string): Promise<boolean> {
    return this.enqueue(async () => {
      await this.loadIfNeeded();
      const normalized = category.trim();
      if (!normalized) {
        throw new Error("El nombre de la categoría no puede estar vacío.");
      }
      if (
        this.categories.some(
          (existing) => existing.toLowerCase() === normalized.toLowerCase(),
        )
      ) {
        return false;
      }

      const nextCategories = [...this.categories, normalized];
      await this.save(nextCategories);
      this.categories = nextCategories;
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
        this.categories = [];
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
    this.categories = validateCategoryFile(parsed, this.filePath);
    this.loaded = true;
  }

  private async save(categories: string[]): Promise<void> {
    const directory = path.dirname(this.filePath);
    await fs.mkdir(directory, { recursive: true });
    const temporaryPath = `${this.filePath}.${randomUUID()}.tmp`;
    const contents = `${JSON.stringify({ version: 1, categories }, null, 2)}\n`;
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

function validateCategoryFile(value: unknown, filePath: string): string[] {
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join(",") !== "categories,version" ||
    value.version !== 1 ||
    !Array.isArray(value.categories) ||
    value.categories.some(
      (category) => typeof category !== "string" || category.trim().length === 0,
    )
  ) {
    throw new Error(
      `Formato inválido en ${filePath}: se esperaba un objeto versionado con una lista "categories" de nombres no vacíos.`,
    );
  }
  return [...value.categories];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}
