"use client";

import { InputGroup, InputGroupAddon, InputGroupInput } from "@anbase/components";
import { type ReactNode, useState } from "react";

export interface StyleFieldProps {
  readonly short: ReactNode;
  readonly label: string;
  /** The element's own value; empty when it comes from the stylesheet. */
  readonly value: string;
  /** What the board draws now, shown when the element sets nothing itself. */
  readonly placeholder: string;
  readonly onCommit: (value: string) => void;
}

/** One CSS property of the selected element, written when the field is left or Enter is pressed. */
export function StyleField({ short, label, value, placeholder, onCommit }: StyleFieldProps) {
  const [text, setText] = useState(value);
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setText(value);
  }

  function commit() {
    if (text !== value) onCommit(text);
  }

  return (
    <InputGroup className="h-8 shadow-none">
      <InputGroupAddon aria-hidden className="w-7 text-[11px]">
        {short}
      </InputGroupAddon>
      <InputGroupInput
        aria-label={label}
        className="h-full text-[13px]"
        onBlur={commit}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
        }}
        placeholder={placeholder}
        spellCheck={false}
        value={text}
      />
    </InputGroup>
  );
}
