/** Per-position game-log column groups (player spec §6.2; prototype logSpec).
 * Each column reads a typed StatLine. Cells are graded on fixed, owner-approved
 * bands (2026-11-29): red, yellow or green; FPTS stays plain and the
 * week's positional RANK carries the grade. */
import type { StatLine } from "@/lib/api/contract";

/** One game-log stat column. */
export interface LogCol {
  /** Stat key: the column id and its band lookup. */
  k: string;
  label: string;
  get: (line: StatLine) => number | null;
  /** Renders a non-null value; omitted = integer default (branch-by-data). */
  format?: (value: number) => string;
  /** FPTS column (bold, never shaded). */
  fpts?: boolean;
  /** The week's rank at the position (graded). */
  rank?: boolean;
  /** Fixed grading band; omitted = never shaded. */
  tier?: Grade;
  /** Header info tip explaining the stat (owner, 2026-11-29). */
  info?: string;
  /** PROJ designed-for stub column. */
  proj?: boolean;
}

/** Grade tiers: 0 red, 1 yellow, 2 green (owner, 2026-11-29). */
export type Tier = 0 | 1 | 2;
/** Maps a cell value to its tier; null leaves the cell unshaded. */
export type Grade = (value: number) => Tier | null;

/** More is better: yellow from the first value, green from the second; red below. */
const up =
  (yellow: number, green: number): Grade =>
  (value) =>
    value >= green ? 2 : value >= yellow ? 1 : 0;
/** Fewer is better: yellow from the first value, red from the second; green below. */
const down =
  (yellow: number, red: number): Grade =>
  (value) =>
    value >= red ? 0 : value >= yellow ? 1 : 2;
/** Rare events (TDs, 50+ field goals, takeaways): 0 unshaded, 1+ green. */
const rare: Grade = (value) => (value >= 1 ? 2 : null);
/** Passing TDs: 0 red, 1 yellow, 2+ green. */
const passTd: Grade = up(1, 2);
/** Interceptions thrown: 0 green, 1-2 yellow, 3+ red. */
const thrownInt: Grade = down(1, 3);
/** Fumbles: 0 green, 1 yellow, 2+ red. */
const fumble: Grade = down(1, 2);
/** Weekly positional rank: green 1-8 and yellow 9-18 at QB/TE/K/DEF;
 * green 1-12 and yellow 13-36 at RB/WR; red after. */
const rankGrade =
  (pos: string): Grade =>
  (value) => {
    const [green, yellow] = pos === "RB" || pos === "WR" ? [12, 36] : [8, 18];
    return value <= green ? 2 : value <= yellow ? 1 : 0;
  };

/** The fixed bands per position and column key (owner-approved 2026-11-29;
 * drafted from 2022-2025 nflverse weekly percentiles, rounded). */
const BANDS: Record<string, Record<string, Grade>> = {
  QB: {
    snap: up(40, 75),
    att: up(25, 35),
    cmp: up(16, 22),
    pyd: up(165, 245),
    ptd: passTd,
    int: thrownInt,
    car: up(1, 5),
    ryd: up(5, 25),
    ypc: up(2, 5),
    rtd: rare,
    sk: down(3, 5),
    skyd: (value) => down(16, 36)(Math.abs(value)),
    fum: fumble,
    fuml: fumble,
  },
  RB: {
    snap: up(40, 75),
    car: up(6, 12),
    ryd: up(20, 50),
    ypc: up(3, 4.5),
    rtd: rare,
    tg: up(1, 3),
    rec: up(1, 3),
    cyd: up(5, 20),
    ctd: rare,
    fum: fumble,
    fuml: fumble,
  },
  WR: {
    snap: up(40, 75),
    tg: up(3, 6),
    rec: up(2, 4),
    cyd: up(15, 45),
    ypt: up(4, 8),
    ctd: rare,
    tgtsh: up(10, 20),
    aysh: up(10, 26),
    wopr: up(0.2, 0.45),
    fum: fumble,
    fuml: fumble,
  },
  TE: {
    snap: up(40, 75),
    tg: up(2, 4),
    rec: up(2, 4),
    cyd: up(10, 35),
    ypt: up(4, 8),
    ctd: rare,
    tgtsh: up(7, 15),
    aysh: up(5, 12),
    wopr: up(0.15, 0.3),
    fum: fumble,
    fuml: fumble,
  },
  K: {
    fg: up(1, 3),
    fga: up(1, 3),
    fgpct: up(50, 75),
    fg50: rare,
    xp: up(1, 3),
  },
  DEF: {
    sk: up(1, 3),
    int: rare,
    fr: rare,
    td: rare,
    saf: rare,
    pa: down(21, 35),
    ya: down(325, 425),
  },
};

