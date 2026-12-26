import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { demoSignInHref } from "@/lib/visitor-demo";

/** Always on screen in the open demo, so sample data is never taken for a real plant. */
export function DemoBar() {
  return (
    <div
      role="region"
      aria-label="Demo"
      className="sticky top-0 z-[41] flex h-12 min-w-0 items-center justify-between gap-2 border-b border-primary/30 bg-card px-3 text-foreground md:px-6 print:hidden"
    >
      <p className="min-w-0 truncate text-xs sm:text-sm">
        <strong className="font-semibold">Demo with sample data</strong>
        <span className="hidden text-muted-foreground lg:inline">
          {" "}
          · Try anything. Changes stay in this tab and end when you reload.
        </span>
      </p>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <Button asChild variant="ghost" size="sm" className="h-9 px-2 sm:px-3">
          <a href="/">
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span className="max-[379px]:sr-only sm:hidden">First page</span>
            <span className="max-sm:hidden">Back to first page</span>
          </a>
        </Button>
        <Button asChild size="sm" className="h-9 px-3">
          <a href={demoSignInHref}>Sign in</a>
        </Button>
      </div>
    </div>
  );
}
