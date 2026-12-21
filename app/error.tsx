"use client";

import { Button, ErrorScreen } from "@fidelity-imagina/ui";

// Catches the app's frame as well as the pages in it, so a failure takes the whole window.
export default function PageError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <ErrorScreen code={500} standalone reference={error.digest} action={<Button onClick={() => unstable_retry()}>Try again</Button>} />;
}
