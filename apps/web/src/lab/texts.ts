/** Ознаки ритму словами: просто (рівні 0–1 атласу) і термінами (рівні 2–3). */
import type { EarAxis, TraitId } from "@musicdb/groove";

type Text = { plain: string; term: string };

export const TRAITS: Record<TraitId, { uk: Text; en: Text }> = {
  "four-floor": {
    uk: { plain: "бочка гупає рівно, як кроки", term: "бочка на кожну чверть (four-on-the-floor)" },
    en: { plain: "the kick thumps evenly, like footsteps", term: "four-on-the-floor kick" },
  },
  backbeat: {
    uk: { plain: "хочеться плескати на «два» й «чотири»", term: "бекбіт: малий на 2 і 4" },
    en: { plain: "you want to clap on two and four", term: "backbeat: snare on 2 and 4" },
  },
  "half-time": {
    uk: {
      plain: "малий б'є рідко — темп здається вдвічі повільнішим",
      term: "half-time: малий на третю долю",
    },
    en: { plain: "the snare is rare, so it feels twice as slow", term: "half-time: snare on beat 3" },
  },
  "one-drop": {
    uk: { plain: "перша доля порожня, удар падає посередині", term: "one drop: бочка й малий на третю долю" },
    en: {
      plain: "the first beat is empty, the hit lands mid-bar",
      term: "one drop: kick and snare on beat 3",
    },
  },
  "broken-kick": {
    uk: { plain: "бочка спотикається, не йде рівно", term: "ламана бочка: удари між чвертями" },
    en: { plain: "the kick stumbles instead of marching", term: "broken kick: hits between the quarters" },
  },
  "sparse-kick": {
    uk: { plain: "бочки мало, вона лише позначає такт", term: "розріджена бочка" },
    en: { plain: "very little kick, just marking the bar", term: "sparse kick" },
  },
  "running-kick": {
    uk: { plain: "бочка біжить без перерви", term: "дві бочки: галоп шістнадцятими" },
    en: { plain: "the kick runs without a break", term: "double kick: sixteenth-note gallop" },
  },
  "open-offbeat": {
    uk: { plain: "між ударами шипить тарілка: «умц-ц»", term: "відкритий хет на слабкі восьмі" },
    en: { plain: "a hissing cymbal between the kicks", term: "open hi-hat on the off-beats" },
  },
  "eighth-hats": {
    uk: { plain: "тарілка рівно цокає, як годинник", term: "хет восьмими" },
    en: { plain: "the hi-hat ticks like a clock", term: "eighth-note hi-hats" },
  },
  "dense-hats": {
    uk: { plain: "тарілки дріботять дуже часто", term: "щільний хет шістнадцятими" },
    en: { plain: "the hi-hats patter very fast", term: "dense sixteenth-note hi-hats" },
  },
  dembow: {
    uk: { plain: "ритм «бум-ча-бум-ча», що гойдає стегна", term: "дембоу: малий на 3-3-2" },
    en: { plain: "the hip-swinging “boom-ch-boom-chick”", term: "dembow: snare on the 3-3-2" },
  },
  tresillo: {
    uk: { plain: "наголоси «раз-два-три, раз-два-три, раз-два»", term: "тресільйо 3+3+2" },
    en: { plain: "accents go one-two-three, one-two-three, one-two", term: "tresillo 3+3+2" },
  },
  clave: {
    uk: { plain: "дерев'яні палички тримають візерунок", term: "клаве — опорний п'ятиударний малюнок" },
    en: { plain: "wooden sticks hold the pattern together", term: "clave: the five-stroke guide pattern" },
  },
  skank: {
    uk: { plain: "акорди підстрибують між ударами", term: "скенк: акорди лише на слабкі восьмі" },
    en: { plain: "chords bounce between the beats", term: "skank: chords on the off-beats only" },
  },
  "syncopated-bass": {
    uk: { plain: "бас грає навперейми, а не разом із долею", term: "синкопований бас" },
    en: { plain: "the bass dances around the beat", term: "syncopated bass" },
  },
  "walking-bass": {
    uk: { plain: "бас крокує: нота на кожен удар", term: "бас рівними чвертями" },
    en: { plain: "the bass walks: one note per beat", term: "quarter-note walking bass" },
  },
  "driving-bass": {
    uk: { plain: "бас жене вперед без пауз", term: "остинатний бас восьмими чи шістнадцятими" },
    en: { plain: "the bass pushes forward non-stop", term: "driving ostinato bass" },
  },
  "swing-triplet": {
    uk: { plain: "ритм приємно «кульгає»", term: "сильний, близький до тріольного свінг" },
    en: { plain: "the rhythm has a pleasant limp", term: "heavy, near-triplet swing" },
  },
  "swing-light": {
    uk: { plain: "ритм трохи похитується", term: "легкий свінг" },
    en: { plain: "the rhythm sways a little", term: "light swing" },
  },
  straight: {
    uk: { plain: "усе рівно, мов по лінійці", term: "рівний поділ, без свінгу" },
    en: { plain: "everything is ruler-straight", term: "straight feel, no swing" },
  },
  "no-drums": {
    uk: { plain: "ударних немає зовсім", term: "без ударних" },
    en: { plain: "no drums at all", term: "no drums" },
  },
  distorted: {
    uk: { plain: "звук хрипкий і брудний", term: "сильний перегруз" },
    en: { plain: "the sound is rough and dirty", term: "heavy distortion" },
  },
  clean: {
    uk: { plain: "звук чистий, живий", term: "чистий тембр без перегрузу" },
    en: { plain: "a clean, natural sound", term: "clean tone, no drive" },
  },
  spacious: {
    uk: { plain: "ніби у великій залі", term: "довга реверберація" },
    en: { plain: "as if in a huge hall", term: "long reverb" },
  },
  "very-slow": {
    uk: { plain: "дуже повільно, як спокійне серце", term: "темп до 72 уд/хв" },
    en: { plain: "very slow, like a calm heartbeat", term: "tempo below 72 BPM" },
  },
  slow: {
    uk: { plain: "неквапливо, під прогулянку", term: "темп 72–95 уд/хв" },
    en: { plain: "unhurried, for a stroll", term: "tempo 72–95 BPM" },
  },
  medium: {
    uk: { plain: "помірно, під бадьорий крок", term: "темп 96–115 уд/хв" },
    en: { plain: "moderate, for a brisk walk", term: "tempo 96–115 BPM" },
  },
  "dance-tempo": {
    uk: { plain: "швидкість для танців", term: "темп 116–145 уд/хв" },
    en: { plain: "dance speed", term: "tempo 116–145 BPM" },
  },
  fast: {
    uk: { plain: "швидко, під біг", term: "темп 146–179 уд/хв" },
    en: { plain: "fast, for a run", term: "tempo 146–179 BPM" },
  },
  "very-fast": {
    uk: { plain: "шалено швидко", term: "темп від 180 уд/хв" },
    en: { plain: "breakneck fast", term: "tempo from 180 BPM" },
  },
};

