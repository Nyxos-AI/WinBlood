// Beads rest on a vertex of a petal. The last few are runners, which slide to
// its tip.
import { ALONG, EACH, PETALS, ROW, ring, row, seed } from "./flower";
import { mix } from "./math";
import { RUNNERS } from "./scene";

const { floor, min } = Math;
const RESTING = 190;
/** Numbers per bead. */
export const BEAD = 18;

/** Positions and normals of all vertices, as silk and as blood. */
interface Flower {
  silk: Float32Array;
  blood: Float32Array;
  silkNormals: Float32Array;
  bloodNormals: Float32Array;
}

/** The same dice every time, so that the same beads appear. */
function createDice(state: number) {
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

export function createBeads(flower: Flower) {
  const data = new Float32Array((RESTING + RUNNERS) * BEAD);
  const sources = [
    flower.silk,
    flower.blood,
    flower.silkNormals,
    flower.bloodNormals,
  ];
  const place = (
    n: number,
    petal: number,
    column: number,
    v: number,
    size: number,
    stretch: number,
  ) => {
    const f = row(v);
    const j = min(ALONG - 1, floor(f));
    const vertex = petal * EACH + j * ROW + column;
    sources.forEach((source, s) => {
      for (let k = 0; k < 3; k++)
        data[n * BEAD + s * 3 + k] = mix(
          source[vertex * 3 + k],
          source[(vertex + ROW) * 3 + k],
          f - j,
        );
    });
    const about = [v, ring(petal), seed(petal), size, vertex, stretch];
    data.set(about, n * BEAD + 12);
  };

  const roll = createDice(7);
  for (let n = 0; n < RESTING; n++) {
    const petal = floor(PETALS * (0.22 + 0.78 * roll()));
    const big = roll() ** 4;
    const column = floor(ROW * (0.16 + 0.68 * roll()));
    const v = 0.34 + 0.58 * roll();
    const size = 0.01 + 0.034 * big + 0.006 * roll();
    place(n, petal, column, v, size, 0.1 + 0.5 * big * roll());
  }
  return { data, resting: RESTING, place };
}
