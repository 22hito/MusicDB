/**
 * Хто в кого вчився. Кожен зв'язок між родинами має пояснення, що саме взято, і пару пісень, де це чути:
 * спершу джерело, потім спадкоємець. Лише такі пари, де запозичення підтверджене (той самий твір, семпл,
 * указане авторство або слова самих музикантів); посилання на джерело — в полі source.
 */
import type { Locale } from "@musicdb/i18n/core";

/** root — без попередника цього жанру не було б; loan — узяв прийом чи звук; mutual — вплив ішов в обидва боки. */
export type LinkKind = "root" | "loan" | "mutual";

/** circa — рік приблизний. */
export type Song = { artist: string; title: string; year: number; circa?: boolean };

type Text = Record<Locale, string>;

export type LineageLink = {
  from: string;
  to: string;
  kind: LinkKind;
  /** Що взято — кілька слів. */
  took: Text;
  /** Чому ми це знаємо й що слухати. */
  proof: Text;
  before: Song | null;
  after: Song;
  source: string;
};

const wiki = (page: string) => `https://en.wikipedia.org/wiki/${page}`;

export const lineage: LineageLink[] = [
  {
    from: "blues",
    to: "jazz",
    kind: "root",
    took: { uk: "дванадцятитактова форма й «сині» ноти", en: "the twelve-bar form and blue notes" },
    proof: {
      uk: "На записі Бессі Сміт грає корнет Луї Армстронга. За три роки він записує власний шедевр, і це теж дванадцятитактовий блюз.",
      en: "Louis Armstrong plays cornet on Bessie Smith's record. Three years later he cuts his own masterpiece, and it is a twelve-bar blues too.",
    },
    before: { artist: "Bessie Smith", title: "St. Louis Blues", year: 1925 },
    after: { artist: "Louis Armstrong", title: "West End Blues", year: 1928 },
    source: wiki("West_End_Blues"),
  },
  {
    from: "blues",
    to: "rock",
    kind: "root",
    took: {
      uk: "самі пісні, гітарні фрази й подача голосу",
      en: "the songs themselves, guitar licks and vocal attack",
    },
    proof: {
      uk: "Та сама пісня з різницею в три роки: спершу блюзовий хіт Торнтон, потім рок-н-рольний темп Преслі.",
      en: "The same song three years apart: first Thornton's blues hit, then Presley's rock and roll tempo.",
    },
    before: { artist: "Big Mama Thornton", title: "Hound Dog", year: 1953 },
    after: { artist: "Elvis Presley", title: "Hound Dog", year: 1956 },
    source: wiki("Hound_Dog_(song)"),
  },
  {
    from: "blues",
    to: "soul-funk",
    kind: "root",
    took: {
      uk: "будова пісні та переклик співака з гуртом",
      en: "song form and the call between singer and band",
    },
    proof: {
      uk: "Обидві пісні тримаються на дванадцяти тактах. Рей Чарльз додав до них церковний переклик із хором, і з цього поєднання виріс соул.",
      en: "Both songs sit on twelve bars. Ray Charles added a gospel call and response, and soul grew out of that mix.",
    },
    before: { artist: "T-Bone Walker", title: "Call It Stormy Monday", year: 1947 },
    after: { artist: "Ray Charles", title: "What'd I Say", year: 1959 },
    source: wiki("What'd_I_Say"),
  },
  {
    from: "country-folk",
    to: "rock",
    kind: "root",
    took: { uk: "пісня й струнний драйв блюграсу", en: "the song and the string-band drive of bluegrass" },
    proof: {
      uk: "Вальс Білла Монро Преслі перетворив на швидку пісню на чотири й видав на зворотному боці свого першого синглу.",
      en: "Presley turned Bill Monroe's waltz into a fast four and put it on the B-side of his first single.",
    },
    before: { artist: "Bill Monroe", title: "Blue Moon of Kentucky", year: 1946 },
    after: { artist: "Elvis Presley", title: "Blue Moon of Kentucky", year: 1954 },
    source: wiki("Blue_Moon_of_Kentucky"),
  },
  {
    from: "jazz",
    to: "soul-funk",
    kind: "loan",
    took: { uk: "фраза духових і ґрув на одному акорді", en: "a horn line and a groove on one chord" },
    proof: {
      uk: "Співавтор «Cold Sweat» Пі-Ві Елліс сам розповів, що партія духових виросла з «So What» Майлза Девіса.",
      en: "Co-writer Pee Wee Ellis said himself that the horn line of “Cold Sweat” came from Miles Davis's “So What”.",
    },
    before: { artist: "Miles Davis", title: "So What", year: 1959 },
    after: { artist: "James Brown", title: "Cold Sweat", year: 1967 },
    source: wiki("Cold_Sweat"),
  },
  {
    from: "jazz",
    to: "hip-hop",
    kind: "loan",
    took: { uk: "семпл: фортепіанний риф цілком", en: "a sample: the whole piano riff" },
    proof: {
      uk: "Us3 узяли справжній запис Гербі Генкока й читають реп поверх нього.",
      en: "Us3 took Herbie Hancock's actual recording and rap over it.",
    },
    before: { artist: "Herbie Hancock", title: "Cantaloupe Island", year: 1964 },
    after: { artist: "Us3", title: "Cantaloop (Flip Fantasia)", year: 1993 },
    source: wiki("Cantaloop_(Flip_Fantasia)"),
  },
  {
    from: "latin",
    to: "jazz",
    kind: "mutual",
    took: {
      uk: "ритм босанови; назад пішла джазова гармонія",
      en: "the bossa nova rhythm; jazz harmony travelled back",
    },
    proof: {
      uk: "Одна мелодія Жобіна: спершу в Ріо, а через три роки як американський джазовий хіт. Скільки джазу було в босанові від початку, дослідники досі сперечаються.",
      en: "One Jobim tune: first in Rio, three years later as an American jazz hit. How much jazz was in bossa nova from the start is still argued about.",
    },
    before: { artist: "João Gilberto", title: "Desafinado", year: 1959 },
    after: { artist: "Stan Getz", title: "Desafinado", year: 1962 },
    source: wiki("Desafinado"),
  },
  {
    from: "rock",
    to: "metal",
    kind: "root",
    took: { uk: "важкий риф і перевантажена гітара", en: "the heavy riff and the overdriven guitar" },
    proof: {
      uk: "Cream будують усю пісню на одному рифі. Black Sabbath беруть той самий прийом, уповільнюють його й роблять похмурим.",
      en: "Cream build a whole song on one riff. Black Sabbath take the same idea, slow it down and turn it dark.",
    },
    before: { artist: "Cream", title: "Sunshine of Your Love", year: 1967 },
    after: { artist: "Black Sabbath", title: "Black Sabbath", year: 1970 },
    source: wiki("Heavy_metal_music"),
  },
  {
    from: "rock",
    to: "pop",
    kind: "loan",
    took: { uk: "вибуховий гітарний приспів", en: "the explosive guitar chorus" },
    proof: {
      uk: "Після виходу «good 4 u» двох авторів «Misery Business» дописали до співавторів через схожість.",
      en: "After “good 4 u” came out, two writers of “Misery Business” were added to its credits because of the similarity.",
    },
    before: { artist: "Paramore", title: "Misery Business", year: 2007 },
    after: { artist: "Olivia Rodrigo", title: "good 4 u", year: 2021 },
    source: wiki("Good_4_U"),
  },
  {
    from: "rock",
    to: "hip-hop",
    kind: "mutual",
    took: { uk: "гітарний риф; рок натомість отримав реп", en: "a guitar riff; rock got rap in return" },
    proof: {
      uk: "Run-DMC перечитали пісню Aerosmith разом із самими Aerosmith. Для реп-року це відправна точка.",
      en: "Run-DMC redid the Aerosmith song together with Aerosmith. It is the touchstone of rap rock.",
    },
    before: { artist: "Aerosmith", title: "Walk This Way", year: 1975 },
    after: { artist: "Run-DMC", title: "Walk This Way", year: 1986 },
    source: wiki("Walk_This_Way"),
  },
  {
    from: "soul-funk",
    to: "hip-hop",
    kind: "root",
    took: { uk: "барабанний брейк", en: "the drum break" },
    proof: {
      uk: "Кілька тактів барабанщика Клайда Стабблфілда — серед найчастіше семплованих у хіп-хопі. Public Enemy зробили з них гімн.",
      en: "A few bars by drummer Clyde Stubblefield are among the most sampled in hip-hop. Public Enemy built an anthem on them.",
    },
    before: { artist: "James Brown", title: "Funky Drummer", year: 1970 },
    after: { artist: "Public Enemy", title: "Fight the Power", year: 1989 },
    source: wiki("Fight_the_Power_(Public_Enemy_song)"),
  },
  {
    from: "soul-funk",
    to: "electronic",
    kind: "root",
    took: { uk: "голос диско й рівна бочка", en: "the disco voice and the steady kick" },
    proof: {
      uk: "Голос Лолеатти Голловей із диско-синглу вирізали семплером і поклали на хаус-біт.",
      en: "Loleatta Holloway's voice was cut from a disco single with a sampler and laid over a house beat.",
    },
    before: { artist: "Loleatta Holloway", title: "Love Sensation", year: 1980 },
    after: { artist: "Black Box", title: "Ride on Time", year: 1989 },
    source: wiki("Ride_on_Time"),
  },
  {
    from: "soul-funk",
    to: "pop",
    kind: "loan",
    took: { uk: "ґрув і скандування", en: "the groove and the chant" },
    proof: {
      uk: "2015 року музикантів The Gap Band офіційно додали до авторів «Uptown Funk» через схожість.",
      en: "In 2015 members of The Gap Band were officially added as writers of “Uptown Funk” because of the similarity.",
    },
    before: { artist: "The Gap Band", title: "Oops Up Side Your Head", year: 1979 },
    after: { artist: "Mark Ronson", title: "Uptown Funk", year: 2014 },
    source: wiki("Uptown_Funk"),
  },
  {
    from: "reggae",
    to: "hip-hop",
    kind: "root",
    took: {
      uk: "саунд-системи й тостинг, начитка під ритм",
      en: "sound systems and toasting, talking over the beat",
    },
    proof: {
      uk: "Діджей Кул Герк виріс у Кінгстоні й приніс ідею саунд-системи на вечірки в Бронкс. А «Bam Bam» репери семплують досі, як Лорін Гілл у «Lost Ones».",
      en: "DJ Kool Herc grew up in Kingston and brought the sound-system idea to parties in the Bronx. Rappers still sample “Bam Bam”, as Lauryn Hill does in “Lost Ones”.",
    },
    before: { artist: "Sister Nancy", title: "Bam Bam", year: 1982 },
    after: { artist: "Lauryn Hill", title: "Lost Ones", year: 1998 },
    source: wiki("DJ_Kool_Herc"),
  },
  {
    from: "reggae",
    to: "electronic",
    kind: "loan",
    took: { uk: "голос, бас і луна дабу", en: "the voice, the bass and dub echo" },
    proof: {
      uk: "The Prodigy взяли приспів Макса Ромео цілком і вставили між швидкими брейкбітами.",
      en: "The Prodigy took Max Romeo's chorus whole and dropped it between fast breakbeats.",
    },
    before: { artist: "Max Romeo", title: "Chase the Devil", year: 1976 },
    after: { artist: "The Prodigy", title: "Out of Space", year: 1992 },
    source: wiki("Out_of_Space_(song)"),
  },
  {
    from: "electronic",
    to: "pop",
    kind: "loan",
    took: { uk: "хаусний біт і синтезаторний бас", en: "the house beat and the synth bass" },
    proof: {
      uk: "Авторів хаус-хіта Robin S. вказано серед авторів «Break My Soul».",
      en: "The writers of Robin S.'s house hit are credited among the writers of “Break My Soul”.",
    },
    before: { artist: "Robin S.", title: "Show Me Love", year: 1993 },
    after: { artist: "Beyoncé", title: "Break My Soul", year: 2022 },
    source: wiki("Break_My_Soul"),
  },
  {
    from: "hip-hop",
    to: "pop",
    kind: "loan",
    took: { uk: "начитка в куплеті", en: "a rapped verse" },
    proof: {
      uk: "«Rapture» стала першою піснею з репом на вершині американського чарту. Блонді називають у ній Грендмайстра Флеша на ім'я.",
      en: "“Rapture” was the first US number one to feature rap. Blondie mention Grandmaster Flash in it by name.",
    },
    before: { artist: "Grandmaster Flash", title: "Freedom", year: 1980 },
    after: { artist: "Blondie", title: "Rapture", year: 1981 },
    source: wiki("Rapture_(Blondie_song)"),
  },
  {
    from: "hip-hop",
    to: "metal",
    kind: "mutual",
    took: {
      uk: "реп замість співу; хіп-хоп отримав важкі гітари",
      en: "rap instead of singing; hip-hop got heavy guitars",
    },
    proof: {
      uk: "Anthrax записали пісню Public Enemy разом із самими Public Enemy, задовго до ню-металу.",
      en: "Anthrax recorded the Public Enemy song together with Public Enemy, long before nu metal.",
    },
    before: { artist: "Public Enemy", title: "Bring the Noise", year: 1987 },
    after: { artist: "Anthrax", title: "Bring the Noise", year: 1991 },
    source: wiki("Bring_the_Noise"),
  },
  {
    from: "hip-hop",
    to: "world",
    kind: "loan",
    took: { uk: "реп і біт під народну мелодію", en: "rap and a beat under a folk tune" },
    proof: {
      uk: "Kalush Orchestra читають реп, а приспів ведуть сопілка й теленка, традиційні українські духові.",
      en: "Kalush Orchestra rap, while the hook belongs to the sopilka and the telenka, traditional Ukrainian woodwinds.",
    },
    before: null,
    after: { artist: "Kalush Orchestra", title: "Stefania", year: 2022 },
    source: wiki("Stefania_(song)"),
  },
  {
    from: "classical",
    to: "experimental",
    kind: "loan",
    took: {
      uk: "ноти канону, розтягнуті до невпізнання",
      en: "the notes of a canon, stretched beyond recognition",
    },
    proof: {
      uk: "Другу половину альбому «Discreet Music» Браян Іно зробив із Канону Пахельбеля: музиканти грають його уривки в різному темпі.",
      en: "Brian Eno made the second half of “Discreet Music” out of Pachelbel's Canon: the players repeat fragments of it at different speeds.",
    },
    before: { artist: "Johann Pachelbel", title: "Canon in D", year: 1690, circa: true },
    after: { artist: "Brian Eno", title: "Fullness of Wind", year: 1975 },
    source: wiki("Discreet_Music"),
  },
  {
    from: "experimental",
    to: "electronic",
    kind: "loan",
    took: { uk: "гітарний візерунок мінімалістів", en: "a minimalist guitar pattern" },
    proof: {
      uk: "The Orb побудували трек на семплі п'єси Стіва Райша, яку записав Пет Метіні.",
      en: "The Orb built the track on a sample of Steve Reich's piece as recorded by Pat Metheny.",
    },
    before: { artist: "Pat Metheny", title: "Electric Counterpoint", year: 1989 },
    after: { artist: "The Orb", title: "Little Fluffy Clouds", year: 1990 },
    source: wiki("Little_Fluffy_Clouds"),
  },
  {
    from: "world",
    to: "electronic",
    kind: "loan",
    took: { uk: "народна пісня й відкритий голос", en: "a folk song and an open-throated voice" },
    proof: {
      uk: "Go_A поклали українську веснянку на техно: слова й мелодійні ходи народні, біт клубний.",
      en: "Go_A set a Ukrainian spring song to techno: folk words and turns of melody, a club beat.",
    },
    before: null,
    after: { artist: "Go_A", title: "SHUM", year: 2021 },
    source: wiki("Shum_(Go_A_song)"),
  },
  {
    from: "world",
    to: "latin",
    kind: "root",
    took: { uk: "західноафриканські барабани й переклик", en: "West African drums and call and response" },
    proof: {
      uk: "Santana переграли пісню нігерійського барабанщика Бабатунде Олатунджі на своєму першому альбомі.",
      en: "Santana covered a song by the Nigerian drummer Babatunde Olatunji on their first album.",
    },
    before: { artist: "Babatunde Olatunji", title: "Jin-Go-Lo-Ba", year: 1960 },
    after: { artist: "Santana", title: "Jingo", year: 1969 },
    source: wiki("Jin-go-lo-ba"),
  },
];
