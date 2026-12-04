/* global document, location, localStorage, Option, URL, ResizeObserver, window, scrollY, setInterval, clearInterval, fetch */
const $ = (id) => document.getElementById(id);
const archive = JSON.parse($("archive-data").textContent);
const query = new window.URLSearchParams(location.search);
const embedded = query.get("embed") === "1";
const explicit = query.get("lang");
const languageKey = "flatline.language";
let language = explicit === "en" || explicit === "es" ? explicit : "es";
if (explicit !== "es" && explicit !== "en") {
  try {
    if (localStorage.getItem(languageKey) === "en") language = "en";
  } catch {
    /* Local files may lack access to storage. */
  }
}
document.documentElement.toggleAttribute("data-embed", embedded);

const words = {
  es: {
    archived: "Repetición histórica",
    fictional: "Simulación ficticia",
    scenarioWarning: "Escenario ficticio · Datos simulados",
    mapSource: "Comparación con el máximo registrado en cada área",
    mapEmpty: "El archivo carece de observaciones geográficas de esta red.",
    approximate: "Ubicaciones aproximadas",
    unassigned: "Área compartida",
    pick: " · Selecciona un nodo para ver sus lecturas.",
    cellMissing: " · Sin lectura en este intervalo",
    cellReading: (value, peak) => " · " + value + " dispositivos informan de un máximo de " + peak,
    nodeReading: (value) => " · " + value + " dispositivos",
    west: "O",
    missing: "Sin dato archivado",
    noCount: "Sin recuento en este intervalo",
    replayCaption: " durante la repetición",
    demand: "Demanda eléctrica",
    generation: "Generación publicada",
    simulatedGeneration: "Generación simulada",
    probes: "Sondas que informan",
    devices: "Dispositivos que informan",
    before: "Antes del inicio",
    after: "Tras el inicio",
    devicesUnit: "dispositivos",
    missingPower: "Sin serie de electricidad en el archivo",
    remaining: (value) => value + " sin señal",
    denominator: (value) => "de " + value,
    play: "▶ Reproducir",
    pause: "Ⅱ Pausar",
    reported: "Inicio publicado",
    estimated: "Inicio aproximado",
    simulation: "Inicio simulado",
    jump: "Ir al inicio",
    observed: "Fuentes archivadas",
    source: "Fuente de la hora de inicio",
    area: "Red por área",
    noCellsLabel: "Contorno de los territorios del suceso",
    territories: (number) => number + " territorios",
  },
  en: {
    archived: "Historical replay",
    fictional: "Fictional simulation",
    scenarioWarning: "Fictional scenario · Simulated data",
    mapSource: "Compared with each area’s highest count in the replay",
    mapEmpty: "No geographic observations for this network are archived.",
    approximate: "Approximate locations",
    unassigned: "Shared area",
    pick: " · Select a node to inspect its readings.",
    cellMissing: " · No reading for this interval",
    cellReading: (value, peak) => " · " + value + " devices reporting out of a peak of " + peak,
    nodeReading: (value) => " · " + value + " devices",
    west: "W",
    missing: "No archived reading",
    noCount: "No count for this interval",
    replayCaption: " during the replay",
    demand: "Electricity demand",
    generation: "Published generation",
    simulatedGeneration: "Simulated generation",
    probes: "Reporting probes",
    devices: "Reporting devices",
    before: "Before onset",
    after: "After onset",
    devicesUnit: "devices",
    missingPower: "No electricity series in the archive",
    remaining: (value) => value + " not reporting",
    denominator: (value) => "of " + value,
    play: "▶ Play",
    pause: "Ⅱ Pause",
    reported: "Reported onset",
    estimated: "Approximate onset",
    simulation: "Simulated onset",
    jump: "Jump to onset",
    observed: "Archived sources",
    source: "Source for the onset time",
    area: "Device network by area",
    noCellsLabel: "Outlines of the territories in this event",
    territories: (number) => number + " territories",
  },
};
let copy = words[language];
let format;
let onsetSource = null;
const set = (id, value) => {
  $(id).textContent = value;
};
const clock = (timestamp) =>
  Number.isFinite(timestamp) ? new Date(timestamp * 1000).toISOString().slice(11, 16) : "—";
