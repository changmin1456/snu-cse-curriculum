import { getCenter, NODE_WIDTH } from "./graph-layout.js";

const LINE_LENGTH = 10;

/** 긴 과목명은 되도록 띄어쓰기에서 두 줄로 나눈다. */
export function splitName(name) {
  if (name.length <= LINE_LENGTH) {
    return [name];
  }

  const middle = name.length / 2;
  const spaces = [...name.matchAll(/ /g)]
    .map((match) => match.index)
    .filter((index) => name[index + 1] !== "*");

  const nearest = spaces.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  const position = nearest ?? Math.ceil(middle);

  return [name.slice(0, position), name.slice(position).trim()];
}

/** 과목 사이를 잇는 SVG 선을 만든다. */
export function createPath(path) {
  const start = path[0];
  const end = path.at(-1);
  let line = `M ${start.x + NODE_WIDTH} ${getCenter(start)}`;

  if (start.column === end.column) {
    // 같은 학기 과목은 오른쪽으로 돌아서 잇는다.
    const right = start.x + NODE_WIDTH;

    return `${line} C ${right + 26} ${getCenter(start)}, ${right + 26} ${getCenter(end)}, ${right + 2} ${getCenter(end)}`;
  }

  for (let index = 1; index < path.length; index += 1) {
    const previousX = path[index - 1].x + NODE_WIDTH;
    const previousY = getCenter(path[index - 1]);
    const { x } = path[index];
    const y = getCenter(path[index]);
    const middle = (previousX + x) / 2;

    line += ` C ${middle} ${previousY}, ${middle} ${y}, ${path[index] === end ? x - 2 : x} ${y}`;

    if (path[index] !== end) {
      line += ` H ${x + NODE_WIDTH}`;
    }
  }

  return line;
}

/** 선택한 과목에서 한 방향으로 이어지는 과목을 모두 찾는다. */
export function followEdges(edges, code, startKey, endKey) {
  const found = new Set();
  const waiting = [code];

  while (waiting.length > 0) {
    const current = waiting.pop();

    for (const edge of edges) {
      if (edge[startKey] === current && !found.has(edge[endKey])) {
        found.add(edge[endKey]);
        waiting.push(edge[endKey]);
      }
    }
  }

  return found;
}
