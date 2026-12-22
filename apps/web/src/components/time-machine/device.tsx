"use client";
/**
 * Носій епохи: на чому слухали музику в цьому десятилітті. Усе намальовано тут (без фото й чужих моделей),
 * а обкладинка, назва й виконавець — справжня головна пісня обраного року. Коли вона грає, механіка рухається.
 */
import { type ReactNode, useId } from "react";
import type { DeviceKind } from "./eras";

export type DeviceSong = { title: string; artist: string; cover: string | null; year: string };

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function Device({ kind, song, playing }: { kind: DeviceKind; song: DeviceSong; playing: boolean }) {
  const id = useId();
  const Draw = DRAW[kind];
  return (
    <svg
      viewBox="0 0 480 400"
      className="era-device size-full overflow-visible"
      data-playing={playing || undefined}
      aria-hidden
    >
      <Draw song={song} id={id} />
    </svg>
  );
}

type Props = { song: DeviceSong; id: string };

function CoverImage({
  song,
  x,
  y,
  size,
  r = 0,
  id,
}: {
  song: DeviceSong;
  x: number;
  y: number;
  size: number;
  r?: number;
  id: string;
}) {
  return (
    <>
      <clipPath id={id}>
        <rect x={x} y={y} width={size} height={size} rx={r} />
      </clipPath>
      <rect x={x} y={y} width={size} height={size} rx={r} fill="var(--ta)" />
      {song.cover ? (
        <image
          href={song.cover}
          x={x}
          y={y}
          width={size}
          height={size}
          clipPath={`url(#${id})`}
          preserveAspectRatio="xMidYMid slice"
        />
      ) : null}
    </>
  );
}

function Grooves({
  cx,
  cy,
  from,
  to,
  step = 7,
}: {
  cx: number;
  cy: number;
  from: number;
  to: number;
  step?: number;
}) {
  const rings = [];
  for (let r = from; r < to; r += step) rings.push(r);
  return (
    <>
      {rings.map((r) => (
        <circle
          key={r}
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="#fff"
          strokeOpacity="0.09"
          strokeWidth="1.2"
        />
      ))}
    </>
  );
}

/** Напис на яблуку платівки: виконавець угорі, назва внизу. */
function LabelText({
  song,
  cx,
  cy,
  r,
  fill,
}: {
  song: DeviceSong;
  cx: number;
  cy: number;
  r: number;
  fill: string;
}) {
  const n = Math.round(r / 3.6);
  return (
    <g textAnchor="middle" fill={fill} fontFamily="var(--font-serif)">
      <text x={cx} y={cy - r * 0.42} fontSize={r * 0.17} fontWeight="700">
        {cut(song.artist, n)}
      </text>
      <text x={cx} y={cy + r * 0.5} fontSize={r * 0.15}>
        {cut(song.title, n)}
      </text>
      <text x={cx} y={cy + r * 0.72} fontSize={r * 0.13} opacity="0.75">
        {song.year}
      </text>
    </g>
  );
}

function Shellac({ song }: Props) {
  return (
    <g className="era-spin" style={{ transformOrigin: "240px 200px" }}>
      <circle cx="240" cy="200" r="192" fill="#0d0a08" />
      <Grooves cx={240} cy={200} from={76} to={188} step={5} />
      <circle cx="240" cy="200" r="68" fill="var(--ta)" />
      <circle cx="240" cy="200" r="62" fill="none" stroke="#2d2118" strokeWidth="1.5" />
      <LabelText song={song} cx={240} cy={200} r={66} fill="#2d2118" />
      <circle cx="240" cy="200" r="5" fill="var(--tb)" />
    </g>
  );
}

