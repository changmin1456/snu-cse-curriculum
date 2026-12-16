/** 막대로 보여 줄 학점을 정리한다. 색은 style.css에서 id별로 정한다. */

/**
 * 전공학점을 필수와 선택으로 나눈다.
 * 공대 공통교과목은 전공필수로 인정되므로 필수에 더하고, 남은 전공학점을 선택으로 본다.
 */
export function getCreditItems(result) {
  const total = getRequirement(result, "total");
  const major = getRequirement(result, "major");
  const general = getRequirement(result, "general");
  const requiredCourses = getRequirement(result, "major_required");
  const commonCourses = getRequirement(result, "common_required");

  const requiredCurrent = requiredCourses.current + commonCourses.current;
  const requiredGoal = requiredCourses.required + commonCourses.required;

  return [
    createItem("total", "총 이수학점", total.current, total.required),
    createItem("major", "전공학점", major.current, major.required),
    createItem("major-required", "전공필수·공통", requiredCurrent, requiredGoal),
    createItem(
      "major-elective",
      "전공선택",
      Math.max(0, major.current - requiredCurrent),
      major.required - requiredGoal,
    ),
    createItem("general", "교양학점", general.current, general.required),
  ];
}

/** 이수와 예정 막대의 길이(%)를 구한다. 기준을 넘어도 둘을 합쳐 100%까지만 채운다. */
export function getBarWidths(doneCredits, plannedCredits, requiredCredits) {
  const done = Math.min(100, (doneCredits / requiredCredits) * 100);
  const planned = Math.min(100 - done, (plannedCredits / requiredCredits) * 100);

  return { done, planned: Math.max(0, planned) };
}

export function roundCredits(credits) {
  return Math.round(credits * 10) / 10;
}

function createItem(id, label, current, required) {
  return { id, label, current: roundCredits(current), required };
}

function getRequirement(result, id) {
  return result.requirements.find((item) => item.id === id);
}
