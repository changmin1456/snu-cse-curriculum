/**
 * 학생 한 명의 기록을 다룬다.
 *
 * completed는 실제 이수 과목, plan은 예정 과목이다.
 * 모든 함수는 받은 기록을 고치지 않고 새 기록을 돌려준다.
 */

import { changePlan, guessStartSemester } from "./plan.js";

const FAILED_GRADES = ["F", "U", "W", "I"];

export const EMPTY_RECORD = {
  track: "single",
  completed: [],
  plan: {},
  customCourses: [],
  foreignLectures: [],
  years: 4,
  startSemester: null,
  maxCredits: 18,
  lifeRespectDone: false,
  thesisDone: false,
};

export function isPassed(course) {
  return !FAILED_GRADES.includes(course.grade);
}

export function getCompletedCodes(record) {
  return new Set(record.completed.filter(isPassed).map((course) => course.code).filter(Boolean));
}

export function getPlannedCodes(record) {
  return new Set(Object.values(record.plan).flat());
}

export function hasCourses(record) {
  return record.completed.length > 0 || getPlannedCodes(record).size > 0;
}

/** 학과 과목과 사용자가 만든 과목을 함께 찾는다. */
export function getCourse(catalog, record, code) {
  return catalog.byCode.get(code) ?? record.customCourses.find((course) => course.code === code);
}

/** 사용자가 고른 시작 학기가 없으면 이수 과목을 보고 정한다. */
export function getStartSemester(record) {
  return record.startSemester ?? guessStartSemester(record.completed);
}

export function getLastYear(record) {
  return Math.max(record.years, Number(getStartSemester(record)[0]));
}

/** 과목을 학기로 옮긴다. semesterKey가 없으면 계획에서 뺀다. */
export function moveCourse(record, code, semesterKey) {
  return { ...record, plan: changePlan(record.plan, code, semesterKey) };
}

export function addCustomCourse(record, course) {
  return { ...record, customCourses: [course, ...record.customCourses] };
}

export function deleteCustomCourse(record, code) {
  return {
    ...moveCourse(record, code, null),
    customCourses: record.customCourses.filter((course) => course.code !== code),
  };
}

export function setForeignLecture(record, code, isForeign) {
  const others = record.foreignLectures.filter((item) => item !== code);

  return { ...record, foreignLectures: isForeign ? [...others, code] : others };
}

export function createGraduationRequest(record) {
  return {
    track: record.track,
    courses: record.completed,
    life_respect_done: record.lifeRespectDone,
    thesis_done: record.thesisDone,
  };
}

export function createSimulationRequest(catalog, record) {
  const plan = Object.entries(record.plan)
    .filter(([, codes]) => codes.length > 0)
    .map(([key, codes]) => {
      const [year, semester] = key.split("-").map(Number);

      return { year, semester, courses: codes.map((code) => toCourseItem(catalog, record, code)) };
    });

  return {
    ...createGraduationRequest(record),
    plan,
    max_credits_per_semester: record.maxCredits,
  };
}

function toCourseItem(catalog, record, code) {
  const course = getCourse(catalog, record, code);
  const isCustom = !catalog.byCode.has(code);

  return {
    code: isCustom ? null : code,
    name: course.name,
    credits: course.credits,
    category: isCustom ? course.category : "major",
    is_foreign_lecture: record.foreignLectures.includes(code),
  };
}

/** Supabase의 한 줄로 바꾼다. 이수 과목과 예정 과목은 다른 칸에 들어간다. */
export function toDatabaseRow(record, userId) {
  const { completed, plan, ...settings } = record;

  return { user_id: userId, completed, plan, settings };
}

export function fromDatabaseRow(row) {
  return { ...EMPTY_RECORD, ...row.settings, completed: row.completed, plan: row.plan };
}

/** 로그인했을 때 이 기기의 기록과 계정의 기록 중 무엇을 쓸지 정한다. */
export function chooseRecord({ local, cloud, isOwnCopy, hasUnsavedChanges }) {
  if (cloud === null) {
    return "local";
  }

  // 이 계정에서 내려받은 사본이면 아직 올리지 못한 변경이 있을 때만 이 기기 것을 쓴다.
  if (isOwnCopy) {
    return hasUnsavedChanges ? "local" : "cloud";
  }

  return hasCourses(local) ? "ask" : "cloud";
}
