const container = d3.select("#container");
const glassVariables = ["RI", "Na", "Mg", "Al", "Si", "K", "Ca", "Ba", "Fe"];
const glassTypes = ["1", "2", "3", "5", "6", "7"];
const typeColors = d3.schemeTableau10;

function calculatePca(data) {
  const missingVariables = glassVariables.filter(
    (variable) => !data.columns.includes(variable),
  );
  if (missingVariables.length) {
    throw new Error(
      `Variables manquantes dans glass.csv : ${missingVariables.join(", ")}`,
    );
  }

  const rows = data.map((row, index) => {
    const values = glassVariables.map((variable) => Number(row[variable]));
    if (values.some((value) => !Number.isFinite(value))) {
      throw new Error(`Valeur manquante ou invalide à la ligne ${index + 2} de glass.csv.`);
    }
    if (row.Type && !glassTypes.includes(row.Type)) {
      throw new Error(`Type de verre inattendu à la ligne ${index + 2} de glass.csv : ${row.Type}.`);
    }

    return {
      values,
      type: row.Type || "Inconnu",
    };
  });
  if (rows.length < 2) {
    throw new Error("Il faut au moins deux observations pour calculer la PCA.");
  }

  const means = glassVariables.map((_, column) =>
    d3.mean(rows, (row) => row.values[column]),
  );
  const standardDeviations = glassVariables.map((_, column) =>
    d3.deviation(rows, (row) => row.values[column]),
  );
  if (standardDeviations.some((deviation) => !Number.isFinite(deviation) || deviation === 0)) {
    throw new Error("La PCA ne peut pas être calculée avec une variable constante.");
  }

  const standardizedRows = rows.map((row) =>
    row.values.map(
      (value, column) => (value - means[column]) / standardDeviations[column],
    ),
  );
  const correlationMatrix = glassVariables.map((_, row) =>
    glassVariables.map(
      (_, column) =>
        d3.sum(
          standardizedRows,
          (values) => values[row] * values[column],
        ) /
        (rows.length - 1),
    ),
  );

  if (typeof numeric === "undefined" || typeof numeric.eig !== "function") {
    throw new Error("La bibliothèque numérique numeric.js n’a pas pu être chargée.");
  }

  const decomposition = numeric.eig(correlationMatrix);
  const eigenvalueImaginaryParts =
    decomposition.lambda.y || decomposition.lambda.x.map(() => 0);
  const eigenvalues = decomposition.lambda.x.map((value, index) => {
    const imaginaryPart = eigenvalueImaginaryParts[index];
    if (Math.abs(imaginaryPart) > 1e-8) {
      throw new Error("La matrice de corrélation a produit une valeur propre complexe.");
    }
    return value;
  });
  const eigenvectors = decomposition.E.x;
  const imaginaryEigenvectors =
    decomposition.E.y || eigenvectors.map((row) => row.map(() => 0));
  const componentOrder = eigenvalues
    .map((value, index) => index)
    .sort((first, second) => eigenvalues[second] - eigenvalues[first]);
  const totalVariance = d3.sum(eigenvalues);

  if (!Number.isFinite(totalVariance) || totalVariance <= 0) {
    throw new Error("La décomposition de la matrice de corrélation a échoué.");
  }

  const components = componentOrder.slice(0, 2).map((eigenIndex, componentIndex) => {
    const eigenvalue = eigenvalues[eigenIndex];
    const coefficients = glassVariables.map((_, variableIndex) => {
      if (Math.abs(imaginaryEigenvectors[variableIndex][eigenIndex]) > 1e-8) {
        throw new Error("La matrice de corrélation a produit un vecteur propre complexe.");
      }
      return eigenvectors[variableIndex][eigenIndex];
    });

    return {
      name: `PC${componentIndex + 1}`,
      eigenvalue,
      variance: (eigenvalue / totalVariance) * 100,
      coefficients,
    };
  });
  const scores = standardizedRows.map((values, rowIndex) => ({
    type: rows[rowIndex].type,
    pc1: d3.sum(values, (value, column) => value * components[0].coefficients[column]),
    pc2: d3.sum(values, (value, column) => value * components[1].coefficients[column]),
  }));

  return { components, scores };
}

