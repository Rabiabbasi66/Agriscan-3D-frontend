"""
AgriScan 3D — Hugging Face ZeroGPU inference adapter.

Dedicated inference Space for the existing AgriScan 3D trained YOLOv8
classifier (PlantVillage, 38 crop-disease classes).

Scope (intentionally minimal):
  image upload → PIL → existing DiseasePredictor inference → structured result
  (+ real top-5 class probabilities from the classifier output).

No MongoDB. No authentication. No S3. No FastAPI backend requirement.
The FastAPI backend (app/main.py, routers, database) remains untouched and
separate; its own prediction route keeps using the original module.
"""

from __future__ import annotations

import json
import logging
import os
import time

# Safe checkpoint loading: torch.load(weights_only=True) allow-list.
os.environ.setdefault("ULTRALYTICS_SAFE_LOAD", "1")

# `spaces` exists only on Hugging Face Spaces (ZeroGPU). Guarded so app.py also
# runs locally without ZeroGPU; the GPU decorator then behaves as a no-op.
try:
    import spaces  # noqa: F401  (import must precede torch/ultralytics on ZeroGPU)
    _HF_SPACES = True
except ImportError:
    spaces = None
    _HF_SPACES = False

import gradio as gr
import torch
from PIL import Image, ImageOps

from disease_predictor import DiseasePredictor  # compact copy; names come from the checkpoint

# Single global model instance — loaded once at Space startup, reused for every
# request. ZeroGPU attaches/detaches the GPU inside the @spaces.GPU call, so the
# model object must NOT be moved to CUDA at import time.
predictor = DiseasePredictor()

logger = logging.getLogger(__name__)

# Same limits as the backend: 10 MB upload and a 25 MP decode guard.
# The model input is small, so extra pixels only cost decode memory.
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 25_000_000
Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS
# Same default as the backend: below this confidence the result abstains.
CONFIDENCE_THRESHOLD = float(os.getenv("YOLO_CONFIDENCE_THRESHOLD", "0.40"))
# Longest edge passed to the model (same bound as the backend preprocessing).
MAX_INFERENCE_EDGE = 512

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"


def _gpu_decorator():
    """@spaces.GPU when running on Spaces; transparent no-op locally."""
    return spaces.GPU if _HF_SPACES else (lambda fn: fn)


@_gpu_decorator()  # actual YOLO inference executes here (no-op off Spaces)
def _yolo_infer(image):
    """Run the existing classifier (CPU here, ZeroGPU GPU on Spaces)."""
    predictor.model.to(DEVICE)  # ZeroGPU: inside GPU context; CPU no-op locally
    # Trained on 224 px inputs; same classifier call as the backend predictor
    # (validated against the pinned ultralytics 8.4.254).
    results = predictor.model(image, imgsz=224, verbose=False)
    probs = results[0].probs
    return int(probs.top1), float(probs.top1conf.item()), probs.data


def predict(image_path):
    """Gradio handler: uploaded image file path → structured prediction."""
    if not image_path:
        raise gr.Error("Please upload an image first.")

    # Enforce the upload limit on the original file BEFORE Pillow decodes it.
    try:
        upload_size = os.path.getsize(image_path)
    except OSError:
        raise gr.Error("Invalid image: cannot read the uploaded file.") from None
    if upload_size > MAX_UPLOAD_BYTES:
        raise gr.Error("Image is too large. Maximum size is 10 MB.")

    # Match backend preprocessing: check the header size before decode, apply
    # EXIF orientation, convert to RGB, and bound the decoded size.
    try:
        with Image.open(image_path) as source:
            width, height = source.size
            if width * height > MAX_IMAGE_PIXELS:
                raise gr.Error("Image is too large. Use an image below 25 megapixels.")
            image = ImageOps.exif_transpose(source).convert("RGB")
    except gr.Error:
        raise
    except Image.DecompressionBombError as exc:
        raise gr.Error("Image is too large. Use an image below 25 megapixels.") from exc
    except Exception:
        raise gr.Error("Invalid image: cannot decode the uploaded file.") from None
    if max(image.size) > MAX_INFERENCE_EDGE:
        image.thumbnail((MAX_INFERENCE_EDGE, MAX_INFERENCE_EDGE), Image.BILINEAR)

    start = time.perf_counter()
    try:
        top_idx, top_conf, probs_data = _yolo_infer(image)
    except Exception:
        # Log details server-side; never return raw exception text publicly.
        logger.exception("Inference failed")
        raise gr.Error("Inference failed. Please try again later.") from None
    inference_time_ms = round((time.perf_counter() - start) * 1000, 2)

    result = _build_result(top_idx, top_conf)
    top5 = _build_top5(probs_data)
    result["top_k"] = top5

    # Same envelope as the backend /api/v1/predict contract; the Space performs
    # no persistence by design (no MongoDB here).
    envelope = {
        "success": True,
        "data": result,
        "inference_time_ms": inference_time_ms,
        "saved_to_db": False,
        "prediction_id": None,
    }
    return envelope, json.dumps(envelope, indent=2), top5


