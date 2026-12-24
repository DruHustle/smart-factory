import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { demoPassportPath } from "@shared/demo-passport";
import { FactoryOpening } from "@/components/FactoryOpening";
import { OnesaLockup } from "@/components/OnesaLockup";
import { useTheme } from "@/contexts/ThemeContext";

// Short, visual-first copy (owner tone rule, 2026-12-11): one line per tool.
// Link labels say exactly where they lead. Every screen shows demo data.
const features = [
  {
    image: "inventory",
    title: "Find any machine",
    description: "Location, details and service history in one place.",
    area: "assets and devices",
    path: "/inventory",
    alt: "Demo inventory: conveyors, robots and gateways listed with their location, status and simulated readings",
  },
  {
    image: "monitoring",
    title: "Readings in context",
    description: "Current values on your layout, stale ones flagged.",
    area: "telemetry and layouts",
    path: "/monitoring",
    alt: "Demo monitoring screen: one hour of simulated temperature readings from a compressor, with a gap left visible",
  },
  {
    image: "alerts",
    title: "From alert to fix",
    description: "Investigate, assign and record the resolution.",
    area: "alerts and incidents",
    path: "/alerts",
    alt: "Demo alert investigation: a simulated temperature warning with its threshold, evidence and timeline",
  },
  {
    image: "maintenance",
    title: "Every machine’s story",
    description: "Service records beside condition and details.",
    area: "maintenance history",
    path: "/inventory?view=assets",
    alt: "Demo machine record: a simulated valve with its lifecycle stage, record sections and linked 3D model",
  },
];

const samplePassport = demoPassportPath({
  assetId: "sample-conveyor-c04",
  name: "Packaging conveyor C-04",
  assetType: "Conveyor",
  manufacturer: "Training example",
  model: "Demo C04",
  serialNumber: "SAMPLE-004",
  zone: "Packaging",
});

const accessSteps = [
  {
    title: "Create your account",
    description: "Sign up, or sign in if you have one.",
  },
  {
    title: "Get approved",
    description: "Your administrator confirms your role.",
  },
  {
    title: "Open your factory",
    description: "Equipment, alerts and readings for your sites.",
  },
];

const legalLinks = [
  { label: "Imprint", href: "https://onesa.eu/en/impressum" },
  { label: "Privacy", href: "https://onesa.eu/en/privacy" },
  { label: "Accessibility", href: "https://onesa.eu/en/accessibility" },
  { label: "Contact", href: "https://onesa.eu/en/contact" },
];

export default function FactoryWelcome() {
  const { theme } = useTheme();
  const tour = useRef<HTMLHeadingElement>(null);
  return (
    <div className="bg-background text-foreground">
      <main>
        <FactoryOpening
          onLookInside={() => {
            tour.current?.scrollIntoView({ block: "center" });
            tour.current?.focus({ preventScroll: true });
          }}
        />
        <div className="welcome-body">
          <section aria-labelledby="factory-overview">
            <div className="welcome-heading">
              <h2 id="factory-overview" ref={tour} tabIndex={-1}>
                The whole floor at a glance
              </h2>
              <p>
                Your equipment on its own layout, beside the incidents that need
                attention.
              </p>
            </div>
            <figure>
              <div className="welcome-shot">
                <img
                  src={`/images/factory-overview-${theme}.webp`}
                  alt="Onesa Factory overview of a demo plant: 3D factory floor, equipment counts and alerts that need attention"
                  width={1440}
                  height={900}
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <figcaption>Demo workspace with simulated data</figcaption>
            </figure>
          </section>

          <section aria-labelledby="factory-feature-tour">
            <div className="welcome-heading">
              <h2 id="factory-feature-tour">Tools for every shift</h2>
              <p>
                Real screens from Onesa Factory, filled with simulated data.
              </p>
            </div>
            <ul className="welcome-tools">
              {features.map(
                ({ image, title, description, area, path, alt }) => (
                  <li key={title}>
                    <div className="welcome-shot">
                      <img
                        src={`/images/tour/${image}-${theme}.webp`}
                        alt={alt}
                        width={1120}
                        height={700}
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                    <a
                      href={`#/login?returnTo=${encodeURIComponent("#" + path)}`}
                    >
                      Sign in to open {area}
                    </a>
                  </li>
                ),
              )}
            </ul>
          </section>

          <section
            aria-labelledby="factory-passport"
            className="welcome-passport"
          >
            <div>
              <h2 id="factory-passport">One scan, the full record</h2>
              <p>
                Open a sample product passport: identity, materials and repair
                notes behind one QR code. No account needed.
              </p>
              <Button asChild variant="outline" className="welcome-button">
                <a href={"#" + samplePassport}>
                  View a sample product passport
                </a>
              </Button>
            </div>
            <div className="welcome-shot">
              <img
                src={`/images/tour/passport-${theme}.webp`}
                alt="Sample product passport of a simulated packaging conveyor, with its details and a QR code"
                width={1120}
                height={700}
                loading="lazy"
                decoding="async"
              />
            </div>
          </section>

          <section aria-labelledby="factory-access-steps">
            <div className="welcome-heading">
              <h2 id="factory-access-steps">From sign-up to shop floor</h2>
            </div>
            <ol className="welcome-steps">
              {accessSteps.map(({ title, description }) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </main>
      <footer className="welcome-footer">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <OnesaLockup size="sm" />
          <a href="https://onesa.eu/en/products">
            Crafted for the shop floor by Onesa UG
          </a>
        </div>
        <nav aria-label="Legal">
          <ul>
            {legalLinks.map((link) => (
              <li key={link.label}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      </footer>
    </div>
  );
}
