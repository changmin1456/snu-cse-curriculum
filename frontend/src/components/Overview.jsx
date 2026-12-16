import { getCreditItems } from "../lib/credits.js";
import { CreditProgress } from "./CreditProgress.jsx";

/** 졸업 요건과 수강 설계 탭에는 같은 내용이 있어 다른 탭에서만 보여 준다. */
export function Overview({ result }) {
  return (
    <dl id="overview" className="overview card" aria-label="이수 현황">
      {getCreditItems(result).map((item) => (
        <div key={item.id}>
          <dt>{item.label}</dt>
          <dd><strong>{item.current}</strong> / {item.required}</dd>
          <CreditProgress item={item} label={item.label} />
        </div>
      ))}
    </dl>
  );
}
