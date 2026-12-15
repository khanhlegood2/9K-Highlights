"use client";
import { Plus } from "lucide-react";
import { useLang } from "@/lib/store";
import { t } from "@/lib/strings";
import { MarkStack } from "./AgentMarks";

export function AddButton({ onClick, compact }: { onClick: () => void; compact?: boolean }) {
  const lang = useLang();
  return (
    <button type="button" onClick={onClick} className={`lib-add${compact ? " is-compact" : ""}`}>
      <MarkStack size={compact ? 22 : 26} />
      <span className="min-w-0 text-left">
        <span className="lib-add-title">{t(lang, "addArticles")}</span>
        {!compact && <span className="lib-add-sub">{t(lang, "addArticlesSub")}</span>}
      </span>
      {!compact && (
        <span className="lib-add-plus" aria-hidden>
          <Plus size={15} strokeWidth={2.2} />
        </span>
      )}
    </button>
  );
}
