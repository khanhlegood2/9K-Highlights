"use client";

import { IntentLink as Link } from "@/components/ui/IntentLink";
import { BookOpen, Library } from "lucide-react";
import { Dock } from "@/components/ui/Dock";
import { ExtensionCta } from "@/components/ui/ExtensionCta";
import { Account } from "@/components/account/Account";
import { Lockup } from "@/components/brand/Game9K";
import { KeyMenu } from "@/components/ui/KeyMenu";
import { LangSwitch } from "@/components/ui/LangSwitch";
import { SettingsMenu } from "@/components/ui/SettingsMenu";
import { t } from "@/lib/strings";
import { useLang } from "@/lib/store";

/**
 * The bar across the top of the home page, the library and the extension's
 * page: who made it on the left, and on the right the repository, the
 * extension and the account. The page's settings wait in the corner dock.
 */
export function TopBar({ here, onLibrary, dock = false }: { here?: "library" | "bible"; onLibrary?: () => void; dock?: boolean }) {
  // The bar was built with English labels, so a Vietnamese reader — the
  // commonest case here — had a Vietnamese page under an English menu.
  const lang = useLang();
  return (
    <header className="site-header relative z-20 mx-auto flex h-[var(--topbar-h)] w-full max-w-[1400px] shrink-0 items-center justify-between px-5 max-[380px]:px-4 sm:px-8">
      <Lockup />
      <nav aria-label="Main" className="flex items-center gap-1 max-[380px]:gap-0">
        <Link
          href="/library"
          aria-label={t(lang, "headerLibrary")}
          aria-current={here === "library" ? "page" : undefined}
          onClick={(e) => {
            if (!onLibrary) return;
            e.preventDefault();
            onLibrary();
          }}
          className="mr-1 inline-flex h-9 items-center gap-2 rounded-full px-3 text-[14px] font-medium text-ink-2 transition-colors hover:bg-sunk hover:text-ink aria-[current=page]:bg-sunk aria-[current=page]:text-ink max-sm:w-9 max-sm:justify-center max-sm:px-0"
        >
          <Library size={17} />
          <span className="max-sm:hidden">{t(lang, "headerLibrary")}</span>
        </Link>
        <Link
          href="/bible"
          aria-label={t(lang, "headerScripture")}
          aria-current={here === "bible" ? "page" : undefined}
          className="mr-1 inline-flex h-9 items-center gap-2 rounded-full px-3 text-[14px] font-medium text-ink-2 transition-colors hover:bg-sunk hover:text-ink aria-[current=page]:bg-sunk aria-[current=page]:text-ink max-sm:w-9 max-sm:justify-center max-sm:px-0"
        >
          <BookOpen size={17} />
          <span className="max-sm:hidden">{t(lang, "headerScripture")}</span>
        </Link>
        <span className="mr-1 max-[380px]:hidden">
          <LangSwitch />
        </span>
        <SettingsMenu compact />
        <KeyMenu />
        <ExtensionCta compact />
        <Account />
      </nav>
      {dock && <Dock compact />}
    </header>
  );
}
