import { portalSignOutUrl } from "@fidelity-imagina/auth";
import { PORTAL_URL } from "@/lib/portalAuth";
import { getViewer } from "@/lib/viewer";
import { TopBarShell } from "@/components/TopBarShell";
import { appName } from "@/lib/appName";

export async function TopBar() {
  const [viewer, name] = await Promise.all([getViewer(), appName()]);
  return <TopBarShell appName={name} viewer={viewer} signOutUrl={portalSignOutUrl(PORTAL_URL)} />;
}
