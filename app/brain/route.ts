import { NextResponse } from "next/server";
import { KNOWLEDGE_STUDIOS_URL } from "@/lib/search";

export const dynamic = "force-dynamic";

// What AVA knows is what Knowledge Studios holds, so that's where it's read: she keeps no list of her own.
export const GET = () => NextResponse.redirect(`${KNOWLEDGE_STUDIOS_URL}/catalog`);
