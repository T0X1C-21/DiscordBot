import base64
import json
import os
import sys

import numpy as np
from faster_whisper import WhisperModel

name = os.getenv("WHISPER_MODEL", "base.en")
threads = 1 if os.getenv("LOW_MEMORY") == "true" else 0
vocabulary = os.getenv("WHISPER_VOCABULARY", "").strip()[:240]
context = ("Indian English music requests: DJ, play, pause, resume, skip. "
           "Arijit Singh, A. R. Rahman, Shreya Ghoshal, Anirudh, Sid Sriram. "
           "Tum Hi Ho, Kesariya, Naatu Naatu, RRR. "
           "Chaiyya Chaiyya, Butta Bomma, Diljit Dosanjh. "
           "Telugu, Hindi, Tamil, Kannada, Malayalam, Punjabi songs. " + vocabulary)
try:
    model = WhisperModel(name, device="cpu", compute_type="int8", cpu_threads=threads, local_files_only=True)
except (OSError, ValueError):
    model = WhisperModel(name, device="cpu", compute_type="int8", cpu_threads=threads)
# Initialize CPU inference on opt-in, before the first actual request.
list(model.transcribe(np.zeros(8000, dtype=np.float32), language="en", beam_size=1)[0])
for line in sys.stdin:
    try:
        pcm = np.frombuffer(base64.b64decode(line), dtype="<i2")
        audio = pcm[:pcm.size // 6 * 6].reshape(-1, 6).mean(axis=1, dtype=np.float32) / 32768
        peak = np.max(np.abs(audio))
        if peak < 0.002:
            print('""', flush=True)
            continue
        audio *= min(8.0, 0.85 / peak)
        segments, _ = model.transcribe(np.pad(audio, (1600, 3200)), language="en",
                                       initial_prompt=context,
                                       beam_size=1, temperature=0, max_new_tokens=64,
                                       condition_on_previous_text=False)
        print(json.dumps("".join(s.text for s in segments).strip()), flush=True)
    except Exception as exc:
        print(exc, file=sys.stderr)
        print('""', flush=True)
