
const width = 900;
const height = 800;

const NORD = 1 / 4;
const SUD = 3 / 4;
const SEPARATION_NORD = 2 / 3;
const SEPARATION_EST = 0.65;

const regions = [
  {
    nom: "Nord Ouest / Centre",
    couleur: "#d9a441",
    regle: (fx, fy) => fy < NORD && fx < SEPARATION_NORD,
  },
  {
    nom: "Nord Est",
    couleur: "#3cc9a4",
    regle: (fx, fy) => fy < NORD && fx >= SEPARATION_NORD,
  },
  {
    nom: "Sud Est",
    couleur: "#9fd8c8",
    regle: (fx, fy) =>
      fy >= NORD && fy < SUD && fx >= SEPARATION_EST,
  },
  {
    nom: "Sud Ouest / Hauts Plateaux",
    couleur: "#c9c3e6",
    regle: (fx, fy) =>
      fy >= NORD && !(fy < SUD && fx >= SEPARATION_EST),
  },
];

const main = (container) => {
  d3.json("algeria.json").then((topojsonData) => {
    const countries = topojsonData.objects.countries;
    const geojsonData = topojson.feature(topojsonData, countries);

    const projection = d3.geoMercator()
      .fitSize([width, height], geojsonData);

    const path = d3.geoPath().projection(projection);
    const [[x0, y0], [x1, y1]] = path.bounds(geojsonData);

    const regionDe = new Map();

    geojsonData.features.forEach((feature, i) => {
      const [cx, cy] = path.centroid(feature);

      const fx = (cx - x0) / (x1 - x0);
      const fy = (cy - y0) / (y1 - y0);

      const region = regions.find((r) => r.regle(fx, fy));

      regionDe.set(i, region);
    });

    regions.forEach((region) => {
      const geoms = countries.geometries.filter(
        (g, i) => regionDe.get(i) === region
      );

      region.geometrie = topojson.merge(topojsonData, geoms);
      region.nb = geoms.length;
    });

    const svg = d3.select(container)
      .append("svg")
      .attr("width", width)
      .attr("height", height);

    svg
      .selectAll("path.region")
      .data(regions)
      .enter()
      .append("path")
      .attr("class", "region")
      .attr("d", (d) => path(d.geometrie))
      .attr("fill", (d) => d.couleur);

    svg
      .selectAll("path.wilaya")
      .data(geojsonData.features)
      .enter()
      .append("path")
      .attr("class", "wilaya")
      .attr("d", path)
      .attr("fill", "transparent")
      .attr("stroke", "#fff")
      .attr("stroke-width", 0.8)
      .append("title")
      .text((d, i) => `${d.properties.NAME_1} - ${regionDe.get(i).nom}`);

    svg
      .selectAll("path.contour")
      .data(regions)
      .enter()
      .append("path")
      .attr("class", "contour")
      .attr("d", (d) => path(d.geometrie))
      .attr("fill", "none")
      .attr("stroke", "#000")
      .attr("stroke-width", 1.2)
      .attr("pointer-events", "none");

    const legend = svg.append("g")
      .attr("transform", `translate(${width - 260}, 40)`);

    legend
      .append("rect")
      .attr("width", 240)
      .attr("height", regions.length * 28 + 16)
      .attr("fill", "#fff")
      .attr("stroke", "#999");

    const item = legend
      .selectAll("g.item")
      .data(regions)
      .enter()
      .append("g")
      .attr("class", "item")
      .attr("transform", (d, i) => `translate(12, ${14 + i * 28})`);

    item
      .append("rect")
      .attr("width", 18)
      .attr("height", 18)
      .attr("fill", (d) => d.couleur)
      .attr("stroke", "#000");

    item
      .append("text")
      .attr("x", 28)
      .attr("y", 14)
      .attr("font-size", 13)
      .text((d) => d.nom);
  });
};

main(document.getElementById("container"));
