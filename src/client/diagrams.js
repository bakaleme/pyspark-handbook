// Step-through SVG diagrams for lessons. Each diagram is a graph of labelled
// nodes and directed edges; steps highlight a path and animate a data packet
// along it. Motion uses transform/opacity only, with reduced-motion support.

const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const STEP_MS = 1700;
const PACKET_MS = 950;

const DIAGRAMS = {
  'spark-architecture': {
    nodes: [
      { id: 'driver', label: 'Driver', sub: 'SparkSession', x: 24, y: 60, w: 150 },
      { id: 'manager', label: 'Cluster manager', sub: 'YARN / K8s / local', x: 24, y: 150, w: 150 },
      { id: 'e1', label: 'Executor 1', sub: 'tasks + cache', x: 300, y: 20, w: 150 },
      { id: 'e2', label: 'Executor 2', sub: 'tasks + cache', x: 300, y: 105, w: 150 },
      { id: 'e3', label: 'Executor 3', sub: 'tasks + cache', x: 300, y: 190, w: 150 },
    ],
    edges: [
      { from: 'driver', to: 'e1', label: 'tasks' },
      { from: 'driver', to: 'e2', label: 'tasks' },
      { from: 'driver', to: 'e3', label: 'tasks' },
      { from: 'manager', to: 'e2', label: 'resources', dashed: true },
    ],
    steps: [
      { caption: 'The driver builds the plan. The cluster manager supplies executors.', active: ['driver', 'manager'], edges: [] },
      { caption: 'The driver sends tasks to executors.', active: ['driver', 'e1', 'e2', 'e3'], edges: ['driver-e1', 'driver-e2', 'driver-e3'], packet: 'driver-e2' },
      { caption: 'Executors run tasks on partitions and cache intermediate data.', active: ['e1', 'e2', 'e3'], edges: [] },
      { caption: 'Results return to the driver when an action is called.', active: ['driver', 'e1', 'e2', 'e3'], edges: ['driver-e1', 'driver-e2', 'driver-e3'], packet: 'driver-e2', reverse: true },
    ],
  },

  'lazy-evaluation': {
    nodes: [
      { id: 'read', label: 'read', sub: 'transformation', x: 20, y: 30, w: 120 },
      { id: 'filter', label: 'filter', sub: 'transformation', x: 180, y: 30, w: 120 },
      { id: 'select', label: 'select', sub: 'transformation', x: 340, y: 30, w: 120 },
      { id: 'count', label: 'count', sub: 'action', x: 180, y: 150, w: 120 },
    ],
    edges: [
      { from: 'read', to: 'filter' },
      { from: 'filter', to: 'select' },
      { from: 'select', to: 'count', label: 'triggers' },
    ],
    steps: [
      { caption: 'Transformations only record a plan. Nothing runs yet.', active: ['read', 'filter', 'select'], edges: ['read-filter', 'filter-select'] },
      { caption: 'An action such as count() is the trigger.', active: ['count'], edges: ['select-count'] },
      { caption: 'Now the whole plan executes, end to end.', active: ['read', 'filter', 'select', 'count'], edges: ['read-filter', 'filter-select', 'select-count'], packet: 'read-filter' },
    ],
  },

  partitions: {
    nodes: [
      { id: 'data', label: 'DataFrame', sub: '12 rows', x: 20, y: 80, w: 140 },
      { id: 'p1', label: 'Partition 1', sub: '4 rows', x: 280, y: 10, w: 150 },
      { id: 'p2', label: 'Partition 2', sub: '4 rows', x: 280, y: 95, w: 150 },
      { id: 'p3', label: 'Partition 3', sub: '4 rows', x: 280, y: 180, w: 150 },
    ],
    edges: [
      { from: 'data', to: 'p1' },
      { from: 'data', to: 'p2' },
      { from: 'data', to: 'p3' },
    ],
    steps: [
      { caption: 'A DataFrame is split into partitions.', active: ['data'], edges: [] },
      { caption: 'Each partition is processed by one task, in parallel.', active: ['data', 'p1', 'p2', 'p3'], edges: ['data-p1', 'data-p2', 'data-p3'], packet: 'data-p2' },
      { caption: 'More partitions = more parallelism, up to the number of cores.', active: ['p1', 'p2', 'p3'], edges: [] },
    ],
  },

  shuffle: {
    nodes: [
      { id: 'm1', label: 'Map task 1', sub: 'A, B, A', x: 20, y: 20, w: 140 },
      { id: 'm2', label: 'Map task 2', sub: 'B, A, B', x: 20, y: 150, w: 140 },
      { id: 'r1', label: 'Reduce: key A', sub: 'A, A, A', x: 300, y: 20, w: 150 },
      { id: 'r2', label: 'Reduce: key B', sub: 'B, B, B', x: 300, y: 150, w: 150 },
    ],
    edges: [
      { from: 'm1', to: 'r1', label: 'A, A' },
      { from: 'm1', to: 'r2', label: 'B' },
      { from: 'm2', to: 'r1', label: 'A' },
      { from: 'm2', to: 'r2', label: 'B, B' },
    ],
    steps: [
      { caption: 'Rows with the same key must end up on the same executor.', active: ['m1', 'm2'], edges: [] },
      { caption: 'Spark writes map output, then moves it across the network. This is the shuffle.', active: ['m1', 'm2', 'r1', 'r2'], edges: ['m1-r1', 'm1-r2', 'm2-r1', 'm2-r2'], packet: 'm1-r1' },
      { caption: 'Reducers now hold complete groups. Shuffles are expensive: avoid them when you can.', active: ['r1', 'r2'], edges: [] },
    ],
  },

  'narrow-wide': {
    nodes: [
      { id: 'n1', label: 'Partition', sub: 'input', x: 20, y: 20, w: 130 },
      { id: 'n2', label: 'filter + map', sub: 'narrow', x: 200, y: 20, w: 140 },
      { id: 'w1', label: 'groupBy', sub: 'wide', x: 390, y: 20, w: 130 },
      { id: 'out', label: 'Result', sub: 'new stage', x: 390, y: 150, w: 130 },
    ],
    edges: [
      { from: 'n1', to: 'n2', label: 'same partition' },
      { from: 'n2', to: 'w1', label: 'shuffle' },
      { from: 'w1', to: 'out' },
    ],
    steps: [
      { caption: 'Narrow transformations need only their own partition: no data movement.', active: ['n1', 'n2'], edges: ['n1-n2'], packet: 'n1-n2' },
      { caption: 'Wide transformations need rows from other partitions, so Spark shuffles.', active: ['n2', 'w1'], edges: ['n2-w1'], packet: 'n2-w1' },
      { caption: 'A shuffle creates a stage boundary in the execution plan.', active: ['w1', 'out'], edges: ['w1-out'] },
    ],
  },

  'etl-pipeline': {
    nodes: [
      { id: 'src', label: 'Sources', sub: 'CSV · API · DB', x: 20, y: 80, w: 140 },
      { id: 'extract', label: 'Extract', sub: 'read', x: 200, y: 20, w: 130 },
      { id: 'transform', label: 'Transform', sub: 'clean · join', x: 200, y: 150, w: 130 },
      { id: 'load', label: 'Load', sub: 'write Parquet', x: 380, y: 80, w: 140 },
    ],
    edges: [
      { from: 'src', to: 'extract' },
      { from: 'extract', to: 'transform' },
      { from: 'transform', to: 'load' },
    ],
    steps: [
      { caption: 'Extract: read raw data from each source.', active: ['src', 'extract'], edges: ['src-extract'], packet: 'src-extract' },
      { caption: 'Transform: validate, clean, join and aggregate.', active: ['extract', 'transform'], edges: ['extract-transform'], packet: 'extract-transform' },
      { caption: 'Load: write the result to the lake or warehouse.', active: ['transform', 'load'], edges: ['transform-load'], packet: 'transform-load' },
    ],
  },

  'broadcast-join': {
    nodes: [
      { id: 'big', label: 'Large table', sub: 'partitions', x: 20, y: 20, w: 150 },
      { id: 'small', label: 'Small table', sub: 'fits in memory', x: 20, y: 150, w: 150 },
      { id: 'ex', label: 'Each executor', sub: 'local join', x: 300, y: 80, w: 160 },
    ],
    edges: [
      { from: 'small', to: 'ex', label: 'broadcast copy' },
      { from: 'big', to: 'ex', label: 'no shuffle' },
    ],
    steps: [
      { caption: 'A normal join shuffles both sides. A broadcast join does not.', active: ['big', 'small'], edges: [] },
      { caption: 'Spark copies the small table to every executor once.', active: ['small', 'ex'], edges: ['small-ex'], packet: 'small-ex' },
      { caption: 'Each large partition joins locally: no shuffle of the big table.', active: ['big', 'ex'], edges: ['big-ex'], packet: 'big-ex' },
    ],
  },

  'repartition-coalesce': {
    nodes: [
      { id: 'in', label: '8 partitions', sub: 'input', x: 20, y: 80, w: 140 },
      { id: 'repart', label: 'repartition(16)', sub: 'full shuffle', x: 220, y: 20, w: 160 },
      { id: 'coal', label: 'coalesce(2)', sub: 'no shuffle', x: 220, y: 150, w: 160 },
    ],
    edges: [
      { from: 'in', to: 'repart', label: 'moves data' },
      { from: 'in', to: 'coal', label: 'merges locally' },
    ],
    steps: [
      { caption: 'repartition() can increase or decrease partitions, but always shuffles.', active: ['in', 'repart'], edges: ['in-repart'], packet: 'in-repart' },
      { caption: 'coalesce() only reduces partitions, by merging them without a shuffle.', active: ['in', 'coal'], edges: ['in-coal'], packet: 'in-coal' },
      { caption: 'Use repartition for parallelism, coalesce to reduce output files.', active: ['repart', 'coal'], edges: [] },
    ],
  },
};

