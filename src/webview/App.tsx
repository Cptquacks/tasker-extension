import { useEffect, useState } from "react";
import type { Task } from "../shared/task";
import type { HostMessage, WebviewRequest } from "../shared/taskProtocol";
import { taskerApi } from "./vscodeApi";
import TaskList from "./components/TaskList";
import Button from "./components/ButtonComponent";

function App() {
    const [tasks, setTasks] = useState<Task[]>([]);
    const [categories, setCategories] = useState<string[]>([]);
    const [message, setMessage] = useState("Cargando tareas…");
    const [error, setError] = useState<string>();
    const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());

    useEffect(() => {
        const onMessage = (event: MessageEvent<HostMessage>) => {
            const hostMessage = event.data;
            if (hostMessage.type === "state") {
                setTasks([...hostMessage.tasks]);
                setCategories([...hostMessage.categories]);
                setMessage(hostMessage.message ?? "");
                setError(undefined);
                setPendingIds(new Set());
            } else if (hostMessage.type === "error") {
                setError(hostMessage.message);
                setPendingIds(new Set());
            }
        };
        window.addEventListener("message", onMessage);
        return () => window.removeEventListener("message", onMessage);
    }, []);

    const send = (request: WebviewRequest): void => {
        taskerApi.postMessage(request);
    };

    const setCompleted = (id: string, completed: boolean): void => {
        setPendingIds((current) => new Set(current).add(id));
        send({ type: "setCompleted", id, completed });
    };

    const deleteTask = (id: string): void => {
        send({ type: "deleteTask", id });
    };

    return (
        <main className="flex flex-col gap-3 h-screen w-full overflow-x-hidden overflow-y-auto bg-(--vscode-sideBar-background) text-(--vscode-foreground)">


            {error && (
                <p className="mb-3 text-sm text-(--vscode-errorForeground)" role="alert">
                    {error}
                </p>
            )}
            {message && <p className="text-sm opacity-80">{message}</p>}
            {!message && tasks.length === 0 && categories.length === 0 && (
                <p className="text-sm opacity-80">No tasks yet. Create the first one!</p>
            )}
            <TaskList
                tasks={tasks}
                categories={categories}
                onChange={setCompleted}
                onDelete={deleteTask}
                onCreateCategory={() => send({ type: "createCategory" })}
            />

            <header className="flex items-center justify-end gap-2 p-2 *:w-full">
                <Button
                    label="Create task"
                    icon="add"
                    onClick={() => send({ type: "createTask" })}
                />
            </header>
        </main>
    );
}

export default App;