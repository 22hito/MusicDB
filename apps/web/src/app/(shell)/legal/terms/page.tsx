import { pageMeta } from "@/lib/page-meta";
import { getLocale, getT } from "@/lib/server";
import { LegalPage } from "../legal-page";

export const generateMetadata = pageMeta("meta.terms");

const CONTACT = process.env.NEXT_PUBLIC_LEGAL_EMAIL ?? "legal@nowl.example";

export default async function TermsPage() {
  const uk = (await getLocale()) === "uk";
  const t = await getT();
  return (
    <LegalPage title={t("meta.terms")} updated={uk ? "22 грудня 2026" : "22 December 2026"}>
      {uk ? <Ukrainian /> : <English />}
    </LegalPage>
  );
}

function Ukrainian() {
  return (
    <>
      <p>Користуючись N&apos;Owl, ви погоджуєтеся з цими умовами.</p>
      <h2>Акаунт</h2>
      <p>
        Ви відповідаєте за безпеку свого акаунта й дії, виконані з нього. Один акаунт — одна людина; видавати
        себе за іншу людину чи виконавця заборонено.
      </p>
      <h2>Ваш контент</h2>
      <p>
        Завантажуючи пісні, картинки, тексти, рецензії чи повідомлення, ви підтверджуєте, що маєте на них
        права або дозвіл правовласника, і надаєте N&apos;Owl невиключну безоплатну ліцензію зберігати,
        обробляти (зокрема перекодовувати аудіо) і показувати цей контент іншим користувачам у межах сервісу.
        Права на контент лишаються за вами; видалити його можна будь-коли.
      </p>
      <h2>Заборонено</h2>
      <ul>
        <li>контент, що порушує авторські права чи права третіх осіб;</li>
        <li>спам, шахрайство, шкідливі файли;</li>
        <li>цькування, погрози, мова ворожнечі, насильство;</li>
        <li>
          сексуальний контент за участі неповнолітніх — безумовно й з повідомленням компетентних органів;
        </li>
        <li>автоматизований збір даних і обхід обмежень сервісу.</li>
      </ul>
      <h2>Модерація</h2>
      <p>
        Пісні ком&apos;юніті й заявки до каталогу перевіряють модератори. На будь-який контент чи людину можна
        поскаржитися (меню «⋯ → Поскаржитися»), людину — заблокувати. Ми можемо прибирати контент і блокувати
        акаунти, що порушують ці умови.
      </p>
      <h2>Скарги правовласників</h2>
      <p>
        Якщо ви вважаєте, що контент на N&apos;Owl порушує ваші авторські права, надішліть на{" "}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>: посилання на сторінку контенту; опис твору, права на який
        порушено; ваші контактні дані; заяву, що ви є правовласником чи дієте від його імені, і що інформація
        в скарзі достовірна. Ми розглянемо скаргу й, якщо вона обґрунтована, приберемо контент і повідомимо
        автора.
      </p>
      <h2>N&apos;Owl Premium</h2>
      <p>
        Premium — підписка на місяць. Оплата — Telegram Stars у боті N&apos;Owl; підписка продовжується
        автоматично щомісяця, доки ви її не скасуєте. Скасувати можна будь-коли на сторінці Premium або в
        Telegram (Налаштування → Мої зірки): Premium діятиме до кінця оплаченого періоду, наступного списання
        не буде. Кошти за оплачений період не повертаються. Після закінчення підписки завантажене в застосунку
        блокується, але не видаляється.
      </p>
      <h2>Каталог і YouTube</h2>
      <p>
        Метадані каталогу (назви, дати, обкладинки, біографії) надаються для довідки. Відтворення пісень
        каталогу відбувається через офіційний вбудований плеєр YouTube відповідно до{" "}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">
          Умов YouTube
        </a>
        . Коли відео недоступне, грає офіційний 30-секундний уривок Deezer. Уривки в «Жанрі на слух» — теж
        офіційні прев&apos;ю Deezer; N&apos;Owl їх не зберігає.
      </p>
      <p>
        Дати концертів — з відкритих афіш (Вечорниці, numotamo, moemisto, TicketsBox, Gastroli, SoldOut,
        mticket) і з MusicBrainz. Квитки продають квиткові оператори, не N&apos;Owl: дату, місце й ціну
        перевіряйте на їхній сторінці.
      </p>
      <h2>Відповідальність</h2>
      <p>
        Сервіс надається «як є». Ми докладаємо зусиль для стабільної роботи, але не гарантуємо безперервної
        доступності й не відповідаємо за контент, завантажений користувачами.
      </p>
      <h2>Зміни</h2>
      <p>Про суттєві зміни умов повідомимо в застосунку заздалегідь.</p>
      <h2>Контакти</h2>
      <p>
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
      </p>
    </>
  );
}

