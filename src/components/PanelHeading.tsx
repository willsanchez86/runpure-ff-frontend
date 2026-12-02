/** Heading that moves focus to itself when its panel appears or changes
 * (accounts spec §6.5). */
"use client";

import { useEffect, useRef } from "react";

/** With `moveFocus` false (a page's first panel) focus stays where it is. */
export function PanelHeading({
  text,
  moveFocus = true,
}: {
  text: string;
  moveFocus?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (moveFocus) heading.current?.focus();
  }, [moveFocus, text]);

  return (
    <h1 ref={heading} tabIndex={-1}>
      {text}
    </h1>
  );
}
