// Applique le thème avant le premier affichage, pour éviter un éclair clair en mode sombre.
try {
  document.documentElement.dataset.theme = localStorage.getItem('wakacm.theme') === 'dark' ? 'dark' : 'light';
} catch (e) {
  document.documentElement.dataset.theme = 'light';
}
