import { useMemo } from "react";
import type { Category } from "../../shared/category";
import type { Task } from "../../shared/task";
import { Icon } from "./Icon";
import SeparatorComponent from "./SeparatorComponent";
import TaskComponent from "./TaskComponent";

interface TaskListProps {
    tasks: Task[];
    categories: Category[];
    onChange: (id: string, completed: boolean) => void;
    onDelete: (id: string) => void;
    onCreateCategory: () => void;
}

function TaskList({ tasks, categories, onChange, onDelete, onCreateCategory }: TaskListProps) {
    const groups = useMemo(() => {
        const groups = new Map<string, { tasks: Task[]; color?: string }>();
        const categoryLabels = new Map<string, string>();

        for (const category of categories) {
            const label = category.name.trim();
            if (label && !groups.has(label)) {
                groups.set(label, { tasks: [], color: category.color });
                categoryLabels.set(label.toLowerCase(), label);
            }
        }

        for (const task of tasks) {
            const category = task.category?.trim() || "Other";
            const existingLabel = categoryLabels.get(category.toLowerCase());
            const label = existingLabel ?? category;
            const group = groups.get(label);
            if (group) {
                group.tasks.push(task);
            } else {
                groups.set(label, { tasks: [task] });
            }
        }

        return [...groups.entries()]
            .sort(([categoryA], [categoryB]) => {
                if (categoryA === "Other") return 1;
                if (categoryB === "Other") return -1;
                return 0;
            })
            .map(([label, group]) => ({ label, ...group }));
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
                .map(({ label, tasks: categoryTasks, color }) => (
                    <SeparatorComponent
                        key={label}
                        label={label}
                        color={color}
                        tasks={categoryTasks}
                        onChange={onChange}
                        onDelete={onDelete}
                    />
                ))
            }
            {tasks.length === 0 &&
                <div>
                    <p>No tasks yet. Create the first one!</p>
                </div>
            }
            <button
                aria-label="New category"
                className="flex items-center gap-2 px-2 py-1 text-left text-xs font-semibold uppercase tracking-wide opacity-70 hover:opacity-100 focus-visible:outline-(--vscode-focusBorder)"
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