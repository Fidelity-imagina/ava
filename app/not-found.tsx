import { ButtonLink, ErrorScreen } from "@fidelity-imagina/ui";

export default function NotFound() {
  return <ErrorScreen code={404} standalone action={<ButtonLink href="/">Back to AVA</ButtonLink>} />;
}