def _build_result(top_idx: int, top_conf: float) -> dict:
    """Backend result fields, built from REAL classifier output only.

    Uses the backend's threshold and abstention semantics: below the threshold
    the result carries detected=False and no disease label.
    """
    class_name = predictor.class_names[top_idx]
    crop, disease = predictor._parse_disease_name(class_name)
    detected = top_conf >= CONFIDENCE_THRESHOLD
    if not detected:
        crop, disease = "unknown", "No confident detection"
    if detected and top_conf >= 0.80:
        confidence_level = "high"
    elif detected:
        confidence_level = "medium"
    else:
        confidence_level = "low"
    return {
        "detected": detected,
        "disease": disease,
        "crop": crop,
        "confidence": round(top_conf * 100, 2),
        "is_healthy": detected and "healthy" in disease.lower(),
        "class_name": class_name,
        "class_index": int(top_idx),
        "confidence_threshold": round(CONFIDENCE_THRESHOLD * 100, 2),
        "confidence_level": confidence_level,
        "user_tip": (
            None if detected else
            "Confidence is low — try a closer, well-lit photo of a single leaf."
        ),
    }


def _build_top5(probs_data) -> list:
    """Top-5 from the model's actual probability tensor — never invented."""
    k = min(5, len(predictor.class_names))
    top = torch.topk(probs_data, k)
    return [
        {
            "class_name": predictor.class_names[i],
            "confidence": round(float(c) * 100, 2),
        }
        for c, i in zip(top.values.tolist(), top.indices.tolist())
    ]


def build_ui():
    with gr.Blocks(title="AgriScan 3D") as demo:
        gr.Markdown(
            "## 🌱 AgriScan 3D — Crop Disease Classifier\n"
            "Upload a leaf image to classify crop disease with the trained "
            "YOLOv8 model (38 PlantVillage classes). Results below the 40% "
            "confidence threshold abstain instead of naming a disease.\n\n"
            "This Space runs a single-view classifier pass. The FastAPI "
            "backend adds plant-domain rejection, a blur check, TTA and "
            "multi-crop scoring."
        )
        with gr.Row():
            image_in = gr.Image(type="filepath", label="Leaf image")
            with gr.Column():
                result_json = gr.JSON(label="Prediction (structured result)")
                top5_tbl = gr.Dataframe(
                    headers=["class_name", "confidence"],
                    datatype=["str", "number"],
                    label="Top-5 classes (real classifier probabilities)",
                    interactive=False,
                )
        btn = gr.Button("Predict", variant="primary")
        raw = gr.Textbox(label="Raw JSON", lines=6, max_lines=12, interactive=False)

        btn.click(fn=predict, inputs=image_in, outputs=[result_json, raw, top5_tbl])
        image_in.upload(fn=predict, inputs=image_in, outputs=[result_json, raw, top5_tbl])
    return demo


if __name__ == "__main__":
    demo = build_ui()
    demo.launch(server_name="0.0.0.0", server_port=7860, show_error=False)
