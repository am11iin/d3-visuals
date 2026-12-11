const margin = { top: 30, right: 45, bottom: 40, left: 55 };
const totalWidth = 980;
const totalHeight = 520;
const width = totalWidth - margin.left - margin.right;
const height = totalHeight - margin.top - margin.bottom;

const CI_LEVELS = [
  { key: "ci99", label: "99% CI", z: 2.5758293035, color: "#dad8e4" },
  { key: "ci95", label: "95% CI", z: 1.9599639845, color: "#a59ec9" },
  { key: "ci80", label: "80% CI", z: 1.2815515655, color: "#756bb1" }
];

const DOT_COLOR = "#46968e";
const LINE_COLOR = "#e66c1a";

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
 * Fit ordinary least squares linear regression and compute pointwise
 * confidence intervals of the regression line across the time domain.
 */
function computeLinearRegression(data) {
  const n = data.length;
  const xMean = d3.mean(data, (d) => d.time);
  const yMean = d3.mean(data, (d) => d.value);

  let sxx = 0;
  let sxy = 0;
  for (const d of data) {
    const dx = d.time - xMean;
    const dy = d.value - yMean;
    sxx += dx * dx;
    sxy += dx * dy;
  }

  const slope = sxy / sxx;
  const intercept = yMean - slope * xMean;

  const sse = d3.sum(data, (d) => {
    const residual = d.value - (intercept + slope * d.time);
    return residual * residual;
  });

  const df = n - 2;
  const sRes = Math.sqrt(sse / df);

  const predictWithCI = (xVal) => {
    const yHat = intercept + slope * xVal;
    const se = sRes * Math.sqrt(1 / n + ((xVal - xMean) * (xVal - xMean)) / sxx);
    const intervals = {};

    for (const ci of CI_LEVELS) {
      const t = studentTCritical(ci.z, df);
      const marginErr = t * se;
      intervals[ci.key] = {
        lower: yHat - marginErr,
        upper: yHat + marginErr
      };
    }

    return { time: xVal, yHat, se, intervals };
  };

  return { slope, intercept, sRes, predictWithCI };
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

// Clip confidence bands cleanly inside the plot region
g.append("defs")
  .append("clipPath")
  .attr("id", "plot-clip")
  .append("rect")
  .attr("x", 0)
  .attr("y", 0)
  .attr("width", width)
  .attr("height", height);

const tooltip = d3
  .select("#chart")
  .append("div")
  .attr("class", "tooltip");

d3.csv("Boston_marathon_winning_times_since_1897_768_87.csv", (d) => ({
  time: +d.time,
  value: +d.value
})).then((data) => {
  data.sort((a, b) => a.time - b.time);

  const regression = computeLinearRegression(data);
  const [minYear, maxYear] = d3.extent(data, (d) => d.time);
  const [minVal, maxVal] = d3.extent(data, (d) => d.value);

  const x = d3
    .scaleLinear()
    .domain([minYear, maxYear])
    .range([0, width]);

  const y = d3
    .scaleLinear()
    .domain([minVal, maxVal])
    .range([height, 0]);

  const xTicks = d3.range(1900, 2015, 10);
  const xAxis = d3
    .axisBottom(x)
    .tickValues(xTicks)
    .tickFormat(d3.format("d"));

  const yAxis = d3.axisLeft(y);

  // Smooth grid across [minYear, maxYear] for hyperbolic confidence bands
  const gridYears = d3.range(minYear, maxYear + 0.5, 1);
  const bandData = gridYears.map((yr) => regression.predictWithCI(yr));

  const plotLayer = g.append("g").attr("clip-path", "url(#plot-clip)");

  // Graded confidence bands (99% -> 95% -> 80%)
  for (const ci of CI_LEVELS) {
    const area = d3
      .area()
      .x((d) => x(d.time))
      .y0((d) => y(d.intervals[ci.key].lower))
      .y1((d) => y(d.intervals[ci.key].upper));

    plotLayer
      .append("path")
      .datum(bandData)
      .attr("class", `ci-band ${ci.key}`)
      .attr("fill", ci.color)
      .attr("d", area);
  }

  // Scatter points
  g.selectAll(".dot")
    .data(data)
    .join("circle")
    .attr("class", "dot")
    .attr("cx", (d) => x(d.time))
    .attr("cy", (d) => y(d.value))
    .attr("r", 3)
    .attr("fill", DOT_COLOR)
    .on("mouseenter", function (event, d) {
      const pred = regression.predictWithCI(d.time);
      d3.select(this).attr("r", 4.5);
      tooltip
        .style("opacity", 1)
        .html(
          `<strong>Year: ${d.time}</strong><br/>` +
            `Winning time: ${d.value.toFixed(2)} min<br/>` +
            `Trend: ${pred.yHat.toFixed(2)} min<br/>` +
            `80% CI: [${pred.intervals.ci80.lower.toFixed(2)}, ${pred.intervals.ci80.upper.toFixed(2)}]<br/>` +
            `95% CI: [${pred.intervals.ci95.lower.toFixed(2)}, ${pred.intervals.ci95.upper.toFixed(2)}]<br/>` +
            `99% CI: [${pred.intervals.ci99.lower.toFixed(2)}, ${pred.intervals.ci99.upper.toFixed(2)}]`
        );
    })
    .on("mousemove", function (event) {
      const [mx, my] = d3.pointer(event, document.getElementById("chart"));
      tooltip.style("left", `${mx + 14}px`).style("top", `${my - 14}px`);
    })
    .on("mouseleave", function () {
      d3.select(this).attr("r", 3);
      tooltip.style("opacity", 0);
    });

  // Linear regression trend line
  const line = d3
    .line()
    .x((d) => x(d.time))
    .y((d) => y(d.yHat));

  plotLayer
    .append("path")
    .datum([bandData[0], bandData[bandData.length - 1]])
    .attr("class", "regression-line")
    .attr("fill", "none")
    .attr("stroke", LINE_COLOR)
    .attr("stroke-width", 2.4)
    .attr("d", line);

  // X and Y axes
  g.append("g")
    .attr("class", "axis x-axis")
    .attr("transform", `translate(0,${height})`)
    .call(xAxis);

  g.append("g")
    .attr("class", "axis y-axis")
    .call(yAxis);

  // Legend in top-right (80%, 95%, 99% from top to bottom with line symbols)
  const legendItems = [...CI_LEVELS].reverse();
  const legend = g
    .append("g")
    .attr("class", "legend")
    .attr("transform", `translate(${width - 130}, 2)`);

  const legendRow = legend
    .selectAll(".legend-item")
    .data(legendItems)
    .join("g")
    .attr("class", "legend-item")
    .attr("transform", (d, i) => `translate(0, ${i * 19})`);

  legendRow
    .append("line")
    .attr("x1", 0)
    .attr("x2", 20)
    .attr("y1", 6)
    .attr("y2", 6)
    .attr("stroke", (d) => d.color)
    .attr("stroke-width", 2.4);

  legendRow
    .append("text")
    .attr("class", "legend-text")
    .attr("x", 27)
    .attr("y", 10)
    .text((d) => d.label);
});
