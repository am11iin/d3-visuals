
const container = d3.select("#container");

// ==========================================
// 1. CONFIGURATION DU GRAPHIQUE
// ==========================================

const variables = ["RI", "Na", "Mg", "Al", "Si", "K", "Ca", "Ba", "Fe"];

const cellSize = 52;

const margin = {
    top: 65,
    right: 25,
    bottom: 105,
    left: 75
};

// ==========================================
// 2. PALETTE DE COULEURS PERSONNALISABLE
// ==========================================

// Tu peux modifier ces trois couleurs selon tes goûts.

const COLORS = {
    negative: "#C47D70",  // Corrélation négative
    neutral: "#F0E9DD",   // Corrélation proche de zéro
    positive: "#397F91",  // Corrélation positive
    text: "#263746",
    border: "#71808A",
    background: "#FFFFFF"
};

// ==========================================
// 3. CALCUL DE LA CORRELATION DE PEARSON
// ==========================================

function pearsonCorrelation(data, variable1, variable2) {

    const pairs = data
        .map(row => ({
            x: Number(row[variable1]),
            y: Number(row[variable2])
        }))
        .filter(pair =>
            Number.isFinite(pair.x) &&
            Number.isFinite(pair.y)
        );

    if (pairs.length < 2) return 0;

    const meanX = d3.mean(pairs, d => d.x);
    const meanY = d3.mean(pairs, d => d.y);

    const numerator = d3.sum(
        pairs,
        d => (d.x - meanX) * (d.y - meanY)
    );

    const varianceX = d3.sum(
        pairs,
        d => Math.pow(d.x - meanX, 2)
    );

    const varianceY = d3.sum(
        pairs,
        d => Math.pow(d.y - meanY, 2)
    );

    const denominator = Math.sqrt(varianceX * varianceY);

    return denominator === 0 ? 0 : numerator / denominator;
}

// ==========================================
// 4. CREATION DU CORRELOGRAMME
// ==========================================

