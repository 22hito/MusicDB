/** next/dynamic без Next: частина вантажиться окремо, а поки її немає — нічого (так само, як ssr: false). */
import { type ComponentType, lazy, Suspense } from "react";

type Loaded<P> = ComponentType<P> | { default: ComponentType<P> };

export default function dynamic<P extends object>(load: () => Promise<Loaded<P>>, _options?: unknown) {
  const Part = lazy(async () => {
    const m = await load();
    return "default" in m ? m : { default: m as ComponentType<P> };
  }) as unknown as ComponentType<P>;
  return function Dynamic(props: P) {
    return (
      <Suspense fallback={null}>
        <Part {...props} />
      </Suspense>
    );
  };
}
