import { useEffect, useState } from "react";
import type { Task } from "../shared/task";
import type { HostMessage, WebviewRequest } from "../shared/taskProtocol";
import { Icon } from "./components/Icon";
import { taskerApi } from "./vscodeApi";
import TaskList from "./components/TaskList";
import Button from "./components/ButtonComponent";

function App() {
    const [tasks, setTasks] = useState<Task[]>([]);
    const [message, setMessage] = useState("Cargando tareas…");
    const [error, setError] = useState<string>();
    const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());

    useEffect(() => {
        const onMessage = (event: MessageEvent<HostMessage>) => {
            const hostMessage = event.data;
            if (hostMessage.type === "state") {
                setTasks([...hostMessage.tasks]);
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

    return (
        <main className="flex flex-col gap-3 h-screen w-full overflow-x-hidden overflow-y-auto bg-(--vscode-sideBar-background) text-(--vscode-foreground)">


            {error && (
                <p className="mb-3 text-sm text-(--vscode-errorForeground)" role="alert">
                    {error}
                </p>
            )}
            {message && <p className="text-sm opacity-80">{message}</p>}
            {tasks.length > 0 ? (
                <TaskList tasks={tasks} onChange={setCompleted} />
            ) : (
                !message && <p className="text-sm opacity-80">No hay tareas. ¡Crea la primera!</p>
            )}

            <header className="flex items-center justify-end *:w-full p-2">
                <Button
                    label="Crear"
                    icon="add"
                    onClick={() => send({ type: "createTask" })}
                />
            </header>
        </main>
    );
}

export default App;