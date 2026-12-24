# app/services/disease_predictor.py
from ultralytics import YOLO
from PIL import Image
import io
import os

class DiseasePredictor:
    def __init__(self, model_path="models/best.pt"):
        if not os.path.exists(model_path):
            raise FileNotFoundError(f"Model not found at {model_path}")
        self.model = YOLO(model_path)

        # Class names must come from the checkpoint. A hand-written list can
        # drift from the weights and silently mislabel classes.
        names = getattr(self.model, "names", None) or {}
        if not names:
            raise RuntimeError("Checkpoint contains no class names")
        self.class_names = [names[i] for i in range(len(names))]

    def predict(self, image_bytes):
        image = Image.open(io.BytesIO(image_bytes))
        results = self.model(image)
        probs = results[0].probs
        top_idx = probs.top1
        confidence = probs.top1conf.item()
        disease_name = self.class_names[top_idx]

        crop, disease = self._parse_disease_name(disease_name)

        # Phase 6: expose the real top-1 class index from the classifier.
        # This is genuine model output (no synthetic severity/GPS/yield).
        return {
            "disease": disease,
            "crop": crop,
            "confidence": round(confidence * 100, 2),
            "is_healthy": "healthy" in disease.lower(),
            "class_name": disease_name,
            "class_index": int(top_idx),
        }

    def _parse_disease_name(self, full_name):
        parts = full_name.split('___')
        if len(parts) == 2:
            return parts[0].replace('_', ' '), parts[1].replace('_', ' ')
        return "Unknown", full_name.replace('_', ' ')

predictor = DiseasePredictor()
