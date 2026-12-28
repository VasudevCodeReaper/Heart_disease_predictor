"""
Writes the five trained models into docs/trained.js, so that the website can run them in the browser.

python export.py
"""
import json
from pathlib import Path

from app import models, scaler


def xgboost_trees(model):
    """A leaf becomes a number, a split becomes [column, limit, if smaller, if not]."""
    learner = json.loads(model.get_booster().save_raw("json"))["learner"]

    def nested(tree, i=0):
        left, right = tree["left_children"][i], tree["right_children"][i]
        if left == -1:
            return tree["split_conditions"][i]
        return [tree["split_indices"][i], tree["split_conditions"][i], nested(tree, left), nested(tree, right)]

    return {
        "start": float(learner["learner_model_param"]["base_score"].strip("[]")),
        "trees": [nested(tree) for tree in learner["gradient_booster"]["model"]["trees"]],
    }


def forest_trees(model):
    """
    The forest is big, so every limit is stored once and the trees point to it.
    A leaf becomes the share of sick patients in it, a split becomes [column, limit, if not bigger, if bigger].
    """
    limits = [sorted({
        float(limit) for one in model.estimators_
        for limit in one.tree_.threshold[one.tree_.feature == column]
    }) for column in range(model.n_features_in_)]
    places = [{limit: i for i, limit in enumerate(column)} for column in limits]

    def nested(tree, i=0):
        if tree.children_left[i] == -1:
            share = float(tree.value[i][0][1] / tree.value[i][0].sum())
            return int(share) if share in (0, 1) else round(share, 6)
        column = int(tree.feature[i])
        return [column, places[column][float(tree.threshold[i])], nested(tree, tree.children_left[i]), nested(tree, tree.children_right[i])]

    return {"limits": limits, "trees": [nested(one.tree_) for one in model.estimators_]}


def export():
    stack, svm = models["All four together"], models["SVM"]
    return {
        "columns": list(scaler.feature_names_in_),
        "mean": scaler.mean_.tolist(),
        "scale": scaler.scale_.tolist(),
        "logistic": {"weights": models["Logistic regression"].coef_[0].tolist(), "start": float(models["Logistic regression"].intercept_[0])},
        "forest": forest_trees(models["Random forest"]),
        "svm": {
            "gamma": float(svm._gamma), "start": float(svm.intercept_[0]),
            "weights": svm.dual_coef_[0].tolist(),
            # the patients next to the border, in plain numbers because those are shorter
            "patients": scaler.inverse_transform(svm.support_vectors_).round(4).tolist(),
            "a": float(svm.probA_[0]), "b": float(svm.probB_[0]),
        },
        "xgboost": xgboost_trees(models["XGBoost"]),
        # the stack has the same models inside, except for an XGBoost of its own
        "stack": {
            "xgboost": xgboost_trees(stack.named_estimators_["xgb"]),
            "weights": stack.final_estimator_.coef_[0].tolist(), "start": float(stack.final_estimator_.intercept_[0]),
        },
    }


if __name__ == "__main__":
    text = "// Made by export.py from the models folder. Do not edit.\nconst TRAINED = " + json.dumps(export(), separators=(",", ":")) + ";\n"
    (Path(__file__).parent/"docs"/"trained.js").write_text(text)
    print(f"{len(text)//1024} KB")
