# Five models, one heart

Five trained models look at the same patient, and an ECG shows what they see. **[Try it in your browser](https://vasudevcodereaper.github.io/Heart_disease_predictor/)**

<a href="https://vasudevcodereaper.github.io/Heart_disease_predictor/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/VasudevCodeReaper/Heart_disease_predictor/main/docs/img/page.png">
    <img src="docs/img/film.webp" alt="Five models give their chance of heart disease while the patient's values change, and the ECG strip follows">
  </picture>
</a>

Drag a value and all five answer at once. The ECG is drawn from the same values and to scale: 1.5 mm of ST depression is 1.5 mm on the paper.

## How good are they?

Checked on 184 patients they had never seen, 107 of them sick:

| | Right | Sick patients missed | False alarms |
|---|---|---|---|
| **XGBoost** | **88.0%** | 13 | 9 |
| SVM | 86.4% | 15 | 10 |
| All four together (stacking) | 86.4% | 15 | 10 |
| Logistic regression | 85.9% | 17 | 9 |
| Random forest | 85.3% | 16 | 11 |

The best hint is whether they agree. When the first four do, their verdict is right for 149 of 165 patients. When they don't, it's a coin toss: 10 of 19.

**A student project, not a medical device.** The models learned from patients of heart clinics, and more than half of those were sick. For everyone else the percentages are too high.

## How it works

- **The models** come from scikit-learn and XGBoost, trained on 734 patients of the [Heart Failure Prediction dataset](https://www.kaggle.com/datasets/fedesoriano/heart-failure-prediction).
- **The page** runs all five in plain JavaScript. `export.py` writes the trees and weights to `docs/trained.js`, and a test checks that the browser and Python give the same answers.
- **The API** in `app.py` answers the same question for other programs.

## Run it

Open `docs/index.html`, that's all. For the API:

```bash
pip install -r requirements.txt
```

```bash
python app.py
```

```bash
curl -X POST http://127.0.0.1:5000/predict -H "Content-Type: application/json" -d '{"Age": 46, "Sex": "M", "ChestPainType": "NAP", "RestingBP": 149, "Cholesterol": 213, "FastingBS": 0, "RestingECG": "Normal", "MaxHR": 146, "ExerciseAngina": "N", "Oldpeak": 1.5, "ST_Slope": "Flat"}'
```

`python -m pytest` runs the tests, and `python measure.py heart.csv` repeats the check above.

MIT licence, made by [Vasudev Varshney](https://vasudevcodereaper.github.io).
