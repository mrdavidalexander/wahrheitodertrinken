const screens = {
  home: document.querySelector("#home-screen"),
  setup: document.querySelector("#setup-screen"),
};

function showScreen(name) {
  Object.entries(screens).forEach(([screenName, screen]) => {
    const isActive = screenName === name;
    screen.hidden = !isActive;
    screen.classList.toggle("screen--active", isActive);
  });
}

document.querySelectorAll("[data-action]").forEach((control) => {
  control.addEventListener("click", (event) => {
    event.preventDefault();
    const action = control.dataset.action;

    if (action === "start") {
      showScreen("setup");
    } else if (action === "home") {
      showScreen("home");
    }
  });
});
