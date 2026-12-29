"use client";

import {
  Checkbox,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@anbase/components";
import { type ReactNode, useId } from "react";

export interface CheckboxOption<TValue extends string> {
  readonly value: TValue;
  readonly label: ReactNode;
  /** Always on and not part of the value, e.g. a permission an app requires. */
  readonly locked?: boolean;
  readonly hint?: ReactNode;
}

export interface CheckboxGroupProps<TValue extends string> {
  readonly legend: ReactNode;
  readonly description?: ReactNode;
  readonly options: readonly CheckboxOption<TValue>[];
  readonly value: readonly TValue[];
  readonly onChange: (value: TValue[]) => void;
  readonly error?: string;
}

function toggled<TValue extends string>(
  values: readonly TValue[],
  value: TValue,
  on: boolean,
): TValue[] {
  if (on) return [...values, value];
  return values.filter((item) => item !== value);
}

/** A fieldset of checkboxes over one list value; bind it to a form through FormField's render. */
export function CheckboxGroup<TValue extends string>({
  legend,
  description,
  options,
  value,
  onChange,
  error,
}: CheckboxGroupProps<TValue>) {
  const idPrefix = useId();
  return (
    <FieldSet>
      <FieldLegend variant="label">{legend}</FieldLegend>
      {description === undefined ? null : <FieldDescription>{description}</FieldDescription>}
      {options.map((option) => {
        const id = `${idPrefix}-${option.value}`;
        const locked = option.locked === true;
        return (
          <Field key={option.value} orientation="horizontal">
            <Checkbox
              checked={locked || value.includes(option.value)}
              disabled={locked}
              id={id}
              onCheckedChange={(checked) =>
                onChange(toggled(value, option.value, checked === true))
              }
            />
            <FieldLabel className="font-normal" htmlFor={id}>
              {option.label}
              {option.hint}
            </FieldLabel>
          </Field>
        );
      })}
      <FieldError errors={[{ message: error }]} />
    </FieldSet>
  );
}