function renderCorrelogram(data) {

    const missing = variables.filter(
        variable => !data.columns.includes(variable)
    );

    if (missing.length > 0) {
        throw new Error(
            `Variables manquantes : ${missing.join(", ")}`
        );
    }

    // Variables horizontales et verticales
    const columnVariables = variables.slice(0, -1);
    const rowVariables = variables.slice(1).reverse();

    const matrixWidth = columnVariables.length * cellSize;
    const matrixHeight = rowVariables.length * cellSize;

    const width = margin.left + matrixWidth + margin.right;

    const height =
        margin.top + matrixHeight + margin.bottom;

    // Calcul des corrélations du triangle supérieur
    const correlations = rowVariables.flatMap(
        (rowVariable, row) =>
            columnVariables
                .slice(0, columnVariables.length - row)
                .map((columnVariable, column) => ({
                    row,
                    column,
                    rowVariable,
                    columnVariable,
                    value: pearsonCorrelation(
                        data,
                        rowVariable,
                        columnVariable
                    )
                }))
    );

    // Nettoyage du conteneur
    container.selectAll("*").remove();

    // ======================================
    // 5. INFOBULLE INTERACTIVE
    // ======================================

    const tooltip = container
        .append("div")
        .attr("class", "tooltip")
        .style("opacity", 0);

    // ======================================
    // 6. CREATION DU SVG
    // ======================================

    const svg = container
        .append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("width", width)
        .attr("role", "img")
        .attr(
            "aria-label",
            "Matrice triangulaire des corrélations de Pearson"
        );

    // Titre du graphique
    svg.append("text")
        .attr("x", width / 2)
        .attr("y", 25)
        .attr("text-anchor", "middle")
        .attr("font-size", "17px")
        .attr("font-weight", "600")
        .attr("fill", COLORS.text)
        .text("Correlation Matrix - Glass Composition");

    // Groupe principal
    const chart = svg
        .append("g")
        .attr(
            "transform",
            `translate(${margin.left}, ${margin.top})`
        );

    // ======================================
    // 7. ECHELLES DES COULEURS ET DES TAILLES
    // ======================================

    const colorScale = d3
        .scaleLinear()
        .domain([-1, 0, 1])
        .range([
            COLORS.negative,
            COLORS.neutral,
            COLORS.positive
        ])
        .clamp(true);

    // Echelle du rayon des cercles
    const radiusScale = d3
        .scaleSqrt()
        .domain([0, 1])
        .range([0, 22])
        .clamp(true);

    // ======================================
    // 8. LABELS HORIZONTAUX
    // ======================================

    chart
        .selectAll(".column-label")
        .data(columnVariables)
        .join("text")
        .attr("class", "column-label")
        .attr(
            "x",
            (_, index) => index * cellSize + cellSize / 2
        )
        .attr("y", -17)
        .attr("text-anchor", "middle")
        .attr("font-size", "13px")
        .attr("font-weight", "600")
        .attr("fill", COLORS.text)
        .text(variable => variable);

    // ======================================
    // 9. LABELS VERTICAUX
    // ======================================

    chart
        .selectAll(".row-label")
        .data(rowVariables)
        .join("text")
        .attr("class", "row-label")
        .attr("x", -13)
        .attr(
            "y",
            (_, index) => index * cellSize + cellSize / 2
        )
        .attr("text-anchor", "end")
        .attr("dominant-baseline", "middle")
        .attr("font-size", "13px")
        .attr("font-weight", "600")
        .attr("fill", COLORS.text)
        .text(variable => variable);

    // ======================================
    // 10. AFFICHAGE DES CERCLES
    // ======================================

    const cells = chart
        .selectAll(".cell")
        .data(correlations)
        .join("g")
        .attr("class", "cell")
        .attr(
            "transform",
            d => `translate(
                ${d.column * cellSize},
                ${d.row * cellSize}
            )`
        );

    // Interaction au survol
    cells
        .on("mouseenter", function(event, d) {

            d3.select(this)
                .select("circle")
                .attr("stroke", "#263746")
                .attr("stroke-width", 2);

            tooltip
                .style("opacity", 1)
                .text(
                    `${d.rowVariable} × ${d.columnVariable} : ${d.value.toFixed(3)}`
                );
        })
        .on("mousemove", function(event) {

            const bounds = container.node().getBoundingClientRect();

            tooltip
                .style("left",
                    `${event.clientX - bounds.left + 12}px`)
                .style("top",
                    `${event.clientY - bounds.top + 12}px`);
        })
        .on("mouseleave", function() {

            d3.select(this)
                .select("circle")
                .attr("stroke", COLORS.border)
                .attr("stroke-width", 0.8);

            tooltip.style("opacity", 0);
        });

    // Création des cercles
    cells
        .append("circle")
        .attr("cx", cellSize / 2)
        .attr("cy", cellSize / 2)
        .attr("r", d => radiusScale(Math.abs(d.value)))
        .attr("fill", d => colorScale(d.value))
        .attr("fill-opacity", 0.9)
        .attr("stroke", COLORS.border)
        .attr("stroke-width", 0.8)
        .attr("stroke-opacity", 0.7);

    // ======================================
    // 11. LEGENDE DES COULEURS
    // ======================================

    const legendWidth = 200;
    const legendX = margin.left + matrixWidth - legendWidth;
    const legendY = margin.top + matrixHeight + 35;

    const defs = svg.append("defs");

    const gradient = defs
        .append("linearGradient")
        .attr("id", "correlation-gradient")
        .attr("x1", "0%")
        .attr("x2", "100%");

    [
        { offset: "0%", color: COLORS.negative },
        { offset: "50%", color: COLORS.neutral },
        { offset: "100%", color: COLORS.positive }
    ].forEach(stop => {

        gradient
            .append("stop")
            .attr("offset", stop.offset)
            .attr("stop-color", stop.color);
    });

    const legend = svg
        .append("g")
        .attr(
            "transform",
            `translate(${legendX}, ${legendY})`
        );

    legend
        .append("text")
        .attr("x", legendWidth / 2)
        .attr("y", -8)
        .attr("text-anchor", "middle")
        .attr("font-size", "12px")
        .attr("font-weight", "600")
        .attr("fill", COLORS.text)
        .text("Correlation coefficient");

    legend
        .append("rect")
        .attr("y", 0)
        .attr("width", legendWidth)
        .attr("height", 13)
        .attr("rx", 4)
        .attr("fill", "url(#correlation-gradient)");

    [-1, 0, 1].forEach((value, index) => {

        const x = index * legendWidth / 2;

        legend
            .append("text")
            .attr("x", x)
            .attr("y", 30)
            .attr(
                "text-anchor",
                index === 0 ? "start" :
                index === 2 ? "end" : "middle"
            )
            .attr("font-size", "11px")
            .attr("fill", COLORS.text)
            .text(value);
    });


}

// ==========================================
// 13. CHARGEMENT DU FICHIER CSV
// ==========================================

d3.csv("./glass.csv")
    .then(data => {

        if (!data.length || !data.columns) {
            throw new Error("Le fichier glass.csv est vide.");
        }

        renderCorrelogram(data);

    })
    .catch(error => {

        console.error("Erreur de chargement :", error);

        container
            .append("p")
            .attr("class", "error")
            .text(
                "Impossible de charger glass.csv. Vérifiez le fichier et son emplacement."
            );
    });
