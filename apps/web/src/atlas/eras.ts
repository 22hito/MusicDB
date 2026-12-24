/** Доби хронології: усе до 1900 року разом (там лише кілька стилів), далі по десятиліттях. */
import type { Locale } from "@musicdb/i18n/core";

export const ERAS: { start: number; text: Record<Locale, string> }[] = [
  {
    start: 1600,
    text: {
      uk: "Записів ще немає: музика живе в нотах, церквах, палацах і в пам'яті тих, хто співає.",
      en: "No recordings yet: music lives in scores, churches, palaces and in the memory of those who sing.",
    },
  },
  {
    start: 1910,
    text: {
      uk: "Грамплатівка стає звичною річчю, і вперше можна почути музикантів з іншого міста, не виходячи з дому.",
      en: "The record becomes an everyday thing, and for the first time you can hear players from another city at home.",
    },
  },
  {
    start: 1920,
    text: {
      uk: "Радіо й електричний запис: мікрофон ловить тихий голос і гітару, яких раніше не було чути.",
      en: "Radio and electrical recording: the microphone catches a quiet voice and a guitar that used to be lost.",
    },
  },
  {
    start: 1930,
    text: {
      uk: "Доба великих танцювальних оркестрів. Джаз стає популярною музикою, під нього танцюють усі.",
      en: "The age of big dance bands. Jazz is the popular music, and everyone dances to it.",
    },
  },
  {
    start: 1940,
    text: {
      uk: "Склади меншають, гітара підключається до підсилювача, а магнітна стрічка дозволяє різати й склеювати звук.",
      en: "Bands get smaller, the guitar plugs into an amplifier, and tape makes it possible to cut and splice sound.",
    },
  },
  {
    start: 1950,
    text: {
      uk: "Підлітки вперше отримують власну музику. З'являються електрогітара масового виробництва й платівки-синглі.",
      en: "Teenagers get their own music for the first time, along with mass-produced electric guitars and the 45 rpm single.",
    },
  },
  {
    start: 1960,
    text: {
      uk: "Альбом стає окремим твором, студія — інструментом. Ямайка винаходить ска, а Детройт і Мемфіс — соул.",
      en: "The album becomes a work of its own and the studio an instrument. Jamaica invents ska; Detroit and Memphis make soul.",
    },
  },
  {
    start: 1970,
    text: {
      uk: "Найщедріше десятиліття: важкий рок стає металом, фанк — диско, даб вигадує ремікс, а в Бронксі починається хіп-хоп.",
      en: "The most generous decade: hard rock turns into metal, funk into disco, dub invents the remix, and hip-hop starts in the Bronx.",
    },
  },
  {
    start: 1980,
    text: {
      uk: "Драм-машини й семплери дешевшають. Щоб зробити трек, більше не потрібен гурт, і з'являються хаус і техно.",
      en: "Drum machines and samplers get cheap. You no longer need a band to make a track, and house and techno appear.",
    },
  },
  {
    start: 1990,
    text: {
      uk: "Рейви, незалежні лейбли й комп'ютер удома. Електронна музика ділиться на десятки гілок.",
      en: "Raves, independent labels and a computer at home. Electronic music splits into dozens of branches.",
    },
  },
  {
    start: 2000,
    text: {
      uk: "Файли замість дисків: музика розходиться інтернетом, а новий стиль може вирости з одного форуму чи радіо.",
      en: "Files instead of discs: music spreads online, and a new style can grow out of one forum or radio station.",
    },
  },
  {
    start: 2010,
    text: {
      uk: "Стримінг і соцмережі. Межі жанрів тануть: артисти змішують усе, що чули, а стилі народжуються в плейлистах.",
      en: "Streaming and social media. Genre borders melt: artists mix everything they have heard, and styles are born in playlists.",
    },
  },
];

export const eraOf = (year: number) => (year < 1910 ? 1600 : Math.min(2010, Math.floor(year / 10) * 10));
