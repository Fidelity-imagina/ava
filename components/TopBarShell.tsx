"use client";

import { usePathname, useRouter } from "next/navigation";
import { AppHeader, ProfileMenu, useScreenName } from "@fidelity-imagina/ui";

export interface TopBarViewer {
  name: string;
  photo: string | null;
  role: string | null;
  canEdit: boolean;
}

// Each screen's name, shown in the bar (ATLAS 3.8: the header carries the screen's name).
const SCREENS: Record<string, string> = { "/": "AVA", "/brain": "AVA's brain", "/intro": "Meet AVA" };

// The kit header, which is the page's header: ATLAS and the screen's name on the left; View only, the app dock and the
// profile, then imagina's signature, on the right.
export function TopBarShell({ viewer, signOutUrl }: { viewer: TopBarViewer | null; signOutUrl: string }) {
  const router = useRouter();
  const path = usePathname();
  const screen = useScreenName(SCREENS[path] ?? "AVA");
  return (
    <AppHeader
      name={screen}
      profile={
        viewer && (
          <ProfileMenu
            name={viewer.name}
            role={viewer.role ?? "Staff"}
            image={viewer.photo}
            onSignOut={() => window.location.assign(signOutUrl)}
            items={[
              { label: "Meet AVA", onClick: () => router.push("/intro"), current: path === "/intro" },
              { label: "AVA's brain", onClick: () => router.push("/brain"), current: path === "/brain" },
            ]}
          />
        )
      }
    >
      {viewer && !viewer.canEdit && <span className="topbar-badge">View only</span>}
    </AppHeader>
  );
}