/** [group label, columns] pairs for a position. */
export type LogGroup = [string, LogCol[]];

const col = (
  key: string,
  label: string,
  get: (line: StatLine) => number | null,
  extra?: Partial<LogCol>,
): LogCol => ({
  k: key,
  label,
  get,
  ...extra,
});

// cells print bare numbers; the header carries the % (owner, 2026-11-29)
const pct0 = (value: number): string => String(Math.round(value));
const pct1 = (value: number): string => value.toFixed(1);
const dec1 = (value: number): string => value.toFixed(1);
const dec2 = (value: number): string => value.toFixed(2);

const FAN: LogGroup = [
  "FANTASY",
  [
    col("proj", "PROJ", () => null, { proj: true }),
    col("fpts", "FPTS", () => null, { fpts: true, format: dec1 }),
    col("rank", "RANK", () => null, { rank: true }),
  ],
];
const SNP: LogGroup = [
  "",
  [col("snap", "SNP%", (line) => line.snapPct, { format: pct0 })],
];

/** The grouped columns for a position's game log, each with its fixed band. */
export function logSpec(pos: string): LogGroup[] {
  const bands = BANDS[pos] ?? {};
  return columnGroups(pos).map(([label, cols]) => [
    label,
    cols.map((column) => ({
      ...column,
      tier: column.rank ? rankGrade(pos) : bands[column.k],
    })),
  ]);
}

