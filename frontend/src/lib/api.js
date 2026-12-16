async function request(url, options = {}, canRetry = true) {
  let response;

  try {
    response = await fetch(url, options);
  } catch (error) {
    if (error.name === "AbortError") {
      throw error;
    }

    throw new Error("서버에 연결하지 못했습니다. 잠시 뒤에 다시 시도해 주세요.");
  }

  // 방문 쿠키가 없거나 만료됐으면 새로 받아 한 번만 다시 요청한다.
  if (response.status === 401 && canRetry) {
    await startVisit();

    return request(url, options, false);
  }

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    const message = typeof body?.detail === "string" ? body.detail : "요청을 처리하지 못했습니다.";
    throw new Error(message);
  }

  return body;
}

let visitRequest = null;

/** 여러 요청이 동시에 쿠키를 찾아도 한 번만 받는다. */
function startVisit() {
  visitRequest ??= fetch("/api/visit", { method: "POST" })
    .catch(() => null)
    .finally(() => {
      visitRequest = null;
    });

  return visitRequest;
}

export function getJson(url) {
  return request(url);
}

export function postJson(url, data, signal) {
  return request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal,
  });
}

export function uploadFile(url, file) {
  const form = new FormData();
  form.append("file", file);

  return request(url, { method: "POST", body: form });
}

export function deleteAccount(accessToken) {
  return request("/api/account", {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}
