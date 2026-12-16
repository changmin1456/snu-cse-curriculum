import { CATEGORIES } from "../lib/options.js";
import { getCompletedCodes, getPlannedCodes } from "../lib/record.js";
import { CourseCard } from "./CourseCard.jsx";
import { DropArea } from "./DropArea.jsx";
import { Select } from "./Select.jsx";

const CUSTOM_CATEGORIES = CATEGORIES.filter(([value]) => value !== "major");

export function CoursePool({
  catalog,
  record,
  search,
  onSearch,
  customForm,
  onCustomFormChange,
  onCreate,
  cardActions,
}) {
  const unavailable = new Set([...getCompletedCodes(record), ...getPlannedCodes(record)]);
  const keyword = simplify(search);

  const courses = [...record.customCourses, ...catalog.courses].filter(
    (course) => !unavailable.has(course.code) && simplify(course.name).includes(keyword),
  );

  return (
    <DropArea className="course-pool" onDrop={(code) => cardActions.onPlace(code, null)}>
      <label>
        과목 찾기
        <input
          id="pool-search"
          type="search"
          placeholder="과목명"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
      </label>

      <CustomCourseForm
        areas={catalog.requirements.general.areas}
        form={customForm}
        onChange={onCustomFormChange}
        onCreate={onCreate}
      />

      <div id="pool-list" className="card-list">
        {courses.map((course) => (
          <CourseCard
            key={course.code}
            course={course}
            isCustom={!catalog.byCode.has(course.code)}
            actions={cardActions}
          />
        ))}
        {courses.length === 0 && <p className="empty">과목이 없습니다.</p>}
      </div>
    </DropArea>
  );
}

function CustomCourseForm({ areas, form, onChange, onCreate }) {
  // 필수 교양 이름을 고르면 이수 구분도 맞춰 준다.
  const changeName = (name) => {
    const area = areas.find((item) => item.courses.some((course) => course.name === name));

    onChange(area ? { name, category: area.id } : { name });
  };

  const submit = (event) => {
    event.preventDefault();
    onCreate();
  };

  return (
    <details
      className="custom-course"
      open={form.isOpen}
      onToggle={(event) => onChange({ isOpen: event.currentTarget.open })}
    >
      <summary>교양·기타 과목 만들기</summary>
      <form id="custom-form" onSubmit={submit}>
        <label>
          과목명
          <input
            id="custom-name"
            list="general-names"
            required
            pattern=".*\S.*"
            maxLength="100"
            autoComplete="off"
            value={form.name}
            onChange={(event) => changeName(event.target.value)}
          />
        </label>
        <datalist id="general-names">
          {areas.flatMap((area) => area.courses).map((course) => (
            <option key={course.name} value={course.name} />
          ))}
        </datalist>
        <label>
          학점
          <input
            id="custom-credits"
            type="number"
            min="0"
            max="20"
            step="0.5"
            required
            value={form.credits}
            onChange={(event) => onChange({ credits: event.target.value })}
          />
        </label>
        <label>
          이수 구분
          <Select
            id="custom-category"
            options={CUSTOM_CATEGORIES}
            value={form.category}
            onChange={(event) => onChange({ category: event.target.value })}
          />
        </label>
        <button>목록에 추가</button>
      </form>
    </details>
  );
}

function simplify(text) {
  return text.replaceAll(" ", "").toLowerCase();
}
