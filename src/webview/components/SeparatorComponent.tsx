interface SeparatorComponentProps {
    label: string;
}

function SeparatorComponent({ label }: SeparatorComponentProps) {
    return (
        <h2 className="flex flex-row items-center px-2 py-1 gap-2 text-xs font-semibold uppercase tracking-wide opacity-70">
            {label}
            <hr className="flex-1 border opacity-15" />
        </h2>
    );
}

export default SeparatorComponent;