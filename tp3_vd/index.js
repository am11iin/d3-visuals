const main = (container) => {
  const width = 850;
  const height = 500;
  const radius = 180;

  // 1. Création du conteneur SVG
  const svg = d3.select(container)
    .selectAll('svg')
    .data([null])
    .join('svg')
    .attr('width', width)
    .attr('height', height)
    .style('background', '#ffffff')
    .style('font-family', 'sans-serif');

  // Groupe du camembert (décalé à gauche pour laisser la place à la légende à droite)
  const pieGroup = svg.selectAll('g.pie-group')
    .data([null])
    .join('g')
    .attr('class', 'pie-group')
    .attr('transform', `translate(${width * 0.35}, ${height / 2})`);

  // 2. Infobulle (Tooltip) pour afficher la valeur au survol de chaque portion
  const tooltip = d3.select(container)
    .selectAll('.tooltip')
    .data([null])
    .join('div')
    .attr('class', 'tooltip')
    .style('position', 'absolute')
    .style('visibility', 'hidden')
    .style('background', 'rgba(60, 60, 60, 0.9)')
    .style('color', '#ffffff')
    .style('padding', '6px 12px')
    .style('border-radius', '5px')
    .style('font-family', 'sans-serif')
    .style('font-size', '13px')
    .style('pointer-events', 'none')
    .style('z-index', '10');

  // 3. Chargement et regroupement des données
  d3.csv('./coffee_analysis.csv').then((data) => {
    const total = data.length;

    // Regroupement avec d3.group (conserve l'ordre naturel des 6 modalités du CSV)
    const grouped = d3.group(data, (d) => (d.roast && d.roast.trim() !== '' ? d.roast.trim() : 'Unknown'));
    console.log(grouped);

    // Tableau des 6 paires [modalité, proportion en %] identique à la console
    const proportions = Array.from(grouped, ([roast, rows]) => [
      roast,
      (rows.length / total) * 100
    ]);
    console.log(proportions);

    // 4. Échelle de couleurs pour indexer les 6 portions
    const colorScale = d3.scaleOrdinal()
      .domain(proportions.map((d) => d[0]))
      .range(['#4e79a7', '#f28e2c', '#e15759', '#76b7b2', '#59a14f', '#edc949']);

    // 5. Générateur d'angles (d3.pie) et générateurs d'arcs (d3.arc)
    const pie = d3.pie()
      .value((d) => d[1])
      .sort(null);

    const arc = d3.arc()
      .innerRadius(0)
      .outerRadius(radius);

    const arcHover = d3.arc()
      .innerRadius(0)
      .outerRadius(radius + 8);

    const pieData = pie(proportions);

    // 6. Dessin des 6 portions du Pie Chart + interaction souris
    pieGroup.selectAll('path.slice')
      .data(pieData)
      .join('path')
      .attr('class', 'slice')
      .attr('d', arc)
      .attr('fill', (d) => colorScale(d.data[0]))
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 1.5)
      .style('cursor', 'pointer')
      .on('mouseover', function (event, d) {
        d3.select(this)
          .transition()
          .duration(120)
          .attr('d', arcHover);

        // Affiche par ex. "Medium-Light: 71.12%" (remplacer .toFixed(2) par d.data[1] pour toutes les décimales)
        tooltip
          .style('visibility', 'visible')
          .text(`${d.data[0]}: ${d.data[1].toFixed(2)}%`);
      })
      .on('mousemove', (event) => {
        tooltip
          .style('top', `${event.pageY - 38}px`)
          .style('left', `${event.pageX - 40}px`);
      })
      .on('mouseout', function () {
        d3.select(this)
          .transition()
          .duration(120)
          .attr('d', arc);

        tooltip.style('visibility', 'hidden');
      });

    // 7. Légende à côté : indexation des 6 portions avec leur couleur respective
    const legendGroup = svg.selectAll('g.legend-group')
      .data([null])
      .join('g')
      .attr('class', 'legend-group')
      .attr('transform', `translate(${width * 0.67}, ${height / 2 + 10})`);

    const legendItems = legendGroup.selectAll('g.legend-item')
      .data(proportions)
      .join('g')
      .attr('class', 'legend-item')
      .attr('transform', (d, i) => `translate(0, ${i * 26})`);

    // Carré de couleur de chaque portion
    legendItems.selectAll('rect')
      .data((d) => [d])
      .join('rect')
      .attr('width', 16)
      .attr('height', 16)
      .attr('rx', 2)
      .attr('fill', (d) => colorScale(d[0]));

    // Nom de la portion à droite du carré de couleur
    legendItems.selectAll('text')
      .data((d) => [d])
      .join('text')
      .attr('x', 24)
      .attr('y', 13)
      .attr('font-size', '14px')
      .attr('fill', '#333333')
      .text((d) => d[0]);

  }).catch((error) => {
    console.error('Erreur chargement coffee_analysis.csv:', error);
  });
};

const container = document.getElementById('container');
main(container);