/** Чим виділяється слух людини: [більше, ніж зазвичай; менше, ніж зазвичай]. */
export const EAR_TRAITS: Record<EarAxis, { uk: [string, string]; en: [string, string] }> = {
  tempo: {
    uk: ["музика не стоїть на місці — темп вищий за середній", "ніхто нікуди не поспішає"],
    en: ["the music keeps moving, faster than most", "nobody is in a hurry"],
  },
  energy: {
    uk: ["звук б'є на повну силу", "звук спокійний, його не треба перекрикувати"],
    en: ["the sound hits at full force", "the sound is calm and never shouts"],
  },
  electronic: {
    uk: ["звуки народжені синтезаторами й машинами", "чути живі інструменти, а не машини"],
    en: ["the sounds come from synths and machines", "you hear live instruments, not machines"],
  },
  dance: {
    uk: ["під це важко встояти на місці", "це радше для слухання, ніж для танців"],
    en: ["it is hard to stand still", "it is for listening rather than dancing"],
  },
  dark: {
    uk: ["настрій похмурий, із тінню", "настрій світлий"],
    en: ["the mood is dark and shadowy", "the mood is bright"],
  },
  rough: {
    uk: ["звук шорсткий, з хрипом і перегрузом", "звук гладкий і чистий"],
    en: ["the sound is rough, with grit and distortion", "the sound is smooth and clean"],
  },
  voice: {
    uk: ["головне — голос", "голос не потрібен: говорять інструменти"],
    en: ["the voice comes first", "no voice needed, the instruments do the talking"],
  },
  complexity: {
    uk: ["багато подій і несподіваних поворотів", "проста ідея, яка влучає одразу"],
    en: ["a lot happens and it keeps surprising you", "one simple idea that lands at once"],
  },
};
