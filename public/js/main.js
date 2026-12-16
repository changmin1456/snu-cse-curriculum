import { getJson, postJson } from "./api.js";
import { fillSelect, find } from "./dom.js";
import { renderGraduation, renderOverview, renderSimulation, setupGraduation } from "./graduation.js";
import { renderGraph, setupGraph } from "./graph.js";
import { renderMission } from "./mission.js";
import { renderPlacementIssues, renderPlanner, setupPlanner } from "./planner.js";
import { renderRecommend, setupRecommend } from "./recommend.js";
import { catalog, graduationRequest, saveState, setCatalog, simulationRequest, state } from "./state.js";
import { renderTranscript, setupTranscript } from "./transcript.js";

let latestUpdate = 0;

async function update() {
  saveState();

  find("#track").value = state.track;
  renderTranscript(update);
  renderGraph();
  renderPlanner(update);
  renderRecommend(update);

  // 빠르게 여러 번 바꾸면 마지막 요청의 결과만 보여 준다.
  latestUpdate += 1;
  const currentUpdate = latestUpdate;

  try {
    const [graduation, simulation] = await Promise.all([
      postJson("/api/graduation", graduationRequest()),
      postJson("/api/simulation", simulationRequest()),
    ]);

    if (currentUpdate !== latestUpdate) {
      return;
    }

    renderOverview(graduation);
    renderGraduation(graduation, update);
    renderMission(graduation, simulation, update);
    renderPlacementIssues(simulation.placement_issues);
    renderSimulation(simulation);
    showError("");
  } catch (error) {
    showError(error.message);
  }
}

function showError(message) {
  find("#error").textContent = message;
  find("#error").hidden = !message;
}

function setupTabs() {
  const tabs = [...document.querySelectorAll("[data-tab]")];

  const open = (name) => {
    document.body.dataset.tab = name;

    for (const tab of tabs) {
      const isSelected = tab.dataset.tab === name;

      tab.setAttribute("aria-selected", isSelected);
      tab.tabIndex = isSelected ? 0 : -1;
      find(`#panel-${tab.dataset.tab}`).hidden = !isSelected;
    }
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => {
      open(tab.dataset.tab);
      history.replaceState(null, "", `#${tab.dataset.tab}`);
    });

    tab.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];

      if (step) {
        const next = tabs[(index + step + tabs.length) % tabs.length];
        next.click();
        next.focus();
      }
    });
  });

  const requested = location.hash.slice(1);
  const isValid = tabs.some((tab) => tab.dataset.tab === requested);

  open(isValid ? requested : "transcript");
}

async function start() {
  setupTabs();

  try {
    setCatalog(await getJson("/api/curriculum"));
  } catch (error) {
    showError(error.message);
    return;
  }

  fillSelect(
    find("#track"),
    catalog.requirements.tracks.map((track) => [track.id, `${track.name} (${track.major_credits}학점)`]),
    state.track,
  );

  find("#track").addEventListener("change", (event) => {
    state.track = event.target.value;
    update();
  });

  setupTranscript(update);
  setupGraduation();
  setupGraph();
  setupPlanner(update);
  setupRecommend(update);

  await update();
}

start();
