import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { twoFactor } from "better-auth/plugins/two-factor";
import { prisma } from "./db";
import { sendEmail, emailLayout } from "./email";

const appUrl = process.env.APP_URL ?? "http://localhost:3100";

export const auth = betterAuth({
  appName: "BuffetApp",
  baseURL: appUrl,
  secret: process.env.AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  trustedOrigins: [appUrl],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Restablece tu contraseña · BuffetApp",
        html: emailLayout("Restablecer contraseña", "Pulsa el botón para elegir una contraseña nueva. El enlace caduca en 1 hora.", { href: url, label: "Elegir contraseña" }),
        text: `Restablece tu contraseña: ${url}`,
      });
    },
  },
  socialProviders:
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? { google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET } }
      : {},
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: { enabled: true, window: 60, max: 30 },
  advanced: {
    useSecureCookies: appUrl.startsWith("https://"),
    cookiePrefix: "ba",
  },
  plugins: [
    magicLink({
      expiresIn: 60 * 15,
      sendMagicLink: async ({ email, url }) => {
        await sendEmail({
          to: email,
          subject: "Tu enlace de acceso · BuffetApp",
          html: emailLayout("Accede a BuffetApp", "Pulsa el botón para entrar. El enlace caduca en 15 minutos.", { href: url, label: "Entrar" }),
          text: `Entra en BuffetApp: ${url}`,
        });
      },
    }),
    twoFactor({ issuer: "BuffetApp" }),
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
