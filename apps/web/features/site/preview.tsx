import Image from 'next/image';

const SIZE = { width: 1360, height: 850 };

/** A screenshot that follows the theme. The files are sized for the page, so they are served as they are. */
export function Preview({ name, alt }: { name: string; alt: string }) {
  const image = 'h-auto w-full rounded-lg border';
  return (
    <>
      <Image
        {...SIZE}
        unoptimized
        src={`/previews/${name}-dark.webp`}
        alt={alt}
        className={`${image} hidden dark:block`}
      />
      <Image
        {...SIZE}
        unoptimized
        src={`/previews/${name}-light.webp`}
        alt={alt}
        className={`${image} dark:hidden`}
      />
    </>
  );
}
