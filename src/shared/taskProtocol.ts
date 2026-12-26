import { Task } from "./task";

export type WebviewRequest =
  | { type: "createTask" }
  | { type: "setCompleted"; id: string; completed: boolean };

export type HostMessage =
  | {
      type: "state";
      tasks: readonly Task[];
      message?: string;
    }
  | { type: "error"; message: string };
