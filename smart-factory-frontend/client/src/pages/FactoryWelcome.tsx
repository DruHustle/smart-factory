import {
  Activity,
  BadgeCheck,
  Boxes,
  Factory,
  ShieldAlert,
  UserPlus,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { demoPassportPath } from "@shared/demo-passport";
import { OnesaLockup } from "@/components/OnesaLockup";
import { useTheme } from "@/contexts/ThemeContext";

// Short, visual-first copy (owner tone rule, 2026-12-11): one line per card.
// Button labels say exactly where they lead.
const features = [
  {
    icon: Boxes,
    title: "Find any machine",
    description: "Location, details and service history at a glance.",
    area: "assets and devices",
    path: "/inventory",
  },
  {
    icon: Activity,
    title: "Readings in context",
    description: "Current values on your layout, stale ones flagged.",
    area: "telemetry and layouts",
    path: "/monitoring",
  },
  {
    icon: ShieldAlert,
    title: "From alert to fix",
    description: "Investigate, assign and record the resolution.",
    area: "alerts and incidents",
    path: "/alerts",
  },
  {
    icon: Wrench,
    title: "Every machine’s story",
    description: "Service records beside condition and details.",
    area: "maintenance history",
    path: "/inventory?view=assets",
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
    icon: UserPlus,
    title: "Create your account",
    description: "Sign up, or sign in if you have one.",
  },
  {
    icon: BadgeCheck,
    title: "Get approved",
    description: "Your administrator confirms your role.",
  },
  {
    icon: Factory,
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
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <OnesaLockup />
          <nav aria-label="Account" className="flex flex-wrap gap-2">
            <Button asChild>
              <a href="#/login">Sign in</a>
            </Button>
            <Button asChild variant="outline">
              <a href="#/register">Create account</a>
            </Button>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        <section className="grid items-center gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
          <div>
            <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
              Your factory floor, in sharp focus
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              Your equipment, alerts and readings, in one clear view.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <a href="#/login">Sign in to your factory</a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href={"#" + samplePassport}>
                  View a sample product passport
                </a>
              </Button>
            </div>
          </div>
          <figure className="min-w-0">
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xl shadow-primary/5">
              <img
                src={
                  theme === "dark"
                    ? "/images/factory-overview-dark.webp"
                    : "/images/factory-overview-light.webp"
                }
                alt="Onesa Factory overview of a demo plant: 3D factory floor, equipment counts and alerts that need attention"
                width={1440}
                height={900}
                decoding="async"
                fetchPriority="high"
                className="block h-auto w-full"
              />
            </div>
            <figcaption className="mt-2 text-xs text-muted-foreground">
              Demo workspace with simulated data
            </figcaption>
          </figure>
        </section>

        <section aria-labelledby="factory-access-steps" className="mt-16">
          <h2
            id="factory-access-steps"
            className="text-2xl font-semibold tracking-tight"
          >
            From sign-up to shop floor
          </h2>
          <ol className="mt-5 grid gap-4 sm:grid-cols-3">
            {accessSteps.map(({ icon: Icon, title, description }, index) => (
              <li
                key={title}
                className="flex items-start gap-4 rounded-xl border border-border bg-card p-5"
              >
                <span className="relative flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon aria-hidden="true" className="size-5" />
                  <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-[0.6875rem] font-semibold text-primary-foreground">
                    <span className="sr-only">Step </span>
                    {index + 1}
                  </span>
                </span>
                <div className="min-w-0">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="factory-feature-tour" className="mt-16">
          <h2
            id="factory-feature-tour"
            className="text-2xl font-semibold tracking-tight"
          >
            Tools for every shift
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {features.map(({ icon: Icon, title, description, area, path }) => (
              <article
                key={title}
                className="flex flex-col items-start gap-3 rounded-xl border border-border bg-card p-5"
              >
                <span className="flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="text-sm text-muted-foreground">{description}</p>
                <Button
                  asChild
                  variant="outline"
                  className="mt-auto h-auto min-h-9 whitespace-normal py-2 text-left"
                >
                  <a
                    href={`#/login?returnTo=${encodeURIComponent("#" + path)}`}
                  >
                    Sign in to open {area}
                  </a>
                </Button>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <OnesaLockup size="sm" />
            <span>
              Crafted for the shop floor by{" "}
              <a
                href="https://onesa.eu/en/products"
                className="underline underline-offset-4 hover:text-foreground"
              >
                Onesa UG
              </a>
            </span>
          </div>
          <nav aria-label="Legal">
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {legalLinks.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    className="underline-offset-4 hover:text-foreground hover:underline"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}
