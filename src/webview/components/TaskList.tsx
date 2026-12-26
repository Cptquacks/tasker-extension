import { useMemo } from "react";
import { Task } from "../../shared/task";
import { Icon } from "./Icon";
import SeparatorComponent from "./SeparatorComponent";
import TaskComponent from "./TaskComponent";

interface TaskListProps {
    tasks: Task[];
    categories: string[];
    onChange: (id: string, completed: boolean) => void;
    onDelete: (id: string) => void;
    onCreateCategory: () => void;
}

function TaskList({ tasks, categories, onChange, onDelete, onCreateCategory }: TaskListProps) {
    const groups = useMemo(() => {
        const groups = new Map<string, Task[]>();

        for (const category of categories) {
            const label = category.trim();
            if (label && !groups.has(label)) {
                groups.set(label, []);
            }
        }

        for (const task of tasks) {
            const category = task.category?.trim() || "Other";
            const categoryTasks = groups.get(category);
            if (categoryTasks) {
                categoryTasks.push(task);
            } else {
                groups.set(category, [task]);
            }
        }

        return [...groups.entries()]
            .sort(([categoryA], [categoryB]) => {
                if (categoryA === "Other") return 1;
                if (categoryB === "Other") return -1;
                return 0;
            })
            .map(([label, categoryTasks]) => ({ label, tasks: categoryTasks }));
    }, [tasks, categories]);

    return (
        <div
            className="
            flex-1
            flex flex-col
            gap-3 p-2
            "
        >
            {groups
                .filter(({ tasks: categoryTasks }) => categoryTasks.length > 0)
                .map(({ label, tasks: categoryTasks }) => (
                    <section key={label}>
                        <SeparatorComponent label={label} />
                        <ul className="flex flex-col gap-1">
                            {categoryTasks.map((task) => (
                                <TaskComponent
                                    key={task.id}
                                    task={task}
                                    onChange={onChange}
                                    onDelete={onDelete}
                                />
                            ))}
                        </ul>
                    </section>
                ))}
            <button
                aria-label="New category"
                className="flex items-center gap-2 px-2 py-1 text-left text-xs font-semibold uppercase tracking-wide opacity-70 hover:opacity-100 focus-visible:outline focus-visible:outline-1 focus-visible:outline-(--vscode-focusBorder)"
                onClick={onCreateCategory}
                type="button"
            >
                New category
                <Icon name="add" />
            </button>
        </div>
    );
}

export default TaskList;