const number = (value) => format.format(value);
const clamp = (amount, min, max) => Math.min(max, Math.max(min, amount));
const svgNS = "http://www.w3.org/2000/svg";
const svgElement = (tag, properties = {}) => {
  const element = document.createElementNS(svgNS, tag);
  for (const [name, value] of Object.entries(properties)) element.setAttribute(name, value);
  return element;
};
const translated = ["data-en", "data-en-label", "data-en-title"].flatMap((attribute) => {
  const field =
    attribute === "data-en" ? null : attribute === "data-en-label" ? "aria-label" : "title";
  return [...document.querySelectorAll("[" + attribute + "]")].map((element) => ({
    element,
    field,
    en: element.getAttribute(attribute),
    es: field ? element.getAttribute(field) : element.textContent,
  }));
});
const nameOf = (code) => archive.names[code]?.[language] ?? code;
const stamp = (index) => archive.bins[index];
const last = Math.max(0, archive.bins.length - 1);
const start = stamp(0);
const end = stamp(last);
const step = stamp(1) - start;
const fraction = (timestamp) => (end > start ? (timestamp - start) / (end - start) : 0);
const indexAt = (time) =>
  clamp(
    archive.bins.findLastIndex((item) => item <= time),
    0,
    last,
  );
const withinOnset = archive.onset !== null && archive.onset >= start && archive.onset <= end;
const onsetIndex = withinOnset
  ? Math.min(last, indexAt(archive.onset) + Number(!archive.bins.includes(archive.onset)))
  : 0;
const range = $("scrub");
const rangeWrap = $("range-wrap");
range.max = String(Math.max(0, last));
rangeWrap.style.setProperty("--onset", clamp(fraction(archive.onset), 0, 1));
rangeWrap.parentElement.style.setProperty(
  "--onset-label",
  clamp(fraction(archive.onset), 0.2, 0.8),
);
rangeWrap.querySelector("i").hidden = !withinOnset;
$("jump").hidden = !withinOnset;
range.disabled = last < 1;
$("play").disabled = last < 1;

let index = withinOnset ? indexAt(archive.onset - 3600) : 0;
let timer = null;
let family = archive.families[0] ?? null;
let powerZone = archive.zones[0];
let labs = [];
let links = [];
let selectedCell = null;

const map = $("map");
const mapFrame = map.parentElement;
let zoom = 1;
let center = [380, 240];
let drag = null;
let mapDragged = false;

function applyMap() {
  const [x, y] = center;
  $("scene").setAttribute(
    "transform",
    "translate(380 240) scale(" + zoom + ") translate(" + -x + " " + -y + ")",
  );
  $("zoom-in").disabled = zoom >= 3;
  $("zoom-out").disabled = zoom <= 1;
  mapFrame.toggleAttribute("data-zoomed", zoom > 1);
}
function limitCenter(point) {
  const padX = 380 / zoom;
  const padY = 240 / zoom;
  return [clamp(point[0], padX, 760 - padX), clamp(point[1], padY, 480 - padY)];
}
function changeZoom(multiplier) {
  zoom = clamp(zoom * multiplier, 1, 3);
  center = limitCenter(center);
  applyMap();
}

$("zoom-in").addEventListener("click", () => changeZoom(1.35));
$("zoom-out").addEventListener("click", () => changeZoom(1 / 1.35));
$("map-reset").addEventListener("click", () => {
  zoom = 1;
  center = [380, 240];
  applyMap();
});
map.addEventListener("dblclick", (event) => {
  if (!event.target.closest(".map-cell")) changeZoom(1.35);
});
map.addEventListener("pointerdown", (event) => {
  mapDragged = false;
  if (event.button !== 0 || zoom === 1) return;
  const screen = map.getScreenCTM();
  if (screen)
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      center,
      scale: screen.a * zoom,
    };
});
map.addEventListener("pointermove", (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!mapDragged && Math.hypot(dx, dy) < 4) return;
  if (!mapDragged) map.setPointerCapture(event.pointerId);
  mapDragged = true;
  center = limitCenter([drag.center[0] - dx / drag.scale, drag.center[1] - dy / drag.scale]);
  applyMap();
});
map.addEventListener("pointerup", () => {
  drag = null;
});
map.addEventListener("pointercancel", () => {
  drag = null;
  mapDragged = false;
});
applyMap();
new ResizeObserver(([entry]) => {
  const { width, height } = entry.contentRect;
  if (width <= 0 || height <= 0) return;
  const ratio = width / height;
  const worldWidth = Math.max(760, ratio * 480);
  const worldHeight = Math.max(480, 760 / ratio);
  map.setAttribute(
    "viewBox",
    [380 - worldWidth / 2, 240 - worldHeight / 2, worldWidth, worldHeight].join(" "),
  );
}).observe(mapFrame);

