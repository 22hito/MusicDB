"use client";

/** Сова N'Owl: суцільне тіло кольору тексту, очі-бурштини (кольори беруться з теми й акценту). */
function OwlShape() {
  return (
    <>
      <path
        d="M6 6.5 10.5 9a9.5 9.5 0 0 1 11 0L26 6.5V18a10 10 0 0 1-20 0V6.5Z"
        fill="var(--n-text, #F0ECE5)"
      />
      <circle cx="12" cy="15.5" r="4.2" fill="var(--n-bg, #09090D)" />
      <circle cx="20" cy="15.5" r="4.2" fill="var(--n-bg, #09090D)" />
      <circle className="owl-eye" cx="12.6" cy="15.2" r="1.6" fill="var(--n-accent, #F5B83D)" />
      <circle className="owl-eye" cx="20.6" cy="15.2" r="1.6" fill="var(--n-accent, #F5B83D)" />
      <path d="M16 19.2 14.6 21.6h2.8L16 19.2Z" fill="var(--n-bg, #09090D)" />
    </>
  );
}

/** Лише знак сови (колесо фортуни, порожні стани). */
export function OwlGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <OwlShape />
    </svg>
  );
}

/** Логотип N'Owl: сова + назва. Висота — з className. */
export function Logo({ className, withText = true }: { className?: string; withText?: boolean }) {
  return (
    <svg
      viewBox={withText ? "0 0 132 32" : "0 0 32 32"}
      className={`owl-logo ${className ?? ""}`}
      role="img"
      aria-label="N'Owl"
    >
      <OwlShape />
      {withText ? (
        <text
          x="36"
          y="23"
          fill="currentColor"
          fontFamily="var(--font-display), sans-serif"
          fontSize="21"
          fontWeight="800"
          letterSpacing="-0.6"
        >
          N&apos;Owl
        </text>
      ) : null}
    </svg>
  );
}
