import { auth } from "@/auth";

// Optimistic check: send logged-out visitors to the login page before the app
// renders. This only reads the cookie; the real check, including whether the
// login was revoked, is getLoggedInUser in src/lib/session.ts.
export default auth((request) => {
  if (!request.auth) {
    return Response.redirect(new URL("/login", request.nextUrl));
  }
});

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/clients/:path*",
    "/invoices/:path*",
    "/settings/:path*",
  ],
};