function cellLabel(cell) {
  const lon = number(Math.abs(cell.lon)) + "° " + (cell.lon < 0 ? copy.west : "E");
  const lat = number(Math.abs(cell.lat)) + "° " + (cell.lat < 0 ? "S" : "N");
  return (cell.zone ? nameOf(cell.zone) : copy.unassigned) + " · " + lat + ", " + lon;
}

function readCell() {
  if (!selectedCell) {
    set("cell-title", labs.length > 0 ? copy.approximate : copy.noCellsLabel);
    set("cell-info", labs.length > 0 ? copy.pick : "");
    return;
  }
  const { cell, maximum } = selectedCell;
  const value = cell.readings[index];
  set("cell-title", cellLabel(cell));
  set(
    "cell-info",
    value === null ? copy.cellMissing : copy.cellReading(number(value), number(maximum)),
  );
}

function createMesh() {
  $("nodes").replaceChildren();
  $("mesh").replaceChildren();
  selectedCell = null;
  labs = (family?.cells ?? []).map((cell) => {
    const node = svgElement("g", {
      class: "map-cell",
      transform: "translate(" + cell.x + " " + cell.y + ")",
      tabindex: "0",
      role: "button",
      "aria-pressed": "false",
    });
    const maximum = Math.max(0, ...cell.readings);
    const glow = svgElement("circle", { class: "glow", r: 24 });
    const dot = svgElement("circle", { class: "dot", r: 3 });
    node.append(
      glow,
      svgElement("circle", { class: "ring", r: 5.2 }),
      dot,
      svgElement("circle", { class: "focus-ring", r: 10 }),
      svgElement("circle", { fill: "transparent", r: 13 }),
    );
    $("nodes").append(node);
    const lab = { cell, node, maximum, glow, dot };
    const pick = () => {
      selectedCell?.node.setAttribute("aria-pressed", "false");
      selectedCell = lab;
      node.setAttribute("aria-pressed", "true");
      readCell();
    };
    node.addEventListener("click", () => {
      if (!mapDragged) pick();
    });
    node.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        pick();
      }
    });
    return lab;
  });
  const neighbours = new Set();
  links = labs.flatMap((from, i) =>
    labs
      .map((to, j) => ({
        to,
        j,
        distance: Math.hypot(to.cell.x - from.cell.x, to.cell.y - from.cell.y),
      }))
      .filter(({ distance }) => distance > 10 && distance <= 70)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3)
      .flatMap(({ to, j }) => {
        const pair = [Math.min(i, j), Math.max(i, j)].join("/");
        if (neighbours.has(pair)) return [];
        neighbours.add(pair);
        const line = svgElement("path", {
          class: "mesh-link",
          d: "M" + from.cell.x + "," + from.cell.y + "L" + to.cell.x + "," + to.cell.y,
        });
        $("mesh").append(line);
        return [{ line, from, to }];
      }),
  );
  $("map-legend-values").hidden = labs.length === 0;
}

const shareAt = ({ cell, maximum }) => (maximum > 0 ? (cell.readings[index] ?? 0) / maximum : 0);
const outlines = [...map.querySelectorAll(".country-outline")];
function updateMap() {
  for (const path of outlines)
    path.dataset.level = archive.levels[path.dataset.zone]?.[index] ?? "no_reading";
  for (const lab of labs) {
    const { cell, node, glow, dot } = lab;
    const value = cell.readings[index];
    const share = shareAt(lab);
    node.dataset.state =
      value === null
        ? "unknown"
        : value === 0
          ? "none"
          : share >= 0.85
            ? "ok"
            : share >= 0.4
              ? "partial"
              : "loss";
    glow.style.opacity = String(value ? 0.16 + share * 0.58 : 0.03);
    dot.setAttribute("r", String(value ? 2 + share * 3.8 : 2.4));
    node.setAttribute(
      "aria-label",
      cellLabel(cell) + (value === null ? copy.cellMissing : copy.nodeReading(number(value))),
    );
  }
  for (const { line, from, to } of links)
    line.style.opacity = String(0.035 + Math.min(shareAt(from), shareAt(to)) * 0.35);
  readCell();
}

const left = 51;
const right = 438;
const bottom = 68;
const top = 7;
const width = right - left;
const scaleX = (t) => left + width * fraction(t);
const scaleY = (value, peak) => bottom - ((bottom - top) * value) / peak;
const point = (x, y) => x.toFixed(2) + "," + y.toFixed(2);
const charts = new Map();

