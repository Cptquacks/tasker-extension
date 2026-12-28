import { Task } from "../../shared/task";
import { Icon } from "./Icon";

interface TaskComponentProps {
    task: Task;
    onChange: (id: string, completed: boolean) => void;
    onDelete: (id: string) => void;
}

function TaskComponent({ task, onChange, onDelete }: TaskComponentProps) {
    return (
        <li
            className="
            w-full
            flex flex-row 
            items-center
            gap-3 group

            hover:bg-(--vscode-list-hoverBackground)
            rounded-md
            "
        >
            <div className="flex-1 flex flex-row items-center gap-3 px-2">
                <input
                    className="cursor-pointer"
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
            </div>
            <button
                aria-label={`Delete task: ${task.title}`}
                className="
                flex flex-row 
                items-center justify-center 
                m-auto 
                rounded p-1 
                opacity-0 
                group-hover:opacity-75
                group-hover:hover:opacity-100
                "
                onClick={() => onDelete(task.id)}
                type="button"
            >
                <Icon name="trash" />
            </button>
        </li >
    );
}
export default TaskComponent;