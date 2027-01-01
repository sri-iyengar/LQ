"use strict";

const TODO_XP = 0.05;
const HIGH_EFFORT_XP = 0.15;
function todoReward(highEffort) {
  return roundXP((highEffort ? HIGH_EFFORT_XP : TODO_XP) * xpFactor());
}
function todoAward(id) {
  return state.adjustments.find(e => e.todoId === id);
}
function todoName(item) {
  return item.title + (item.part ? " Part " + item.part : "");
}
function sizeOptions(size) {
  return TODO_SIZES.map(s => `<option${s === size ? " selected" : ""}>${s}</option>`).join("");
}
function changeTodo(action, id, value = "", size = "Small", highEffort = false) {
  const title = value.trim();
  const items = state.todos ?? [];
  const item = items.find(t => t.id === id);
  if (action !== "add" && !item) return false;
  if (["add", "edit", "step"].includes(action) && (!title || title.length > 120)) return false;
  const award = item && todoAward(id);
  if (award && (action !== "undo" || award.date !== gameDay())) return false;
  if (action === "add") {
    if (!TODO_SIZES.includes(size)) return false;
    state.todos ??= [];
    state.todos.push({id: uid(), title, size, highEffort});
  } else if (action === "edit") item.title = title;
  else if (action === "effort") item.highEffort = !item.highEffort;
  else if (action === "size" && TODO_SIZES.includes(title)) item.size = title;
  else if (action === "step") (item.steps ??= []).push({title, done:false});
  else if (action === "toggle" || action === "remove") {
    const index = Number(value);
    if (!Number.isInteger(index) || !item.steps?.[index]) return false;
    if (action === "toggle") item.steps[index].done = !item.steps[index].done;
    else item.steps.splice(index, 1);
  }
  else if (action === "delete") state.todos = items.filter(t => t !== item);
  else if (action === "done" || action === "next") {
    if (action === "next") {
      item.part ??= 1;
      if (!Number.isSafeInteger(item.part + 1)) return false;
      const steps = item.steps ?? [];
      items.push({
        id: uid(), previousId: id, title: item.title, size: item.size ?? "Small",
        part: item.part + 1, steps: steps.filter(step => !step.done)
      });
      item.steps = steps.filter(step => step.done);
    }
    adjust(gameDay(), "To-do · " + todoName(item), todoReward(item.highEffort)).todoId = id;
    syncHighest();
  } else if (action === "undo" && award) {
    const next = items.find(t => t.previousId === id);
    if (next) {
      if (todoAward(next.id)) return false;
      item.steps = [...(item.steps ?? []), ...(next.steps ?? [])];
      items.splice(items.indexOf(next), 1);
      if (item.part === 1) delete item.part;
    }
    state.extraXP = roundXP(state.extraXP - award.xp);
    state.adjustments.splice(state.adjustments.indexOf(award), 1);
  } else return false;
  save();
  const created = action === "add" || action === "next";
  if (created) $("todoSearch").value = "";
  render();
  if (created) $("todoOpen").firstElementChild?.scrollIntoView({block:"nearest"});
  return true;
}

