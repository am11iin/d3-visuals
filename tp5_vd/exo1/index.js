const container = d3.select("#container");
const variables = [
  { key: "bill_length_mm", label: "Bill length (mm)" },
  { key: "bill_depth_mm", label: "Bill depth (mm)" },
  { key: "flipper_length_mm", label: "Flipper length (mm)" },
  { key: "body_mass_g", label: "Body mass (g)" },
];
const cellSize = 160;
const margin = { top: 76, right: 24, bottom: 116, left: 92 };
const speciesColors = ["#4e5f30", "#2d98e0", "#77cbe2"];

function numericValue(row, key) {
  const value = row[key];
  return value == null || value.trim() === "" ? Number.NaN : Number(value);
}

function renderScatterplotMatrix(data) {
  const species = Array.from(new Set(data.map((row) => row.species).filter(Boolean))).sort();
  if (species.length !== 3) {
    throw new Error(`Expected 3 penguin species, found ${species.length}.`);
  }

  const missingVariables = variables
    .map((variable) => variable.key)
    .filter((key) => !data.columns.includes(key));
  if (missingVariables.length) {
    throw new Error(`Missing columns in penguins.csv: ${missingVariables.join(", ")}`);
  }

  const width = margin.left + variables.length * cellSize + margin.right;
  const height = margin.top + variables.length * cellSize + margin.bottom;
  const xScales = new Map();
  const yScales = new Map();

  variables.forEach((variable) => {
    const values = data
      .map((row) => numericValue(row, variable.key))
      .filter(Number.isFinite);
    if (!values.length) {
      throw new Error(`No numeric values found for ${variable.key}.`);
    }

    const domain = d3.extent(values);
    const padding = (domain[1] - domain[0]) * 0.06 || 1;
    const scale = d3
      .scaleLinear()
      .domain([domain[0] - padding, domain[1] + padding])
      .nice()
      .range([0, cellSize]);
    xScales.set(variable.key, scale);
    yScales.set(
      variable.key,
      d3
        .scaleLinear()
        .domain(scale.domain())
        .range([cellSize, 0]),
    );
  });

  container.selectAll("*").remove();

  const tooltip = container
    .append("div")
    .attr("class", "tooltip")
    .attr("role", "status")
    .attr("aria-live", "polite");

  const svg = container
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr(
      "aria-label",
      "Scatterplot matrix of penguin measurements colored by species",
    );

  const color = d3.scaleOrdinal(species, speciesColors);
  const matrix = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  variables.forEach((variable, index) => {
    matrix
      .append("text")
      .attr("class", "matrix-label")
      .attr("x", index * cellSize + cellSize / 2)
      .attr("y", -18)
      .attr("text-anchor", "middle")
      .text(variable.label);

    matrix
      .append("text")
      .attr("class", "matrix-label")
      .attr(
        "transform",
        `translate(-62,${index * cellSize + cellSize / 2}) rotate(-90)`,
      )
      .attr("text-anchor", "middle")
      .text(variable.label);
  });

  variables.forEach((rowVariable, rowIndex) => {
    variables.forEach((columnVariable, columnIndex) => {
      const cell = matrix
        .append("g")
        .attr("class", "matrix-cell")
        .attr("data-x-variable", columnVariable.key)
        .attr("data-y-variable", rowVariable.key)
        .attr(
          "transform",
          `translate(${columnIndex * cellSize},${rowIndex * cellSize})`,
        );

      cell
        .append("rect")
        .attr("width", cellSize)
        .attr("height", cellSize)
        .attr("fill", "#fbfaf6")
        .attr("stroke", "#d9d6cd");

      const xScale = xScales.get(columnVariable.key);
      const yScale = yScales.get(rowVariable.key);

      if (rowIndex === variables.length - 1) {
        cell
          .append("g")
          .attr("transform", `translate(0,${cellSize})`)
          .call(d3.axisBottom(xScale).ticks(4).tickSizeOuter(0));
      }
      if (columnIndex === 0) {
        cell
          .append("g")
          .call(d3.axisLeft(yScale).ticks(4).tickSizeOuter(0));
      }

      cell
        .selectAll("circle")
        .data(data.filter(
          (row) =>
            row.species &&
            Number.isFinite(numericValue(row, columnVariable.key)) &&
            Number.isFinite(numericValue(row, rowVariable.key)),
        ))
        .join("circle")
        .attr("cx", (row) => xScale(numericValue(row, columnVariable.key)))
        .attr("cy", (row) => yScale(numericValue(row, rowVariable.key)))
        .attr("r", 2.8)
        .attr("fill", (row) => color(row.species))
        .attr("fill-opacity", 0.72)
        .on("mouseenter", (event, row) => {
          tooltip
            .style("opacity", 1)
            .text(
              `${row.species} · ${columnVariable.label}: ${row[columnVariable.key]} · ${rowVariable.label}: ${row[rowVariable.key]}`,
            );
        })
        .on("mousemove", (event) => {
          const bounds = container.node().getBoundingClientRect();
          tooltip
            .style("left", `${event.clientX - bounds.left + 12}px`)
            .style("top", `${event.clientY - bounds.top + 12}px`);
        })
        .on("mouseleave", () => tooltip.style("opacity", 0));
    });
  });

  const legend = svg
    .append("g")
    .attr("class", "species-legend")
    .attr(
      "transform",
      `translate(${margin.left},${margin.top + variables.length * cellSize + 48})`,
    );

  legend
    .append("text")
    .attr("class", "legend-title")
    .attr("x", 0)
    .attr("y", 0)
    .text("Species");

  const items = legend
    .selectAll(".legend-item")
    .data(species)
    .join("g")
    .attr("class", "legend-item")
    .attr("transform", (_, index) => `translate(${index * 150},18)`);

  items
    .append("circle")
    .attr("r", 5)
    .attr("fill", (item) => color(item));

  items
    .append("text")
    .attr("x", 10)
    .attr("y", 4)
    .text((item) => item);
}

d3.csv("./penguins.csv")
  .then((data) => {
    if (!data.length || !data.columns) {
      throw new Error("penguins.csv is empty or could not be read.");
    }
    renderScatterplotMatrix(data);
  })
  .catch((error) => {
    console.error("Could not load the penguin scatterplot matrix:", error);
    container
      .append("p")
      .attr("class", "error")
      .text("Could not load penguins.csv. Check the file and reload the page.");
  });
