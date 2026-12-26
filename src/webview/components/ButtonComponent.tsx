import { Icon } from "./Icon"

interface ButtonComponentInterface {
    label: string
    ariaLabel?: string
    icon?: string
    onClick: () => void
}

function Button({ label, ariaLabel, icon, onClick }: ButtonComponentInterface) {
    return (
        <button
            aria-label={ariaLabel}
            className="
            inline-flex 
            items-center justify-center 
            gap-2
            rounded 
            bg-(--vscode-button-background) 
            px-3 py-1.5 
            text-sm text-(--vscode-button-foreground) 
            hover:bg-(--vscode-button-hoverBackground)
            "
            onClick={onClick}
        >
            <p>{label}</p>
            {icon && <Icon name={icon} />}
        </button>
    )
}

export default Button