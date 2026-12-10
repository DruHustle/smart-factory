import { Factory } from "lucide-react";
import { cn } from "@/lib/utils";

/** The accessible name of the Smart Factory brand lockup. */
export const onesaProductName = "Onesa Smart Factory";

/**
 * Onesa product lockup: the Smart Factory mark, the "onesa" wordmark and the
 * small product name on one baseline. Screen readers hear one name only.
 * Sizes and colours live in index.css (`.onesa-lockup`), for light and dark.
 */
export function OnesaLockup({
  size = "md",
  className,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      className={cn("onesa-lockup", `onesa-lockup--${size}`, className)}
      data-onesa-lockup=""
    >
      <span className="sr-only">{onesaProductName}</span>
      <span className="onesa-lockup__visual" aria-hidden="true">
        <span className="onesa-lockup__mark">
          <Factory />
        </span>
        <span className="onesa-lockup__text">
          <span className="onesa-lockup__wordmark">onesa</span>
          <span className="onesa-lockup__product">smart factory</span>
        </span>
      </span>
    </span>
  );
}
