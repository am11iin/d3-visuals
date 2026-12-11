const CSV_FILE = "./coil20_geodesic.csv";
const MAX_ITER = 500;
const EPS = 1e-6;
const NUM_STARTS = 20;

/**
 * Centre une configuration 2D sur l'origine en décalant chaque point de la moyenne.
 * @param {number[][]} Y - Tableau de coordonnées [x, y].
 */
function centerConfiguration(Y) {
  const m = Y.length;
  let meanX = 0;
  let meanY = 0;
  for (let i = 0; i < m; i++) {
    meanX += Y[i][0];
    meanY += Y[i][1];
  }
  meanX /= m;
  meanY /= m;
  for (let i = 0; i < m; i++) {
    Y[i][0] -= meanX;
    Y[i][1] -= meanY;
  }
}

/**
 * Calcule le Stress brut (raw Stress) défini dans le cours :
 * sigma_r(Y) = sum_{i < j} w_ij * (d(Y_i, Y_j) - delta_ij)^2, avec w_ij = 1.
 */
function computeStress(Y, delta) {
  const m = Y.length;
  let stress = 0;
  for (let i = 0; i < m; i++) {
    for (let j = i + 1; j < m; j++) {
      const d = Math.hypot(Y[i][0] - Y[j][0], Y[i][1] - Y[j][1]);
      const diff = d - delta[i][j];
      stress += diff * diff;
    }
  }
  return stress;
}

/**
 * Algorithme SMACOF (Scaling by MAjorization of a COmplex Function),
 * implémenté selon le Chapitre 6 (Section 6.2.4.1) avec poids unitaires w_ij = 1.
 */
function smacof(delta, maxIter = MAX_ITER, eps = EPS) {
  const m = delta.length;

  // 1. Initialisation aléatoire et centrage par décalage de la moyenne
  let Y = Array.from({ length: m }, () => [
    Math.random() * 2 - 1,
    Math.random() * 2 - 1
  ]);
  centerConfiguration(Y);

  // 2. Évaluation initiale du Stress
  let prevStress = computeStress(Y, delta);

  for (let t = 0; t < maxIter; t++) {
    // 3. Transformation de Guttman : Y^(t+1) = V^+ B(Y^(t)) Y^(t)
    const BY = Array.from({ length: m }, () => [0, 0]);

    for (let i = 0; i < m; i++) {
      let bii = 0;
      for (let j = 0; j < m; j++) {
        if (i === j) continue;
        const d = Math.hypot(Y[i][0] - Y[j][0], Y[i][1] - Y[j][1]);
        const bij = d > 1e-12 ? -delta[i][j] / d : 0;
        bii -= bij;
        BY[i][0] += bij * Y[j][0];
        BY[i][1] += bij * Y[j][1];
      }
      BY[i][0] += bii * Y[i][0];
      BY[i][1] += bii * Y[i][1];
    }

    // Pour w_ij = 1, V^+ = (1/m)(I - (1/m) 1 1^T), soit division par m puis centrage
    const nextY = BY.map(([x, y]) => [x / m, y / m]);
    centerConfiguration(nextY);
    Y = nextY;

    // 4. Évaluation du Stress et 6. Critère d'arrêt
    const curStress = computeStress(Y, delta);
    if (prevStress - curStress < eps) {
      break;
    }
    prevStress = curStress;
  }

  return { Y, stress: prevStress };
}

/**
 * Aligne l'orientation (isométrie : réflexion + rotation, préservant les distances et le Stress)
 * pour correspondre à la disposition de référence.
 */
function alignOrientation(Y) {
  let pts = Y.map(([x, y]) => [x, y]);
  // Assure le sens trigonométrique entre la boucle intérieure droite (55°, idx 11) et 75° (idx 15)
  const cross = pts[11][0] * pts[15][1] - pts[11][1] * pts[15][0];
  if (cross < 0) {
    pts = pts.map(([x, y]) => [x, -y]);
  }
  const targetAngle = Math.atan2(3.2, 16.0);
  const currentAngle = Math.atan2(pts[11][1], pts[11][0]);
  const rot = targetAngle - currentAngle;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  return pts.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]);
}

