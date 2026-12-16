import assert from "node:assert/strict";
import test from "node:test";

import { changePlan, findRemainingSemester, guessStartSemester } from "../../public/js/plan.js";

test("과목을 옮겨도 원래 계획은 바뀌지 않는다", () => {
  const plan = { "3-1": ["A", "B"] };
  const moved = changePlan(plan, "A", "3-2");

  assert.deepEqual(moved, { "3-1": ["B"], "3-2": ["A"] });
  assert.deepEqual(plan, { "3-1": ["A", "B"] });
});

test("학기가 없으면 과목을 뺀다", () => {
  assert.deepEqual(changePlan({ "3-1": ["A"] }, "A", null), { "3-1": [] });
});

test("정규 학기 수로 다음 학기를 정한다", () => {
  const semesters = ["2021-1", "2021-1", "2021-여름", "2021-2", "2022-1", null];

  assert.equal(guessStartSemester([]), "1-1");
  assert.equal(guessStartSemester(semesters.map((semester) => ({ semester }))), "2-2");
});

test("표준 학기가 지났으면 남은 같은 학기를 고른다", () => {
  assert.equal(findRemainingSemester("2-2", "3-1"), "3-2");
  assert.equal(findRemainingSemester("4-1", "3-1"), "4-1");
});