function renderTodos() {
  const pending = [], done = [];
  const query = $("todoSearch").value.trim().toLowerCase();
  let openCount = 0;
  for (const item of state.todos ?? []) {
    const award = todoAward(item.id);
    const id = esc(item.id);
    const button = (action, label) => `<button class="quiet" data-todo="${action}" data-id="${id}">${label}</button>`;
    const steps = item.steps ?? [];
    if (!award) {
      openCount++;
      if (query && ![todoName(item), ...steps.map(s => s.title)].some(text => text.toLowerCase().includes(query))) continue;
    }
    const next = award && state.todos.find(t => t.previousId === item.id);
    const controls = award
      ? award.date === gameDay() && !(next && todoAward(next.id))
        ? button("undo", next ? "Undo part" : "Undo") : ""
      : button("done","✓ Complete") + button("step","+ Subtask")
        + button("next","Finish part → Part " + ((item.part ?? 1) + 1))
        + button("edit","Edit") + button("delete","Delete");
    const checklist = steps.map((step, index) => `<div class="row">
      <label class="grow"><input type="checkbox" data-id="${id}" data-step="${index}"
        ${step.done ? "checked" : ""} ${award ? "disabled" : ""}> <span>${esc(step.title)}</span></label>
      ${award ? "" : `<button class="quiet" data-todo="remove" data-id="${id}" data-index="${index}">Remove</button>`}
      </div>`).join("");
    const size = item.size ?? "Small";
    const completed = steps.filter(s => s.done).length;
    (award ? done : pending).push(`<article class="todoCard" data-scale="${size}">
      <header class="row between"><h3>${esc(todoName(item))}</h3>
        <strong class="done">${signedXP(award ? award.xp : todoReward(item.highEffort))}</strong>
      </header>
      ${award ? `<small>${size} · ${item.highEffort ? "High effort · " : ""}${award.date}</small>` :
        `<div class="row todoMeta">
          <select aria-label="Size of ${esc(todoName(item))}" data-size="${id}">${sizeOptions(size)}</select>
          <label><input type="checkbox" data-effort="${id}" ${item.highEffort ? "checked" : ""}> High effort</label>
        </div>`}
      ${checklist ? `<div class="todoSteps"><small>${completed}/${steps.length} subtasks done</small>${checklist}</div>` : ""}
      ${controls ? `<footer class="row">${controls}</footer>` : ""}</article>`);
  }
  $("todoHint").textContent = `Standard ${signedXP(todoReward(false))} · High effort ${signedXP(todoReward(true))}. Choose effort separately for each part. Size and subtasks don’t affect XP.`;
  $("todoCount").textContent = "Open tasks (" + (query ? pending.length + " of " : "") + openCount + ")";
  $("todoOpen").innerHTML = pending.reverse().join("") ||
    (query ? '<p class="muted">No matching open tasks.</p>' : '<p class="muted">Your list is clear.</p>');
  $("todoDone").innerHTML = done.reverse().join("");
  $("todoArchive").hidden = !done.length;
  $("todoSummary").textContent = "Completed (" + done.length + ")";
}

$("todoSize").innerHTML = sizeOptions("Small");
$("todoSearch").oninput = renderTodos;
$("todoForm").onsubmit = event => {
  event.preventDefault();
  if (changeTodo("add", null, $("todoTitle").value, $("todoSize").value, $("todoEffort").checked)) {
    $("todoTitle").value = "";
    $("todoEffort").checked = false;
  }
};
$("todos").onchange = ({target}) => {
  const {size, id, step} = target.dataset;
  if (target.dataset.effort) changeTodo("effort", target.dataset.effort);
  if (size) changeTodo("size", size, target.value);
  if (step !== undefined) changeTodo("toggle", id, step);
};
$("todos").onclick = event => {
  const button = event.target.closest("button[data-todo]");
  if (!button) return;
  const {todo, id, index} = button.dataset;
  const item = state.todos.find(t => t.id === id);
  if (!item) return;
  if (todo === "edit" || todo === "step") {
    const title = todo === "edit" ? prompt("Edit to-do", item.title) : prompt("Add a subtask to " + todoName(item));
    if (title !== null && !changeTodo(todo, id, title)) notify("Enter 1–120 characters.");
    return;
  }
  if (todo === "delete" && !confirm("Delete this to-do and its subtasks?")) return;
  if (todo === "remove" && !confirm("Remove this subtask?")) return;
  if (todo === "done" && item.steps?.some(s => !s.done) &&
      !confirm("Complete with unfinished subtasks? Cancel and use Finish part to carry them forward.")) return;
  if (todo === "undo" && state.todos.some(t => t.previousId === id) &&
      !confirm("Remove the next part and move all its subtasks back here? The original title and size will be kept.")) return;
  changeTodo(todo, id, index);
};
