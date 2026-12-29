import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/not-found.module.css";
import { DOCS } from "@/lib/shared";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className={styles.wall}>
      <div className={styles.box}>
        <h1>This compartment is empty</h1>
        <p>There is no page at this address.</p>
        <nav aria-label="Ways back">
          <Link href="/">Home page</Link>
          <Link href={DOCS.introduction}>Docs</Link>
        </nav>
      </div>
    </main>
  );
}
