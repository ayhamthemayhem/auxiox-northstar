# Bundled models

- `yamnet.tflite` — Google's YAMNet audio event classifier
  (521 AudioSet classes), TFLite "classification" variant.
  Source: https://www.kaggle.com/models/google/yamnet (tfLite/classification-tflite, v1).
  License: Apache 2.0.
- `yamnet_class_map.csv` — class index to AudioSet display-name map.
  Source: https://github.com/tensorflow/models/blob/master/research/audioset/yamnet/yamnet_class_map.csv

Used by `ai_classifier.py` to identify instruments in samples whose
file names carry no usable label. Both files are unmodified; see
[THIRD_PARTY_NOTICES.md](../../../THIRD_PARTY_NOTICES.md).
