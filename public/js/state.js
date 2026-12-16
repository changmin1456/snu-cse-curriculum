import { changePlan, guessStartSemester } from "./plan.js";

const STORAGE_KEY = "snu-cse-curriculum-2021";

const initialState = {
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

export const state = { ...structuredClone(initialState), ...readStorage() };
export const catalog = { courses: [], prerequisites: [], requirements: {}, jobs: [], byCode: new Map() };

function readStorage() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
  } catch {
    return {};
  }
}

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 저장 공간을 쓸 수 없는 브라우저에서도 화면은 계속 동작한다.
  }
}

export function setCatalog(data) {
  Object.assign(catalog, data);
  catalog.byCode = new Map(data.courses.map((course) => [course.code, course]));
}

export function isPassed(course) {
  return !["F", "U", "W", "I"].includes(course.grade);
}

export function completedCodes() {
  return new Set(state.completed.filter(isPassed).map((course) => course.code).filter(Boolean));
}

export function plannedCodes() {
  return new Set(Object.values(state.plan).flat());
}

/** 학과 과목과 사용자가 만든 과목을 함께 찾는다. */
export function getCourse(code) {
  return catalog.byCode.get(code) ?? state.customCourses.find((course) => course.code === code);
}

export function addCustomCourse(name, credits, category) {
  state.customCourses.unshift({
    code: `custom:${crypto.randomUUID?.() ?? Date.now()}`,
    name,
    credits,
    category,
  });
}

export function deleteCustomCourse(code) {
  moveCourse(code, null);
  state.customCourses = state.customCourses.filter((course) => course.code !== code);
}

export function toggleForeignLecture(code, isForeign) {
  const others = state.foreignLectures.filter((item) => item !== code);
  state.foreignLectures = isForeign ? [...others, code] : others;
}

/** 과목을 학기로 옮긴다. semesterKey가 없으면 계획에서 뺀다. */
export function moveCourse(code, semesterKey) {
  state.plan = changePlan(state.plan, code, semesterKey);
}

/** 사용자가 고른 시작 학기가 없으면 이수 과목을 보고 정한다. */
export function getStartSemester() {
  return state.startSemester ?? guessStartSemester(state.completed);
}

export function graduationRequest() {
  return {
    track: state.track,
    courses: state.completed,
    life_respect_done: state.lifeRespectDone,
    thesis_done: state.thesisDone,
  };
}

export function simulationRequest() {
  const plan = Object.entries(state.plan)
    .filter(([, codes]) => codes.length > 0)
    .map(([key, codes]) => {
      const [year, semester] = key.split("-").map(Number);

      return { year, semester, courses: codes.map(toCourseItem) };
    });

  return { ...graduationRequest(), plan, max_credits_per_semester: state.maxCredits };
}

function toCourseItem(code) {
  const course = getCourse(code);
  const isCustom = !catalog.byCode.has(code);

  return {
    code: isCustom ? null : code,
    name: course.name,
    credits: course.credits,
    category: isCustom ? course.category : "major",
    is_foreign_lecture: state.foreignLectures.includes(code),
  };
}
