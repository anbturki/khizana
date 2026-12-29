"use client";

import {
  CopyButton,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@anbase/components";
import {
  NodeViewContent,
  NodeViewWrapper,
  type ReactNodeViewProps,
  useEditorState,
} from "@tiptap/react";
import { useTranslations } from "next-intl";
import {
  CODE_LANGUAGE_ATTR,
  CODE_LANGUAGES,
  codeLanguageName,
} from "@/features/pages/code-languages";

// Radix Select cannot hold an empty value, so plain text has a name of its own in the picker.
const PLAIN = "plain";

function languageOf(attrs: Record<string, unknown>): string {
  const language = attrs[CODE_LANGUAGE_ATTR];
  return typeof language === "string" && language !== "" ? language : PLAIN;
}

/** A code block with its language picker and a copy button above the highlighted code. */
export function CodeBlockView({ node, editor, updateAttributes }: ReactNodeViewProps) {
  const t = useTranslations("pages.codeBlock");
  const editable = useEditorState({
    editor,
    selector: ({ editor: current }) => current.isEditable,
  });
  const language = languageOf(node.attrs);
  const known: readonly string[] = CODE_LANGUAGES;
  const languages = known.includes(language) || language === PLAIN ? known : [language, ...known];

  function choose(next: string) {
    updateAttributes({ [CODE_LANGUAGE_ATTR]: next === PLAIN ? null : next });
  }

  return (
    <NodeViewWrapper className="code-block">
      <div className="code-block-bar" contentEditable={false}>
        {editable ? (
          <Select onValueChange={choose} value={language}>
            <SelectTrigger aria-label={t("language")} className="w-auto" size="xs" variant="ghost">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={PLAIN}>{t("plain")}</SelectItem>
              {languages.map((name) => (
                <SelectItem key={name} value={name}>
                  {codeLanguageName(name)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="px-2 text-xs">
            {language === PLAIN ? t("plain") : codeLanguageName(language)}
          </span>
        )}
        <CopyButton
          copiedLabel={t("copied")}
          iconOnly
          label={t("copy")}
          size="icon-sm"
          text={node.textContent}
        />
      </div>
      <pre>
        <NodeViewContent<"code"> as="code" />
      </pre>
    </NodeViewWrapper>
  );
}
