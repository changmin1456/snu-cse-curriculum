import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { getBarWidths, getCreditItems } from "../../public/js/credits.js";

const style = readFileSync(new URL("../../public/css/style.css", import.meta.url), "utf8");

function createResult({ major = 0, required = 0, common = 0, majorGoal = 63 }) {
  return {
    requirements: [
      { id: "total", current: major, required: 130 },
      { id: "major", current: major, required: majorGoal },
      { id: "major_required", current: required, required: 27 },
      { id: "common_required", current: common, required: 3 },
      { id: "general", current: 0, required: 53 },
    ],
  };
}

function findItem(result, id) {
  return getCreditItems(result).find((item) => item.id === id);
}

test("전공필수와 전공선택을 더하면 전공학점이 된다", () => {
  for (const majorGoal of [63, 45, 48]) {
    const result = createResult({ major: 40, required: 21, common: 3, majorGoal });
    const required = findItem(result, "major-required");
    const elective = findItem(result, "major-elective");

    assert.equal(required.current + elective.current, 40);
    assert.equal(required.required + elective.required, majorGoal);
  }
});

test("필수과목만 들으면 전공선택은 0학점이다", () => {
  const result = createResult({ major: 12, required: 9, common: 3 });

  assert.equal(findItem(result, "major-required").current, 12);
  assert.equal(findItem(result, "major-elective").current, 0);
});

test("필수과목을 전공이 아닌 구분으로 바꿔도 전공선택은 음수가 되지 않는다", () => {
  assert.equal(findItem(createResult({ major: 0, required: 3 }), "major-elective").current, 0);
});

test("이수와 예정 막대는 합쳐서 100%를 넘지 않는다", () => {
  assert.deepEqual(getBarWidths(0, 0, 50), { done: 0, planned: 0 });
  assert.deepEqual(getBarWidths(20, 10, 50), { done: 40, planned: 20 });
  assert.deepEqual(getBarWidths(40, 30, 50), { done: 80, planned: 20 });
  assert.deepEqual(getBarWidths(60, 10, 50), { done: 100, planned: 0 });
});

test("막대마다 서로 다른 색이 정해져 있다", () => {
  const colors = getCreditItems(createResult({})).map(({ id }) => {
    assert.ok(style.includes(`[data-credit="${id}"]`), `${id} 막대에 색이 없습니다.`);

    return style.match(new RegExp(`--credit-${id}: (#[0-9a-f]{6});`))?.[1];
  });

  assert.equal(colors.length, 5);
  assert.ok(colors.every(Boolean));
  assert.equal(new Set(colors).size, colors.length);
});
