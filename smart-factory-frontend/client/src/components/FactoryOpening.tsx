import { OnesaLockup } from "@/components/OnesaLockup";
import { demoHref } from "@/lib/visitor-demo";

/** The artwork is an original Onesa render, never a photograph of a customer plant. */
export const openingAlt =
  "Illustration: orange robot arms working along two glowing conveyor lines in a large factory hall.";

/** Full-bleed artwork for the first view: portrait on phones, landscape above 48rem. */
export function OpeningArt() {
  return (
    <picture className="opening-art">
      <source
        media="(max-width: 47.99rem)"
        srcSet="/images/opening/factory-portrait.webp"
        width={1080}
        height={1350}
      />
      <img
        src="/images/opening/factory-1440.webp"
        srcSet="/images/opening/factory-1440.webp 1440w, /images/opening/factory-2200.webp 2200w"
        sizes="100vw"
        alt={openingAlt}
        width={2200}
        height={1376}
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
