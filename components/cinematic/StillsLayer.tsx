"use client";
import { chapters, MEDIA } from "@/data/cinematic";
import { useExperience } from "@/lib/experienceStore";

/**
 * One still per chapter, cross-faded by scroll. Shown while the footage loads,
 * on data-saver connections, and on devices that seek video too slowly. Images
 * load lazily, so only the chapters the visitor reaches are fetched.
 */
export function StillsLayer({ visible }: { visible: boolean }) {
  const { chapter } = useExperience();
  return (
    <div className={`absolute inset-0 transition-opacity duration-500 ${visible ? "opacity-100" : "opacity-0"}`} aria-hidden>
      {chapters.map((c, i) =>
        Math.abs(i - chapter) <= 1 ? (
          <picture key={c.id}>
            <source media="(orientation: portrait)" srcSet={MEDIA.still(c.id, true)} />
            <img
              src={MEDIA.still(c.id)}
              alt=""
              decoding="async"
              loading={i === 0 ? "eager" : "lazy"}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-out portrait:object-[50%_38%] ${i === chapter ? "opacity-100" : "opacity-0"}`}
            />
          </picture>
        ) : null,
      )}
    </div>
  );
}
