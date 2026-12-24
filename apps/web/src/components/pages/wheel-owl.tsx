"use client";
import { useId } from "react";

/** Сова на колесі: та сама, що в логотипі, але великий дзьоб униз — це вказівник. */
export function WheelOwl() {
  const id = `wo-${useId()}`;
  return (
    <svg viewBox="0 0 100 112" className="size-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffcb5c" />
          <stop offset="1" stopColor="#f0ad33" />
        </linearGradient>
      </defs>
      <path
        d="M13 8 32 18a42 42 0 0 1 36 0L87 8v44a37 37 0 0 1-23 34L50 110 36 86A37 37 0 0 1 13 52Z"
        fill={`url(#${id})`}
        stroke="#0b0b10"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path d="M50 66 40 80l10 26 10-26Z" fill="#0b0b10" />
      {[33, 67].map((x) => (
        <g key={x}>
          <circle cx={x} cy="46" r="16" fill="#0b0b10" />
          <g className="wheel-pupil">
            <circle cx={x} cy="46" r="8.5" fill="#ffd477" />
            <circle cx={x} cy="46" r="4" fill="#0b0b10" />
            <circle cx={x - 2.6} cy="42.6" r="1.8" fill="#fff" />
          </g>
          <rect className="wheel-lid" x={x - 17} y="29" width="34" height="34" fill={`url(#${id})`} />
        </g>
      ))}
    </svg>
  );
}
