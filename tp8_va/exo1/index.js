const CSV_FILE = "./Boston_marathon_winning_times_since_1897_768_87.csv";
const X_COLUMN = "time";            // colonne année             → axe x
const Y_COLUMN = "value";           // colonne temps (minutes)   → axe y
const X_LABEL = "";                 // titres des axes (laisser vide pour ne pas les afficher)
const Y_LABEL = "";
const X_TICKS = d3.range(1900, 2010.001, 10);
const Y_TICKS = d3.range(125, 175.001, 5);

// Paramètres des méthodes de lissage
const MA_WINDOW = 5;                // taille de la fenêtre des moyennes mobiles
const GAUSS_SIGMA = 0.7;            // écart-type du noyau gaussien
const GAUSS_HALF_WINDOW = 2;        // le noyau utilise 2 années de chaque côté (5 points)
const LOWESS_FRAC = 0.3;            // part des points utilisée pour chaque ajustement local
const LOWESS_ITERATIONS = 3;        // itérations de robustesse
const HOLT_ALPHA = 0.4;             // lissage du niveau
const HOLT_BETA = 0.3;              // lissage de la tendance

const DOT_COLOR = "#45b8c0";

// 1. Les cinq méthodes de lissage
//    (chaque fonction renvoie un tableau de même longueur que les données ;
//     null = valeur non calculable aux bords de la série)

// LOWESS : régression linéaire locale pondérée (poids tricube),
// avec des itérations qui réduisent l'influence des valeurs aberrantes.
function lowess(xs, ys, frac, iterations) {
  const n = xs.length;
  const q = Math.max(3, Math.floor(frac * n + 1e-10));   // nombre de voisins utilisés
  let robust = new Array(n).fill(1);
  let fit = new Array(n).fill(0);

  for (let it = 0; it <= iterations; it++) {
    fit = xs.map(x0 => {
      const dist = xs.map(x => Math.abs(x - x0));
      const h = [...dist].sort(d3.ascending)[q - 1];      // distance du q-ième voisin
      let sw = 0, swx = 0, swy = 0, swxx = 0, swxy = 0;
      for (let i = 0; i < n; i++) {
        const u = dist[i] / h;
        if (u >= 1) continue;
        const w = (1 - u ** 3) ** 3 * robust[i];
        const dx = xs[i] - x0;                              // abscisses centrées sur x0
        sw += w; swx += w * dx; swy += w * ys[i];
        swxx += w * dx * dx; swxy += w * dx * ys[i];
      }
      const det = sw * swxx - swx * swx;
      return Math.abs(det) < 1e-12 ? swy / sw : (swxx * swy - swx * swxy) / det;
    });

    if (it < iterations) {
      const res = ys.map((y, i) => y - fit[i]);
      const s = d3.median(res.map(Math.abs));
      robust = res.map(r => {
        if (s === 0) return 1;
        const u = r / (6 * s);
        return Math.abs(u) < 1 ? (1 - u * u) ** 2 : 0;   // les valeurs très éloignées sont ignorées
      });
    }
  }
  return fit;
}

// Moyenne mobile centrée : moyenne des w valeurs autour de l'année i
function centeredMovingAverage(values, w) {
  const h = Math.floor(w / 2);
  return values.map((_, i) =>
    i < h || i >= values.length - h ? null : d3.mean(values.slice(i - h, i + h + 1)));
}

// Moyenne mobile unilatérale : moyenne des w dernières valeurs (année i comprise)
function oneSidedMovingAverage(values, w) {
  return values.map((_, i) =>
    i < w - 1 ? null : d3.mean(values.slice(i - w + 1, i + 1)));
}

// Lissage par noyau gaussien : moyenne pondérée, le poids décroît avec la distance
function gaussianKernelSmoothing(values, sigma, half) {
  return values.map((_, i) => {
    if (i < half || i >= values.length - half) return null;
    let num = 0, den = 0;
    for (let k = -half; k <= half; k++) {
      const w = Math.exp(-0.5 * (k / sigma) ** 2);
      num += w * values[i + k];
      den += w;
    }
    return num / den;
  });
}

// Lissage exponentiel double (Holt) : niveau + tendance
//   niveau_t  = α·y_t + (1−α)·(niveau_{t−1} + tendance_{t−1})
//   tendance_t = β·(niveau_t − niveau_{t−1}) + (1−β)·tendance_{t−1}
// La courbe tracée est niveau_t + tendance_t.
function doubleExponentialSmoothing(values, alpha, beta) {
  let level = values[0];
  let trend = values[1] - values[0];
  const out = [level + trend];
  for (let i = 1; i < values.length; i++) {
    const previousLevel = level;
    level = alpha * values[i] + (1 - alpha) * (level + trend);
    trend = beta * (level - previousLevel) + (1 - beta) * trend;
    out.push(level + trend);
  }
  return out;
}


