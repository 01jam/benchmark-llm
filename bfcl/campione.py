#!/usr/bin/env python3
"""Crea il campione fisso BFCL (700 casi) uguale per tutti i modelli.
Il risultato è già salvato in casi.json: serve solo per rifarlo. Uso: campione.py > casi.json"""
import json, random, pathlib, sys, bfcl_eval

DATA = pathlib.Path(bfcl_eval.__file__).parent / "data"
PLAN = {
    "simple_python": 100, "multiple": 100, "parallel": 100,
    "parallel_multiple": 100, "irrelevance": 100,
    "live_simple": 50, "live_multiple": 50, "multi_turn_base": 100,
}
rng = random.Random(42)  # seed fisso: stesso campione a ogni rigenerazione
sample = {}
for cat, n in PLAN.items():
    ids = [json.loads(l)["id"] for l in open(DATA / f"BFCL_v4_{cat}.json") if l.strip()]
    chosen = set(rng.sample(ids, n))
    sample[cat] = [i for i in ids if i in chosen]  # ordine originale del dataset
    print(f"{cat:20s} {len(sample[cat]):4d} / {len(ids)}", file=sys.stderr)
print(json.dumps(sample, indent=1), end="")
