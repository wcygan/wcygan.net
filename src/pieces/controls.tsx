import { useId, type ComponentProps, type ReactNode } from "react";

/**
 * Controls are pieces you can press, so they are the only things on the page
 * with a visible side. Use one when it changes what the picture shows. A
 * picture that only needs to play, step or start again needs no control.
 */

export interface ButtonProps extends Omit<
  ComponentProps<"button">,
  "className"
> {
  /** Dark for the one main action, white for any other. */
  kind?: "main" | "other";
  /** The button stays down while it works. Say what it is doing in its text. */
  working?: boolean;
  /** Its longest text, if that changes. It keeps that width, so nothing moves. */
  room?: string;
  /** It only plays the steps again. With reduced motion there are none, so it goes. */
  replays?: boolean;
}
export function Button({
  kind = "main",
  working = false,
  room,
  replays,
  type = "button",
  onClick,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className="pieces-button"
      data-kind={kind}
      data-room={room}
      data-replays={replays || undefined}
      aria-disabled={working || undefined}
      aria-busy={working || undefined}
      onClick={working ? undefined : onClick}
    />
  );
}

export interface SwitchProps {
  label: ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}
/** One thing that is either there or not, such as a machine or an index. */
export function Switch({ label, on, onChange, disabled }: SwitchProps) {
  return (
    <label className="pieces-switch">
      <input
        type="checkbox"
        role="switch"
        checked={on}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

export interface ChoiceProps<T extends string | number> {
  label: ReactNode;
  value: T;
  options: readonly (T | { value: T; label: ReactNode; disabled?: boolean })[];
  onChange: (value: T) => void;
}
/** Two to five situations to compare. */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset className="pieces-choice">
      <legend>{label}</legend>
      <div>
        {options.map((option) => {
          const o =
            typeof option === "object"
              ? option
              : { value: option, label: option };
          return (
            <label key={o.value}>
              <input
                type="radio"
                name={name}
                checked={o.value === value}
                disabled={"disabled" in o ? o.disabled : undefined}
                onChange={() => onChange(o.value)}
              />
              <span>{o.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export interface SliderProps {
  label: ReactNode;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** How to write the value, for example "3 of 5". */
  write?: (value: number) => string;
  onChange: (value: number) => void;
  disabled?: boolean;
}
/** An amount to try. Prefer `Choice` when only a few values matter. */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  write = String,
  onChange,
  disabled,
}: SliderProps) {
  const id = useId();
  return (
    <div className="pieces-slider">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        {...{ value, min, max, step, disabled }}
        aria-valuetext={write(value)}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output htmlFor={id}>{write(value)}</output>
    </div>
  );
}

/** Something went wrong: what happened, and what to do now. */
export function Problem({ children }: { children: ReactNode }) {
  return (
    <p className="pieces-problem" role="alert">
      <svg viewBox="-9 -9 18 18" aria-hidden="true">
        <path
          d="M-5.2-5.2 5.2 5.2M5.2-5.2-5.2 5.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </svg>
      <span>{children}</span>
    </p>
  );
}
