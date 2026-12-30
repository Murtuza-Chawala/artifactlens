const filters = [...document.querySelectorAll("[data-filter]")];
const input = document.querySelector("input");
let active = "All";
function update() {
  let n = 0;
  const query = input.value.trim().toLowerCase();
  document.body.classList.toggle("archive", active === "Archive");
  for (const b of filters)
    b.setAttribute("aria-pressed", b.dataset.filter === active);
  for (const section of document.querySelectorAll("article")) {
    let matches = 0;
    for (const row of section.querySelectorAll("tbody tr")) {
      const ok =
        active === "All" ||
        row.dataset.status === (active === "Archive" ? "Included" : active);
      row.hidden = !ok || !row.textContent.toLowerCase().includes(query);
      if (!row.hidden) matches++;
    }
    n += matches;
    section.querySelector(".empty").hidden = matches > 0;
  }
  document.querySelector("output").textContent =
    n + (n === 1 ? " row" : " rows");
}
for (const b of filters)
  b.onclick = () => {
    active = b.dataset.filter;
    update();
  };
input.oninput = update;
const theme = document.querySelector("#theme");
theme.onclick = () => {
  theme.textContent = document.body.classList.toggle("light")
    ? "Dark mode"
    : "Light mode";
};
update();
