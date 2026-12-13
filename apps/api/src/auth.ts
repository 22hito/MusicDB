/**
 * Автентифікація (better-auth): сесії в Postgres, Google, email+пароль, мобільний застосунок (Expo).
 * Сесія = пристрій; «Мої пристрої» й вихід на іншому пристрої — це список сесій.
 */
import { expo } from "@better-auth/expo";
import { accounts, type Database, newId, sessions, users, verifications } from "@musicdb/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, bearer } from "better-auth/plugins";
import type { Env } from "./env";
import { brandedMail, type Mailer } from "./services/mailer";

/**
 * Лист не має ламати реєстрацію чи запит на скидання: помилку провайдера записуємо в журнал, а людині
 * відповідаємо як завжди (до того ж однакова відповідь не видає, чи існує акаунт).
 */
async function sendSafely(mailer: Mailer, mail: Parameters<Mailer["send"]>[0]) {
  try {
    await mailer.send(mail);
  } catch (err) {
    console.error("[mail] не вдалося надіслати лист", {
      to: mail.to,
      subject: mail.subject,
      err: String(err),
    });
  }
}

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
      // Вхід не блокується без підтвердження (пошта може бути не налаштована), але підтверджений email
      // потрібен, щоб пізніший вхід через Google зв'язався з цим акаунтом (захист від захоплення).
      requireEmailVerification: false,
      resetPasswordTokenExpiresIn: 60 * 60,
      // Після зміни пароля всі сесії (пристрої) завершуються — якщо пароль знав хтось інший, він випаде.
      revokeSessionsOnPasswordReset: true,
      ...(mailer
        ? {
            sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
              await sendSafely(
                mailer,
                brandedMail({
                  to: user.email,
                  subject: "Відновлення пароля N'Owl",
                  heading: "Новий пароль",
                  intro:
                    "Хтось (сподіваємось, ви) попросив змінити пароль до вашого акаунта N'Owl. Посилання діє годину.",
                  action: { label: "Задати новий пароль", url },
                  outro: "Якщо це були не ви — просто проігноруйте лист, пароль не зміниться.",
                }),
              );
            },
          }
        : {}),
    },
    ...(mailer
      ? {
          emailVerification: {
            sendOnSignUp: true,
            autoSignInAfterVerification: true,
            expiresIn: 60 * 60 * 24,
            sendVerificationEmail: async ({ user, url }: { user: { email: string }; url: string }) => {
              await sendSafely(
                mailer,
                brandedMail({
                  to: user.email,
                  subject: "Підтвердіть email у N'Owl",
                  heading: "Ласкаво просимо до N'Owl",
                  intro: "Підтвердіть адресу — так ви зможете відновити пароль і входити через Google.",
                  action: { label: "Підтвердити email", url },
                  outro: "Якщо ви не реєструвалися в N'Owl — проігноруйте лист.",
                }),
              );
            },
          },
        }
      : {}),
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
          before: async (user) =>
            env.adminEmails.has(user.email.toLowerCase())
              ? { data: { ...user, role: "admin" } }
              : { data: user },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
