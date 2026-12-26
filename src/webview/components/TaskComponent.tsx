import { Task } from "../../shared/task";

interface TaskComponentProps {
    task: Task;
    onChange: (id: string, completed: boolean) => void;
}

function TaskComponent({ task, onChange }: TaskComponentProps) {
    return (
        <li
            className="
            flex flex-row 
            items-center
            gap-3 px-2

            hover:bg-(--vscode-list-hoverBackground)
            rounded-md
            "
        >
            <input
                type="checkbox"
                checked={task.completed}
                size={24}
                onChange={(event) => onChange(task.id, event.target.checked)}
            />
            <div>
                <p>
                    {task.title}
                </p>
            </div>
        </li>
    );
}
export default TaskComponent;