function render(points) {
  const W = 1000;
  const H = 500;
  const M = { top: 45, right: 50, bottom: 55, left: 65 };
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;

  const xScale = d3.scaleLinear().domain([-20, 25]).range([0, iw]);
  const yScale = d3.scaleLinear().domain([-20, 25]).range([ih, 0]);
  const ticks = d3.range(-20, 26, 5);

  const container = d3.select("#chart");
  container.selectAll("svg").remove();

  const svg = container.append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("width", "100%")
    .style("max-width", `${W}px`)
    .style("display", "block");

  const g = svg.append("g")
    .attr("transform", `translate(${M.left},${M.top})`);

  // Axes
  g.append("g")
    .attr("transform", `translate(0,${ih})`)
    .call(d3.axisBottom(xScale).tickValues(ticks))
    .attr("font-size", 12);

  g.append("g")
    .call(d3.axisLeft(yScale).tickValues(ticks))
    .attr("font-size", 12);

  // Barre de couleur 0° -> 360° en haut à droite
  const cbWidth = 148;
  const cbHeight = 9;
  const cbX = iw - cbWidth - 28;
  const cbY = -14;

  const defs = svg.append("defs");
  const grad = defs.append("linearGradient")
    .attr("id", "angle-gradient")
    .attr("x1", "0%")
    .attr("x2", "100%");

  const stops = 24;
  for (let i = 0; i <= stops; i++) {
    const t = i / stops;
    grad.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", d3.interpolateRainbow(t));
  }

  const colorbar = g.append("g")
    .attr("transform", `translate(${cbX},${cbY})`);

  colorbar.append("rect")
    .attr("width", cbWidth)
    .attr("height", cbHeight)
    .style("fill", "url(#angle-gradient)");

  colorbar.append("text")
    .attr("x", 0)
    .attr("y", cbHeight + 13)
    .attr("text-anchor", "start")
    .attr("font-size", 12)
    .attr("fill", "#333")
    .text("0°");

  colorbar.append("text")
    .attr("x", cbWidth)
    .attr("y", cbHeight + 13)
    .attr("text-anchor", "end")
    .attr("font-size", 12)
    .attr("fill", "#333")
    .text("360°");

  // Courbe lisse fermée passant par tous les points dans l'ordre angulaire
  const line = d3.line()
    .x(d => xScale(d.x))
    .y(d => yScale(d.y))
    .curve(d3.curveCatmullRomClosed);

  g.append("path")
    .datum(points)
    .attr("fill", "none")
    .attr("stroke", "#777")
    .attr("stroke-width", 1.25)
    .attr("d", line);

  // Nuage de 72 points colorés selon l'angle
  g.selectAll(".point")
    .data(points)
    .join("circle")
    .attr("class", "point")
    .attr("cx", d => xScale(d.x))
    .attr("cy", d => yScale(d.y))
    .attr("r", 4.3)
    .attr("fill", d => d3.interpolateRainbow(d.angle / 360))
    .attr("stroke", "#333")
    .attr("stroke-width", 0.8)
    .append("title")
    .text(d => `${d.label} (${d.angle}°)\n(${d.x.toFixed(2)}, ${d.y.toFixed(2)})`);

  // Marqueurs Start (0°) et End (355°)
  const startPt = points[0];
  const endPt = points[points.length - 1];

  g.append("circle")
    .attr("cx", xScale(startPt.x))
    .attr("cy", yScale(startPt.y))
    .attr("r", 8.5)
    .attr("fill", "none")
    .attr("stroke", "#111")
    .attr("stroke-width", 1.5)
    .attr("stroke-dasharray", "3,2.5");

  g.append("text")
    .attr("x", xScale(startPt.x))
    .attr("y", yScale(startPt.y) - 13)
    .attr("text-anchor", "middle")
    .attr("font-size", 13)
    .attr("fill", "#111")
    .text("Start (0°)");

  g.append("circle")
    .attr("cx", xScale(endPt.x))
    .attr("cy", yScale(endPt.y))
    .attr("r", 8.5)
    .attr("fill", "none")
    .attr("stroke", "#111")
    .attr("stroke-width", 1.8);

  g.append("text")
    .attr("x", xScale(endPt.x))
    .attr("y", yScale(endPt.y) + 21)
    .attr("text-anchor", "middle")
    .attr("font-size", 13)
    .attr("fill", "#111")
    .text("End (355°)");
}

d3.text(CSV_FILE).then(raw => {
  const rows = d3.csvParseRows(raw.trim());
  const labels = rows[0].slice(1);
  const delta = rows.slice(1).map(row => row.slice(1).map(Number));

  // Exécute SMACOF (max 500 itérations) et conserve le minimum global de Stress
  let best = null;
  for (let k = 0; k < NUM_STARTS; k++) {
    const res = smacof(delta, MAX_ITER, EPS);
    if (!best || res.stress < best.stress) {
      best = res;
    }
  }

  const aligned = alignOrientation(best.Y);
  const points = aligned.map(([x, y], i) => {
    const match = labels[i].match(/angle(\d+)/);
    const angle = match ? Number(match[1]) : i * 5;
    return { label: labels[i], angle, x, y };
  });

  render(points);
});
