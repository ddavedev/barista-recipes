const CONFIG = {
  shop: "Yellow Cup Cafe",
  owner: "ddavedev",
  repo: "barista-recipes",
  branch: "main",
  path: "data/recipes.json"
};

const app = document.getElementById("app");
const adminLink = document.getElementById("adminToggle");

const state = {
  recipes: [],
  search: "",
  category: "all",
  view: "list",
  openId: null,
  editing: null,
  pendingDeleteId: null,
  token: sessionStorage.getItem("gh_token") || ""
};

document.title = `${CONFIG.shop} · Barista Recipes`;

const isAdmin = () => Boolean(state.token);

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);

  for (const [name, value] of Object.entries(attrs)) {
    if (name === "class") node.className = value;
    else if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value);
  }

  node.append(...children.flat().filter((child) => child != null));
  return node;
}

function showView(view) {
  state.view = view;
  render();
  window.scrollTo(0, 0);
}

/* Data */

async function loadRecipes() {
  try {
    const response = await fetch(`${CONFIG.path}?t=${Date.now()}`);
    state.recipes = await response.json();
  } catch {
    app.append(el("div", { class: "empty" }, "Couldn’t load recipes."));
    return;
  }
  render();
}

function toBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary);
}

async function saveRecipes(recipes, message) {
  const url = `https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repo}/contents/${CONFIG.path}`;
  const headers = {
    Authorization: `Bearer ${state.token}`,
    Accept: "application/vnd.github+json"
  };

  const current = await fetch(`${url}?ref=${CONFIG.branch}`, { headers });
  if (!current.ok) {
    const tokenProblem = [401, 403, 404].includes(current.status);
    throw new Error(
      tokenProblem
        ? "GitHub rejected the token. It needs Contents: Read and write on this repo."
        : `GitHub error ${current.status}`
    );
  }
  const { sha } = await current.json();

  const response = await fetch(url, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      message,
      branch: CONFIG.branch,
      sha,
      content: toBase64(JSON.stringify(recipes, null, 2) + "\n")
    })
  });
  if (!response.ok) throw new Error(`Save failed (${response.status})`);

  state.recipes = recipes;
}

/* Recipe helpers */

const splitLines = (text) =>
  text.split("\n").map((line) => line.trim()).filter(Boolean);

function parseIngredients(text) {
  return splitLines(text).map((line) => {
    const divider = line.indexOf("|");
    if (divider === -1) return ["", line];
    return [line.slice(0, divider).trim(), line.slice(divider + 1).trim()];
  });
}

