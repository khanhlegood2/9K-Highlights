import Link from "next/link";

/** Route-local fallbacks are real navigation plus a stable reserved reading area.
 * No account, browser storage or network is needed to render this shell. */
export function PagePending({ reader = false }: { reader?: boolean }) {
  return (
    <div className="page-pending">
      <nav aria-label="Navigation" className="pending-nav">
        <Link href="/">Game9K</Link>
        <Link href="/library">Library / Thư viện</Link>
        <Link href="/bible">Scripture / Kinh Thánh</Link>
      </nav>
      <main id="main-content" tabIndex={-1} className={reader ? "pending-body is-reader" : "pending-body"} aria-busy="true">
        <p role="status" className="text-ink-3">Đang tải nội dung… / Loading content…</p>
        <div aria-hidden="true" className="pending-lines">
          <div className="shimmer pending-title" />
          {[92, 100, 88, 96, 72].map((width, i) => <div key={i} className="shimmer" style={{ width: `${width}%` }} />)}
        </div>
      </main>
    </div>
  );
}
