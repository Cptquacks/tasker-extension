import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import * as path from "path";
import { Category, CATEGORY_COLORS } from "../../shared/category";

export class CategoryStore {
  private categories: Category[] = [];
  private loaded = false;
  private queue: Promise<void> = Promise.resolve();
  private readonly filePath: string;

  constructor(workspacePath: string) {
    this.filePath = path.join(workspacePath, "tasker.categories.json");
  }

  getCategories(): readonly Category[] {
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
          (existing) => existing.name.toLowerCase() === normalized.toLowerCase(),
        )
      ) {
        return false;
      }

      const colorCounts = new Map<string, number>();
      for (const existing of this.categories) {
        colorCounts.set(existing.color, (colorCounts.get(existing.color) ?? 0) + 1);
      }
      const color = CATEGORY_COLORS.reduce((leastUsed, candidate) =>
        (colorCounts.get(candidate) ?? 0) < (colorCounts.get(leastUsed) ?? 0)
          ? candidate
          : leastUsed,
      );
      const nextCategories = [...this.categories, { name: normalized, color }];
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
    if (isRecord(parsed) && parsed.version === 1) {
      await this.save(this.categories);
    }
    this.loaded = true;
  }

  private async save(categories: Category[]): Promise<void> {
    const directory = path.dirname(this.filePath);
    await fs.mkdir(directory, { recursive: true });
    const temporaryPath = `${this.filePath}.${randomUUID()}.tmp`;
    const contents = `${JSON.stringify({ version: 2, categories }, null, 2)}\n`;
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

function validateCategoryFile(value: unknown, filePath: string): Category[] {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, ["categories", "version"]) ||
    !Array.isArray(value.categories)
  ) {
    throw new Error(
      `Formato inválido en ${filePath}: se esperaba un objeto versionado con una lista "categories".`,
    );
  }

  if (
    value.version === 1 &&
    value.categories.every(isNonEmptyString)
  ) {
    return value.categories.map((name, index) => ({
      name,
      color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
    }));
  }

  if (value.version === 2 && value.categories.every(isCategory)) {
    return value.categories;
  }

  throw new Error(
    `Formato inválido en ${filePath}: las categorías deben tener nombre y color válidos.`,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isCategory(value: unknown): value is Category {
  return (
    isRecord(value) &&
    hasExactKeys(value, ["name", "color"]) &&
    isNonEmptyString(value.name) &&
    typeof value.color === "string" &&
    isCategoryColor(value.color)
  );
}

function hasExactKeys(
  value: Record<string, unknown>,
  expectedKeys: string[],
): boolean {
  const actualKeys = Object.keys(value).sort();
  const expected = [...expectedKeys].sort();
  return (
    actualKeys.length === expected.length &&
    actualKeys.every((key, index) => key === expected[index])
  );
}

function isCategoryColor(value: string): boolean {
  return CATEGORY_COLORS.some((color) => color === value);
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}