function chartPaths(points, cadence, peak) {
  const traces = [];
  const fills = [];
  let segment = null;
  const flush = () => {
    if (!segment) return;
    traces.push(segment.line);
    fills.push(
      segment.line +
        "L" +
        point(scaleX(segment.end), bottom) +
        "L" +
        point(scaleX(segment.start), bottom) +
        "Z",
    );
    segment = null;
  };
  for (const [i, [time, value]] of points.entries()) {
    const begin = Math.max(start, time);
    const finish = Math.min(end, time + cadence, points[i + 1]?.[0] ?? end);
    if (value === null) {
      flush();
      continue;
    }
    if (finish < begin) continue;
    const lead = point(scaleX(begin), scaleY(value, peak));
    const trail = point(scaleX(finish), scaleY(value, peak));
    if (segment?.end !== begin) {
      flush();
      segment = { start: begin, end: finish, line: "M" + lead + "L" + trail };
    } else {
      segment.line += "L" + lead + "L" + trail;
      segment.end = finish;
    }
  }
  flush();
  return { line: traces.join(""), filled: fills.join("") };
}

function peakOf(values) {
  const max = Math.max(0, ...values);
  const step = 10 ** Math.floor(Math.log10(Math.max(1, max / 4)));
  return Math.max(1, Math.ceil(max / step) * step);
}

function configureChart(kind, caption, series, emptyLabel) {
  const figure = $(kind + "-chart");
  const known =
    series?.points.flatMap(([, value]) => (Number.isFinite(value) ? [value] : [])) ?? [];
  if (known.length === 0) {
    const placeholder = document.createElement("p");
    placeholder.className = "plot-empty";
    placeholder.textContent = emptyLabel;
    figure.replaceChildren(placeholder);
    charts.delete(kind);
    return;
  }
  const peak = peakOf(known);
  const svg = svgElement("svg", {
    viewBox: "0 0 448 91",
    preserveAspectRatio: "none",
    class: "plot-svg",
    role: "img",
    "aria-label": caption + copy.replayCaption,
  });
  const clipId = kind + "-progress";
  const chart = chartPaths(series.points, series.cadence, peak);
  const onset = withinOnset
    ? '<path class="plot-tick" d="M' + scaleX(archive.onset) + " " + top + "V" + bottom + '"/>'
    : "";
  svg.innerHTML =
    '<defs><clipPath id="' +
    clipId +
    '"><rect x="' +
    left +
    '" width="0" height="73"/></clipPath></defs>' +
    '<path class="plot-grid" d="M' +
    left +
    " " +
    top +
    "H" +
    right +
    "M" +
    left +
    " 38H" +
    right +
    "M" +
    left +
    " " +
    bottom +
    "H" +
    right +
    "M" +
    left +
    " " +
    top +
    "V" +
    bottom +
    '"/>' +
    '<text x="44" y="12" text-anchor="end">' +
    number(peak) +
    "</text>" +
    '<text x="44" y="69" text-anchor="end">0</text>' +
    '<text x="' +
    left +
    '" y="85">' +
    clock(start) +
    '</text><text x="' +
    right +
    '" y="85" text-anchor="end">' +
    clock(end) +
    " UTC</text>" +
    onset +
    '<path class="plot-ghost" d="' +
    chart.line +
    '"/>' +
    '<g clip-path="url(#' +
    clipId +
    ')"><path class="plot-fill" d="' +
    chart.filled +
    '"/>' +
    '<path class="plot-trace" d="' +
    chart.line +
    '"/></g>' +
    '<line class="plot-cursor" y1="' +
    top +
    '" y2="' +
    bottom +
    '"/>' +
    '<circle class="plot-dot" r="3.6"/>';
  svg.addEventListener("click", (event) => {
    const box = svg.getBoundingClientRect();
    const x = ((event.clientX - box.left) * 448) / box.width;
    seek(Math.round(((x - left) * last) / width));
  });
  figure.replaceChildren(svg);
  charts.set(kind, {
    peak,
    clip: svg.querySelector("clipPath rect"),
    cursor: svg.querySelector(".plot-cursor"),
    marker: svg.querySelector(".plot-dot"),
  });
}

function updateChart(kind, time, value) {
  const chart = charts.get(kind);
  if (!chart) return;
  const x = scaleX(time);
  chart.clip.setAttribute("width", String(Math.max(0, x - left)));
  chart.cursor.setAttribute("x1", String(x));
  chart.cursor.setAttribute("x2", String(x));
  chart.marker.style.visibility = value === null ? "hidden" : "visible";
  if (value !== null) {
    chart.marker.setAttribute("cx", String(x));
    chart.marker.setAttribute("cy", String(scaleY(value, chart.peak)));
  }
}

