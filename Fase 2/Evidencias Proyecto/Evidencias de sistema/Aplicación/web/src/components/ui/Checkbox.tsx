import { useId, type InputHTMLAttributes } from "react";

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
}

export function Checkbox({ label, id, className = "", ...props }: CheckboxProps) {
  const idGenerado = useId();
  const checkboxId = id ?? idGenerado;

  return (
    <label
      htmlFor={checkboxId}
      className={`flex cursor-pointer items-center gap-3 text-sm text-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 ${className}`}
    >
      <input
        id={checkboxId}
        type="checkbox"
        className="h-[18px] w-[18px] cursor-pointer rounded border-border accent-ink disabled:cursor-not-allowed"
        {...props}
      />
      {label}
    </label>
  );
}