/** Сорокап'ятка: малий диск із великим отвором під джукбокс. */
function Single({ song, id }: Props) {
  return (
    <>
      <g transform="rotate(-5 160 210)">
        <rect x="30" y="52" width="290" height="290" rx="4" fill="#f4e6cc" />
        <CoverImage song={song} x={42} y={64} size={266} id={id} />
      </g>
      <g className="era-spin" style={{ transformOrigin: "318px 212px" }}>
        <circle cx="318" cy="212" r="148" fill="#0c0c0e" />
        <Grooves cx={318} cy={212} from={88} to={144} step={6} />
        <circle cx="318" cy="212" r="80" fill="var(--ta)" />
        <LabelText song={song} cx={318} cy={212} r={79} fill="#3b120a" />
        <circle cx="318" cy="212" r="28" fill="var(--tb)" />
      </g>
    </>
  );
}

/** Транзисторний приймач. */
function Radio({ song }: Props) {
  return (
    <>
      <path
        d="M96 92 V54 a18 18 0 0 1 18 -18 H366 a18 18 0 0 1 18 18 V92"
        fill="none"
        stroke="#fff1da"
        strokeWidth="12"
      />
      <line x1="392" y1="92" x2="452" y2="4" stroke="#fff1da" strokeWidth="5" strokeLinecap="round" />
      <rect x="28" y="86" width="424" height="276" rx="30" fill="#fff1da" />
      <rect x="28" y="86" width="424" height="276" rx="30" fill="none" stroke="#6b1f05" strokeWidth="5" />
      <g fill="#6b1f05">
        {Array.from({ length: 9 }, (_, r) =>
          Array.from({ length: 9 }, (_, c) => {
            const x = 66 + c * 21;
            const y = 136 + r * 22;
            return Math.hypot(x - 150, y - 224) < 96 ? (
              <circle key={`${r}-${c}`} cx={x} cy={y} r="6.2" />
            ) : null;
          }),
        )}
      </g>
      <rect x="264" y="122" width="162" height="98" rx="10" fill="#6b1f05" />
      <g stroke="#ffd24a" strokeWidth="2.5">
        {Array.from({ length: 13 }, (_, i) => (
          <line key={i} x1={280 + i * 11} y1="136" x2={280 + i * 11} y2={i % 3 ? 145 : 152} />
        ))}
      </g>
      <line className="era-tune" x1="330" y1="130" x2="330" y2="160" stroke="#fff" strokeWidth="3.5" />
      <text
        x="345"
        y="184"
        textAnchor="middle"
        fill="#fff1da"
        fontSize="16"
        fontWeight="700"
        fontFamily="var(--font-sans)"
      >
        {cut(song.title, 17)}
      </text>
      <text x="345" y="205" textAnchor="middle" fill="#ffd24a" fontSize="14" fontFamily="var(--font-sans)">
        {cut(song.artist, 19)}
      </text>
      {[302, 388].map((x) => (
        <g key={x}>
          <circle cx={x} cy="290" r="34" fill="#6b1f05" />
          <circle cx={x} cy="290" r="25" fill="#b93d12" />
          <line x1={x} y1="290" x2={x + 14} y2="272" stroke="#fff1da" strokeWidth="5" strokeLinecap="round" />
        </g>
      ))}
    </>
  );
}

function SleeveWithRecord({ song, id, disc, label }: Props & { disc: string; label: string }) {
  return (
    <>
      <g className="era-spin" style={{ transformOrigin: "306px 200px" }}>
        <circle cx="306" cy="200" r="168" fill={disc} />
        <Grooves cx={306} cy={200} from={70} to={164} step={6} />
        <circle cx="306" cy="200" r="58" fill={label} />
        <LabelText song={song} cx={306} cy={200} r={57} fill="#1b0d05" />
        <circle cx="306" cy="200" r="5" fill="var(--tb)" />
      </g>
      <CoverImage song={song} x={8} y={30} size={340} id={id} />
      <rect
        x="8"
        y="30"
        width="340"
        height="340"
        fill="none"
        stroke="#000"
        strokeOpacity="0.25"
        strokeWidth="1.5"
      />
    </>
  );
}
const Lp = (p: Props) => <SleeveWithRecord {...p} disc="#0c0a09" label="var(--ta)" />;
const ColorLp = (p: Props) => <SleeveWithRecord {...p} disc="#ff8fdc" label="#fff" />;