const SOURCE = { ree: "Red Eléctrica", "energy-charts": "Energy-Charts" };
const FAMILY_SOURCE = {
  "ripe-atlas-probes": "RIPE Atlas",
  "citizen-sensors": "Sensor.Community",
  radio: "WSPRnet",
};
const METRICS = ["demand", "generation"];
const sourceName = (series) => SOURCE[series.source] ?? copy.fictional;
const metricTitle = (metric) =>
  metric === "generation" && archive.simulated ? copy.simulatedGeneration : copy[metric];
const deviceTitle = () => (family?.id === "ripe-atlas-probes" ? copy.probes : copy.devices);
const powerSeries = (metric) =>
  archive.power[powerZone]?.find((series) => series.metric === metric);
function drawPower() {
  for (const metric of METRICS) {
    const series = powerSeries(metric);
    const sample = series?.points.findLast(([recordedAt]) => recordedAt <= stamp(index));
    const valid = sample && stamp(index) - sample[0] < series.cadence;
    const value = valid ? sample[1] : null;
    set(metric + "-value", value === null ? "—" : number(value));
    const caption = !series
      ? nameOf(powerZone)
      : sourceName(series) +
        " · " +
        number(series.cadence / 60) +
        " min" +
        (value === null ? " · " + copy.missing : " · " + clock(sample[0]) + " UTC");
    set(metric + "-caption", caption);
    updateChart(metric, stamp(index), value);
  }
}

function configurePower() {
  for (const metric of METRICS) {
    configureChart(metric, metricTitle(metric), powerSeries(metric), copy.missingPower);
    document.querySelector('.metric[data-kind="' + metric + '"] h3').textContent =
      metricTitle(metric);
  }
  drawPower();
}

function configureDevices() {
  const points = archive.bins.map((time, i) => {
    const tally = family?.totals[i];
    return [time, tally && tally[0] > 0 ? tally[0] - tally[1] : null];
  });
  set("reporting-title", deviceTitle());
  const provider = family ? (FAMILY_SOURCE[family.id] ?? family.name[language]) : copy.area;
  set("map-caption", labs.length > 0 ? provider + " · " + copy.mapSource : copy.mapEmpty);
  configureChart("probes", deviceTitle(), { points, cadence: step }, copy.noCount);
}

function draw() {
  const time = stamp(index);
  const formatted = clock(time) + " UTC";
  const [expected, silent] = family?.totals[index] ?? [0, 0];
  const reported = expected > 0 ? expected - silent : null;
  const share = expected > 0 ? reported / expected : 0;
  const phase = archive.onset === null ? "" : time < archive.onset ? copy.before : copy.after;
  set("clock", formatted);
  set("clock-label", phase);
  range.value = String(index);
  range.setAttribute("aria-valuetext", phase ? formatted + ", " + phase : formatted);
  $("prev").disabled = index <= 0;
  $("next").disabled = index >= last;
  set("probes-value", reported === null ? "—" : number(reported));
  set("probes-unit", reported === null ? copy.devicesUnit : copy.denominator(number(expected)));
  set("probe-caption", reported === null ? copy.noCount : copy.remaining(number(silent)));
  $("arc").setAttribute("stroke-dasharray", share * 100 + " 100");
  $("arc").style.stroke = reported !== null && share < 0.4 ? "var(--coral)" : "var(--metric)";
  updateChart("probes", time, reported);
  drawPower();
  updateMap();
}

function pause() {
  clearInterval(timer);
  timer = null;
  set("play", copy.play);
}
function play() {
  if (index >= last) index = 0;
  draw();
  set("play", copy.pause);
  timer = setInterval(
    () => {
      index = Math.min(last, index + 1);
      draw();
      if (index >= last) pause();
    },
    460 / Number($("speed").value),
  );
}
function seek(target) {
  pause();
  index = clamp(target, 0, last);
  draw();
}
function choices(select, rows, current) {
  select.replaceChildren(...rows.map(([value, name]) => new Option(name, value)));
  select.value = current ?? "";
  select.hidden = rows.length <= 1;
}

function updateOnsetSource() {
  const link = $("onset-source");
  link.hidden = onsetSource === null;
  if (onsetSource !== null) {
    link.href = onsetSource;
    set("onset-source", copy.source);
  }
}

