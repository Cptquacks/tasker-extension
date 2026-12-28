import { useMemo } from "react";
import { Task } from "../../shared/task";
import TaskComponent from "./TaskComponent";

interface SeparatorComponentProps {
    label: string;
    color?: string;
    tasks: Task[];
    onChange: (id: string, completed: boolean) => void;
    onDelete: (id: string) => void;
}

function SeparatorComponent({ label, color, tasks, onChange, onDelete }: SeparatorComponentProps) {

    return (
        <section
            className="
            flex flex-col
            rounded-lg
            overflow-hidden
            ">
            <h2
                className="
                flex flex-row 
                items-center 
                px-2 py-1 gap-2 text-xs 
                font-semibold uppercase tracking-wide 
                opacity-70
                "

                style={
                    {
                        backgroundColor: color ? `color-mix(in srgb, ${color} 25%, transparent)` : "inherit",
                        color: color ? `color-mix(in srgb, ${color} 35%, white)` : "inherit",
                    }
                }
            >
                {label}
                <hr className="flex-1 border opacity-15" />
            </h2>

            <ul
                className="flex flex-row gap-1 p-1"
                style={
                    {
                        backgroundColor: color ? `color-mix(in srgb, ${color} 5%, transparent)` : "inherit"
                    }
                }
            >
                {tasks.map((task, index) =>
                    <TaskComponent
                        key={index}
                        task={task}
                        onChange={onChange}
                        onDelete={onDelete}
                    />
                )}
            </ul>
        </section>
    );
}

export default SeparatorComponent;