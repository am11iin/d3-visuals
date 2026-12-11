
const UNKNOWN = 'Unknown';

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// pourcentage 
const pct = (part, whole) => {
  if (!whole) return '—';
  const v = (100 * part) / whole;
  return `${d3.format(v < 1 ? '.2f' : '.1f')(v)} %`;
};

// Texte raccourci avec « … » s'il ne tient pas dans la largeur disponible
const fitText = (text, width, charWidth = 6.2) => {
  const max = Math.floor((width - 8) / charWidth);
  if (max < 3) return '';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

// 1. FONCTION RÉCURSIVE : transforme la Map imbriquée de d3.group

const mapToTree = (node, name = 'root') =>
  node instanceof Map
    ? { name, children: Array.from(node, ([key, value]) => mapToTree(value, key)) }
    : { name, value: node.length };

// ---------------------------------------------------------------------
// 2. TREEMAP GÉNÉRALE
// ---------------------------------------------------------------------
const drawTreemap = (container, root, options = {}) => {
  const {
    width = 860,                  // taille de la zone du treemap
    height = 660,
    margin = 30,                  // marge blanche autour
    levelNames = [],              // nom de chaque niveau (pour l'infobulle)
    showLabels = false,           // true : écrit le nom du pays dans les grands rectangles
    // palettes : niveaux 1 et 2 = teintes légères, niveau 3 = couleurs franches
    palettes = [
      d3.schemeTableau10,
      d3.schemeSet2,
      ['#f24c2b', '#a23aac', '#d2af32', '#08e4d2', '#59a14f', '#e157c376', '#b07aa1', '#ff9da7', '#9c755f', '#502c1e']
    ],
    fillOpacities = [0.1, 0.22, 0.95],            // opacité du remplissage par niveau
    frameColors = ['#222222', '#0d47a1', '#d50000'], // cadre au survol, par niveau
    unknownColor = '#c8c8c8',
    // espaces : entre frères (paddingInner) et à l'intérieur du parent (paddingOuter)
    gapBetweenYears = 40,
    gapBetweenRoasts = 12,
    gapBetweenCountries = 6
  } = options;

  // ----- SVG -----
  const svg = d3.select(container)
    .selectAll('svg')
    .data([null])
    .join('svg')
    .attr('width', width + 2 * margin)
    .attr('height', height + 2 * margin)
    .style('background', '#ffffff')
    .style('font-family', 'sans-serif');

  svg.selectAll('*').remove();

  const layer = svg.append('g').attr('transform', `translate(${margin}, ${margin})`);
  const frameLayer = svg.append('g').attr('transform', `translate(${margin}, ${margin})`);

  // ----- d3.treemap : calcule x0, y0, x1, y1 de chaque noeud -----
  d3.treemap()
    .size([width, height])
    .round(true)
    .paddingInner((d) => (d.depth === 0 ? gapBetweenYears : d.depth === 1 ? gapBetweenRoasts : gapBetweenCountries))
    .paddingOuter((d) => (d.depth === 1 ? 10 : d.depth === 2 ? 5 : 0))(root);

  
  // domaine trié par total décroissant : le plus gros (ex. United States) prend la 1re couleur
  const colorScales = d3.range(1, root.height + 1).map((depth) => {
    const totals = d3.rollups(
      root.descendants().filter((d) => d.depth === depth),
      (nodes) => d3.sum(nodes, (n) => n.value),
      (n) => n.data.name
    ).sort((a, b) => b[1] - a[1]);
    return d3.scaleOrdinal().domain(totals.map((t) => t[0])).range(palettes[depth - 1] || d3.schemeTableau10);
  });
  const fillOf = (d) =>
    d.data.name === UNKNOWN ? unknownColor : colorScales[d.depth - 1](d.data.name);

  // ----- infobulle sombre 
  const tooltip = d3.select('body')
    .selectAll('div.treemap-tooltip')
    .data([null])
    .join('div')
    .attr('class', 'treemap-tooltip')
    .style('position', 'absolute')
    .style('visibility', 'hidden')
    .style('background', 'rgba(30, 30, 30, 0.92)')
    .style('color', '#ffffff')
    .style('padding', '8px 10px')
    .style('border-radius', '4px')
    .style('font-family', 'sans-serif')
    .style('font-size', '12px')
    .style('line-height', '1.5')
    .style('pointer-events', 'none')
    .style('z-index', '10');

  // cadre de survol : un seul rectangle vide, déplacé sur le noeud survolé
  const frame = frameLayer.append('rect')
    .attr('fill', 'none')
    .attr('stroke-width', 2.5)
    .style('pointer-events', 'none')
    .style('visibility', 'hidden');

  const moveTip = (event) => {
    const tipWidth = tooltip.node().offsetWidth;
    const left = event.pageX + 16 + tipWidth > window.innerWidth + window.scrollX
      ? event.pageX - tipWidth - 16
      : event.pageX + 16;
    tooltip.style('left', `${left}px`).style('top', `${event.pageY + 18}px`);
  };

  const showTip = (event, node) => {
    const path = node.ancestors().reverse().slice(1);          // sans la racine : année, roast, pays
    const lines = path.map((a) => {
      const level = levelNames[a.depth - 1] || `Niveau ${a.depth}`;
      const parentLabel = a.parent.depth === 0 ? 'du total' : `de ${esc(a.parent.data.name)}`;
      return (
        `<div><span style="display:inline-block;width:10px;height:10px;margin-right:6px;` +
        `background:${fillOf(a)};border:1px solid #fff"></span>` +
        `${esc(level)} : <b>${esc(a.data.name)}</b> — ${a.value} (${pct(a.value, a.parent.value)} ${parentLabel})</div>`
      );
    });
    lines.push(`<div style="margin-top:4px;border-top:1px solid #777;padding-top:4px">` +
      `Part du total : <b>${pct(node.value, root.value)}</b></div>`);

    tooltip.style('visibility', 'visible').html(lines.join(''));

    frame
      .attr('x', node.x0)
      .attr('y', node.y0)
      .attr('width', Math.max(0, node.x1 - node.x0))
      .attr('height', Math.max(0, node.y1 - node.y0))
      .attr('stroke', frameColors[node.depth - 1] || '#222222')
      .style('visibility', 'visible');

    moveTip(event);
  };

  const hideTip = () => {
    tooltip.style('visibility', 'hidden');
    frame.style('visibility', 'hidden');
  };

  // ----- FONCTION RÉCURSIVE de dessin : un rectangle par noeud, puis on boucle sur les enfants -----
  const drawNode = (node) => {
    if (node.depth > 0) {
      const w = node.x1 - node.x0;
      const h = node.y1 - node.y0;
      const isLeaf = !node.children;

      if (w > 0.5 && h > 0.5) {                                  // on ignore les rectangles vides
        const color = fillOf(node);

        layer.append('rect')
          .attr('x', node.x0)
          .attr('y', node.y0)
          .attr('width', w)
          .attr('height', h)
          .attr('fill', color)
          .attr('fill-opacity', fillOpacities[node.depth - 1] ?? 1)
          .attr('stroke', isLeaf ? 'none' : color)              // parents : fin trait de la couleur du niveau
          .attr('stroke-opacity', 0.35)
          .attr('stroke-width', 1)
          .style('cursor', 'pointer')
          .on('mouseover', (event) => showTip(event, node))
          .on('mousemove', moveTip)
          .on('mouseout', hideTip);

        // texte optionnel : nom du pays dans les rectangles assez grands
        if (showLabels && isLeaf && h >= 18) {
          const text = fitText(node.data.name, w);
          if (text) {
            layer.append('text')
              .attr('x', node.x0 + 4)
              .attr('y', node.y0 + 13)
              .attr('font-size', '11px')
              .attr('fill', '#222222')
              .style('pointer-events', 'none')
              .text(text);
          }
        }
      }
    }

    (node.children || []).forEach((child) => drawNode(child));   // récursion
  };

  drawNode(root);
};

// =====================================================================
//  3. PARTIE PROPRE AU DATASET : coffee_analysis.csv
// =====================================================================

// valeur manquante 
const clean = (value) => {
  const s = value == null ? '' : String(value).trim();
  return s === '' ? UNKNOWN : s;
};

// "November 2017" -> "2017"  (la regex est plus sûre que new Date('November 2017'))
const getYear = (reviewDate) => {
  const m = /\b(\d{4})\b/.exec(reviewDate || '');
  return m ? m[1] : UNKNOWN;
};

const showError = (container, message) => {
  console.error(message);
  d3.select(container)
    .selectAll('div.error')
    .data([null])
    .join('div')
    .attr('class', 'error')
    .style('color', '#b00020')
    .style('font-family', 'sans-serif')
    .style('padding', '12px')
    .text(message);
};

const main = (container) => {
  d3.csv('./coffee_analysis.csv').then((raw) => {
    // lignes nettoyées : les 3 variables utiles, valeurs manquantes -> 'Unknown'
    const rows = raw.map((d) => ({
      year: getYear(d.review_date),     // niveau 1 : année de review_date
      roast: clean(d.roast),            // niveau 2
      country: clean(d.loc_country)     // niveau 3
    }));

    //  d3.group : regroupe en 3 niveaux (Map dans Map dans Map) ----
    const grouped = d3.group(
      rows,
      //(d) => d.year,
      (d) => d.roast,
      (d) => d.country
    );

    // ---- d3.hierarchy : la Map est d'abord convertie en { name, children } (récursif) ----
    const root = d3.hierarchy(mapToTree(grouped))
      .sum((d) => d.value || 0)                    // feuille = nombre de reviews, parents = somme
      .sort((a, b) => b.value - a.value);          // plus gros rectangles en premier

    console.log('Total de reviews :', root.value, '| feuilles :', root.leaves().length);

    // ---- treemap générale 
    drawTreemap(container, root, {
      levelNames: ['Année', 'Roast', 'Pays']
    });
  }).catch((error) => {
    showError(container, `Erreur : ${error.message} (coffee_analysis.csv doit être servi par un serveur local)`);
  });
};

const container = document.getElementById('container');
main(container);