function makeId(name) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${slug || "recipe"}-${Date.now().toString(36)}`;
}

function matchesFilters(recipe) {
  const inCategory = state.category === "all" || recipe.cat === state.category;
  const searchable = [recipe.name, recipe.desc, ...recipe.ing.map(([, name]) => name)]
    .join(" ")
    .toLowerCase();
  return inCategory && searchable.includes(state.search.toLowerCase());
}

/* Views */

function render() {
  app.replaceChildren();
  const views = { list: renderList, detail: renderDetail, form: renderForm };
  views[state.view]();
}

function recipeCard(recipe) {
  const open = () => {
    state.openId = recipe.id;
    showView("detail");
  };

  return el(
    "div",
    { class: "card", tabindex: "0", onclick: open },
    el("span", { class: `tag ${recipe.cat}` }, recipe.cat),
    el("h3", {}, recipe.name),
    el("p", {}, recipe.desc),
    el("div", { class: "meta" }, `⏱ ${recipe.time || "–"} · ${recipe.ing.length} ingredients`)
  );
}

function recipeResults() {
  const matches = state.recipes.filter(matchesFilters);
  if (!matches.length) {
    return el("div", { class: "empty" }, "No recipes match your search.");
  }
  return el("div", { class: "grid" }, matches.map(recipeCard));
}

function renderList() {
  const results = el("div", {}, recipeResults());

  const searchBox = el("input", {
    type: "search",
    placeholder: "Search recipes or ingredients…",
    value: state.search,
    "aria-label": "Search recipes"
  });
  searchBox.addEventListener("input", (event) => {
    state.search = event.target.value;
    results.replaceChildren(recipeResults());
  });

  const labels = { all: "All", hot: "☕ Hot", iced: "🧊 Iced" };
  const tabs = el(
    "div",
    { class: "tabs" },
    Object.entries(labels).map(([category, label]) =>
      el(
        "button",
        {
          class: state.category === category ? "on" : "",
          onclick: () => {
            state.category = category;
            render();
          }
        },
        label
      )
    )
  );

  const toolbar = el("div", { class: "bar" }, searchBox, tabs);
  if (isAdmin()) {
    toolbar.append(el("button", { class: "pri", onclick: () => openForm(null) }, "+ New recipe"));
  }

  app.append(toolbar, results);
}

function renderDetail() {
  const recipe = state.recipes.find((item) => item.id === state.openId);
  if (!recipe) return showView("list");

  const ingredients = el(
    "table",
    {},
    recipe.ing.map(([amount, name]) => el("tr", {}, el("td", {}, amount), el("td", {}, name)))
  );
  const steps = el("ol", {}, recipe.steps.map((step) => el("li", {}, el("span", {}, step))));
  const subtitle = recipe.desc + (recipe.time ? `  ·  ⏱ ${recipe.time}` : "");

  const panel = el(
    "div",
    { class: "panel" },
    el("span", { class: `tag ${recipe.cat}` }, recipe.cat),
    el("h2", {}, recipe.name),
    el("p", { style: "color:var(--mute);margin:0 0 14px" }, subtitle),
    el("h3", {}, "Ingredients"),
    el("div", { class: "wrap" }, ingredients),
    el("h3", {}, "Steps"),
    steps
  );

  if (isAdmin()) {
    panel.append(
      el(
        "div",
        { class: "row" },
        el("button", { onclick: () => openForm(recipe) }, "Edit"),
        el("button", { class: "danger", onclick: (event) => deleteRecipe(recipe, event.target) }, "Delete")
      )
    );
  }

  const back = el("button", { onclick: () => showView("list") }, "← All recipes");
  app.append(el("div", { class: "bar" }, back), panel);
}

function openForm(recipe) {
  state.editing = recipe;
  showView("form");
}

function renderForm() {
  const recipe = state.editing || { name: "", cat: "hot", time: "", desc: "", ing: [], steps: [] };

  const fields = {
    name: el("input", { value: recipe.name, placeholder: "e.g. Vanilla Latte" }),
    cat: el("select", {}, el("option", { value: "hot" }, "Hot"), el("option", { value: "iced" }, "Iced")),
    time: el("input", { value: recipe.time, placeholder: "e.g. 3 min" }),
    desc: el("input", { value: recipe.desc, placeholder: "One-line description" }),
    ing: el("textarea", { rows: 6, placeholder: "One per line: amount | ingredient\n36 g | Espresso\n240 ml | Whole milk" }),
    steps: el("textarea", { rows: 6, placeholder: "One step per line" })
  };
  fields.cat.value = recipe.cat;
  fields.ing.value = recipe.ing.map(([amount, name]) => `${amount} | ${name}`).join("\n");
  fields.steps.value = recipe.steps.join("\n");

  const message = el("div", { class: "form-message" });

  async function submit(event) {
    const name = fields.name.value.trim();
    const ing = parseIngredients(fields.ing.value);
    const steps = splitLines(fields.steps.value);

    if (!name || !ing.length || !steps.length) {
      message.textContent = "Add a name, at least one ingredient and at least one step.";
      return;
    }

    const saved = {
      id: recipe.id || makeId(name),
      name,
      cat: fields.cat.value,
      time: fields.time.value.trim(),
      desc: fields.desc.value.trim(),
      ing,
      steps
    };
    const updated = recipe.id
      ? state.recipes.map((item) => (item.id === saved.id ? saved : item))
      : [...state.recipes, saved];
    updated.sort((a, b) => a.name.localeCompare(b.name));

    event.target.disabled = true;
    message.textContent = "Saving to GitHub…";
    try {
      await saveRecipes(updated, `${recipe.id ? "Update" : "Add"} ${name}`);
      showView("list");
    } catch (error) {
      message.textContent = error.message;
      event.target.disabled = false;
    }
  }

  app.append(
    el(
      "div",
      { class: "panel" },
      el("h2", {}, recipe.id ? "Edit recipe" : "New recipe"),
      el("label", {}, "Name"), fields.name,
      el("label", {}, "Category"), fields.cat,
      el("label", {}, "Prep time"), fields.time,
      el("label", {}, "Description"), fields.desc,
      el("label", {}, "Ingredients (amount | ingredient)"), fields.ing,
      el("label", {}, "Steps"), fields.steps,
      message,
      el(
        "div",
        { class: "row" },
        el("button", { class: "pri", onclick: submit }, "Save recipe"),
        el("button", { onclick: () => showView("list") }, "Cancel")
      )
    )
  );
}

async function deleteRecipe(recipe, button) {
  if (state.pendingDeleteId !== recipe.id) {
    state.pendingDeleteId = recipe.id;
    button.textContent = "Tap again to confirm delete";
    return;
  }

  state.pendingDeleteId = null;
  button.disabled = true;

  const remaining = state.recipes.filter((item) => item.id !== recipe.id);
  const message = "Delete " + recipe.name;

  try {
    await saveRecipes(remaining, message);
    showView("list");
  } catch (error) {
    button.textContent = error.message;
  }
}

/* Admin login */

function updateAdminLink() {
  adminLink.textContent = isAdmin() ? "Log out of admin" : "Admin login";
}

adminLink.addEventListener("click", (event) => {
  event.preventDefault();

  if (isAdmin()) {
    sessionStorage.removeItem("gh_token");
    state.token = "";
  } else {
    const token = prompt("Paste your GitHub token (Contents: Read and write on this repo):");
    if (token) {
      state.token = token.trim();
      sessionStorage.setItem("gh_token", state.token);
    }
  }

  updateAdminLink();
  showView("list");
});

updateAdminLink();
loadRecipes();
