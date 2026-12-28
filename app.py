"""
Shows the page in docs/ and answers the same question as an API.

python app.py, then open http://127.0.0.1:5000
"""
import pickle
from pathlib import Path

import pandas as pd
from flask import Flask, jsonify, request

HERE = Path(__file__).parent

NUMBERS = {
    "Age": (18, 120), "RestingBP": (50, 250), "Cholesterol": (50, 700),
    "FastingBS": (0, 1), "MaxHR": (40, 250), "Oldpeak": (-3, 10),
}
CHOICES = {
    "Sex": ["F", "M"],
    "ChestPainType": ["ASY", "ATA", "NAP", "TA"],
    "RestingECG": ["LVH", "Normal", "ST"],
    "ExerciseAngina": ["N", "Y"],
    "ST_Slope": ["Down", "Flat", "Up"],
}

app = Flask(__name__, static_folder="docs", static_url_path="")


def load(name):
    return pickle.loads((HERE/"models"/f"{name}.pkl").read_bytes())


scaler = load("scaler_heart")
models = {
    "Logistic regression": load("lr"),
    "Random forest": load("rf"),
    "SVM": load("svm"),
    "XGBoost": load("xgb"),
    "All four together": load("stack"),
}


def as_row(patient):
    """Turns one patient into the 20 numbers the models were trained on. Every option has its own column."""
    row = {}
    for name, (low, high) in NUMBERS.items():
        row[name] = float(patient[name])
        if not low <= row[name] <= high:
            raise ValueError(f"{name} must be between {low} and {high}")
    for name, options in CHOICES.items():
        if patient[name] not in options:
            raise ValueError(f"{name} must be one of: {', '.join(options)}")
        for option in options:
            row[f"{name}_{option}"] = int(patient[name] == option)
    return pd.DataFrame([row])[scaler.feature_names_in_]


def chances(rows):
    """The chance of heart disease for every row, by every model."""
    scaled = scaler.transform(rows)
    # XGBoost learned from the plain numbers, the others from scaled ones
    return {name: model.predict_proba(rows if name == "XGBoost" else scaled)[:, 1] for name, model in models.items()}


@app.get("/")
def page():
    return app.send_static_file("index.html")


@app.post("/predict")
def predict():
    patient = request.get_json(silent=True)
    if not isinstance(patient, dict):
        return jsonify(error="send the patient as JSON"), 400
    try:
        answers = chances(as_row(patient))
    except KeyError as missing:
        return jsonify(error=f"{missing.args[0]} is missing"), 400
    except (TypeError, ValueError) as wrong:
        return jsonify(error=str(wrong)), 400
    return jsonify({name: round(float(chance[0]), 4) for name, chance in answers.items()})


if __name__ == "__main__":
    app.run()
