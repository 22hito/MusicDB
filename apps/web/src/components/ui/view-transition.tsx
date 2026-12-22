"use client";
/**
 * Спільні переходи між сторінками (React ViewTransition). Next містить збірку React, де компонент є; у
 * застосунку для Windows React звичайний — там вміст просто показується без переходу.
 */
import * as React from "react";

type Props = { name?: string; share?: string; default?: string; children?: React.ReactNode };

const Native = (React as unknown as { ViewTransition?: React.ComponentType<Props> }).ViewTransition;

export const ViewTransition: React.ComponentType<Props> =
  Native ?? (({ children }: Props) => <>{children}</>);
