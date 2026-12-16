import { useEffect, useState } from "react";

import { getJson } from "../lib/api.js";

/** 과목, 졸업 요건, 선수 관계를 서버에서 한 번 읽는다. */
export function useCatalog() {
  const [catalog, setCatalog] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let isActive = true;

    getJson("/api/curriculum")
      .then((data) => {
        if (isActive) {
          const byCode = new Map(data.courses.map((course) => [course.code, course]));
          setCatalog({ ...data, byCode });
        }
      })
      .catch((requestError) => {
        if (isActive) {
          setError(requestError.message);
        }
      });

    return () => {
      isActive = false;
    };
  }, []);

  return { catalog, error };
}
