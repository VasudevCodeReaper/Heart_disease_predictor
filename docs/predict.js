/* The five trained models, working in the browser. Their numbers are in trained.js. */

const sigmoid = x => 1 / (1 + Math.exp(-x));
const weighted = (weights, values, start) => weights.reduce((sum, weight, i) => sum + weight * values[i], start);
const scaled = row => row.map((value, i) => (value - TRAINED.mean[i]) / TRAINED.scale[i]);

/* Every tree votes, the answer is the average vote. */
function forest(row) {
  const values = row.map(Math.fround), { limits, trees } = TRAINED.forest;
  let votes = 0;
  for (let node of trees) {
    while (Array.isArray(node)) node = values[node[0]] <= limits[node[0]][node[1]] ? node[2] : node[3];
    votes += node;
  }
  return votes / trees.length;
}

/* Every tree corrects the ones before, the answer is their sum. */
function xgboost(model, row) {
  const values = row.map(Math.fround);
  let sum = Math.log(model.start / (1 - model.start));
  for (let node of model.trees) {
    while (Array.isArray(node)) node = values[node[0]] < Math.fround(node[1]) ? node[2] : node[3];
    sum += node;
  }
  return sigmoid(sum);
}

/* Compares with the patients next to the border: the closer, the more they count. */
const border = TRAINED.svm.patients.map(scaled);
function svm(row) {
  const { weights, start, gamma, a, b } = TRAINED.svm;
  let side = start;
  for (let i = 0; i < border.length; i++) {
    let distance = 0;
    for (let k = 0; k < row.length; k++) distance += (row[k] - border[i][k]) ** 2;
    side += weights[i] * Math.exp(-gamma * distance);
  }
  return sigmoid(-a * side + b);
}

/* The chance of heart disease by every model, for one row of 20 plain numbers. */
function predict(row) {
  const values = scaled(row);
  const logistic = sigmoid(weighted(TRAINED.logistic.weights, values, TRAINED.logistic.start));
  const trees = forest(values), near = svm(values);
  const inside = [logistic, trees, near, xgboost(TRAINED.stack.xgboost, values)];
  return {
    "Logistic regression": logistic,
    "Random forest": trees,
    "SVM": near,
    "XGBoost": xgboost(TRAINED.xgboost, row),
    "All four together": sigmoid(weighted(TRAINED.stack.weights, inside, TRAINED.stack.start)),
  };
}
