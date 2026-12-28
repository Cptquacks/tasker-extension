import { Task } from "./task";
import { Category } from "./category";

export type WebviewRequest =
  | { type: "createTask" }
  | { type: "createCategory" }
  | { type: "deleteTask"; id: string }
  | { type: "setCompleted"; id: string; completed: boolean };

export type HostMessage =
  | {
      type: "state";
      tasks: readonly Task[];
      categories: readonly Category[];
      message?: string;
    }
  | { type: "error"; message: string };
