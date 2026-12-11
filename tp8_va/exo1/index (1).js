"use strict";

// Paramètres des lissages. Une fenêtre centrée doit avoir une largeur impaire.
const fenetre = 5;
const alpha = 0.4;
const fractionLowess = 0.30;

// Le CSV du TP a deux colonnes d'index. Seules time et value sont utilisées.
function lireCSV(texte) {
  const lignes = texte.trim().split(/\r?\n/);
  const entetes = lignes.shift().split(",").map(nom => nom.replaceAll('"', "").trim());
  const annee = entetes.indexOf("time");
  const temps = entetes.indexOf("value");
  return lignes.map(ligne => {
    const champs = ligne.split(",");
    return { annee: Number(champs[annee]), temps: Number(champs[temps]) };
  }).sort((a, b) => a.annee - b.annee);
}

// La valeur est placée à la fin de la fenêtre, ou au centre si centree vaut true.
// Les fenêtres incomplètes aux extrémités restent sans valeur.
function moyenneMobile(valeurs, largeur, centree) {
  const decalage = centree ? (largeur - 1) / 2 : largeur - 1;
  return valeurs.map((_, i) => {
    const debut = i - decalage;
    const fin = debut + largeur;
    if (debut < 0 || fin > valeurs.length) return null;
    const somme = valeurs.slice(debut, fin).reduce((total, v) => total + v, 0);
    return somme / largeur;
  });
}

// S[0] = y[0], puis S[t] = alpha * y[t] + (1 - alpha) * S[t - 1].
function lissageExponentiel(valeurs, alpha) {
  let niveau = valeurs[0];
  return valeurs.map((valeur, i) => {
    if (i > 0) niveau = alpha * valeur + (1 - alpha) * niveau;
    return niveau;
  });
}

// LOWESS : régression linéaire locale, pondérée par un noyau tricube.
// On centre x sur l'année étudiée : l'ordonnée à l'origine donne le temps lissé.
function lowess(donnees, fraction) {
  const k = Math.min(donnees.length, Math.max(3, Math.ceil(fraction * donnees.length)));
  return donnees.map(point => {
    const distances = donnees.map(d => Math.abs(d.annee - point.annee));
    const rayon = distances.sort((a, b) => a - b)[k - 1];
    if (rayon === 0) return point.temps;

    let poidsTotal = 0, sommeX = 0, sommeY = 0, sommeXX = 0, sommeXY = 0;
    for (const d of donnees) {
      const x = d.annee - point.annee;
      const u = Math.abs(x) / rayon;
      if (u >= 1) continue;
      const poids = (1 - u ** 3) ** 3;
      poidsTotal += poids;
      sommeX += poids * x;
      sommeY += poids * d.temps;
      sommeXX += poids * x * x;
      sommeXY += poids * x * d.temps;
    }
    const determinant = poidsTotal * sommeXX - sommeX * sommeX;
    if (determinant === 0) return sommeY / poidsTotal;
    return (sommeY * sommeXX - sommeX * sommeXY) / determinant;
  });
}

const donnees = lireCSV(document.getElementById("csv").textContent);
const temps = donnees.map(d => d.temps);
const debut = donnees[0].annee, fin = donnees[donnees.length - 1].annee;
const format = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const series = [
  { nom: "Temps observé", valeurs: temps, couleur: "#71808e", trait: 1.4 },
  { nom: `Moyenne mobile à droite · ${fenetre} ans`, valeurs: moyenneMobile(temps, fenetre, false),
    couleur: "#0075a1", trait: 2, tirets: "7 3" },
  { nom: `Moyenne mobile centrée · ${fenetre} ans`, valeurs: moyenneMobile(temps, fenetre, true),
    couleur: "#128168", trait: 2 },
  { nom: `Lissage exponentiel · α = ${format.format(alpha)}`, valeurs: lissageExponentiel(temps, alpha),
    couleur: "#bc5924", trait: 2, tirets: "3 2" },
  { nom: `Tendance LOWESS · ${format.format(100 * fractionLowess)} %`, valeurs: lowess(donnees, fractionLowess),
    couleur: "#3f324f", trait: 3.2 }
];

const svg = document.getElementById("chart");
const legende = document.getElementById("legend");
const info = document.getElementById("tip");
document.getElementById("period").textContent = `${debut}–${fin} · ${donnees.length} éditions`;

function ajouterSVG(parent, balise, attributs = {}, contenu = "") {
  const element = document.createElementNS("http://www.w3.org/2000/svg", balise);
  for (const [nom, valeur] of Object.entries(attributs)) element.setAttribute(nom, valeur);
  if (contenu) element.textContent = contenu;
  parent.append(element);
  return element;
}

function styleTrait(serie) {
  return { fill: "none", stroke: serie.couleur, "stroke-width": serie.trait,
    "stroke-dasharray": serie.tirets || "none", "stroke-linejoin": "round" };
}

