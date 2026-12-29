import styles from "./choice.module.css";

type ChoiceProps<T extends string> = {
  legend: string;
  name: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
  legendClassName?: string;
};

export function Choice<T extends string>(props: ChoiceProps<T>) {
  const { legend, name, options, labels, value, onChange, legendClassName } = props;
  return (
    <fieldset className={styles.choice}>
      <legend className={legendClassName}>{legend}</legend>
      <div className={styles.options}>
        {options.map((option) => (
          <label key={option}>
            <input
              type="radio"
              name={name}
              value={option}
              checked={option === value}
              onChange={() => onChange(option)}
            />
            <span>{labels[option]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
