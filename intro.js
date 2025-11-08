document.addEventListener("DOMContentLoaded", () => {
  const intro = document.getElementById("intro");
  const enterBtn = document.getElementById("enter-btn");
  const main = document.getElementById("main-content");

  enterBtn.addEventListener("click", () => {
    // fade out l’intro
    intro.classList.add("hidden");

    // après la transition, on affiche le contenu principal
    setTimeout(() => {
      intro.style.display = "none";
      main.classList.remove("hidden");
    }, 800); // durée = même que la transition CSS
  });
});
