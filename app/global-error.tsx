"use client";

import "@fidelity-imagina/ui/styles.css";
import "./globals.css";
import PageError from "./error";

// Only when the root layout itself fails, so it brings its own html, body and styles.
export default function GlobalError(props: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <html lang="en-AU" className="atl-base">
      <body>
        <title>AVA</title>
        <PageError {...props} />
      </body>
    </html>
  );
}
