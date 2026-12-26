import { Task } from "../../shared/task";
import TaskComponent from "./TaskComponent";

interface TaskListProps {
    tasks: Task[];
    onChange: (id: string, completed: boolean) => void;
}

function TaskList({ tasks, onChange }: TaskListProps) {
    return (
        <div
            className="
            flex-1
            flex flex-col
            gap-1 p-2
            "
        >
            <ul className="flex-1 flex flex-col gap-1 overflow-y-auto">
                {tasks.map((task) => (
                    <TaskComponent key={task.id} task={task} onChange={onChange} />
                ))}
            </ul>
        </div>
    );
}

export default TaskList;