/** The grouped columns for a position's game log, before grading. */
function columnGroups(pos: string): LogGroup[] {
  if (pos === "QB") {
    return [
      FAN,
      SNP,
      [
        "PASSING",
        [
          col("att", "ATT", (line) =>
            line.position === "QB" ? line.attempts : null,
          ),
          col("cmp", "CMP", (line) =>
            line.position === "QB" ? line.completions : null,
          ),
          col("pyd", "YD", (line) =>
            line.position === "QB" ? line.passYards : null,
          ),
          col("ptd", "TD", (line) =>
            line.position === "QB" ? line.passTds : null,
          ),
          col("int", "INT", (line) =>
            line.position === "QB" ? line.interceptions : null,
          ),
        ],
      ],
      [
        "RUSHING",
        [
          col("car", "ATT", (line) =>
            line.position === "QB" ? line.carries : null,
          ),
          col("ryd", "YD", (line) =>
            line.position === "QB" ? line.rushYards : null,
          ),
          col(
            "ypc",
            "YPC",
            (line) =>
              line.position === "QB" && line.carries
                ? line.rushYards / line.carries
                : null,
            { format: dec1 },
          ),
          col("rtd", "TD", (line) =>
            line.position === "QB" ? line.rushTds : null,
          ),
        ],
      ],
      [
        "SACKED",
        [
          col("sk", "SK", (line) =>
            line.position === "QB" ? line.sacksTaken : null,
          ),
          col("skyd", "YDS", (line) =>
            line.position === "QB" ? line.sackYards : null,
          ),
        ],
      ],
      [
        "FUMBLE",
        [
          col("fum", "FUM", (line) =>
            "fumbles" in line ? line.fumbles : null,
          ),
          col("fuml", "LOST", (line) =>
            "fumblesLost" in line ? line.fumblesLost : null,
          ),
        ],
      ],
    ];
  }
  if (pos === "RB") {
    return [
      FAN,
      SNP,
      [
        "RUSHING",
        [
          col("car", "ATT", (line) =>
            line.position === "RB" ? line.carries : null,
          ),
          col("ryd", "YD", (line) =>
            line.position === "RB" ? line.rushYards : null,
          ),
          col(
            "ypc",
            "YPC",
            (line) =>
              line.position === "RB" && line.carries
                ? line.rushYards / line.carries
                : null,
            { format: dec1 },
          ),
          col("rtd", "TD", (line) =>
            line.position === "RB" ? line.rushTds : null,
          ),
        ],
      ],
      [
        "RECEIVING",
        [
          col("tg", "TGT", (line) =>
            line.position === "RB" ? line.targets : null,
          ),
          col("rec", "REC", (line) =>
            line.position === "RB" ? line.receptions : null,
          ),
          col("cyd", "YD", (line) =>
            line.position === "RB" ? line.recYards : null,
          ),
          col("ctd", "TD", (line) =>
            line.position === "RB" ? line.recTds : null,
          ),
        ],
      ],
      [
        "FUMBLE",
        [
          col("fum", "FUM", (line) =>
            "fumbles" in line ? line.fumbles : null,
          ),
          col("fuml", "LOST", (line) =>
            "fumblesLost" in line ? line.fumblesLost : null,
          ),
        ],
      ],
    ];
  }
  if (pos === "WR" || pos === "TE") {
    const wt = (line: StatLine) =>
      line.position === "WR" || line.position === "TE" ? line : null;
    return [
      FAN,
      SNP,
      [
        "RECEIVING",
        [
          col("tg", "TGT", (line) => wt(line)?.targets ?? null),
          col("rec", "REC", (line) => wt(line)?.receptions ?? null),
          col("cyd", "YD", (line) => wt(line)?.recYards ?? null),
          col(
            "ypt",
            "Y/T",
            (line) => {
              const scoped = wt(line);
              return scoped?.targets ? scoped.recYards / scoped.targets : null;
            },
            { format: dec1 },
          ),
          col("ctd", "TD", (line) => wt(line)?.recTds ?? null),
        ],
      ],
      [
        "USAGE",
        [
          col(
            "tgtsh",
            "TGT%",
            (line) => {
              const share = wt(line)?.targetShare;
              return share == null ? null : share * 100;
            },
            { format: pct1 },
          ),
          col(
            "aysh",
            "AY%",
            (line) => {
              const share = wt(line)?.airYardsShare;
              return share == null ? null : share * 100;
            },
            { format: pct1 },
          ),
          col("wopr", "WOPR", (line) => wt(line)?.wopr ?? null, {
            info: "Weighted Opportunity Rating: how much of the team's passing game runs through this player. 1.5 × target share + 0.7 × air-yards share; higher means more opportunity.",
            format: dec2,
          }),
        ],
      ],
      [
        "FUMBLE",
        [
          col("fum", "FUM", (line) =>
            "fumbles" in line ? line.fumbles : null,
          ),
          col("fuml", "LOST", (line) =>
            "fumblesLost" in line ? line.fumblesLost : null,
          ),
        ],
      ],
    ];
  }
  if (pos === "K") {
    const kk = (line: StatLine) => (line.position === "K" ? line : null);
    return [
      FAN,
      [
        "KICKING",
        [
          col("fg", "FGM", (line) => kk(line)?.fgMade ?? null),
          col("fga", "FGA", (line) => {
            const scoped = kk(line);
            return scoped ? scoped.fgMade + scoped.fgMissed : null;
          }),
          col(
            "fgpct",
            "FG%",
            (line) => {
              const scoped = kk(line);
              const attempts = scoped ? scoped.fgMade + scoped.fgMissed : 0;
              return scoped && attempts
                ? (100 * scoped.fgMade) / attempts
                : null;
            },
            { format: pct0 },
          ),
          col("fg50", "50+", (line) => kk(line)?.fg50Plus ?? null),
          col("xp", "XPM", (line) => kk(line)?.xpMade ?? null),
        ],
      ],
    ];
  }
  if (pos === "DEF") {
    const dd = (line: StatLine) => (line.position === "DEF" ? line : null);
    return [
      FAN,
      [
        "DEFENSE",
        [
          col("sk", "SK", (line) => dd(line)?.sacks ?? null),
          col("int", "INT", (line) => dd(line)?.interceptions ?? null),
          col("fr", "FR", (line) => dd(line)?.fumbleRecoveries ?? null),
          col("td", "TD", (line) => dd(line)?.tds ?? null),
          col("saf", "SAF", (line) => dd(line)?.safeties ?? null),
        ],
      ],
      [
        "SCORING",
        [
          col("pa", "PA", (line) => dd(line)?.pointsAllowed ?? null),
          col("ya", "YDA", (line) => dd(line)?.yardsAllowed ?? null),
        ],
      ],
    ];
  }
  const ii = (line: StatLine) =>
    line.position === "DB" || line.position === "LB" || line.position === "DL"
      ? line
      : null;
  return [
    FAN,
    SNP,
    [
      "TACKLES",
      [
        col("solo", "SOLO", (line) => ii(line)?.soloTackles ?? null),
        col("ast", "AST", (line) => ii(line)?.assistTackles ?? null),
        col("tot", "TOT", (line) => {
          const scoped = ii(line);
          return scoped ? scoped.soloTackles + scoped.assistTackles : null;
        }),
      ],
    ],
    [
      "IMPACT",
      [
        col("sk", "SK", (line) => ii(line)?.sacks ?? null),
        col("tfl", "TFL", (line) => ii(line)?.tacklesForLoss ?? null),
        col("int", "INT", (line) => ii(line)?.interceptions ?? null),
        col("pd", "PD", (line) => ii(line)?.passesDefended ?? null),
        col("ff", "FF", (line) => ii(line)?.forcedFumbles ?? null),
        col("fr", "FR", (line) => ii(line)?.fumbleRecoveries ?? null),
      ],
    ],
  ];
}
