export type Point = [number, number];

export interface Landmark {
  id: string;
  r: number;
  c: number;
  utci: number;
}

export interface GameStats {
  utci_min: number;
  utci_max: number;
  utci_mean: number;
  islands: number;
  suns: number;
  island_share: number;
  pct_above_thr: number;
  safe_len_m: number;
  fail_len_m: number;
  fail_hit: Point;
  safe_mean_utci: number;
  fail_mean_utci: number;
}

export interface GameData {
  w: number;
  h: number;
  cell: number;
  crs: string;
  origin: Point;
  time: string;
  thr: number;
  smooth_m: number;
  start: Point;
  end: Point;
  landmarks: Landmark[];
  toret: Point[];
  ducks: Point[];
  suns: [number, number, number][];
  safePath: Point[];
  failPath: Point[];
  stats: GameStats;
  mask: string;
}
