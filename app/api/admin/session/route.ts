import { NextResponse } from "next/server";
import {
  clearSessionCookies,
  currentAdminSession,
  requireAdminMutation,
  setSessionCookies,
} from "@/lib/admin-session";
import {
  AdminLoginError,
  fetchAdminIdentity,
  forwardMutationHeaders,
  loginAdmin,
  newCsrfToken,
  proxyAdminRequest,
} from "@/lib/admin-bff";

export async function GET() {
  const session = await currentAdminSession();
  if (!session)
    return NextResponse.json(
      { code: "ADMIN_AUTH_REQUIRED", message: "Admin authentication required" },
      { status: 401 },
    );
  const identity = await fetchAdminIdentity(session);
  if (!identity)
    return NextResponse.json(
      { code: "ADMIN_SESSION_EXPIRED", message: "Admin session expired" },
      { status: 401 },
    );
  return NextResponse.json({
    success: true,
    data: { authenticated: true, actorId: identity.id, identity },
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    email?: string;
    password?: string;
  } | null;
  if (!body?.email || !body.password)
    return NextResponse.json(
      { code: "VALIDATION_FAILED", message: "Email and password are required" },
      { status: 400 },
    );
  try {
    const result = await loginAdmin({
      email: body.email.trim(),
      password: body.password,
    });
    const response = NextResponse.json({
      success: true,
      data: {
        authenticated: true,
        actorId: result.identity.id,
        identity: result.identity,
      },
    });
    setSessionCookies(response, result.token, newCsrfToken(), result.maxAge);
    return response;
  } catch (error) {
    if (error instanceof AdminLoginError) {
      return NextResponse.json(
        { code: error.code, message: error.message },
        { status: error.status >= 400 ? error.status : 401 },
      );
    }
    return NextResponse.json(
      {
        code: "BACKEND_UNAVAILABLE",
        message: error instanceof Error ? error.message : "Admin login failed",
      },
      { status: 502 },
    );
  }
}

export async function DELETE(request: Request) {
  const response = NextResponse.json({ success: true, data: null });
  clearSessionCookies(response);

  const session = await requireAdminMutation(request);
  if (!(session instanceof Response)) {
    try {
      const backendResponse = await proxyAdminRequest(
        "/admin/auth/logout",
        session,
        { method: "POST", headers: forwardMutationHeaders(request) },
      );
      const requestId = backendResponse.headers.get("x-request-id");
      if (requestId) {
        response.headers.set("x-request-id", requestId);
      }
    } catch {
      // Backend logout errors can be safely ignored - cookies are already cleared
    }
  }

  return response;
}