function Cassette({ song, id }: Props) {
  const reel = (cx: number) => (
    <g className="era-spin fast" style={{ transformOrigin: `${cx}px 208px` }}>
      <circle cx={cx} cy="208" r="27" fill="#f6eaff" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <rect
          key={a}
          x={cx - 3.5}
          y="184"
          width="7"
          height="12"
          fill="#1d1046"
          transform={`rotate(${a} ${cx} 208)`}
        />
      ))}
      <circle cx={cx} cy="208" r="11" fill="#1d1046" />
    </g>
  );
  return (
    <>
      <rect x="14" y="58" width="452" height="286" rx="18" fill="#2f2b3d" />
      <rect x="14" y="58" width="452" height="286" rx="18" fill="none" stroke="#8d7fc0" strokeWidth="3" />
      <rect x="42" y="82" width="396" height="190" rx="10" fill="#f6eaff" />
      <rect x="42" y="142" width="396" height="16" fill="#ff5fb4" />
      <rect x="42" y="158" width="396" height="16" fill="#ffb04a" />
      <rect x="42" y="174" width="396" height="98" fill="#4fd6e0" />
      <CoverImage song={song} x={52} y={91} size={42} r={3} id={id} />
      <g fill="#1d1046" fontFamily="var(--font-sans)">
        <text x="104" y="110" fontSize="19" fontWeight="700">
          {cut(song.title, 32)}
        </text>
        <text x="104" y="130" fontSize="15">
          {cut(song.artist, 40)}
        </text>
      </g>
      <rect x="118" y="172" width="244" height="72" rx="36" fill="#1d1046" />
      <rect x="196" y="184" width="88" height="48" rx="4" fill="#0d0720" />
      <path d="M196 184 h40 a60 60 0 0 1 -14 48 h-26 z" fill="#5a3a22" />
      {reel(154)}
      {reel(326)}
      <path d="M104 344 l16 -52 h240 l16 52 z" fill="#25212f" stroke="#8d7fc0" strokeWidth="3" />
      {[150, 330].map((x) => (
        <circle key={x} cx={x} cy="322" r="8" fill="var(--tb)" />
      ))}
    </>
  );
}

function Cd({ song, id }: Props) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#eef1f4" />
          <stop offset="0.3" stopColor="#b7c0cb" />
          <stop offset="0.45" stopColor="#f3d9ea" />
          <stop offset="0.55" stopColor="#c7ecdf" />
          <stop offset="0.7" stopColor="#c3cbe9" />
          <stop offset="1" stopColor="#e9edf1" />
        </linearGradient>
      </defs>
      <g className="era-spin" style={{ transformOrigin: "318px 200px" }}>
        <circle cx="318" cy="200" r="154" fill={`url(#${id}g)`} />
        <circle cx="318" cy="200" r="153" fill="none" stroke="#7f8790" strokeWidth="1.5" />
        <circle cx="318" cy="200" r="44" fill="#dfe3e7" stroke="#8a929b" strokeWidth="1.5" />
        <circle cx="318" cy="200" r="19" fill="var(--tb)" />
        <text
          x="318"
          y="92"
          textAnchor="middle"
          fontSize="18"
          fontWeight="700"
          fill="#191816"
          fontFamily="var(--font-cond)"
        >
          {cut(song.artist, 24)}
        </text>
      </g>
      <rect x="6" y="36" width="342" height="328" rx="5" fill="#f3f3ef" fillOpacity="0.92" />
      <rect x="6" y="36" width="24" height="328" rx="4" fill="#2a2a28" />
      <CoverImage song={song} x={34} y={44} size={312} id={id} />
      <rect
        x="6"
        y="36"
        width="342"
        height="328"
        rx="5"
        fill="none"
        stroke="#191816"
        strokeOpacity="0.55"
        strokeWidth="2"
      />
      <path d="M34 44 L150 44 L34 210 Z" fill="#fff" opacity="0.16" />
    </>
  );
}

