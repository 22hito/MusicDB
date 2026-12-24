"use client";
import type { Genre } from "@musicdb/contracts/client";
import Image from "next/image";
import { type CSSProperties, memo } from "react";
import { nameSize } from "./wheel-shape";

export type SectorData = {
  key: string;
  genre?: Genre;
  name?: string;
  paper?: string;
  photo?: string;
  flip?: boolean;
};

/** Афіша на колесі. Кут ставить WheelView.place() напряму в DOM; theta — лише де вона з'являється. */
export const Sector = memo(function Sector({
  data: { name, paper, photo, flip },
  theta,
  hidden,
  leaving,
}: {
  data: SectorData;
  theta: number;
  hidden: boolean;
  leaving: boolean;
}) {
  return (
    <div
      className="wheel-sector"
      hidden={hidden}
      data-leaving={leaving || undefined}
      style={{ transform: `rotate(${theta}deg)` }}
    >
      <div className="wheel-face" style={paper ? { backgroundColor: paper } : undefined}>
        {photo ? (
          <Image
            src={photo}
            alt=""
            width={384}
            height={480}
            sizes="192px"
            loading="eager"
            draggable={false}
            className="wheel-photo"
            data-flip={flip || undefined}
          />
        ) : null}
        {name ? (
          <span className="wheel-name" style={{ "--fit": nameSize(name).toFixed(4) } as CSSProperties}>
            {name}
          </span>
        ) : null}
      </div>
    </div>
  );
});