function renderComposition(components) {
  const width = 900;
  const height = 540;
  const margin = { top: 48, right: 60, bottom: 66, left: 60 };
  const plotWidth = width - margin.left - margin.right;
  const plotSize = height - margin.top - margin.bottom;
  const loadings = glassVariables.map((variable, index) => ({
    variable,
    pc1: components[0].coefficients[index] * Math.sqrt(components[0].eigenvalue),
    pc2: components[1].coefficients[index] * Math.sqrt(components[1].eigenvalue),
  }));
  const limit =
    d3.max(loadings, (loading) => Math.max(Math.abs(loading.pc1), Math.abs(loading.pc2))) *
    1.18;
  const x = d3
    .scaleLinear()
    .domain([-limit, limit])
    .nice()
    .range([0, plotSize]);
  const y = d3
    .scaleLinear()
    .domain([-limit, limit])
    .nice()
    .range([plotSize, 0]);
  const chartLeft = margin.left + (plotWidth - plotSize) / 2;
  const svg = d3
    .select("#composition-chart")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr("aria-label", "Cercle des corrélations des variables sur PC1 et PC2");
  const defs = svg.append("defs");
  defs
    .append("marker")
    .attr("id", "loading-arrowhead")
    .attr("viewBox", "0 0 10 10")
    .attr("refX", 9)
    .attr("refY", 5)
    .attr("markerWidth", 6)
    .attr("markerHeight", 6)
    .attr("orient", "auto-start-reverse")
    .append("path")
    .attr("d", "M 0 0 L 10 5 L 0 10 z")
    .attr("fill", "#2588b7");
  const chart = svg
    .append("g")
    .attr("transform", `translate(${chartLeft},${margin.top})`);

  chart
    .append("g")
    .attr("class", "grid")
    .call(d3.axisBottom(x).ticks(6).tickSize(plotSize).tickFormat(""))
    .call((axis) => axis.select(".domain").remove());

  chart
    .append("g")
    .attr("class", "grid")
    .call(d3.axisLeft(y).ticks(6).tickSize(-plotSize).tickFormat(""))
    .call((axis) => axis.select(".domain").remove());

  chart
    .append("g")
    .attr("transform", `translate(0,${plotSize})`)
    .call(d3.axisBottom(x).ticks(6));
  chart.append("g").call(d3.axisLeft(y).ticks(6));

  chart
    .append("line")
    .attr("x1", x(0))
    .attr("x2", x(0))
    .attr("y1", 0)
    .attr("y2", plotSize)
    .attr("stroke", "#4b72a2");
  chart
    .append("line")
    .attr("x1", 0)
    .attr("x2", plotSize)
    .attr("y1", y(0))
    .attr("y2", y(0))
    .attr("stroke", "#687585");

  chart
    .append("text")
    .attr("class", "axis-label")
    .attr("x", plotSize / 2)
    .attr("y", plotSize + 48)
    .attr("text-anchor", "middle")
    .text(`PC1 (${components[0].variance.toFixed(1)} %)`);
  chart
    .append("text")
    .attr("class", "axis-label")
    .attr("transform", "rotate(-90)")
    .attr("x", -plotSize / 2)
    .attr("y", -43)
    .attr("text-anchor", "middle")
    .text(`PC2 (${components[1].variance.toFixed(1)} %)`);

  chart
    .selectAll(".loading-vector")
    .data(loadings)
    .join("line")
    .attr("class", "loading-vector")
    .attr("x1", x(0))
    .attr("y1", y(0))
    .attr("x2", (loading) => x(loading.pc1))
    .attr("y2", (loading) => y(loading.pc2))
    .attr("stroke", "#2588b7")
    .attr("stroke-width", 2)
    .attr("marker-end", "url(#loading-arrowhead)");

  chart
    .selectAll(".variable-label")
    .data(loadings)
    .join("text")
    .attr("class", "variable-label")
    .attr("x", (loading) => x(loading.pc1) + (loading.pc1 < 0 ? -8 : 8))
    .attr("y", (loading) =>
      y(loading.pc2) +
      (loading.variable === "Ca"
        ? -16
        : loading.variable === "RI"
          ? 13
          : loading.pc2 < 0
            ? 17
            : -8),
    )
    .attr("text-anchor", (loading) => (loading.pc1 < 0 ? "end" : "start"))
    .text((loading) => loading.variable);
}

