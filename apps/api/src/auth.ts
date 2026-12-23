/**
 * Автентифікація (better-auth): сесії в Postgres, Google, email+пароль, мобільний застосунок (Expo).
 * Сесія = пристрій; «Мої пристрої» й вихід на іншому пристрої — це список сесій.
 */
import { expo } from "@better-auth/expo";
import { accounts, type Database, newId, sessions, users, verifications } from "@musicdb/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, bearer } from "better-auth/plugins";
import { and, count, eq, gt } from "drizzle-orm";
import type { Env } from "./env";
import { type Mailer, resetLetter } from "./services/mail";

export function createAuth(env: Env, db: Database, mailer: Mailer | null = null) {
  const socialProviders =
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
            prompt: "select_account" as const,
          },
        }
      : {};

  return betterAuth({
    appName: "N'Owl",
    baseURL: env.API_URL,
    basePath: "/v1/auth",
    secret: env.AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: users, session: sessions, account: accounts, verification: verifications },
    }),
    trustedOrigins: [...env.webOrigins, `${env.MOBILE_SCHEME}://`, "exp://"],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      requireEmailVerification: false,
      resetPasswordTokenExpiresIn: 3600,
      // Хто змінює пароль через пошту, міг втратити доступ до пристрою — виходимо всюди.
      revokeSessionsOnPasswordReset: true,
      ...(mailer
        ? {
            sendResetPassword: async ({ user, url }, request) => {
              // Не більше трьох листів на годину на одну адресу: інакше формою можна засипати чужу скриньку.
              const [sent] = await db
                .select({ n: count() })
                .from(verifications)
                .where(
                  and(
                    eq(verifications.value, user.id),
                    gt(verifications.createdAt, new Date(Date.now() - 3600_000)),
                  ),
                );
              if ((sent?.n ?? 0) > 3) return;
              const locale = request?.headers.get("accept-language")?.startsWith("en") ? "en" : "uk";
              await mailer.send(resetLetter(user, url, locale));
            },
          }
        : {}),
    },
    socialProviders,
    account: {
      // Старі акаунти переносяться з email без прив'язки до Google: перший вхід через Google зв'яже їх за email.
      accountLinking: { enabled: true, trustedProviders: ["google"] },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 60,
      updateAge: 60 * 60 * 24,
      // Без кешу сесії в cookie: блокування й відкликання пристрою діють миттєво.
      cookieCache: { enabled: false },
    },
    user: {
      deleteUser: { enabled: false },
    },
    advanced: {
      cookiePrefix: "nowl",
      useSecureCookies: env.isProd,
      database: { generateId: () => newId() },
    },
    rateLimit: { enabled: env.isProd, window: 60, max: 30 },
    plugins: [admin({ defaultRole: "user", adminRoles: ["admin"] }), bearer(), expo()],
    databaseHooks: {
      user: {
        create: {
          // Роль адміна — лише коли адресу підтвердив Google. Реєстрація з паролем пошту не перевіряє,
          // тож інакше будь-хто, хто знає адресу з ADMIN_EMAILS, зареєструвався б на неї й став адміном.
          before: async (user) =>
            user.emailVerified &&
            (env.adminEmails.has(user.email.toLowerCase()) || env.ownerEmails.has(user.email.toLowerCase()))
              ? { data: { ...user, role: "admin" } }
              : { data: user },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