/** Флешплеєр: маленький екран і чотири кнопки. */
function Mp3({ song, id }: Props) {
  return (
    <>
      <path
        d="M170 26 C150 -6 96 20 92 74 S64 150 70 210"
        fill="none"
        stroke="#fff"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle cx="70" cy="222" r="15" fill="#fff" stroke="#0a2340" strokeOpacity="0.3" strokeWidth="2" />
      <rect x="128" y="18" width="224" height="366" rx="40" fill="#f7fafc" />
      <rect x="128" y="18" width="224" height="366" rx="40" fill="none" stroke="#5b7691" strokeWidth="3" />
      <rect x="152" y="44" width="176" height="196" rx="12" fill="#0a2340" />
      <CoverImage song={song} x={162} y={54} size={116} r={4} id={id} />
      <g fill="#8fd0ff" fontFamily="var(--font-sans)">
        <text x="162" y="192" fontSize="15" fontWeight="700" fill="#fff">
          {cut(song.title, 19)}
        </text>
        <text x="162" y="210" fontSize="13">
          {cut(song.artist, 22)}
        </text>
        <text x="290" y="70" fontSize="12">
          {song.year.slice(0, 4)}
        </text>
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            className="era-bar"
            style={{ animationDelay: `${i * -190}ms` }}
            x={288 + i * 8}
            y="132"
            width="5"
            height="38"
          />
        ))}
      </g>
      <rect x="162" y="222" width="156" height="5" rx="2.5" fill="#33506f" />
      <rect x="162" y="222" width="58" height="5" rx="2.5" fill="#8fd0ff" />
      <g fill="#dbe6ee" stroke="#5b7691" strokeWidth="2">
        <rect x="156" y="266" width="78" height="42" rx="21" />
        <rect x="246" y="266" width="78" height="42" rx="21" />
        <rect x="156" y="320" width="78" height="42" rx="21" />
        <rect x="246" y="320" width="78" height="42" rx="21" />
      </g>
      <g fill="#0a2340">
        <path d="M205 278 v18 l-13 -9 z M192 278 v18 l-13 -9 z" />
        <path d="M275 278 v18 l13 -9 z M288 278 v18 l13 -9 z" />
        <path d="M188 332 v18 l15 -9 z" />
        <path d="M277 332 h5 v18 h-5 z M288 332 h5 v18 h-5 z" />
      </g>
    </>
  );
}

function Phone({ song, id }: Props) {
  return (
    <>
      <rect x="136" y="4" width="208" height="392" rx="32" fill="#1a1013" />
      <rect x="145" y="13" width="190" height="374" rx="24" fill="#fff7f6" />
      <rect x="212" y="21" width="56" height="8" rx="4" fill="#1a1013" />
      <CoverImage song={song} x={159} y={52} size={162} r={8} id={id} />
      <g fontFamily="var(--font-sans)" fill="#32131a">
        <text x="159" y="244" fontSize="17" fontWeight="700">
          {cut(song.title, 18)}
        </text>
        <text x="159" y="264" fontSize="14" opacity="0.75">
          {cut(song.artist, 22)}
        </text>
      </g>
      <rect x="159" y="284" width="162" height="4" rx="2" fill="#e6c5c4" />
      <rect x="159" y="284" width="64" height="4" rx="2" fill="var(--ta)" />
      <circle cx="223" cy="286" r="6" fill="var(--ta)" />
      <circle cx="240" cy="334" r="25" fill="var(--ta)" />
      <path d="M233 322 v24 l19 -12 z" fill="#fff" />
      <g fill="#32131a">
        <path d="M188 326 v16 l-12 -8 z M174 326 h-3 v16 h3 z" />
        <path d="M292 326 v16 l12 -8 z M306 326 h3 v16 h-3 z" />
      </g>
    </>
  );
}

const DRAW: Record<DeviceKind, (p: Props) => ReactNode> = {
  shellac: Shellac,
  single: Single,
  radio: Radio,
  lp: Lp,
  cassette: Cassette,
  cd: Cd,
  mp3: Mp3,
  phone: Phone,
  "color-lp": ColorLp,
};
