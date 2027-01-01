import { useEffect } from "react";
import { useUpdate } from "@/lib/update";

/** Anything typed would be lost. */
const isUntouched = () => [...document.querySelectorAll("input")].every((input) => input.value === "");

function Switch(): null {
  const onClick = useUpdate()?.onClick;
  useEffect(() => {
    if (onClick && isUntouched()) onClick();
  }, [onClick]);
  return null;
}

/**
 * Switches to a new version without asking, for the pages before signing in: there is no workout to interrupt there, and
 * nothing else would say that the page is old. Only for a browser that has used the app before; others get the newest one.
 */
export const FreshVersion = () => (navigator.serviceWorker?.controller ? <Switch /> : null);
