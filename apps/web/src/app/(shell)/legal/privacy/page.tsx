import { pageMeta } from "@/lib/page-meta";
import { getLocale, getT } from "@/lib/server";
import { LegalPage } from "../legal-page";

export const generateMetadata = pageMeta("meta.privacy");

const CONTACT = process.env.NEXT_PUBLIC_LEGAL_EMAIL ?? "privacy@nowl.example";

export default async function PrivacyPage() {
  const uk = (await getLocale()) === "uk";
  const t = await getT();
  return (
    <LegalPage title={t("meta.privacy")} updated={uk ? "22 грудня 2026" : "22 December 2026"}>
      {uk ? <Ukrainian /> : <English />}
    </LegalPage>
  );
}

function Ukrainian() {
  return (
    <>
      <p>
        Ця політика пояснює, які дані збирає N&apos;Owl (сайт і мобільний застосунок), навіщо, де вони
        зберігаються і як ними керувати.
      </p>
      <h2>Які дані ми збираємо</h2>
      <ul>
        <li>
          <b>Акаунт:</b> email, ім&apos;я, фото профілю (від Google або завантажене вами), ім&apos;я
          користувача, опис профілю.
        </li>
        <li>
          <b>Активність:</b> прослуховування (трек, час, тривалість, звідки відтворено), вподобання,
          плейлисти, підписки, оцінки й рецензії.
        </li>
        <li>
          <b>Спілкування:</b> особисті повідомлення, вкладення, дописи в обговореннях, скарги.
        </li>
        <li>
          <b>Завантажені файли:</b> аудіо пісень ком&apos;юніті, картинки, скріншоти баг-репортів.
        </li>
        <li>
          <b>Ігри й сповіщення:</b> результати «Пісні дня» та голоси в «Батлі тижня» (без акаунта — під
          випадковим ключем браузера); адреса сповіщень браузера й часовий пояс, якщо ви їх увімкнули.
        </li>
        <li>
          <b>Технічні дані:</b> IP-адреса й рядок браузера/застосунку для кожного входу (список «Пристрої»),
          журнали помилок.
        </li>
      </ul>
      <h2>Навіщо</h2>
      <ul>
        <li>Надання сервісу: відтворення, бібліотека, синхронізація між пристроями, повідомлення.</li>
        <li>
          Персоналізація: рекомендації, «Схожий смак», полиці на головній — на основі ваших прослуховувань і
          вподобань.
        </li>
        <li>Безпека й модерація: протидія спаму, розгляд скарг, блокування порушників.</li>
        <li>Статистика: лічильники прослуховувань і чарти (агреговано, без розкриття особи).</li>
      </ul>
      <p>Ми не продаємо персональні дані й не показуємо персоналізовану рекламу.</p>
      <h2>Де зберігаються дані</h2>
      <p>
        База даних — PostgreSQL у хмарного провайдера; файли — у сховищі Cloudflare R2 (приватному, доступ
        лише за тимчасовими підписаними посиланнями). Відтворення пісень каталогу відбувається через
        вбудований плеєр YouTube — на нього поширюється{" "}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
          Політика конфіденційності Google
        </a>
        . Коли відео недоступне, грає офіційний 30-секундний уривок із серверів Deezer. Звідти ж браузер
        напряму вантажить уривки для «Жанру на слух» — Deezer бачить при цьому вашу IP-адресу.
      </p>
      <h2>Cookies</h2>
      <p>
        Використовуємо лише необхідні cookies: сесію входу й налаштування вигляду (тема, акцентний колір,
        мова). Сторонніх рекламних чи аналітичних cookies немає.
      </p>
      <h2>Видимість</h2>
      <p>
        Публічні плейлисти, профіль, оцінки й рецензії, дописи в обговореннях бачать інші користувачі. У
        налаштуваннях можна зробити профіль приватним — тоді прослуховування й топ виконавців бачать лише
        взаємні підписники. Email нікому не показується.
      </p>
      <h2>Ваші права</h2>
      <ul>
        <li>Змінити дані профілю — у «Налаштуваннях».</li>
        <li>Очистити історію прослуховувань, вийти на будь-якому пристрої.</li>
        <li>
          <b>Видалити акаунт</b> — «Налаштування → Видалити акаунт»: особисті дані видаляються одразу; ваші
          дописи в обговореннях лишаються без імені автора, текст особистих повідомлень стирається.
        </li>
        <li>Запросити копію своїх даних — на адресу нижче.</li>
      </ul>
      <h2>Вік</h2>
      <p>Сервіс призначений для осіб від 13 років.</p>
      <h2>Контакти</h2>
      <p>
        Питання щодо даних: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
      </p>
    </>
  );
}