for (const serie of series) {
  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.setAttribute("aria-pressed", "true");
  bouton.title = "Afficher ou masquer cette courbe";
  const icone = ajouterSVG(bouton, "svg", { class: "swatch", viewBox: "0 0 32 10", "aria-hidden": true });
  ajouterSVG(icone, "path", { d: "M0,5 H32", ...styleTrait(serie) });
  bouton.append(serie.nom);
  bouton.onclick = () => {
    serie.masquee = !serie.masquee;
    bouton.setAttribute("aria-pressed", String(!serie.masquee));
    dessiner();
  };
  legende.append(bouton);
}

function dessiner() {
  const largeur = svg.clientWidth, hauteur = svg.clientHeight;
  const gauche = 37, droite = largeur - 20, haut = 34, bas = hauteur - 50;
  const minimum = Math.floor(Math.min(...temps) / 10) * 10;
  const maximum = Math.ceil(Math.max(...temps) / 10) * 10;
  const x = annee => gauche + (annee - debut) / (fin - debut) * (droite - gauche);
  const y = minutes => bas - (minutes - minimum) / (maximum - minimum) * (bas - haut);

  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${largeur} ${hauteur}`);
  ajouterSVG(svg, "title", { id: "chart-title" }, "Temps de victoire au marathon de Boston");
  ajouterSVG(svg, "desc", { id: "chart-desc" },
    `De ${debut} à ${fin}. Les années sont en abscisse et les temps en minutes en ordonnée. Les flèches du clavier permettent de lire les temps observés.`);
  ajouterSVG(svg, "text", { x: gauche, y: 15, class: "axis-label" }, "Temps (min)");
  for (let valeur = minimum; valeur <= maximum; valeur += 10) {
    ajouterSVG(svg, "line", { x1: gauche, x2: droite, y1: y(valeur), y2: y(valeur), class: "grid" });
    ajouterSVG(svg, "text", { x: gauche - 8, y: y(valeur) + 4, "text-anchor": "end" }, String(valeur));
  }
  ajouterSVG(svg, "line", { x1: gauche, x2: droite, y1: bas, y2: bas, class: "axis" });
  const pas = largeur < 480 ? 40 : 20;
  const annees = [debut];
  for (let annee = Math.ceil(debut / pas) * pas; annee < fin; annee += pas) {
    if (x(annee) - gauche > 39 && droite - x(annee) > 39) annees.push(annee);
  }
  for (const annee of [...annees, fin]) {
    ajouterSVG(svg, "line", { x1: x(annee), x2: x(annee), y1: bas, y2: bas + 5, class: "axis" });
    ajouterSVG(svg, "text", { x: x(annee), y: bas + 20, "text-anchor": "middle" }, String(annee));
  }
  ajouterSVG(svg, "text", { x: (gauche + droite) / 2, y: hauteur - 7,
    "text-anchor": "middle", class: "axis-label" }, "Année");

  for (const serie of series.filter(s => !s.masquee)) {
    let chemin = "", commande = "M";
    serie.valeurs.forEach((valeur, i) => {
      if (valeur === null) {
        commande = "M";
      } else {
        chemin += `${commande}${x(donnees[i].annee).toFixed(2)},${y(valeur).toFixed(2)} `;
        commande = "L";
      }
    });
    ajouterSVG(svg, "path", { d: chemin, ...styleTrait(serie) });
  }

  // Lecture du temps observé au survol ou avec les touches fléchées.
  const guide = ajouterSVG(svg, "line", { y1: haut, y2: bas, class: "guide", visibility: "hidden" });
  let index = 0;
  function afficherInfo(i) {
    index = Math.max(0, Math.min(donnees.length - 1, i));
    const point = donnees[index], position = x(point.annee);
    guide.setAttribute("x1", position);
    guide.setAttribute("x2", position);
    guide.setAttribute("visibility", "visible");
    info.textContent = `${point.annee} · ${format.format(point.temps)} min`;
    info.hidden = false;
    info.style.left = Math.min(position + 7, largeur - info.offsetWidth) + "px";
    info.style.top = svg.offsetTop + bas - info.offsetHeight - 6 + "px";
  }
  function masquerInfo() {
    info.hidden = true;
    guide.setAttribute("visibility", "hidden");
  }
  masquerInfo();
  svg.onpointermove = evenement => {
    const rect = svg.getBoundingClientRect();
    const px = evenement.clientX - rect.left, py = evenement.clientY - rect.top;
    if (px < gauche || px > droite || py < haut || py > bas) return masquerInfo();
    const annee = Math.round(debut + (px - gauche) / (droite - gauche) * (fin - debut));
    afficherInfo(donnees.findIndex(d => d.annee === annee));
  };
  svg.onpointerleave = svg.onblur = masquerInfo;
  svg.onfocus = () => afficherInfo(index);
  svg.onkeydown = evenement => {
    if (evenement.key === "Escape") return masquerInfo();
    if (!["ArrowLeft", "ArrowRight"].includes(evenement.key)) return;
    evenement.preventDefault();
    afficherInfo(index + (evenement.key === "ArrowRight" ? 1 : -1));
  };
}

dessiner();
new ResizeObserver(dessiner).observe(svg);
