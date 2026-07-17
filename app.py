from flask import Flask, render_template, request
import pandas as pd
import pickle
import os

app = Flask(__name__)

# -----------------------------
# Load Models
# -----------------------------
MODEL_PATH = "models"

with open(os.path.join(MODEL_PATH, "lr.pkl"), "rb") as f:
    lr = pickle.load(f)

with open(os.path.join(MODEL_PATH, "rf.pkl"), "rb") as f:
    rf = pickle.load(f)

with open(os.path.join(MODEL_PATH, "svm.pkl"), "rb") as f:
    svm = pickle.load(f)

with open(os.path.join(MODEL_PATH, "xgb.pkl"), "rb") as f:
    xgb = pickle.load(f)

with open(os.path.join(MODEL_PATH, "stack.pkl"), "rb") as f:
    stack = pickle.load(f)

with open(os.path.join(MODEL_PATH, "scaler_heart.pkl"), "rb") as f:
    scaler = pickle.load(f)

models = {
    "Logistic Regression": lr,
    "Random Forest": rf,
    "SVM": svm,
    "XGBoost": xgb,
    "Stacking": stack
}

# --------------------------------------------------
# EXACT FEATURE ORDER USED DURING TRAINING
# --------------------------------------------------

FEATURES = [
    'Age',
    'RestingBP',
    'Cholesterol',
    'FastingBS',
    'MaxHR',
    'Oldpeak',

    'Sex_F',
    'Sex_M',

    'ChestPainType_ASY',
    'ChestPainType_ATA',
    'ChestPainType_NAP',
    'ChestPainType_TA',

    'RestingECG_LVH',
    'RestingECG_Normal',
    'RestingECG_ST',

    'ExerciseAngina_N',
    'ExerciseAngina_Y',

    'ST_Slope_Down',
    'ST_Slope_Flat',
    'ST_Slope_Up'
]


def preprocess(form):

    data = dict.fromkeys(FEATURES, 0)

    # Numerical
    data["Age"] = float(form["Age"])
    data["RestingBP"] = float(form["RestingBP"])
    data["Cholesterol"] = float(form["Cholesterol"])
    data["FastingBS"] = int(form["FastingBS"])
    data["MaxHR"] = float(form["MaxHR"])
    data["Oldpeak"] = float(form["Oldpeak"])

    # Sex
    data[f"Sex_{form['Sex']}"] = 1

    # Chest Pain
    data[f"ChestPainType_{form['ChestPainType']}"] = 1

    # ECG
    data[f"RestingECG_{form['RestingECG']}"] = 1

    # Exercise Angina
    data[f"ExerciseAngina_{form['ExerciseAngina']}"] = 1

    # ST Slope
    data[f"ST_Slope_{form['ST_Slope']}"] = 1

    return pd.DataFrame([data])


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/predict", methods=["POST"])
def predict():

    selected_model = request.form["model"]

    model = models[selected_model]

    X = preprocess(request.form)

    # Models trained on scaled data
    if selected_model in [
        "Logistic Regression",
        "Random Forest",
        "SVM",
        "Stacking"
    ]:
        X_input = scaler.transform(X)
    else:
        X_input = X

    pred = model.predict(X_input)[0]

    probability = None

    if hasattr(model, "predict_proba"):
        probability = round(
            model.predict_proba(X_input)[0][1] * 100,
            2
        )

    if pred == 1:
        result = "❤️ Heart Disease Detected"
    else:
        result = "💚 No Heart Disease Detected"

    return render_template(
        "index.html",
        prediction=result,
        probability=probability,
        selected_model=selected_model
    )


if __name__ == "__main__":
    app.run(debug=True)