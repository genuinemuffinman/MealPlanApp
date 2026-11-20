import { NextResponse } from "next/server";
import { assertAuthConfig, createSession, SESSION_COOKIE, sessionCookieOptions, verifyPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertAuthConfig();
    const body = await request.json();
    const username = typeof body?.username === "string" ? body.username : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const valid = username === process.env.MEALPLAN_ADMIN_USERNAME && await verifyPassword(password, process.env.MEALPLAN_ADMIN_PASSWORD_HASH ?? "");
    if (!valid) return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    const token = await createSession();
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    return response;
  } catch (error) {
    console.error("Authentication configuration or login failure", error);
    return NextResponse.json({ error: "Authentication is not configured." }, { status: 503 });
  }
}
