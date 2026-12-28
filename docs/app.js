/* The page: eleven values, five answers and a strip of ECG paper. The models are in predict.js, the drawing is in ecg.js. */

const GROUPS = {
  "The patient": [
    { key: "Age", name: "Age", from: 28, to: 77, unit: "years" },
    { key: "Sex", name: "Sex", options: { F: "Woman", M: "Man" } },
    { key: "ChestPainType", name: "Chest pain", options: { ASY: "None", NAP: "Not from the heart", ATA: "Atypical angina", TA: "Typical angina" } },
  ],
  "At rest": [
    { key: "RestingBP", name: "Blood pressure", from: 80, to: 200, unit: "mmHg" },
    { key: "Cholesterol", name: "Cholesterol", from: 100, to: 450, unit: "mg/dl" },
    { key: "FastingBS", name: "Blood sugar, fasting", options: { 0: "Up to 120", 1: "Above 120" } },
    { key: "RestingECG", name: "ECG", options: { Normal: "Normal", ST: "ST-T changes", LVH: "Thick muscle" } },
  ],
  "On the treadmill": [
    { key: "MaxHR", name: "Highest heart rate", from: 60, to: 202, unit: "a minute" },
    { key: "Oldpeak", name: "ST depression", from: 0, to: 6, step: 0.1, unit: "mm" },
    { key: "ST_Slope", name: "ST slope", options: { Up: "Up", Flat: "Flat", Down: "Down" } },
    { key: "ExerciseAngina", name: "Chest pain", options: { N: "No", Y: "Yes" } },
  ],
};

const EXAMPLES = {
  start: { Age: 46, Sex: "M", ChestPainType: "NAP", RestingBP: 149, Cholesterol: 213, FastingBS: 0, RestingECG: "Normal", MaxHR: 146, Oldpeak: 1.5, ST_Slope: "Flat", ExerciseAngina: "N" },
  low: { Age: 37, Sex: "M", ChestPainType: "ASY", RestingBP: 122, Cholesterol: 225, FastingBS: 0, RestingECG: "Normal", MaxHR: 161, Oldpeak: 0, ST_Slope: "Up", ExerciseAngina: "N" },
  high: { Age: 66, Sex: "M", ChestPainType: "NAP", RestingBP: 164, Cholesterol: 294, FastingBS: 0, RestingECG: "LVH", MaxHR: 129, Oldpeak: 2, ST_Slope: "Down", ExerciseAngina: "Y" },
};

const CALM = matchMedia("(prefers-reduced-motion: reduce)");
const find = id => document.getElementById(id);
const whole = chance => Math.min(99, Math.max(1, Math.round(chance * 100)));   // nothing is ever 0% or 100% sure
const percent = chance => `${whole(chance)}%`;

function make(tag, className, parent, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  parent.append(element);
  return element;
}

// ------------------------------------------------------------ the patient as numbers

const patient = { ...EXAMPLES.start };
const average = Object.fromEntries(TRAINED.columns.map((column, i) => [column, TRAINED.mean[i]]));

/* Every option has its own column with a 0 or a 1, like in training. */
const rowOf = values => TRAINED.columns.map(column => {
  if (column in values) return Number(values[column]);
  const at = column.lastIndexOf("_");
  return Number(values[column.slice(0, at)] === column.slice(at + 1));
});

/* How far the answer is from where it would be if this one value were average. */
function pull(input, answer) {
  const answerIf = value => predict(rowOf({ ...patient, [input.key]: value }))[chosen];
  if (!input.options) return answer - answerIf(average[input.key]);
  const share = option => input.key === "FastingBS" ? (option === "1" ? average.FastingBS : 1 - average.FastingBS) : average[`${input.key}_${option}`];
  return answer - Object.keys(input.options).reduce((sum, option) => sum + share(option) * answerIf(option), 0);
}

// ------------------------------------------------------------ the inputs

const inputs = Object.values(GROUPS).flat();

for (const [title, members] of Object.entries(GROUPS)) {
  const group = make("div", "group", find("form"));
  make("h2", "", group, title);
  for (const input of members) {
    const box = make(input.options ? "fieldset" : "label", "input", group);
    make(input.options ? "legend" : "span", "name", box, input.name);
    if (input.options) {
      input.radios = Object.entries(input.options).map(([option, text]) => {
        const label = make("label", "", box);
        const radio = make("input", "", label);
        Object.assign(radio, { type: "radio", name: input.key, value: option });
        make("span", "", label, text);
        radio.onchange = () => { patient[input.key] = option; update(); };
        return radio;
      });
    } else {
      input.says = make("output", "", box);
      input.slider = make("input", "", box);
      Object.assign(input.slider, { type: "range", min: input.from, max: input.to, step: input.step ?? 1 });
      input.slider.oninput = () => { patient[input.key] = input.slider.valueAsNumber; update(); };
    }
    input.pull = make("div", "pull", box);
    make("i", "", input.pull);
    input.points = make("span", "", input.pull);
  }
}

/* Writes the patient's values into the form. */
function fill() {
  for (const { key, slider, radios } of inputs) {
    if (slider) slider.value = patient[key];
    else for (const radio of radios) radio.checked = radio.value === String(patient[key]);
  }
}

for (const name of ["low", "high"]) find(name).onclick = () => { Object.assign(patient, EXAMPLES[name]); fill(); update(); };

