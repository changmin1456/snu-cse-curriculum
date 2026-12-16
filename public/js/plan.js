/** 수강 계획 계산. 화면과 저장소를 건드리지 않아 따로 시험할 수 있다. */

export const MAX_YEARS = 8;

/** 과목을 배치하거나 옮긴 새 계획을 돌려준다. semesterKey가 없으면 계획에서 뺀다. */
export function changePlan(plan, code, semesterKey) {
  const nextPlan = {};

  for (const [key, codes] of Object.entries(plan)) {
    nextPlan[key] = codes.filter((item) => item !== code);
  }

  if (semesterKey) {
    nextPlan[semesterKey] = [...(nextPlan[semesterKey] ?? []), code];
  }

  return nextPlan;
}

/** 성적표에 나온 정규 학기 수로 다음 학기를 추측한다. 계절학기는 세지 않는다. */
export function guessStartSemester(completed) {
  const semesters = new Set(
    completed.map((course) => course.semester).filter((semester) => /^\d{4}-[12]$/.test(semester)),
  );

  const index = Math.min(semesters.size, MAX_YEARS * 2 - 1);

  return `${Math.floor(index / 2) + 1}-${(index % 2) + 1}`;
}

export function listSemesters(years) {
  const semesters = [];

  for (let year = 1; year <= years; year += 1) {
    semesters.push(`${year}-1`, `${year}-2`);
  }

  return semesters;
}

/** 표준 학기가 이미 지났으면 남은 학기 중 같은 1학기 또는 2학기를 고른다. */
export function findRemainingSemester(standardKey, startKey) {
  if (standardKey >= startKey) {
    return standardKey;
  }

  const semesterNumber = standardKey.split("-")[1];
  const remaining = listSemesters(MAX_YEARS).filter((key) => key >= startKey);

  return remaining.find((key) => key.endsWith(`-${semesterNumber}`)) ?? startKey;
}

export function getSemesterName(key) {
  const [year, semester] = key.split("-");

  return `${year}학년 ${semester}학기`;
}