function English() {
  return (
    <>
      <p>
        This policy explains what data N&apos;Owl (the website and the mobile app) collects, why, where it is
        stored and how you can manage it. If the English and Ukrainian versions differ, the Ukrainian one
        applies.
      </p>
      <h2>What we collect</h2>
      <ul>
        <li>
          <b>Account:</b> email, name, profile photo (from Google or uploaded by you), username, bio.
        </li>
        <li>
          <b>Activity:</b> listening history (track, time, duration, where it was played from), likes,
          playlists, follows, ratings and reviews.
        </li>
        <li>
          <b>Communication:</b> private messages, attachments, discussion posts, reports.
        </li>
        <li>
          <b>Uploads:</b> audio of community songs, images, screenshots in bug reports.
        </li>
        <li>
          <b>Games and notifications:</b> your Song of the day results and Battle of the week votes (without
          an account, under a random browser key); your browser&apos;s notification address and time zone if
          you turn them on.
        </li>
        <li>
          <b>Technical data:</b> the IP address and browser or app string for every sign-in (the “Devices”
          list), error logs.
        </li>
      </ul>
      <h2>Why</h2>
      <ul>
        <li>To run the service: playback, library, sync between devices, messages.</li>
        <li>
          Personalisation: recommendations, “Similar taste” and shelves on the home page, based on what you
          play and like.
        </li>
        <li>Safety and moderation: fighting spam, handling reports, blocking offenders.</li>
        <li>Statistics: play counters and charts (aggregated, without revealing who you are).</li>
      </ul>
      <p>We do not sell personal data and do not show personalised advertising.</p>
      <h2>Where data is stored</h2>
      <p>
        The database is PostgreSQL at a cloud provider; files are kept in Cloudflare R2 storage (private, with
        access only through temporary signed links). Catalog songs play through the embedded YouTube player,
        which is covered by the{" "}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
          Google Privacy Policy
        </a>
        . When a video isn&apos;t available, an official 30-second clip is played from Deezer. The clips in
        “Genre by ear” also load straight from Deezer, which sees your IP address when they do.
      </p>
      <h2>Cookies</h2>
      <p>
        We use only necessary cookies: your sign-in session and display settings (theme, accent colour,
        language). There are no third-party advertising or analytics cookies.
      </p>
      <h2>Visibility</h2>
      <p>
        Other users can see public playlists, your profile, ratings and reviews, and discussion posts. In the
        settings you can make your profile private; then only mutual followers see what you play and your top
        artists. Your email is never shown to anyone.
      </p>
      <h2>Your rights</h2>
      <ul>
        <li>Change your profile data in Settings.</li>
        <li>Clear your listening history and sign out on any device.</li>
        <li>
          <b>Delete your account</b> in “Settings → Delete account”: personal data is removed immediately,
          your discussion posts stay without the author&apos;s name, and the text of private messages is
          erased.
        </li>
        <li>Request a copy of your data at the address below.</li>
      </ul>
      <h2>Age</h2>
      <p>The service is intended for people aged 13 and over.</p>
      <h2>Contact</h2>
      <p>
        Questions about your data: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
      </p>
    </>
  );
}
