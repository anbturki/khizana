"use client";
import { useSearchContext } from "fumadocs-ui/contexts/search";
import { ThemeSwitch } from "fumadocs-ui/layouts/shared/slots/theme-switch";
import Link from "next/link";
import { appName, DOCS, REPOSITORY_URL } from "@/lib/shared";
import { BrandMark } from "../brand-mark";
import styles from "./site-header.module.css";

export function SiteHeader() {
  const { setOpenSearch } = useSearchContext();
  return (
    <header className={styles.cornice}>
      <Link href="/" className={styles.brand}>
        <BrandMark />
        {appName}
      </Link>
      <nav aria-label="Main" className={styles.nav}>
        <Link href={DOCS.introduction}>Docs</Link>
        <a href={REPOSITORY_URL} className={styles.source}>
          GitHub
        </a>
        <button
          type="button"
          aria-label="Search the docs"
          className={styles.search}
          onClick={() => setOpenSearch(true)}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <path
              d="M14 14l4.5 4.5M9 2.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            />
          </svg>
        </button>
        <ThemeSwitch className={styles.theme} />
      </nav>
    </header>
  );
}
