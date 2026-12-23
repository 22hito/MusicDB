/**
 * Власник сайту: пошта з OWNER_EMAILS, підтверджена Google. Він завжди адмін, і жоден інший адмін чи модератор не
 * може змінити йому роль, заблокувати його, побачити його пошту й приватні плейлисти або прибрати його публікації.
 * Адмінів призначає і знімає теж лише він. Статус не лежить у базі, тож його не видати через адмінку.
 */
import { type Database, users } from "@musicdb/db";
import { eq } from "drizzle-orm";
import type { Deps, SessionUser } from "../context";
import type { Env } from "../env";
import { forbidden } from "./errors";

export const isOwnerEmail = (env: Env, u: { email: string; emailVerified: boolean }) =>
  u.emailVerified && env.ownerEmails.has(u.email.toLowerCase());

/** db — транзакція, якщо перевірка всередині неї. */
export async function isOwner(
  deps: Deps,
  userId: string | null,
  db: Pick<Database, "select"> = deps.db,
): Promise<boolean> {
  if (!userId || !deps.env.ownerEmails.size) return false;
  const [u] = await db
    .select({ email: users.email, emailVerified: users.emailVerified })
    .from(users)
    .where(eq(users.id, userId));
  return !!u && isOwnerEmail(deps.env, u);
}

/** Дія над чужим акаунтом чи публікацією: власника не чіпає ніхто, крім нього самого. */
export async function guardOwner(
  deps: Deps,
  user: SessionUser,
  targetId: string | null,
  db: Pick<Database, "select"> = deps.db,
) {
  if (targetId !== user.id && (await isOwner(deps, targetId, db)))
    throw forbidden("owner_protected", "Це власник сайту: його акаунт і публікації захищені");
}
