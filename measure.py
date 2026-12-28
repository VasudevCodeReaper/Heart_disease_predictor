"""
Checks the five models on patients they have never seen, and saves the result for the website in docs/test.js.

python measure.py heart.csv

The data is the "Heart Failure Prediction Dataset" from Kaggle: 918 patients of five heart clinics,
734 of them were used for training.
"""
import json
import sys
from pathlib import Path

import pandas as pd
from sklearn.model_selection import train_test_split

from app import CHOICES, chances, scaler

data = pd.read_csv(sys.argv[1])
sick = data.pop("HeartDisease")

# a zero means "not measured" in these two, the training used the middle value instead
for name in ("RestingBP", "Cholesterol"):
    measured = data[name][data[name] != 0]
    data[name] = data[name].replace(0, measured.median())

patients = pd.get_dummies(data, columns=list(CHOICES), dtype=float)[scaler.feature_names_in_]

# the same split as in training, so these 184 are new to the models
_, new, _, truth = train_test_split(patients, sick, test_size=0.2, random_state=42)
print(f"{len(new)} new patients, {truth.sum()} of them sick")

answers = chances(new)
mistakes = {}
for name, chance in answers.items():
    said = chance >= 0.5
    missed, alarms = int((truth.eq(1) & ~said).sum()), int((truth.eq(0) & said).sum())
    mistakes[name] = {"missed": missed, "alarms": alarms}
    print(f"{name:20} right for {len(new) - missed - alarms}, sick patients missed {missed}, false alarms {alarms}")

# how often do the first four give the same verdict, and what is it worth?
verdicts = pd.DataFrame(answers, index=new.index) >= 0.5
together = verdicts.pop("All four together")
agreed = verdicts.nunique(axis=1) == 1
right = together == truth.eq(1)
verdict = {name: [int(right[group].sum()), int(group.sum())] for name, group in {"agreed": agreed, "split": ~agreed}.items()}
print("all four together: right for {} of {} when the four agreed, {} of {} when they didn't".format(*verdict["agreed"], *verdict["split"]))

result = {"sick": int(truth.sum()), "healthy": int((truth == 0).sum()), "mistakes": mistakes, **verdict}
text = "// Made by measure.py: how the five models did on 184 patients they had never seen. Do not edit.\n"
text += f"const TEST = {json.dumps(result)};\n"
Path(__file__).with_name("docs").joinpath("test.js").write_text(text)