function renderScatterplot(scores, components) {
  const width = 900;
  const height = 490;
  const margin = { top: 24, right: 190, bottom: 62, left: 76 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const xExtent = d3.extent(scores, (point) => point.pc1);
  const yExtent = d3.extent(scores, (point) => point.pc2);
  const xPadding = (xExtent[1] - xExtent[0]) * 0.08 || 1;
  const yPadding = (yExtent[1] - yExtent[0]) * 0.08 || 1;
  const x = d3
    .scaleLinear()
    .domain([xExtent[0] - xPadding, xExtent[1] + xPadding])
    .nice()
    .range([0, plotWidth]);
  const y = d3
    .scaleLinear()
    .domain([yExtent[0] - yPadding, yExtent[1] + yPadding])
    .nice()
    .range([plotHeight, 0]);
  const types = glassTypes;
  const color = d3.scaleOrdinal(types, typeColors);
  const tooltip = container.select(".tooltip");
  const svg = d3
    .select("#scatterplot")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr(
      "aria-label",
      "Nuage des observations projetées sur les première et deuxième composantes principales, coloré par type de verre",
    );
  const chart = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  chart
    .append("g")
    .attr("class", "grid")
    .call(d3.axisLeft(y).ticks(8).tickSize(-plotWidth).tickFormat(""))
    .call((axis) => axis.select(".domain").remove());

  chart
    .append("g")
    .attr("transform", `translate(0,${plotHeight})`)
    .call(d3.axisBottom(x).ticks(8));
  chart.append("g").call(d3.axisLeft(y).ticks(8));

  chart
    .append("text")
    .attr("class", "axis-label")
    .attr("x", plotWidth / 2)
    .attr("y", plotHeight + 47)
    .attr("text-anchor", "middle")
    .text(`PC1 (${components[0].variance.toFixed(1)} % de variance)`);
  chart
    .append("text")
    .attr("class", "axis-label")
    .attr("transform", "rotate(-90)")
    .attr("x", -plotHeight / 2)
    .attr("y", -54)
    .attr("text-anchor", "middle")
    .text(`PC2 (${components[1].variance.toFixed(1)} % de variance)`);

  chart
    .selectAll(".observation")
    .data(scores)
    .join("circle")
    .attr("class", "observation")
    .attr("cx", (point) => x(point.pc1))
    .attr("cy", (point) => y(point.pc2))
    .attr("r", 4)
    .attr("fill", (point) => color(point.type))
    .attr("fill-opacity", 0.78)
    .attr("stroke", (point) => d3.color(color(point.type)).darker(0.7))
    .attr("stroke-width", 0.8)
    .on("mouseenter", (event, point) => {
      tooltip
        .style("opacity", 1)
        .text(
          `Type ${point.type} — PC1 : ${point.pc1.toFixed(3)}, PC2 : ${point.pc2.toFixed(3)}`,
        );
    })
    .on("mousemove", (event) => {
      const bounds = container.node().getBoundingClientRect();
      tooltip
        .style("left", `${event.clientX - bounds.left + 12}px`)
        .style("top", `${event.clientY - bounds.top + 12}px`);
    })
    .on("mouseleave", () => tooltip.style("opacity", 0));

  const legend = svg
    .append("g")
    .attr("class", "chart-legend")
    .attr("transform", `translate(${margin.left + plotWidth + 26},${margin.top + 8})`);
  legend
    .selectAll(".type-legend")
    .data(types)
    .join("g")
    .attr("class", "type-legend")
    .attr("transform", (_, index) => `translate(0,${index * 24})`)
    .each(function (type) {
      const item = d3.select(this);
      item
        .append("circle")
        .attr("cx", 5)
        .attr("cy", 0)
        .attr("r", 4)
        .attr("fill", color(type));
      item
        .append("text")
        .attr("x", 16)
        .attr("y", 4)
        .text(`Type ${type}`);
    });
}

d3.csv("./glass.csv")
  .then((data) => {
    if (!data.length || !data.columns) {
      throw new Error("Le fichier glass.csv est vide ou illisible.");
    }

    const result = calculatePca(data);
    // 1. PC1 vs PC2 by Glass Type
     renderScatterplot(result.scores, result.components);

    // 2. Composition of the First Two Principal Components
    renderComposition(result.components);
    container.select(".loading").remove();
  })
  .catch((error) => {
    console.error("Impossible de calculer la PCA :", error);
    container.select(".loading").remove();
    container
      .append("p")
      .attr("class", "error")
      .text(`Impossible de calculer la PCA : ${error.message}`);
  });
