"use client";
import NextLink from "next/link";
import { type ComponentProps, useState } from "react";

/**
 * Посилання, яке готує сторінку, коли до нього потягнулися: навели курсор, торкнулися чи дійшли клавішею Tab.
 * Звичайне посилання Next готує всі сторінки, які лише видно на екрані, а це десятки зайвих запитів до сервера.
 */
export default function Link({
  prefetch,
  onPointerEnter,
  onFocus,
  ...props
}: ComponentProps<typeof NextLink>) {
  const [near, setNear] = useState(false);
  return (
    <NextLink
      prefetch={prefetch ?? (near ? null : false)}
      onPointerEnter={(e) => {
        setNear(true);
        onPointerEnter?.(e);
      }}
      onFocus={(e) => {
        setNear(true);
        onFocus?.(e);
      }}
      {...props}
    />
  );
}
