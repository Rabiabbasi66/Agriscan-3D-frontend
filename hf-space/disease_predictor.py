# Compact inference helper for the Hugging Face Space (app.py).
# The Space imports DiseasePredictor and creates one instance itself; this
# module must not create a second model instance at import time.
from ultralytics import YOLO
import os


class DiseasePredictor:
    def __init__(self, model_path="models/best.pt"):
        if not os.path.exists(model_path):
            raise FileNotFoundError(f"Model not found at {model_path}")
        self.model = YOLO(model_path)

        # Class names must come from the checkpoint. A hand-written list can
        # drift from the weights and silently mislabel classes. Sort numeric
        # keys so the order matches the backend predictor.
        names = getattr(self.model, "names", None) or {}
        if not names:
            raise RuntimeError("Checkpoint contains no class names")
        if isinstance(names, dict):
            self.class_names = [str(names[k]) for k in sorted(names, key=int)]
        else:
            self.class_names = [str(name) for name in names]

    def _parse_disease_name(self, full_name):
        parts = full_name.split('___')
        if len(parts) == 2:
            return parts[0].replace('_', ' '), parts[1].replace('_', ' ')
        return "Unknown", full_name.replace('_', ' ')
