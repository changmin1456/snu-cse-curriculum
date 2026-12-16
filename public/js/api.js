async function request(url, options, canRetry = true) {
  let response;

  try {
    response = await fetch(url, options);
  } catch {
    throw new Error("서버에 연결하지 못했습니다. 서버가 켜져 있는지 확인해 주세요.");
  }

  // 방문 쿠키가 만료됐으면 첫 페이지에서 새로 받아 한 번만 다시 요청한다.
  if (response.status === 401 && canRetry) {
    await fetch("/", { cache: "no-store" }).catch(() => null);
    return request(url, options, false);
  }

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    const message = typeof body?.detail === "string" ? body.detail : "요청을 처리하지 못했습니다.";
    throw new Error(message);
  }

  return body;
}

export function getJson(url) {
  return request(url);
}

export function postJson(url, data) {
  return request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export function uploadFile(url, file) {
  const form = new FormData();
  form.append("file", file);

  return request(url, { method: "POST", body: form });
}
