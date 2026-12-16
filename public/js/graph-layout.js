/**
 * 선수 관계 그래프의 좌표를 정한다.
 *
 * 여러 학기를 건너뛰는 선은 중간 학기마다 '길목'을 만들어 지나가게 한다.
 * 길목도 과목처럼 자리를 차지하므로 선이 과목 칸을 뚫고 지나가지 않는다.
 */

export const NODE_WIDTH = 120;
export const NODE_HEIGHT = 42;

const COLUMN_GAP = 40;
const ROW_GAP = 14;
const LANE_HEIGHT = 4;
const TOP = 48;
const LEFT = 8;
const SWEEPS = 24;

export function createLayout(courses, edges) {
  const columnKeys = [...new Set(courses.map(getColumnKey))].sort();
  const items = new Map();

  for (const course of courses) {
    const column = columnKeys.indexOf(getColumnKey(course));
    items.set(course.code, { id: course.code, column, height: NODE_HEIGHT, course });
  }

  const routes = edges.map((edge) => createRoute(edge, items));
  const links = createLinks(routes);
  const columns = columnKeys.map((_, index) =>
    [...items.values()].filter((item) => item.column === index),
  );

  const bestColumns = reduceCrossings(columns, links);
  assignPositions(bestColumns, links);

  const bottom = Math.max(...[...items.values()].map((item) => item.y + item.height));

  return {
    items,
    routes,
    columns: columnKeys.map((key, index) => ({ key, x: getX(index) })),
    width: getX(columnKeys.length - 1) + NODE_WIDTH + LEFT + 20,
    height: bottom + 16,
  };
}

/** 같은 과목에서 나가는 같은 종류의 선은 길목을 함께 써서 선 수를 줄인다. */
function createRoute(edge, items) {
  const from = items.get(edge.from);
  const to = items.get(edge.to);
  const path = [from];

  for (let column = from.column + 1; column < to.column; column += 1) {
    const id = `lane:${edge.from}:${edge.type}:${column}`;

    if (!items.has(id)) {
      items.set(id, { id, column, height: LANE_HEIGHT, course: null });
    }

    path.push(items.get(id));
  }

  path.push(to);

  return { edge, path };
}

function createLinks(routes) {
  const links = new Map();

  for (const { path } of routes) {
    for (let index = 1; index < path.length; index += 1) {
      const from = path[index - 1];
      const to = path[index];
      links.set(`${from.id}>${to.id}`, { from, to });
    }
  }

  return [...links.values()];
}

/** 연결된 과목의 평균 위치로 정렬하기를 반복하고, 교차가 가장 적은 순서를 고른다. */
function reduceCrossings(columns, links) {
  let current = columns.map((column) => [...column]);
  let best = current.map((column) => [...column]);
  let bestCount = countCrossings(current, links);

  for (let sweep = 0; sweep < SWEEPS; sweep += 1) {
    const isForward = sweep % 2 === 0;
    const indexes = current.map((_, index) => index);

    for (const index of isForward ? indexes : indexes.reverse()) {
      const order = getOrder(current);

      const score = (item) => {
        const neighbors = getNeighbors(item, links).filter((neighbor) =>
          isForward ? neighbor.column <= index : neighbor.column >= index,
        );

        return neighbors.length > 0
          ? average(neighbors.map((neighbor) => order.get(neighbor.id)))
          : order.get(item.id);
      };

      const scores = new Map(current[index].map((item) => [item.id, score(item)]));
      current[index].sort((a, b) => scores.get(a.id) - scores.get(b.id));
    }

    current = swapNeighbors(current, links);

    const count = countCrossings(current, links);

    if (count < bestCount) {
      bestCount = count;
      best = current.map((column) => [...column]);
    }
  }

  return best;
}

/** 위아래로 붙은 두 항목을 바꿔 보고, 교차가 줄면 그대로 둔다. */
function swapNeighbors(columns, links) {
  let count = countCrossings(columns, links);

  for (const column of columns) {
    for (let index = 1; index < column.length; index += 1) {
      [column[index - 1], column[index]] = [column[index], column[index - 1]];

      const nextCount = countCrossings(columns, links);

      if (nextCount < count) {
        count = nextCount;
      } else {
        [column[index - 1], column[index]] = [column[index], column[index - 1]];
      }
    }
  }

  return columns;
}

function countCrossings(columns, links) {
  const order = new Map(columns.flatMap((column) => column.map((item, index) => [item.id, index])));
  let count = 0;

  links.forEach((a, index) => {
    // 같은 학기 안의 선은 길이가 짧을수록 좋다.
    if (a.from.column === a.to.column) {
      count += Math.abs(order.get(a.from.id) - order.get(a.to.id)) - 1;
      return;
    }

    for (const b of links.slice(index + 1)) {
      if (a.from.column !== b.from.column || b.from.column === b.to.column) {
        continue;
      }

      const start = order.get(a.from.id) - order.get(b.from.id);
      const end = order.get(a.to.id) - order.get(b.to.id);

      if (start * end < 0) {
        count += 1;
      }
    }
  });

  return count;
}

/** 정해진 순서를 지키면서 연결된 과목끼리 높이를 맞춰 선을 곧게 편다. */
function assignPositions(columns, links) {
  columns.forEach((column, index) => {
    let y = TOP;

    for (const item of column) {
      item.x = getX(index);
      item.y = y;
      y += item.height + ROW_GAP;
    }
  });

  for (let sweep = 0; sweep < SWEEPS; sweep += 1) {
    for (const column of sweep % 2 === 0 ? columns : [...columns].reverse()) {
      const targets = column.map((item) => {
        const neighbors = getNeighbors(item, links).filter(
          (neighbor) => neighbor.column !== item.column,
        );

        return neighbors.length > 0
          ? average(neighbors.map(getCenter)) - item.height / 2
          : item.y;
      });

      placeInOrder(column, targets);
    }
  }

  const items = columns.flat();
  const offset = TOP - Math.min(...items.map((item) => item.y));

  for (const item of items) {
    item.y += offset;
  }
}

/** 위에서 민 결과와 아래에서 민 결과의 중간을 써서 한쪽으로 쏠리지 않게 한다. */
function placeInOrder(column, targets) {
  const down = [...targets];
  const up = [...targets];

  for (let index = 1; index < column.length; index += 1) {
    const minimum = down[index - 1] + column[index - 1].height + ROW_GAP;
    down[index] = Math.max(down[index], minimum);
  }

  for (let index = column.length - 2; index >= 0; index -= 1) {
    const maximum = up[index + 1] - column[index].height - ROW_GAP;
    up[index] = Math.min(up[index], maximum);
  }

  column.forEach((item, index) => {
    item.y = (down[index] + up[index]) / 2;
  });
}

export function getCenter(item) {
  return item.y + item.height / 2;
}

function getNeighbors(item, links) {
  return links
    .filter((link) => link.from === item || link.to === item)
    .map((link) => (link.from === item ? link.to : link.from));
}

/** 학기마다 과목 수가 달라서 0~1 사이의 상대 위치로 비교한다. */
function getOrder(columns) {
  return new Map(
    columns.flatMap((column) =>
      column.map((item, index) => [item.id, (index + 0.5) / column.length]),
    ),
  );
}

function getColumnKey(course) {
  return `${course.year}-${course.semester}`;
}

function getX(column) {
  return LEFT + column * (NODE_WIDTH + COLUMN_GAP);
}

function average(numbers) {
  return numbers.reduce((sum, number) => sum + number, 0) / numbers.length;
}
