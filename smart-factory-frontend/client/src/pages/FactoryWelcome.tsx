import {
  Activity,
  Boxes,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { demoPassportPath } from "@shared/demo-passport";
import { OnesaLockup } from "@/components/OnesaLockup";

const features = [
  {
    icon: Boxes,
    title: "Assets and devices",
    description:
      "Find equipment, see where it is installed and open its service history.",
    sample: "Packaging line · Conveyor C-04 · In service",
    path: "/inventory",
  },
  {
    icon: Activity,
    title: "Telemetry and layouts",
    description:
      "See readings in context and distinguish a stale observation from a current alarm.",
    sample: "Compressor A · 6.8 bar · 09:42",
    path: "/monitoring",
  },
  {
    icon: ShieldAlert,
    title: "Alerts and incidents",
    description:
      "Investigate an alert, assign a response and record the resolution.",
    sample: "Cooling pump · High vibration · Acknowledged",
    path: "/alerts",
  },
  {
    icon: Wrench,
    title: "Maintenance history",
    description:
      "Review equipment service records alongside its condition and asset details.",
    sample: "Conveyor C-04 · Belt inspection · Completed",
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
    title: "Create your account",
    description:
      "Sign up with an Onesa account, or sign in if you already have one.",
  },
  {
    title: "Get approved",
    description:
      "Your Factory administrator checks who you are and approves the access your work needs.",
  },
  {
    title: "Open your factory",
    description:
      "Sign in to see equipment, alerts and readings for the sites you work on.",
  },
];

const legalLinks = [
  { label: "Imprint", href: "https://onesa.eu/en/impressum" },
  { label: "Privacy", href: "https://onesa.eu/en/privacy" },
  { label: "Accessibility", href: "https://onesa.eu/en/accessibility" },
  { label: "Contact", href: "https://onesa.eu/en/contact" },
];

export default function FactoryWelcome() {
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
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
          See what is happening on your factory floor
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Onesa Factory helps plant operators, maintenance teams and engineers
          track equipment, investigate incidents and review service history.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <a href="#/login">Sign in to your factory</a>
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href={"#" + samplePassport}>View a sample product passport</a>
          </Button>
        </div>

        <section aria-labelledby="factory-access-steps" className="mt-14">
          <h2 id="factory-access-steps" className="text-xl font-semibold">
            How access works
          </h2>
          <ol className="mt-4 grid gap-4 sm:grid-cols-3">
            {accessSteps.map((step, index) => (
              <li
                key={step.title}
                className="rounded-lg border border-border bg-card p-5"
              >
                <span
                  aria-hidden="true"
                  className="flex size-7 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
                >
                  {index + 1}
                </span>
                <h3 className="mt-3 font-semibold">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="factory-feature-tour" className="mt-14">
          <h2 id="factory-feature-tour" className="text-xl font-semibold">
            What you can do
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {features.map(
              ({ icon: Icon, title, description, sample, path }) => (
                <article
                  key={title}
                  className="flex flex-col items-start gap-3 rounded-lg border border-border bg-card p-5"
                >
                  <Icon aria-hidden="true" className="size-5 text-primary" />
                  <h3 className="font-semibold">{title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                  <p className="w-full border-l-2 border-primary/60 pl-3 text-sm">
                    <span className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Example
                    </span>
                    {sample}
                  </p>
                  <Button asChild variant="outline" className="mt-auto">
                    <a
                      href={`#/login?returnTo=${encodeURIComponent("#" + path)}`}
                    >
                      Sign in to open {title.toLowerCase()}
                    </a>
                  </Button>
                </article>
              ),
            )}
          </div>
        </section>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <OnesaLockup size="sm" />
            <span>
              A product of{" "}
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
