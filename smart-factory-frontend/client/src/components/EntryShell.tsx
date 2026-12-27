import type { ReactNode } from "react";
import { OnesaLockup } from "@/components/OnesaLockup";

/**
 * One frame for every screen outside the workspace: sign-in, registration,
 * recovery and waiting for approval. The artwork continues the opening page,
 * so the frame stays dark in both colour schemes.
 */
export function EntryShell({
  children,
  brandIsHeading = false,
}: {
  children: ReactNode;
  /** Sign-in has no other page title, so the product name is its heading. */
  brandIsHeading?: boolean;
}) {
  const brand = <OnesaLockup className="opening-lockup" />;
  return (
    <main className="entry dark" data-theme-scope="fixed-dark">
      <div className="entry-visual">
        <img
          className="entry-art"
          src="/images/opening/factory-portrait-819.webp"
          alt=""
          width={819}
          height={1024}
          decoding="async"
          fetchPriority="high"
        />
        {brandIsHeading ? <h1>{brand}</h1> : <div>{brand}</div>}
        <p className="entry-line">Every shift starts here.</p>
      </div>
      <div className="entry-panel">
        <div className="entry-form">{children}</div>
      </div>
    </main>
  );
}
