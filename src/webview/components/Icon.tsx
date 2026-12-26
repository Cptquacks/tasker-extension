type IconProps = {
  name: string;
  decorative?: boolean;
  label?: string;
};

export function Icon({ name, decorative = true, label }: IconProps) {
  return (
    <span
      className={`codicon codicon-${name}`}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : label}
      role={decorative ? undefined : "img"}
    />
  );
}
