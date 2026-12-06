import base64
import json
import os
import sys

import numpy as np
from faster_whisper import WhisperModel

model = WhisperModel(os.getenv("WHISPER_MODEL", "base.en"), device="cpu", compute_type="int8")
for line in sys.stdin:
    try:
        pcm = np.frombuffer(base64.b64decode(line), dtype="<i2")
        audio = pcm[:pcm.size // 6 * 6].reshape(-1, 6).mean(axis=1, dtype=np.float32) / 32768
        segments, _ = model.transcribe(audio, language="en", beam_size=1,
                                       condition_on_previous_text=False)
        print(json.dumps("".join(s.text for s in segments).strip()), flush=True)
    except Exception as exc:
        print(exc, file=sys.stderr)
        print('""', flush=True)
