"use client";

import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";

type Choice = string | { value: string | number; label: string };
type Props = {
  options: readonly Choice[];
  id?: string;
  name?: string;
  label?: string;
  value?: string;
  defaultValue?: string | number;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
};

export default function Dropdown({ id, options, label, defaultValue, placeholder, ...props }: Props) {
  const first = options[0];
  const initial = defaultValue ?? (typeof first === "string" ? first : first?.value);
  return (
    <Select.Root {...props} defaultValue={initial == null ? undefined : String(initial)}>
      <Select.Trigger id={id} className="miaki-select" aria-label={label}>
        <Select.Value placeholder={placeholder} />
        <Select.Icon asChild><ChevronDown size={17} aria-hidden /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="miaki-options" position="popper" sideOffset={5} collisionPadding={10}
          onKeyDown={event => event.stopPropagation()}>
          <Select.Viewport>
            {options.map(option => {
              const { value, label } = typeof option === "string" ? { value: option, label: option } : option;
              return (
                <Select.Item key={value} value={String(value)} className="miaki-option">
                  <Select.ItemText>{label}</Select.ItemText>
                  <Select.ItemIndicator><Check size={16} aria-hidden /></Select.ItemIndicator>
                </Select.Item>
              );
            })}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
