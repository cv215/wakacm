// Applique le thème avant le premier affichage, pour éviter un éclair clair en mode sombre.
// data-bs-theme donne le même thème aux composants Bootstrap.
try {
  document.documentElement.dataset.theme = localStorage.getItem('wakacm.theme') === 'dark' ? 'dark' : 'light';
} catch (e) {
  document.documentElement.dataset.theme = 'light';
}
document.documentElement.dataset.bsTheme = document.documentElement.dataset.theme;
