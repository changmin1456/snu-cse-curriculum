/** 사용자가 올린 글자가 HTML로 실행되지 않도록 항상 텍스트로 넣는다. */
export function create(tag, options = {}, ...children) {
  const { className, dataset, ...properties } = options;
  const element = document.createElement(tag);

  if (className) {
    element.className = className;
  }

  Object.assign(element, properties);
  Object.assign(element.dataset, dataset);
  element.append(...children.filter((child) => child !== null));

  return element;
}

export function find(selector) {
  return document.querySelector(selector);
}

export function fillSelect(select, options, value) {
  select.replaceChildren(
    ...options.map(([optionValue, label]) => create("option", { value: optionValue }, label)),
  );

  if (value !== undefined) {
    select.value = value;
  }
}