function English() {
  return (
    <>
      <p>
        By using N&apos;Owl you agree to these terms. If the English and Ukrainian versions differ, the
        Ukrainian one applies.
      </p>
      <h2>Account</h2>
      <p>
        You are responsible for keeping your account secure and for everything done from it. One account is
        for one person; impersonating another person or artist is not allowed.
      </p>
      <h2>Your content</h2>
      <p>
        By uploading songs, images, lyrics, reviews or messages you confirm that you own the rights to them or
        have the rights holder&apos;s permission, and you grant N&apos;Owl a non-exclusive, royalty-free
        licence to store, process (including transcoding audio) and show this content to other users within
        the service. The rights to the content remain yours, and you can delete it at any time.
      </p>
      <h2>Not allowed</h2>
      <ul>
        <li>content that infringes copyright or the rights of third parties;</li>
        <li>spam, fraud and malicious files;</li>
        <li>harassment, threats, hate speech and violence;</li>
        <li>sexual content involving minors, without exception and with a report to the authorities;</li>
        <li>automated data collection and bypassing the limits of the service.</li>
      </ul>
      <h2>Moderation</h2>
      <p>
        Moderators review community songs and catalog submissions. You can report any content or person (menu
        “⋯ → Report”) and block a person. We may remove content and block accounts that break these terms.
      </p>
      <h2>Claims from rights holders</h2>
      <p>
        If you believe that content on N&apos;Owl infringes your copyright, write to{" "}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a> with: a link to the page; a description of the work whose
        rights are infringed; your contact details; and a statement that you are the rights holder or act on
        their behalf and that the information in the claim is accurate. We will review the claim and, if it is
        justified, remove the content and notify its author.
      </p>
      <h2>N&apos;Owl Premium</h2>
      <p>
        Premium is a monthly subscription paid with Telegram Stars in the N&apos;Owl bot. It renews
        automatically every month until you cancel it. You can cancel at any time on the Premium page or in
        Telegram (Settings → My Stars): Premium stays active until the end of the paid period and there are no
        further charges. Payments for a period already paid are not refunded. When the subscription ends,
        music downloaded in the app is locked but not deleted.
      </p>
      <h2>Catalog and YouTube</h2>
      <p>
        Catalog metadata (titles, dates, covers, biographies) is provided for reference. Catalog songs play
        through the official embedded YouTube player under the{" "}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">
          YouTube Terms
        </a>
        . When a video isn&apos;t available, an official 30-second clip is played from Deezer. The clips in
        “Genre by ear” are official Deezer previews too; N&apos;Owl does not store them.
      </p>
      <p>
        Concert dates come from public listings (Vechornytsi, numotamo, moemisto, TicketsBox, Gastroli,
        SoldOut, mticket) and from MusicBrainz. Tickets are sold by ticket operators, not by N&apos;Owl: check
        the date, venue and price on their page.
      </p>
      <h2>Liability</h2>
      <p>
        The service is provided “as is”. We work to keep it stable but do not guarantee uninterrupted
        availability and are not responsible for content uploaded by users.
      </p>
      <h2>Changes</h2>
      <p>We will announce significant changes to these terms in the app in advance.</p>
      <h2>Contact</h2>
      <p>
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
      </p>
    </>
  );
}
