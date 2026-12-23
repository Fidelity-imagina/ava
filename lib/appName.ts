import { getAppName } from "@fidelity-imagina/auth";
import { PORTAL_URL } from "@/lib/portalAuth";

/** This app's name as set on the Atlas Console; the typed one is only for when Atlas can't be reached. Server only. */
export const appName = () => getAppName("ava", "AVA", PORTAL_URL);
