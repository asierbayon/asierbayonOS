"use client";

import ErrorScreen from "./error-screen";

export default function PageError({ reset }: { reset: () => void }) {
  // Vinext can also render the fallback on the server without a boundary reset.
  return <ErrorScreen retry={reset ?? (() => window.location.reload())} />;
}
