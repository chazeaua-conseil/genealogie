import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Connexion de développement, sans Google OAuth.
 *
 * Ne répond que si NODE_ENV=development ET DEV_LOGIN=1 : en production la
 * route renvoie 404, quelle que soit la configuration. Crée (ou réutilise)
 * l'utilisateur dev@localhost.test et lui ouvre une session Auth.js en base.
 */
export async function GET(request: Request) {
  if (process.env.NODE_ENV !== "development" || process.env.DEV_LOGIN !== "1") {
    return new NextResponse("Not found", { status: 404 });
  }

  const user = await prisma.user.upsert({
    where: { email: "dev@localhost.test" },
    update: {},
    create: { email: "dev@localhost.test", name: "Développeur local" },
  });

  const sessionToken = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 30 * 24 * 3600 * 1000);
  await prisma.session.create({
    data: { sessionToken, userId: user.id, expires },
  });

  const res = NextResponse.redirect(new URL("/", request.url));
  res.cookies.set("authjs.session-token", sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires,
  });
  return res;
}
