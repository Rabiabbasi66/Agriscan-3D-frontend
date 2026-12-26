# AgriScan 3D — Real-World Field Testing Plan

Status: **plan only — no field results exist yet.**

Field Accuracy must stay **"Not measured"** until this protocol is completed and
its results are recorded. Validation-split accuracy is not field accuracy.
Model confidence is not accuracy. Sample predictions do not prove accuracy.

## 1. Goal

Measure how the current 38-class PlantVillage classifier performs on real,
in-field leaf photos, and state one honest field-accuracy figure with its
uncertainty range.

## 2. What is evaluated

- Deployed checkpoint `models/best.pt` (SHA-256
  `6acda9f6a9f64068e3703bfea83362c5edc5b2c19ce990950446fdfec135b759`).
- The complete `/api/v1/predict` pipeline: preprocessing, blur floor, plant-domain
  gate, TTA, multi-crop scoring, confidence threshold (0.40) and abstention.

Do not retrain or replace the model during evaluation. If a new model is
trained later, repeat this entire protocol on a new locked test set.

## 3. Test data

### 3.1 Source and minimum size

- Field photos only, captured by phone or field camera, not PlantVillage images.
- Pilot: at least **380 photos** (at least 10 per class).
- Full evaluation: at least **1,140 photos** (at least 30 per class for all
  38 classes).
- Include healthy plants and diseased plants. Include all 38 supported classes
  where physically available; record any class that could not be collected.
- At least 3 farms or locations, 2 growing seasons or distinct times of year,
  and different times of day.
- Include a separate non-plant set of at least 100 photos (people, soil, sky,
  machinery, hands, packaged goods) to measure rejection.

### 3.2 Ground truth

- A qualified agronomist or plant pathologist labels every image, or confirms
  the field diagnosis (crop and disease class). One primary label per leaf.
- Label without seeing the model prediction.
- A second expert independently reviews at least 20% of images. Report
  agreement (percent or Cohen's kappa). Disagreements go to a third review
  and the resolved label is final.
- Record metadata per image: date, location (or anonymized site ID), crop,
  plant part, lighting, camera, distance, and whether the photo is a close-up
  or a wide shot. Store labels in a locked file outside the training folders.

### 3.3 Leakage control

- Field test images are never copied into `plantvillage_dataset/` or used for
  training, threshold tuning, or centroid building before evaluation.
- If field images are later used for training, keep a locked test set that is
  never trained on, and re-run this protocol.

## 4. Procedure

1. Freeze the model and its SHA-256 digest.
2. Capture and label the test images. Do not edit the model or thresholds.
3. Run every image through `/api/v1/predict` with the production configuration.
4. Record for each image: the full API response or error, the predicted class
   (or abstention), the confidence, the latency, and the ground-truth label.
5. Run the non-plant set through the same endpoint and record acceptance or
   rejection.
6. Compute the metrics below. Report the test conditions with the numbers.

## 5. Metrics and definitions

- **Top-1 accuracy** = correct non-abstained predictions / all evaluated leaf
  images. Report a 95% Wilson score confidence interval. Also report a
  sensitivity check that treats every abstention as a wrong prediction.
- **Abstention rate** = images with `detected: false` / all leaf images.
- **Coverage** = 1 − abstention rate.
- **Selective accuracy** = correct predictions / non-abstained predictions.
  Report it with the coverage, never alone.
- **Macro-average recall** = mean of per-class recall over the 38 classes.
- **Per-class recall** for every class, plus the confusion matrix.
- **Healthy specificity** = healthy ground-truth images correctly reported as
  healthy / all healthy ground-truth images.
- **Non-plant rejection rate** = non-plant images rejected by the API / all
  non-plant images. Also report how many were rejected as "blurry" versus
  "not a plant leaf".
- **Latency** = API `inference_time_ms` (median and 95th percentile) on the
  recorded hardware.
- **Expert agreement** = agreement between the two reviewers on the reviewed
  subset.

Confidence is reported as confidence. It is never named accuracy.

## 6. Measurable acceptance criteria

The field evaluation counts as **complete** only when all of these hold:

| Criterion | Threshold |
| --- | --- |
| Labeled leaf images | ≥ 380 (pilot) / ≥ 1,140 (full) |
| Images per class | ≥ 10 (pilot) / ≥ 30 (full), or class marked "not collected" |
| Independent expert review | ≥ 20% of images |
| Non-plant test set | ≥ 100 images |
| All images run through the deployed endpoint | 100% |

A field accuracy figure may be displayed in the app only when the evaluation
is complete and these release criteria are met:

| Criterion | Release threshold |
| --- | --- |
| Selective top-1 accuracy (non-abstained) | ≥ 85% with 95% CI lower bound ≥ 80% |
| Coverage at threshold 0.40 | ≥ 70% |
| Macro-average recall | ≥ 75% |
| Healthy specificity | ≥ 90% |
| Minimum per-class recall | ≥ 60% for every class or the failing class is marked unsupported in the UI |
| Non-plant rejection rate | ≥ 95% |

If any criterion fails, do not publish a field accuracy figure in the app.
Keep Field Accuracy as "Not measured", list the failing classes, and state the
limitation.

## 7. Reporting template

Record the following in a versioned report:

1. Date, model digest, app version, API endpoint.
2. Data collection summary: sites, seasons, devices, image counts per class.
3. Annotation method, reviewer agreement, and exclusions (with reasons).
4. Metrics from Section 5 with confidence intervals.
5. Per-class table and confusion matrix.
6. Non-plant rejection results.
7. Whether each acceptance criterion passed.
8. Known limitations: classes not collected, device bias, lighting bias,
   single-leaf scope, and that the model is a classifier (no localization).
9. Final wording shown in the app: either "Field Accuracy: Not measured" or
   the measured value with its range and test-set conditions.

## 8. Out of scope

- Severity, yield loss, GPS, or treatment recommendations. The model predicts
  a class only.
- Bounding boxes or lesion localization. The checkpoint is a classifier.
- Claims that a validation split, a demo photo, or a screenshot proves field
  accuracy.
