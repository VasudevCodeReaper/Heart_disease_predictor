import json
import random
import re
import shutil
import subprocess
from pathlib import Path

import pandas as pd
import pytest

from app import CHOICES, app, as_row, chances
from export import export

DOCS = Path(__file__).parent.parent/"docs"
PATIENT = {
    "Age": 46, "Sex": "M", "ChestPainType": "NAP", "RestingBP": 149, "Cholesterol": 213, "FastingBS": 0,
    "RestingECG": "Normal", "MaxHR": 146, "ExerciseAngina": "N", "Oldpeak": 1.5, "ST_Slope": "Flat",
}


@pytest.fixture
def client():
    return app.test_client()


def answers(**changes):
    return {name: chance[0] for name, chance in chances(as_row({**PATIENT, **changes})).items()}


def test_five_models_answer(client):
    answer = client.post("/predict", json=PATIENT)
    assert answer.status_code == 200
    assert answer.get_json() == pytest.approx({
        "Logistic regression": 0.5733, "Random forest": 0.7050, "SVM": 0.8442, "XGBoost": 0.4028, "All four together": 0.6074,
    }, abs=0.0002)


def test_low_and_high_risk():
    low = answers(Age=37, ChestPainType="ATA", RestingBP=120, MaxHR=175, Oldpeak=0, ST_Slope="Up")
    high = answers(Age=66, ChestPainType="ASY", RestingECG="LVH", MaxHR=110, Oldpeak=3, ExerciseAngina="Y")
    assert max(low.values()) < 0.1 and min(high.values()) > 0.9


def test_every_input_counts():
    before = answers()
    for change in ({"Age": 70}, {"Sex": "F"}, {"ChestPainType": "ASY"}, {"RestingBP": 110}, {"Cholesterol": 320}, {"FastingBS": 1},
                   {"RestingECG": "LVH"}, {"MaxHR": 100}, {"ExerciseAngina": "Y"}, {"Oldpeak": 3}, {"ST_Slope": "Up"}):
        assert all(chance != before[name] for name, chance in answers(**change).items()), change


def test_the_page_has_these_models():
    trained = json.loads((DOCS/"trained.js").read_text().split("const TRAINED = ")[1].rstrip(";\n"))
    assert trained == export(), "run python export.py"


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node.js")
def test_the_browser_gives_the_same_answers():
    pick = random.Random(1)
    patients = pd.concat([as_row({
        "Age": pick.randint(28, 77), "RestingBP": pick.randint(80, 200), "Cholesterol": pick.randint(100, 450), "FastingBS": pick.randint(0, 1),
        "MaxHR": pick.randint(60, 202), "Oldpeak": pick.randint(0, 60) / 10, **{name: pick.choice(options) for name, options in CHOICES.items()},
    }) for _ in range(300)])
    code = "".join((DOCS/name).read_text() for name in ("trained.js", "predict.js"))
    code += f"console.log(JSON.stringify({json.dumps(patients.to_numpy().tolist())}.map(predict)))"
    browser = pd.DataFrame(json.loads(subprocess.run(["node", "-"], input=code, capture_output=True, text=True, check=True).stdout))
    for name, chance in chances(patients).items():
        # scikit-learn stops half a percent early when it works out the chance of an SVM
        assert abs(browser[name].to_numpy() - chance).max() < 0.006, name


def test_wrong_input_is_refused(client):
    for wrong in ({"Age": -1}, {"MaxHR": "nan"}, {"Oldpeak": None}, {"Sex": "X"}):
        assert client.post("/predict", json={**PATIENT, **wrong}).status_code == 400
    missing = client.post("/predict", json={"Age": 46})
    assert missing.status_code == 400 and "RestingBP is missing" in missing.get_json()["error"]
    assert client.post("/predict", data="hello").status_code == 400


def test_the_page_has_all_its_files(client):
    page = client.get("/").get_data(as_text=True)
    style = (DOCS/"style.css").read_text()
    files = re.findall(r'(?:src|href)="([\w./-]+\.\w+)"', page) + re.findall(r"url\(([\w./-]+)\)", style)
    assert len(files) == 9
    for name in files:
        assert client.get(f"/{name}").status_code == 200, name
