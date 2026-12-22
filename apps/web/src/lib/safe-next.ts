/**
 * Куди повернути після входу: лише сторінка цього сайту. `//evil.com`, `/\\evil.com` і подібні браузер
 * розуміє як адресу іншого сайту — посилання з таким next вело б людину на підробку одразу після входу.
 */
export function safeNext(next: string | null | undefined): string {
  if (!next?.startsWith("/")) return "/";
  try {
    const base = "https://site.invalid";
    const url = new URL(next, base);
    // «/a/..//evil.com» після розбору стає «//evil.com» — перевіряємо й результат.
    if (url.origin !== base || url.pathname.startsWith("//")) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}
