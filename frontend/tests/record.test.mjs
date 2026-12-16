import assert from "node:assert/strict";
import test from "node:test";

import {
  chooseRecord,
  createSimulationRequest,
  deleteCustomCourse,
  EMPTY_RECORD,
  fromDatabaseRow,
  moveCourse,
  toDatabaseRow,
} from "../src/lib/record.js";

const algorithm = { code: "4190.407", name: "알고리즘", credits: 3, category: "required" };
const statistics = { code: "custom:1", name: "통계학", credits: 3, category: "math" };
const catalog = { courses: [algorithm], byCode: new Map([[algorithm.code, algorithm]]) };

const record = {
  ...EMPTY_RECORD,
  completed: [{ code: "4190.101", name: "이산수학", credits: 3, category: "major", grade: "A0" }],
  customCourses: [statistics],
};

test("계획을 바꿔도 이수 과목은 그대로다", () => {
  const moved = moveCourse(record, algorithm.code, "4-1");

  assert.equal(moved.completed, record.completed);
  assert.deepEqual(moved.plan, { "4-1": [algorithm.code] });
  assert.deepEqual(record.plan, {});
});

test("직접 만든 과목을 지우면 계획에서도 빠진다", () => {
  const planned = moveCourse(record, statistics.code, "4-1");
  const deleted = deleteCustomCourse(planned, statistics.code);

  assert.deepEqual(deleted.customCourses, []);
  assert.deepEqual(deleted.plan, { "4-1": [] });
});

test("직접 만든 과목은 코드 없이, 학과 과목은 전공으로 보낸다", () => {
  const planned = moveCourse(moveCourse(record, algorithm.code, "4-1"), statistics.code, "4-1");
  const [semester] = createSimulationRequest(catalog, planned).plan;

  assert.deepEqual(
    semester.courses.map(({ code, category }) => [code, category]),
    [["4190.407", "major"], [null, "math"]],
  );
});

test("이수 과목과 예정 과목을 다른 칸에 저장하고 그대로 되돌린다", () => {
  const planned = moveCourse(record, algorithm.code, "4-1");
  const row = toDatabaseRow(planned, "user-1");

  assert.equal(row.user_id, "user-1");
  assert.equal(row.completed.length, 1);
  assert.deepEqual(row.plan, { "4-1": [algorithm.code] });
  assert.ok(!("completed" in row.settings) && !("plan" in row.settings));
  assert.deepEqual(fromDatabaseRow(row), planned);
});

test("로그인했을 때 기록을 묻지 않고 지우지 않는다", () => {
  const cloud = { ...EMPTY_RECORD };
  const choose = (options) =>
    chooseRecord({ local: record, cloud, isOwnCopy: false, hasUnsavedChanges: false, ...options });

  assert.equal(choose({ cloud: null }), "local");
  assert.equal(choose({}), "ask");
  assert.equal(choose({ local: EMPTY_RECORD }), "cloud");
  assert.equal(choose({ isOwnCopy: true }), "cloud");
  assert.equal(choose({ isOwnCopy: true, hasUnsavedChanges: true }), "local");
});