async function loadOnsetSource() {
  if (!archive.attributionPath || !["http:", "https:"].includes(location.protocol)) return;
  try {
    const response = await fetch(archive.attributionPath, {
      mode: "same-origin",
      redirect: "error",
      credentials: "omit",
    });
    if (!response.ok) return;
    const record = await response.json();
    if (record?.id !== archive.id || record.kind !== "recorded") return;
    const href = record.verifiedAccount?.sourceUrl;
    if (typeof href !== "string") return;
    const url = new URL(href);
    if (url.protocol !== "https:" || url.username || url.password) return;
    onsetSource = url.href;
    updateOnsetSource();
  } catch {
    // Playback uses the embedded archive when the catalogue is unavailable.
  }
}

function applyLanguage() {
  copy = words[language];
  format = new Intl.NumberFormat(language === "es" ? "es-ES" : "en-GB", {
    maximumFractionDigits: 1,
    useGrouping: "always",
  });
  document.documentElement.lang = language;
  document.title = archive.title[language] + " · Flatline";
  $("language").value = language;
  for (const translation of translated) {
    const { element, field } = translation;
    if (field) element.setAttribute(field, translation[language]);
    else element.textContent = translation[language];
  }
  const names = archive.zones.map(nameOf);
  set("event-title", archive.title[language]);
  set("scenario-warning", archive.simulated ? copy.scenarioWarning : "");
  $("scenario-warning").hidden = !archive.simulated;
  set("archive-tag", archive.simulated ? copy.fictional : copy.archived);
  $("archive-tag").toggleAttribute("data-simulation", archive.simulated);
  set(
    "event-zones",
    names.length > 6 ? copy.territories(names.length) : new Intl.ListFormat(language).format(names),
  );
  set("jump", copy.jump);
  set("first-time", clock(start));
  set("last-time", clock(end) + " UTC");
  set("mark-time", withinOnset ? copy[archive.when] + " · " + clock(archive.onset) : "");
  set("play", timer === null ? copy.play : copy.pause);
  for (const label of map.querySelectorAll("[data-zone-name]")) {
    const name = nameOf(label.dataset.zoneName);
    label.textContent =
      archive.zones.length > 6 ? label.dataset.zoneName : name.toLocaleUpperCase(language);
  }
  const sources = [
    ...new Set([
      ...archive.families.map(({ id }) => FAMILY_SOURCE[id]).filter(Boolean),
      ...Object.values(archive.power).flatMap((series) =>
        series.map((entry) => SOURCE[entry.source]).filter(Boolean),
      ),
    ]),
  ];
  set(
    "data-credit",
    archive.simulated
      ? copy.scenarioWarning
      : sources.length
        ? copy.observed + " · " + new Intl.ListFormat(language).format(sources) + "."
        : copy.archived + ".",
  );
  updateOnsetSource();
  choices(
    $("power-zone"),
    archive.zones.map((zone) => [zone, nameOf(zone)]),
    powerZone,
  );
  choices(
    $("device-family"),
    archive.families.map((entry) => [entry.id, entry.name[language]]),
    family?.id,
  );
  configurePower();
  configureDevices();
  draw();
}

$("play").addEventListener("click", () => {
  if (timer === null) play();
  else pause();
});
$("speed").addEventListener("change", () => {
  if (timer !== null) {
    pause();
    play();
  }
});
$("jump").addEventListener("click", () => seek(onsetIndex));
$("prev").addEventListener("click", () => seek(index - 1));
$("next").addEventListener("click", () => seek(index + 1));
range.addEventListener("input", () => seek(Number(range.value)));
$("power-zone").addEventListener("change", (event) => {
  powerZone = event.currentTarget.value;
  configurePower();
});
$("device-family").addEventListener("change", (event) => {
  family = archive.families.find((entry) => entry.id === event.currentTarget.value) ?? null;
  createMesh();
  configureDevices();
  draw();
});
$("language").addEventListener("change", (event) => {
  language = event.currentTarget.value;
  if (!embedded) {
    try {
      localStorage.setItem(languageKey, language);
    } catch {
      /* Preference stays available in this tab. */
    }
  }
  applyLanguage();
});

createMesh();
applyLanguage();
void loadOnsetSource();
if (embedded && window.parent !== window && location.origin !== "null") {
  const main = document.querySelector("main");
  new ResizeObserver(() => {
    const height = Math.ceil(main.getBoundingClientRect().bottom + scrollY);
    window.parent.postMessage({ type: "flatline:replay-height", height }, location.origin);
  }).observe(main);
}