const main = (container) => {
  d3.csv(CSV_FILE, d => ({ year: +d[X_COLUMN], value: +d[Y_COLUMN] })).then(data => {

    data.sort((a, b) => a.year - b.year);
    const years = data.map(d => d.year);
    const values = data.map(d => d.value);

    // 2. Calcul des séries lissées (ordre = ordre de la légende)
    const series = [
      { label: "LOWESS",                   color: "#d92d20", width: 3,
        smooth: lowess(years, values, LOWESS_FRAC, LOWESS_ITERATIONS) },
      { label: "Centered Moving Average",  color: "#4259e0", width: 2.2,
        smooth: centeredMovingAverage(values, MA_WINDOW) },
      { label: "One-Sided Moving Average", color: "#2e6b1f", width: 2.2,
        smooth: oneSidedMovingAverage(values, MA_WINDOW) },
      { label: "Gaussian Kernel Smoothing", color: "#7a2f8e", width: 2.2,
        smooth: gaussianKernelSmoothing(values, GAUSS_SIGMA, GAUSS_HALF_WINDOW) },
      { label: "Double Exponential Smoothing", color: "#f4a23a", width: 2.2,
        smooth: doubleExponentialSmoothing(values, HOLT_ALPHA, HOLT_BETA) },
    ];

    console.table(data.map((d, i) => {
      const row = { year: d.year, value: +d.value.toFixed(3) };
      series.forEach(s => { row[s.label] = s.smooth[i] == null ? null : +s.smooth[i].toFixed(3); });
      return row;
    }));

    // --- dimensions et échelles ---
    const W = 1000, H = 540;
    const M = { top: 70, right: 30, bottom: 45, left: 60 };
    const iw = W - M.left - M.right;
    const ih = H - M.top - M.bottom;

    const x = d3.scaleLinear().domain(d3.extent(years)).range([0, iw]);
    const y = d3.scaleLinear().domain(d3.extent(values)).range([ih, 0]);

    container.selectAll("svg").remove();
    const svg = container.append("svg")
      .attr("viewBox", `0 0 ${W} ${H}`)
      .attr("width", "100%")
      .style("max-width", W + "px")
      .style("display", "block");

    const g = svg.append("g").attr("transform", `translate(${M.left},${M.top})`);

    // --- axes ---
    g.append("g")
      .attr("transform", `translate(0,${ih})`)
      .call(d3.axisBottom(x).tickValues(X_TICKS).tickFormat(d3.format("d")))
      .attr("font-size", 14);

    g.append("g")
      .call(d3.axisLeft(y).tickValues(Y_TICKS))
      .attr("font-size", 14);

    // titres des axes (affichés seulement s'ils sont renseignés en haut du fichier)
    if (X_LABEL) {
      g.append("text")
        .attr("x", iw / 2).attr("y", ih + 40)
        .attr("text-anchor", "middle")
        .attr("font-family", "Times New Roman, serif")
        .attr("font-size", 20)
        .text(X_LABEL);
    }
    if (Y_LABEL) {
      g.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -ih / 2).attr("y", -M.left + 20)
        .attr("text-anchor", "middle")
        .attr("font-family", "Times New Roman, serif")
        .attr("font-size", 20)
        .text(Y_LABEL);
    }

    // --- points : les données observées ---
    g.selectAll(".dot")
      .data(data)
      .join("circle")
      .attr("class", "dot")
      .attr("cx", d => x(d.year))
      .attr("cy", d => y(d.value))
      .attr("r", 3.6)
      .attr("fill", DOT_COLOR)
      .attr("opacity", 0.9)
      .append("title")
      .text(d => `${d.year} : ${d.value.toFixed(2)} min`);

    // --- courbes lissées (les valeurs null interrompent le tracé) ---
    series.forEach(s => {
      const line = d3.line()
        .defined(i => s.smooth[i] != null)
        .x(i => x(years[i]))
        .y(i => y(s.smooth[i]));

      g.append("path")
        .datum(d3.range(data.length))
        .attr("fill", "none")
        .attr("stroke", s.color)
        .attr("stroke-width", s.width)
        .attr("stroke-linejoin", "round")
        .attr("d", line);
    });

    // --- légende ---
    const legend = g.append("g")
      .attr("transform", `translate(${iw - 250},${-58})`)
      .attr("font-family", "Times New Roman, serif")
      .attr("font-size", 17);

    series.forEach((s, i) => {
      const item = legend.append("g").attr("transform", `translate(0,${i * 25})`);
      item.append("line")
        .attr("x1", 0).attr("x2", 26)
        .attr("y1", 0).attr("y2", 0)
        .attr("stroke", s.color)
        .attr("stroke-width", 3);
      item.append("text")
        .attr("x", 36).attr("y", 0)
        .attr("dy", "0.35em")
        .text(s.label);
    });

  }).catch(err => {
    console.error(err);
    container.append("p")
      .style("font-family", "sans-serif")
      .style("color", "#b3261e")
      .text(`Impossible de charger ${CSV_FILE}. Placez le fichier CSV dans le même dossier que index.html et ouvrez la page avec un serveur local (Live Server).`);
  });
};

main(d3.select("#container").empty() ? d3.select("body") : d3.select("#container"));