import styles from "./doors.module.css";

const STAR = "M20 0 25.9 14.1 40 20 25.9 25.9 20 40 14.1 25.9 0 20 14.1 14.1z";

function Leaf({ side }: { side: "left" | "right" }) {
  return (
    <div className={styles.leaf} data-side={side}>
      <svg className={styles.star} viewBox="0 0 40 40" aria-hidden="true">
        <path d={STAR} />
        <path d={STAR} transform="rotate(45 20 20)" />
      </svg>
      <span className={styles.knob} />
    </div>
  );
}

export function Doors({ open }: { open: boolean }) {
  return (
    <div className={styles.doors} data-open={open} aria-hidden="true">
      <Leaf side="left" />
      <Leaf side="right" />
    </div>
  );
}
