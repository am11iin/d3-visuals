const width = 900;
const height = 800;

const main = (container) => {
  d3.json("algeria.json").then((topojsonData) => {
    // 1. TopoJSON -> GeoJSON pour la projection
    const geojsonData = topojson.feature(
      topojsonData,
      topojsonData.objects.countries
    );

    // 2. Projection Mercator ajustée aux dimensions du conteneur
    const projection = d3
      .geoMercator()
      .fitSize([width, height], geojsonData);

    const path = d3.geoPath().projection(projection);

    const svg = d3
      .select(container)
      .append("svg")
      .attr("width", width)
      .attr("height", height);

    // 3. Tracé des wilayas (fond transparent, aucun remplissage ni effet hover)
    svg
      .append("g")
      .attr("class", "wilayas")
      .selectAll("path")
      .data(geojsonData.features)
      .enter()
      .append("path")
      .attr("class", "wilaya")
      .attr("d", path);

    // 4. Extraction des arcs communs (frontières partagées entre deux wilayas voisines)
    const geometries = topojsonData.objects.countries.geometries;
    const arcUsage = new Map(); // index d'arc -> fréquence d'utilisation

    const collect = (arcs) => {
      arcs.forEach((a) => {
        if (Array.isArray(a)) collect(a);
        else {
          const i = a < 0 ? ~a : a; // arc inversé : ~i
          arcUsage.set(i, (arcUsage.get(i) || 0) + 1);
        }
      });
    };
    geometries.forEach((g) => collect(g.arcs));

    // Arcs partagés par plus d'une wilaya (arcs mitoyens / communs)
    const sharedArcs = [...arcUsage.entries()]
      .filter(([, count]) => count > 1)
      .map(([i]) => i);

    // Palette de couleurs pour attribuer une couleur commune à chaque arc séparant deux wilayas
    const arcColor = d3.scaleOrdinal(
      d3.schemeTableau10.concat(d3.schemeDark2).concat(d3.schemeSet1)
    );

    svg
      .append("g")
      .attr("class", "shared-arcs")
      .selectAll("path")
      .data(sharedArcs)
      .enter()
      .append("path")
      .attr("class", "shared-arc")
      .attr("d", (i) =>
        path(topojson.feature(topojsonData, { type: "LineString", arcs: [i] }))
      )
      .attr("stroke", (i) => arcColor(i));

    // 5. Frontière extérieure de l'Algérie en noir au-dessus
    const exteriorMesh = topojson.mesh(
      topojsonData,
      topojsonData.objects.countries,
      (a, b) => a === b
    );

    svg
      .append("path")
      .datum(exteriorMesh)
      .attr("class", "exterior-boundary")
      .attr("d", path);
  });
};

main(document.getElementById("container"));
