import { OnesaLockup } from "@/components/OnesaLockup";
import { demoHref } from "@/lib/visitor-demo";

/** The picture was generated for Onesa. It is the picture onesa.eu shows for
 * Onesa Factory; it looks like a photograph but shows no real plant. */
export const openingAlt =
  "Illustration: a sensor mounted on a steel pipe in an industrial plant.";

/** Full-bleed artwork for the first view: portrait on phones, landscape above 48rem. */
export function OpeningArt() {
  return (
    <picture className="opening-art">
      <source
        media="(max-width: 47.99rem)"
        srcSet="/images/opening/factory-portrait-819.webp"
        width={819}
        height={1024}
      />
      <img
        src="/images/opening/factory-1536.webp"
        srcSet="/images/opening/factory-1024.webp 1024w, /images/opening/factory-1536.webp 1536w"
        sizes="100vw"
        alt={openingAlt}
        width={1536}
        height={1024}
        fetchPriority="high"
        decoding="async"
      />
    </picture>
  );
}

/** The first thing a visitor sees: one picture, one line and one main action. */
export function FactoryOpening() {
  return (
    <header className="opening dark" data-theme-scope="fixed-dark">
      <OpeningArt />
      <div className="opening-bar">
        <OnesaLockup className="opening-lockup" />
        <nav aria-label="Account">
          <a href="#/login">Sign in</a>
        </nav>
      </div>
      <div className="opening-copy">
        <h1>Your factory, in sharp focus.</h1>
        <p>Equipment, alerts and readings, together in one clear view.</p>
        <nav aria-label="Get started">
          <a className="opening-primary" href={demoHref()}>
            Explore the demo
          </a>
          <a className="opening-secondary" href="#/register">
            Create account
          </a>
        </nav>
        <small>
          The demo shows sample data and needs no account. For your own site, a
          Factory administrator approves your access before any equipment is
          shown.
        </small>
      </div>
    </header>
  );
}