// ------------------------------------------------------------ the five answers

let chosen = "All four together";
const rows = Object.fromEntries(Object.keys(predict(rowOf(patient))).map(name => {
  const label = make("label", "", find("models"));
  const radio = make("input", "", label);
  Object.assign(radio, { type: "radio", name: "model", checked: name === chosen });
  radio.onchange = () => { chosen = name; update(); };
  make("span", "model", label, name);
  const dot = make("i", "", make("span", "track", label));
  return [name, { dot, says: make("output", "", label) }];
}));

const strip = new Strip(find("strip"));
let shown = 0, speaking;

function update() {
  const answers = predict(rowOf(patient));
  for (const [name, { dot, says }] of Object.entries(rows)) {
    dot.style.left = `${answers[name] * 100}%`;
    says.textContent = percent(answers[name]);
  }

  const all = Object.values(answers), least = Math.min(...all), most = Math.max(...all);
  const agree = (least >= 0.5) === (most >= 0.5) && most - least < 0.3;
  find("verdict").textContent = `They ${agree ? "agree" : "disagree"}: ${percent(least)} to ${percent(most)}.`;
  clearTimeout(speaking);
  speaking = setTimeout(() => { find("spoken").textContent = `${percent(answers[chosen])} chance of heart disease. ${find("verdict").textContent}`; }, 600);

  for (const input of inputs) {
    if (input.slider) {
      input.says.textContent = `${input.step ? patient[input.key].toFixed(1) : patient[input.key]} ${input.unit}`;
      input.slider.style.setProperty("--part", (patient[input.key] - input.from) / (input.to - input.from));
    }
    const points = Math.round(pull(input, answers[chosen]) * 100);
    input.pull.style.setProperty("--points", Math.min(42, Math.abs(points)));
    input.pull.className = `pull ${points > 0 ? "up" : points < 0 ? "down" : ""}`;
    input.points.textContent = points > 0 ? `+${points}` : points < 0 ? `−${-points}` : "0";
  }

  find("peak").textContent = `Peak exercise${innerWidth < 760 ? "" : `, ${patient.MaxHR} beats a minute`}`;
  strip.wanted = {
    rate: patient.MaxHR, sag: patient.Oldpeak / 10,          // 1 mm on the paper is 0.1 mV
    thick: Number(patient.RestingECG === "LVH"), changed: Number(patient.RestingECG === "ST"),
    up: Number(patient.ST_Slope === "Up"), down: Number(patient.ST_Slope === "Down"),
  };
  wanted = answers[chosen];
  if (CALM.matches) settle();
}

// on a phone the strip stays at the top, and shows the answer once the big number is out of sight
new IntersectionObserver(([number]) => find("now").classList.toggle("shown", !number.isIntersecting)).observe(find("number"));

// ------------------------------------------------------------ the test

function drawTest() {
  const all = TEST.sick + TEST.healthy;
  const right = name => all - TEST.mistakes[name].missed - TEST.mistakes[name].alarms;
  const names = Object.keys(TEST.mistakes), best = names.reduce((a, b) => right(b) > right(a) ? b : a);
  find("summary").textContent = `${best} was right most often. When the first four agree, their verdict holds for ${TEST.agreed.join(" of ")} patients. When they don't, asking all four together is a coin toss: right for ${TEST.split.join(" of ")}.`;
  find("sick").textContent = `Missed, of ${TEST.sick} sick`;
  find("healthy").textContent = `False alarms, of ${TEST.healthy} healthy`;

  // tally marks: four lines, and the fifth goes across
  const tally = count => {
    let path = "";
    for (let i = 0; i < count; i++) {
      const x = Math.floor(i / 5) * 30 + 3;
      path += i % 5 === 4 ? `M${x - 3} 17L${x + 20} 4` : `M${x + (i % 5) * 5.5} 1v19`;
    }
    return `<svg viewBox="0 0 ${Math.ceil(count / 5) * 30} 21" width="${Math.ceil(count / 5) * 30}" height="21" aria-hidden="true"><path d="${path}"/></svg>`;
  };
  for (const name of names) {
    const row = make("tr", name === best ? "best" : "", find("test").tBodies[0]);
    make("th", "", row, name).scope = "row";
    make("td", "", row, right(name));
    for (const kind of ["missed", "alarms"]) {
      const cell = make("td", kind, row, TEST.mistakes[name][kind]);
      cell.insertAdjacentHTML("beforeend", tally(TEST.mistakes[name][kind]));
    }
  }
}

// ------------------------------------------------------------ moving

let wanted = 0, last = performance.now();

function settle() {
  Object.assign(strip.now, strip.wanted);
  strip.still = true;
  strip.draw();
  write(wanted);
}

function write(chance) {
  find("number").textContent = whole(chance);
  find("now").textContent = percent(chance);
}

function frame(time) {
  const seconds = Math.min(0.05, Math.max(0, time - last) / 1000);
  last = time;
  shown += (wanted - shown) * (1 - Math.exp(-seconds / 0.1));
  write(shown);
  if (strip.canvas.getBoundingClientRect().bottom > 0) strip.step(seconds);
  requestAnimationFrame(frame);
}

fill();
drawTest();
update();
if (!CALM.matches) requestAnimationFrame(frame);
