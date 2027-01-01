// The pictures on this PC. Photos shows them, Camera and Snipping Tool add more.
import { repo } from "../repo";
import type { Bloom } from "../bloom/bloom";
import type { Scene } from "../bloom/scene";
import type { Look } from "../desktop/wallpaper";
import { createCanvas, night } from "../lib/dom";

interface Photo {
  name: string;
  width: number;
  height: number;
  made: Date;
  picture: HTMLCanvasElement | null;
  /** Of the bloom, if it can be the wallpaper, too. */
  look?: Look;
}

const bloomy = (name: string, look: Look): Photo => ({
  name,
  width: 1440,
  height: 960,
  made: new Date(repo.release.date),
  picture: null,
  look,
});
export const photos = [
  bloomy("Bloom.jpg", { fuse: 0, ink: 0, level: 0 }),
  bloomy("Transfusion.jpg", { fuse: 0.52, ink: 0.4, level: 0 }),
  bloomy("Blood.jpg", { fuse: 1, ink: 1, level: 1 }),
];
/** Changes with the album. */
export let edition = 0;

export function addPhoto(name: string, picture: HTMLCanvasElement, made: Date) {
  const { width, height } = picture;
  photos.push({ name, width, height, made, picture });
  edition++;
}
export function removePhoto(index: number) {
  photos.splice(index, 1);
  edition++;
}

let studio: Scene | undefined;
let dark: boolean | undefined;

/** Takes the next missing photo, in the light of the current theme. */
export function develop(bloom: Bloom) {
  if (dark !== night.matches) {
    dark = night.matches;
    for (const photo of photos) if (photo.look) photo.picture = null;
  }
  const photo = photos.find((p) => !p.picture);
  if (!photo?.look) return;
  const { width, height, look } = photo;
  studio ??= bloom.createScene();
  studio.reset();
  Object.assign(studio, {
    ...look,
    open: 1,
    level: 0,
    dark: Number(dark),
    zoom: 1.12,
    sy: -0.02,
    yaw: look.fuse * 0.5,
  });
  for (let i = 0; i < 200; i++)
    studio.advance(3 + i / 50, 0.02, width / height, height);
  photo.picture = createCanvas(width, height);
  bloom.draft([{ scene: studio, to: photo.picture.getContext("2d")! }]);
  edition++;
}