const NS = 'http://www.w3.org/2000/svg';

function svgElement(tag, attrs = {}) {
  const element = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
}

function nodeCenter(node) {
  return { x: node.x + node.w / 2, y: node.y + 26 };
}

function edgeGeometry(from, to) {
  const a = nodeCenter(from);
  const b = nodeCenter(to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const start = { x: a.x + ux * 46, y: a.y + uy * 30 };
  const end = { x: b.x - ux * 46, y: b.y - uy * 30 };
  const midX = (start.x + end.x) / 2;
  const midY = (start.y + end.y) / 2;
  return { start, end, midX, midY };
}

function buildDiagram(figure, spec) {
  const stage = figure.querySelector('.diagram-stage');
  if (!stage) return null;

  const svg = svgElement('svg', { viewBox: '0 0 560 250', role: 'presentation' });
  const edgesLayer = svgElement('g');
  const nodesLayer = svgElement('g');
  const packetLayer = svgElement('g');
  svg.append(edgesLayer, nodesLayer, packetLayer);

  const nodes = new Map();
  for (const node of spec.nodes) {
    const group = svgElement('g', { class: 'diagram-node', 'data-id': node.id });
    group.append(svgElement('rect', { x: node.x, y: node.y, width: node.w, height: 52, rx: 8 }));
    const label = svgElement('text', { x: node.x + node.w / 2, y: node.y + 23, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 600 });
    label.textContent = node.label;
    const sub = svgElement('text', { class: 'node-sub', x: node.x + node.w / 2, y: node.y + 39, 'text-anchor': 'middle', 'font-size': 10 });
    sub.textContent = node.sub || '';
    group.append(label, sub);
    nodesLayer.append(group);
    nodes.set(node.id, { ...node, element: group });
  }

  const edges = new Map();
  for (const edge of spec.edges) {
    const from = nodes.get(edge.from);
    const to = nodes.get(edge.to);
    if (!from || !to) continue;
    const geometry = edgeGeometry(from, to);
    const id = `${edge.from}-${edge.to}`;
    const group = svgElement('g', { class: 'diagram-edge', 'data-id': id });
    const line = svgElement('line', {
      x1: geometry.start.x,
      y1: geometry.start.y,
      x2: geometry.end.x,
      y2: geometry.end.y,
      ...(edge.dashed ? { 'stroke-dasharray': '4 4' } : {}),
    });
    group.append(line);
    if (edge.label) {
      const text = svgElement('text', { x: geometry.midX, y: geometry.midY - 6, 'text-anchor': 'middle' });
      text.textContent = edge.label;
      group.append(text);
    }
    edgesLayer.append(group);
    edges.set(id, { ...edge, element: group, geometry });
  }

  const packet = svgElement('circle', { class: 'diagram-packet', r: 5, cx: 0, cy: 0, opacity: 0 });
  packetLayer.append(packet);

  const caption = document.createElement('p');
  caption.className = 'diagram-caption';
  stage.append(svg, caption);

  return { nodes, edges, packet, caption };
}

function initDiagram(figure) {
  const spec = DIAGRAMS[figure.dataset.diagram];
  if (!spec) {
    const stage = figure.querySelector('.diagram-stage');
    if (stage) {
      // Hides the CSS placeholder reserved for the SVG (see site.css).
      stage.classList.add('diagram-unavailable');
      stage.textContent = 'Diagram not yet available for this concept.';
      stage.style.cssText = 'padding:20px;font-size:13px;color:var(--muted);min-height:0';
    }
    figure.querySelector('.diagram-controls')?.remove();
    return;
  }

  const built = buildDiagram(figure, spec);
  if (!built) return;
  const { nodes, edges, packet, caption } = built;
  const playButton = figure.querySelector('.diagram-play');
  const prevButton = figure.querySelector('.diagram-prev');
  const nextButton = figure.querySelector('.diagram-next');
  const label = figure.querySelector('.diagram-step-label');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let index = 0;
  let playing = !reduced;
  let timer = null;
  let packetAnimation = null;

  const animatePacket = (edgeId, reverse) => {
    packetAnimation?.cancel();
    packet.setAttribute('opacity', '0');
    const edge = edges.get(edgeId);
    if (!edge || reduced) return;
    const { start, end } = edge.geometry;
    const from = reverse ? end : start;
    const to = reverse ? start : end;
    packet.setAttribute('cx', from.x);
    packet.setAttribute('cy', from.y);
    packet.setAttribute('opacity', '1');
    packetAnimation = packet.animate(
      [
        { transform: 'translate(0px, 0px)', opacity: 0 },
        { transform: `translate(${(to.x - from.x) * 0.12}px, ${(to.y - from.y) * 0.12}px)`, opacity: 1, offset: 0.12 },
        { transform: `translate(${(to.x - from.x) * 0.88}px, ${(to.y - from.y) * 0.88}px)`, opacity: 1, offset: 0.88 },
        { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px)`, opacity: 0 },
      ],
      { duration: PACKET_MS, easing: EASE_OUT, fill: 'forwards' },
    );
  };

  const render = () => {
    const step = spec.steps[index];
    for (const [id, node] of nodes) {
      const active = step.active.includes(id);
      node.element.classList.toggle('is-active', active);
      node.element.classList.toggle('is-dim', !active);
    }
    for (const [id, edge] of edges) {
      const active = step.edges.includes(id);
      edge.element.classList.toggle('is-active', active);
      edge.element.classList.toggle('is-hidden', !active);
    }
    caption.textContent = step.caption;
    if (label) label.textContent = `Step ${index + 1} / ${spec.steps.length}`;
    if (prevButton) prevButton.disabled = index === 0;
    if (nextButton) nextButton.disabled = index === spec.steps.length - 1;
    if (step.packet) animatePacket(step.packet, step.reverse);
    else {
      packetAnimation?.cancel();
      packet.setAttribute('opacity', '0');
    }
  };

  const stop = () => {
    playing = false;
    clearInterval(timer);
    timer = null;
    if (playButton) {
      playButton.textContent = '▶';
      playButton.setAttribute('aria-label', 'Play animation');
    }
  };

  const start = () => {
    if (reduced) {
      stop();
      return;
    }
    playing = true;
    if (playButton) {
      playButton.textContent = '❚❚';
      playButton.setAttribute('aria-label', 'Pause animation');
    }
    clearInterval(timer);
    timer = setInterval(() => {
      index = (index + 1) % spec.steps.length;
      render();
    }, STEP_MS);
  };

  playButton?.addEventListener('click', () => (playing ? stop() : start()));
  prevButton?.addEventListener('click', () => {
    stop();
    index = Math.max(0, index - 1);
    render();
  });
  nextButton?.addEventListener('click', () => {
    stop();
    index = Math.min(spec.steps.length - 1, index + 1);
    render();
  });

  render();
  // Sync the label with the actual initial state: under reduced motion
  // nothing plays, so the markup's ❚❚ would otherwise claim "pause".
  if (playing) start();
  else stop();
}

export function initDiagrams() {
  document.querySelectorAll('[data-diagram]').forEach(initDiagram);
}
