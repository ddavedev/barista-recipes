/* ===== EDIT THESE ===== */
const CFG = {
  shop: "Yellow Cup Cafe",          // shop name shown in the header
  owner: "ddavedev",   // GitHub user or org that owns the repo
  repo: "barista-recipes",         // repository name
  branch: "main",
  path: "data/recipes.json"
};
/* ====================== */

document.getElementById("shop").textContent = "☕ " + CFG.shop;
document.title = CFG.shop + " · Barista Recipes";

const app = document.getElementById("app");
const S = {recipes:[], q:"", cat:"all", view:"list", openId:null, edit:null,
           token: sessionStorage.getItem("gh_token") || "", admin:false, confirmDel:null};
S.admin = !!S.token;

function h(tag, attrs, ...kids){
  const e = document.createElement(tag);
  for (const k in (attrs||{})){
    if (k==="class") e.className = attrs[k];
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), attrs[k]);
    else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k]);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}

/* ---------- Load + save (saving commits recipes.json to GitHub) ---------- */
async function load(){
  try{
    const r = await fetch(CFG.path + "?t=" + Date.now());
    S.recipes = await r.json();
  }catch(e){ app.append(h("div",{class:"empty"},"Couldn’t load recipes.")); }
  render();
}

function toB64(str){
  const bytes = new TextEncoder().encode(str); let bin = "";
  for (let i=0;i<bytes.length;i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

async function persist(newList, message){
  const url = `https://api.github.com/repos/${CFG.owner}/${CFG.repo}/contents/${CFG.path}`;
  const hd = {Authorization:"Bearer "+S.token, Accept:"application/vnd.github+json"};
  const cur = await fetch(url+"?ref="+CFG.branch, {headers:hd});
  if (!cur.ok) throw new Error(cur.status===401||cur.status===403||cur.status===404
    ? "GitHub rejected the token. Check it has Contents: Read and write on this repo." : "GitHub error "+cur.status);
  const sha = (await cur.json()).sha;
  const put = await fetch(url, {method:"PUT", headers:hd, body:JSON.stringify({
    message, branch:CFG.branch, sha, content: toB64(JSON.stringify(newList,null,2)+"\n")})});
  if (!put.ok) throw new Error("Save failed ("+put.status+")");
  S.recipes = newList;
}

/* ---------- Views ---------- */
function render(){
  app.replaceChildren();
  if (S.view==="detail") return renderDetail();
  if (S.view==="edit") return renderEdit();
  renderList();
}

function renderList(){
  const q = S.q.toLowerCase();
  const items = S.recipes.filter(r => (S.cat==="all"||r.cat===S.cat) &&
    (!q || (r.name+" "+r.desc+" "+r.ing.map(i=>i[1]).join(" ")).toLowerCase().includes(q)));
  const search = h("input",{type:"search",placeholder:"Search recipes or ingredients…",value:S.q,"aria-label":"Search recipes"});
  search.addEventListener("input",e=>{
    S.q=e.target.value; const p=e.target.selectionStart; render();
    const n=app.querySelector("input"); n.focus(); n.setSelectionRange(p,p);
  });
  const tabs = h("div",{class:"tabs"},["all","hot","iced"].map(c=>
    h("button",{class:S.cat===c?"on":"",onclick:()=>{S.cat=c;render()}}, c==="all"?"All":c==="hot"?"☕ Hot":"🧊 Iced")));
  const bar = h("div",{class:"bar"},search,tabs);
  if (S.admin) bar.append(h("button",{class:"pri",onclick:()=>openEdit(null)},"+ New recipe"));
  app.append(bar);
  if (!items.length){ app.append(h("div",{class:"empty sans"},"No recipes match your search.")); return; }
  app.append(h("div",{class:"grid"},items.map(r=>
    h("div",{class:"card",tabindex:"0",onclick:()=>{S.openId=r.id;S.view="detail";render();scrollTo(0,0)}},
      h("span",{class:"tag "+r.cat},r.cat),
      h("h3",null,r.name), h("p",null,r.desc),
      h("div",{class:"meta sans"},"⏱ "+(r.time||"–")+" · "+r.ing.length+" ingredients")))));
}

function renderDetail(){
  const r = S.recipes.find(x=>x.id===S.openId);
  if (!r){ S.view="list"; return render(); }
  const p = h("div",{class:"panel"},
    h("span",{class:"tag "+r.cat},r.cat),
    h("h2",null,r.name),
    h("p",{style:"color:var(--mute);margin:0 0 14px"},r.desc+(r.time?"  ·  ⏱ "+r.time:"")),
    h("h3",null,"Ingredients"),
    h("div",{class:"wrap"},h("table",null,r.ing.map(i=>h("tr",null,h("td",null,i[0]),h("td",null,i[1]))))),
    h("h3",null,"Steps"),
    h("ol",null,r.steps.map(s=>h("li",null,h("span",null,s)))));
  if (S.admin) p.append(h("div",{class:"row"},
    h("button",{onclick:()=>openEdit(r)},"Edit"),
    h("button",{class:"danger",onclick:e=>delRecipe(r,e.target)},"Delete")));
  app.append(h("div",{class:"bar"},h("button",{onclick:()=>{S.view="list";render()}},"← All recipes")),p);
}

function openEdit(r){ S.edit=r; S.view="edit"; render(); scrollTo(0,0); }

function renderEdit(){
  const r = S.edit || {name:"",cat:"hot",time:"",desc:"",ing:[],steps:[]};
  const f = {
    name:h("input",{value:r.name,placeholder:"e.g. Vanilla Latte"}),
    cat:h("select",null,h("option",{value:"hot"},"Hot"),h("option",{value:"iced"},"Iced")),
    time:h("input",{value:r.time,placeholder:"e.g. 3 min"}),
    desc:h("input",{value:r.desc,placeholder:"One-line description"}),
    ing:h("textarea",{rows:6,placeholder:"One per line: amount | ingredient\n36 g | Espresso\n240 ml | Whole milk"}),
    steps:h("textarea",{rows:6,placeholder:"One step per line"})
  };
  f.cat.value = r.cat;
  f.ing.value = r.ing.map(i=>i[0]+" | "+i[1]).join("\n");
  f.steps.value = r.steps.join("\n");
  const msg = h("div",{class:"sans",style:"color:#c0392b;margin-top:10px"});
  const save = async e=>{
    const name=f.name.value.trim();
    const ing=f.ing.value.split("\n").map(l=>l.trim()).filter(Boolean).map(l=>{const i=l.indexOf("|");return i<0?["",l]:[l.slice(0,i).trim(),l.slice(i+1).trim()]});
    const steps=f.steps.value.split("\n").map(s=>s.trim()).filter(Boolean);
    if(!name||!ing.length||!steps.length){ msg.textContent="Add a name, at least one ingredient and at least one step."; return; }
    const id = r.id || (name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"recipe")+"-"+Date.now().toString(36);
    const rec = {id,name,cat:f.cat.value,time:f.time.value.trim(),desc:f.desc.value.trim(),ing,steps};
    const next = r.id ? S.recipes.map(x=>x.id===id?rec:x) : [...S.recipes,rec];
    next.sort((a,b)=>a.name.localeCompare(b.name));
    e.target.disabled=true; msg.textContent="Saving to GitHub…";
    try{ await persist(next, (r.id?"Update ":"Add ")+name); S.view="list"; render(); }
    catch(err){ msg.textContent=err.message; e.target.disabled=false; }
  };
  app.append(h("div",{class:"panel"},
    h("h2",null,r.id?"Edit recipe":"New recipe"),
    h("label",null,"Name"),f.name, h("label",null,"Category"),f.cat,
    h("label",null,"Prep time"),f.time, h("label",null,"Description"),f.desc,
    h("label",null,"Ingredients (amount | ingredient)"),f.ing,
    h("label",null,"Steps"),f.steps, msg,
    h("div",{class:"row"},h("button",{class:"pri",onclick:save},"Save recipe"),
      h("button",{onclick:()=>{S.view="list";render()}},"Cancel"))));
}

async function delRecipe(r,btn){
  if (S.confirmDel!==r.id){ S.confirmDel=r.id; btn.textContent="Tap again to confirm delete"; return; }
  S.confirmDel=null; btn.disabled=true;
  try{ await persist(S.recipes.filter(x=>x.id!==r.id),"Delete "+r.name); S.view="list"; render(); }
  catch(err){ btn.textContent=err.message; }
}

/* ---------- Admin login ---------- */
const t = document.getElementById("adminToggle");
function syncAdminLink(){ t.textContent = S.admin ? "Log out of admin" : "Admin login"; }
t.addEventListener("click",e=>{
  e.preventDefault();
  if (S.admin){ sessionStorage.removeItem("gh_token"); S.token=""; S.admin=false; }
  else {
    const tok = prompt("Paste your GitHub fine-grained token (Contents: Read and write on this repo):");
    if (tok){ S.token=tok.trim(); sessionStorage.setItem("gh_token",S.token); S.admin=true; }
  }
  syncAdminLink(); S.view="list"; render();
});
syncAdminLink();
load();
