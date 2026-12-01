/** Fixed game-log bands: red 0, yellow 1, green 2 (owner, 2026-11-29). */
import { expect, test } from "vitest";
import { logSpec, type LogCol } from "./logSpec";

const column = (pos: string, key: string): LogCol => {
  const found = logSpec(pos)
    .flatMap(([, cols]) => cols)
    .find((col) => col.k === key);
  if (!found) throw new Error(`${pos} has no ${key} column`);
  return found;
};
const tierOf = (pos: string, key: string, value: number) =>
  column(pos, key).tier?.(value);

test("FPTS is never shaded; RANK is graded", () => {
  for (const pos of ["QB", "RB", "WR", "TE", "K", "DEF"]) {
    expect(column(pos, "fpts").tier).toBeUndefined();
    expect(column(pos, "rank").tier).toBeDefined();
  }
});

test("rank bands: green to 8 and yellow to 18 at QB; 12 and 36 at RB and WR", () => {
  expect([8, 9, 18, 19].map((value) => tierOf("QB", "rank", value))).toEqual([
    2, 1, 1, 0,
  ]);
  expect([12, 13, 36, 37].map((value) => tierOf("WR", "rank", value))).toEqual([
    2, 1, 1, 0,
  ]);
});

test("more is better: passing yards and TDs", () => {
  expect(
    [164, 165, 244, 245].map((value) => tierOf("QB", "pyd", value)),
  ).toEqual([0, 1, 1, 2]);
  expect([0, 1, 2, 3].map((value) => tierOf("QB", "ptd", value))).toEqual([
    0, 1, 2, 2,
  ]);
});

test("fewer is better: sacks, interceptions, fumbles, points allowed", () => {
  expect([2, 3, 4, 5].map((value) => tierOf("QB", "sk", value))).toEqual([
    2, 1, 1, 0,
  ]);
  expect([0, 1, 2, 3].map((value) => tierOf("QB", "int", value))).toEqual([
    2, 1, 1, 0,
  ]);
  expect([0, 1, 2].map((value) => tierOf("RB", "fum", value))).toEqual([
    2, 1, 0,
  ]);
  expect([20, 21, 34, 35].map((value) => tierOf("DEF", "pa", value))).toEqual([
    2, 1, 1, 0,
  ]);
  // sack yards may arrive negative; the band reads their size
  expect(tierOf("QB", "skyd", -40)).toBe(0);
});

test("rare events: 0 unshaded, 1+ green", () => {
  expect([0, 1, 2].map((value) => tierOf("RB", "rtd", value))).toEqual([
    null,
    2,
    2,
  ]);
});
