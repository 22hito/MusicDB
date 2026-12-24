/**
 * Пікселі у стилях → rem: увесь інтерфейс росте разом із `html { font-size }` (globals.css) на великих моніторах
 * і з розміром тексту, який людина обрала в браузері. Писати в коді можна як завжди, у пікселях; при звичайних
 * 16px результат той самий до пікселя.
 *
 * Не чіпаємо: тонкі лінії до 2px (мають лишатись чіткими), умови @media (вони рахують від вікна) та
 * властивості SVG, де «px» — одиниці самого малюнка.
 */
const SKIP = /^(stroke|transform-origin$|[cr]?[xy]$|r$|d$)/;
const PX = /(?<![\w#.-])(-?(?:\d+\.\d+|\.?\d+))px\b/g;

const toRem = (value) =>
  value.includes("px") && !value.includes("url(")
    ? value.replace(PX, (all, n) => (Math.abs(n) <= 2 ? all : `${+(n / 16).toFixed(5)}rem`))
    : value;

const plugin = () => ({
  postcssPlugin: "px-to-rem",
  OnceExit(root) {
    root.walkDecls((decl) => {
      if (decl.parent.name === "property" || SKIP.test(decl.prop)) return;
      decl.value = toRem(decl.value);
    });
    // Контейнери міряють сам блок, а він росте разом з усім — тож і межі в них у rem.
    root.walkAtRules("container", (rule) => {
      rule.params = toRem(rule.params);
    });
  },
});
plugin.postcss = true;
export default plugin;
