const margin = { top: 40, right: 40, bottom: 70, left: 100 };
const totalWidth = 960;
const totalHeight = 500;
const width = totalWidth - margin.left - margin.right;
const height = totalHeight - margin.top - margin.bottom;

// Confidence levels ordered from widest (drawn first) to narrowest (drawn on top)
const CI_LEVELS = [
  { key: "ci99", label: "99% CI", z: 2.5758293035, color: "#dad8e4" },
  { key: "ci95", label: "95% CI", z: 1.9599639845, color: "#a59ec9" },
  { key: "ci80", label: "80% CI", z: 1.2815515655, color: "#756bb1" }
];

const SPECIES_ORDER = ["Setosa", "Versicolor", "Virginica"];
const BAR_HEIGHT = 6;
const DOT_RADIUS = 5.5;
const DOT_COLOR = "#e66c1a";

/**
 * Compute Student's t critical value from normal quantile z and degrees of freedom df
 * using the Cornish-Fisher expansion.
 */
function studentTCritical(z, df) {
  const z2 = z * z;
  const z3 = z2 * z;
  const z5 = z3 * z2;
  const z7 = z5 * z2;
  const z9 = z7 * z2;

  const g1 = (z3 + z) / 4;
  const g2 = (5 * z5 + 16 * z3 + 3 * z) / 96;
  const g3 = (3 * z7 + 19 * z5 + 17 * z3 - 15 * z) / 384;
  const g4 = (79 * z9 + 776 * z7 + 1482 * z5 - 1920 * z3 - 945 * z) / 92160;

  return z + g1 / df + g2 / (df * df) + g3 / (df * df * df) + g4 / (df * df * df * df);
}

/**
 * Compute mean and 80%, 95%, 99% confidence intervals for each species.
 */
function computeSpeciesStats(data) {
  const grouped = d3.group(data, (d) => d.species);

  return SPECIES_ORDER.map((species) => {
    const values = (grouped.get(species) || []).map((d) => d.sepalLength);
    const n = values.length;
    const mean = d3.mean(values);
    const sd = d3.deviation(values);
    const se = sd / Math.sqrt(n);
    const df = n - 1;

    const intervals = CI_LEVELS.map((ci) => {
      const t = studentTCritical(ci.z, df);
      const halfWidth = t * se;
      return {
        ...ci,
        lower: mean - halfWidth,
        upper: mean + halfWidth
      };
    });

    return {
      species,
      n,
      mean,
      sd,
      se,
      intervals
    };
  });
}

const svg = d3
  .select("#chart")
  .append("svg")
  .attr("viewBox", `0 0 ${totalWidth} ${totalHeight}`)
  .attr("width", totalWidth)
  .attr("height", totalHeight);

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const tooltip = d3
  .select("#chart")
  .append("div")
  .attr("class", "tooltip");

d3.csv("iris.csv", (d) => ({
  sepalLength: +d.sepalLength,
  species: d.species
})).then((data) => {
  const stats = computeSpeciesStats(data);

  const x = d3
    .scaleLinear()
    .domain([4.5, 7.0])
    .range([0, width]);

  const y = d3
    .scalePoint()
    .domain(SPECIES_ORDER)
    .range([0, height])
    .padding(0.6);

  const xTicks = d3.range(4.6, 7.05, 0.2).map((v) => +v.toFixed(1));

  const xAxis = d3
    .axisBottom(x)
    .tickValues(xTicks)
    .tickFormat(d3.format(".1f"));

  const yAxis = d3.axisLeft(y);

  // X axis
  g.append("g")
    .attr("class", "axis x-axis")
    .attr("transform", `translate(0,${height})`)
    .call(xAxis);

  // X axis label
  g.append("text")
    .attr("class", "axis-label")
    .attr("x", width / 2)
    .attr("y", height + 45)
    .attr("text-anchor", "middle")
    .text("Sepal Length (cm)");

  // Y axis
  g.append("g")
    .attr("class", "axis y-axis")
    .call(yAxis);

  // Y axis label
  g.append("text")
    .attr("class", "axis-label")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -65)
    .attr("text-anchor", "middle")
    .text("Species");

  // Graded error bar groups per species
  const rows = g
    .selectAll(".species-row")
    .data(stats)
    .join("g")
    .attr("class", "species-row")
    .attr("transform", (d) => `translate(0,${y(d.species)})`);

  // Draw 99%, 95%, 80% CI bars nested on top of each other
  rows
    .selectAll(".ci-bar")
    .data((d) => d.intervals)
    .join("rect")
    .attr("class", "ci-bar")
    .attr("x", (ci) => x(ci.lower))
    .attr("y", -BAR_HEIGHT / 2)
    .attr("width", (ci) => Math.max(0, x(ci.upper) - x(ci.lower)))
    .attr("height", BAR_HEIGHT)
    .attr("fill", (ci) => ci.color);

  // Draw mean dot
  rows
    .append("circle")
    .attr("class", "mean-dot")
    .attr("cx", (d) => x(d.mean))
    .attr("cy", 0)
    .attr("r", DOT_RADIUS)
    .attr("fill", DOT_COLOR);

  // Hover interaction for inspecting exact values
  rows
    .on("mouseenter", function (event, d) {
      const ci80 = d.intervals.find((i) => i.key === "ci80");
      const ci95 = d.intervals.find((i) => i.key === "ci95");
      const ci99 = d.intervals.find((i) => i.key === "ci99");

      tooltip
        .style("opacity", 1)
        .html(
          `<strong>${d.species}</strong> (n = ${d.n})<br/>` +
            `Mean: ${d.mean.toFixed(3)} cm<br/>` +
            `80% CI: [${ci80.lower.toFixed(3)}, ${ci80.upper.toFixed(3)}]<br/>` +
            `95% CI: [${ci95.lower.toFixed(3)}, ${ci95.upper.toFixed(3)}]<br/>` +
            `99% CI: [${ci99.lower.toFixed(3)}, ${ci99.upper.toFixed(3)}]`
        );
    })
    .on("mousemove", function (event) {
      const [mx, my] = d3.pointer(event, document.getElementById("chart"));
      tooltip.style("left", `${mx + 14}px`).style("top", `${my - 14}px`);
    })
    .on("mouseleave", function () {
      tooltip.style("opacity", 0);
    });

  // Legend in top-right (80%, 95%, 99% from top to bottom)
  const legendItems = [...CI_LEVELS].reverse();
  const legend = g
    .append("g")
    .attr("class", "legend")
    .attr("transform", `translate(${width - 105}, 5)`);

  const legendRow = legend
    .selectAll(".legend-item")
    .data(legendItems)
    .join("g")
    .attr("class", "legend-item")
    .attr("transform", (d, i) => `translate(0, ${i * 21})`);

  legendRow
    .append("rect")
    .attr("width", 18)
    .attr("height", 18)
    .attr("fill", (d) => d.color);

  legendRow
    .append("text")
    .attr("class", "legend-text")
    .attr("x", 25)
    .attr("y", 13.5)
    .text((d) => d.label);
});
