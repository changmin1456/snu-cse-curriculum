import { useEffect, useState } from "react";

import { postJson } from "../lib/api.js";
import { createGraduationRequest, createSimulationRequest } from "../lib/record.js";

/** 기록이 바뀔 때마다 현재 요건과 계획 기준 요건을 함께 다시 계산한다. */
export function useGraduation(catalog, record) {
  const [results, setResults] = useState({ graduation: null, simulation: null });
  const [error, setError] = useState("");

  useEffect(() => {
    if (!catalog) {
      return undefined;
    }

    // 빠르게 여러 번 바꾸면 앞의 요청을 취소하고 마지막 결과만 보여 준다.
    const controller = new AbortController();
    const { signal } = controller;

    Promise.all([
      postJson("/api/graduation", createGraduationRequest(record), signal),
      postJson("/api/simulation", createSimulationRequest(catalog, record), signal),
    ])
      .then(([graduation, simulation]) => {
        if (!signal.aborted) {
          setResults({ graduation, simulation });
          setError("");
        }
      })
      .catch((requestError) => {
        if (!signal.aborted) {
          setError(requestError.message);
        }
      });

    return () => controller.abort();
  }, [catalog, record]);

  return { ...results, error };
}
